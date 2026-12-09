const moment = require("moment");
const slugify = require("slugify");
const { isObjectIdOrHexString, Types } = require("mongoose");
const Tour = require("../models/tour.model");
const Departure = require("../models/departure.model");
const { dateRange, escapeRegex } = require("./list-filter.helper");
const { pageOptions, paginationFor, catalogPageSizes } = require("./pagination.helper");
const { passengers } = require("./operations.helper");
const { expiredFeaturedIds, applyLegacyPrices, legacyPriceFields } = require("./featured-offer.helper");
const { futureDepartureFilter, isFutureDeparture, openDepartureFilter } = require("./departure-booking.helper");

const sortOptions = [
  { key: "featured", label: "Nổi bật", icon: "fa-tag", sort: { position: -1, _id: -1 } },
  { key: "price-asc", label: "Giá tăng dần", icon: "fa-square-caret-up", sort: { effectivePrice: 1, _id: -1 } },
  { key: "price-desc", label: "Giá giảm dần", icon: "fa-square-caret-down", sort: { effectivePrice: -1, _id: -1 } },
  { key: "latest", label: "Mới nhất", icon: "fa-calendar", sort: { createdAt: -1, _id: -1 } },
];

function summarizeTour(item, departure, managed) {
  if (managed || !isFutureDeparture(item.departureDate)) {
    if (managed) {
      item.departureDate = departure?.departureDate || null;
      item.departureId = departure?._id;
    }
    for (const group of passengers) {
      item["stock" + group] = departure?.["stock" + group] || 0;
      if (managed) item["priceNew" + group] = departure?.["priceNew" + group] ?? null;
    }
  }
  if (managed) item.priceAdult = item.priceNewAdult;
  item.discount = item.priceAdult > 0 ? Math.max(0, Math.floor((1 - item.priceNewAdult / item.priceAdult) * 100)) : 0;
  if (item.departureDate) item.departureDateFormat = moment(item.departureDate).utcOffset(7).format("DD/MM/YYYY");
  return item;
}

async function summarizeTourList(tours, expiredIds = []) {
  const list = tours.map(tour => tour.toObject());
  const ids = list.map(tour => String(tour._id));
  const slots = await Departure.find({ tourId: { $in: ids } }).select("tourId departureDate status priceNewAdult priceNewChildren priceNewBaby stockAdult stockChildren stockBaby")
    .sort({ departureDate: 1 }).lean();
  const managed = new Set(slots.map(slot => slot.tourId));
  const next = new Map();
  const now = new Date();
  for (const slot of slots) {
    if (!next.has(slot.tourId) && slot.status === "open" && slot.departureDate > now &&
        (slot.stockAdult || slot.stockChildren || slot.stockBaby)) next.set(slot.tourId, slot);
  }
  return list.map(tour => summarizeTour(applyLegacyPrices(tour, expiredIds),
    next.get(String(tour._id)), managed.has(String(tour._id))));
}

function availableDepartureStock() {
  return { $or: passengers.map(group => ({ ["stock" + group]: { $gt: 0 } })) };
}

function bookableSlots() {
  return { ...openDepartureFilter(), ...availableDepartureStock() };
}

async function offerStages(base, slot, expiredIds) {
  const managedIds = (await Departure.distinct("tourId")).filter(isObjectIdOrHexString)
    .map(id => new Types.ObjectId(id));
  return [
    { $match: base },
    ...legacyPriceFields(expiredIds),
    { $set: { tourKey: { $toString: "$_id" }, managed: { $in: ["$_id", managedIds] } } },
    { $lookup: {
      from: Departure.collection.name, localField: "tourKey", foreignField: "tourId", as: "upcoming",
      pipeline: [{ $match: slot }, { $sort: { departureDate: 1, _id: 1 } }, { $limit: 1 }],
    } },
    { $unset: ["information", "images", "schedules", "operations", "restoredOrderIds", "pendingReservationIds", "tourKey"] },
  ];
}

const matchesOffer = legacy => ({
  $match: { $or: [{ managed: false, ...legacy }, { "upcoming.0": { $exists: true } }] },
});

async function paginatedOffers(pipeline, sort, options) {
  const result = await Tour.aggregate([...pipeline, { $count: "total" }]);
  const pagination = paginationFor(result[0]?.total || 0, options);
  const rows = await Tour.aggregate([...pipeline, { $sort: sort }, { $skip: pagination.skip }, { $limit: pagination.limit }]);
  return { pagination, rows: rows.map(row => summarizeTour(row, row.upcoming[0], row.managed)) };
}

async function findAdminOffers(query, base, price, date) {
  const slot = bookableSlots();
  const legacy = {};
  if (price) legacy.priceNewAdult = slot.priceNewAdult = price;
  if (date) {
    legacy.departureDate = date;
    slot.departureDate = { ...slot.departureDate, ...date };
  }
  const pipeline = await offerStages(base, slot, await expiredFeaturedIds());
  if (price || date) pipeline.push(matchesOffer(legacy));
  return paginatedOffers(pipeline, { position: -1, _id: -1 }, pageOptions(query, { defaultSize: 6 }));
}

async function findTours(query, categoryIds) {
  const base = { deleted: false, status: "active" };
  const legacy = { ...futureDepartureFilter(), ...availableDepartureStock() };
  const offer = bookableSlots();
  if (categoryIds) base.category = { $in: categoryIds.map(String) };
  if (isObjectIdOrHexString(query.locationFrom)) {
    legacy.locations = query.locationFrom;
    offer.locationFrom = query.locationFrom;
  }
  if (typeof query.locationTo === "string" && query.locationTo.trim()) {
    base.slug = new RegExp(escapeRegex(slugify(query.locationTo.trim().slice(0, 100), { lower: true })), "i");
  }
  const departure = dateRange(query.departureDate, query.departureDate);
  if (departure) {
    legacy.departureDate = { ...legacy.departureDate, ...departure };
    offer.departureDate = { ...offer.departureDate, ...departure };
  }
  for (const key of ["stockAdult", "stockChildren", "stockBaby"]) {
    if (typeof query[key] === "string" && /^[1-9][0-9]{0,2}$/.test(query[key])) {
      legacy[key] = offer[key] = { $gte: Number(query[key]) };
    }
  }
  if (typeof query.price === "string" && /^[0-9]{1,10}-[0-9]{0,10}$/.test(query.price)) {
    const [min, max] = query.price.split("-");
    legacy.priceNewAdult = offer.priceNewAdult = { $gte: Number(min), ...(max ? { $lte: Number(max) } : {}) };
  }

  const sortOption = sortOptions.find(option => option.key === query.sort) || sortOptions[0];
  const options = pageOptions(query, { defaultSize: 12, sizes: catalogPageSizes });
  const priceSort = sortOption.key.startsWith("price-");
  const pipeline = await offerStages(base, offer, await expiredFeaturedIds());
  pipeline.push(matchesOffer(legacy));
  const order = priceSort ? { noPrice: 1, ...sortOption.sort } : sortOption.sort;
  if (priceSort) pipeline.push(
    { $set: { effectivePrice: { $cond: ["$managed", { $first: "$upcoming.priceNewAdult" }, "$priceNewAdult"] } } },
    { $set: { noPrice: { $eq: [{ $ifNull: ["$effectivePrice", null] }, null] } } },
  );
  const { rows, pagination } = await paginatedOffers(pipeline, order, options);
  return { tourList: rows, sortOptions, activeSort: sortOption.key, pagination };
}

module.exports = { findTours, findAdminOffers, summarizeTourList };
