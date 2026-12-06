const moment = require("moment");
const slugify = require("slugify");
const { isObjectIdOrHexString } = require("mongoose");
const Tour = require("../models/tour.model");
const { dateRange, escapeRegex } = require("./list-filter.helper");

const { paginate, catalogPageSizes } = require("./pagination.helper");

const sortOptions = [
  { key: "featured", label: "Nổi bật", icon: "fa-tag", sort: { position: -1, _id: -1 } },
  { key: "price-asc", label: "Giá tăng dần", icon: "fa-square-caret-up", sort: { priceNewAdult: 1, _id: -1 } },
  { key: "price-desc", label: "Giá giảm dần", icon: "fa-square-caret-down", sort: { priceNewAdult: -1, _id: -1 } },
  { key: "latest", label: "Mới nhất", icon: "fa-calendar", sort: { createdAt: -1, _id: -1 } },
];

async function findTours(query, categoryIds) {
  const find = { deleted: false, status: "active" };
  if (categoryIds) find.category = { $in: categoryIds };
  if (isObjectIdOrHexString(query.locationFrom)) find.locations = query.locationFrom;
  if (typeof query.locationTo === "string" && query.locationTo.trim()) {
    find.slug = new RegExp(escapeRegex(slugify(query.locationTo.trim().slice(0, 100), { lower: true })), "i");
  }
  const departure = dateRange(query.departureDate, query.departureDate);
  if (departure) find.departureDate = departure;
  for (const key of ["stockAdult", "stockChildren", "stockBaby"]) {
    if (typeof query[key] === "string" && /^[1-9][0-9]{0,2}$/.test(query[key])) find[key] = { $gte: Number(query[key]) };
  }
  if (typeof query.price === "string" && /^[0-9]{1,10}-[0-9]{0,10}$/.test(query.price)) {
    const [min, max] = query.price.split("-");
    find.priceNewAdult = { $gte: Number(min) };
    if (max) find.priceNewAdult.$lte = Number(max);
  }
  const sortOption = sortOptions.find(option => option.key === query.sort) || sortOptions[0];
  const pagination = await paginate(Tour, find, query, { defaultSize: 12, sizes: catalogPageSizes });
  const tourList = await Tour.find(find).sort(sortOption.sort).skip(pagination.skip).limit(pagination.limit);
  for (const item of tourList) {
    item.discount = item.priceAdult > 0 ? Math.max(0, Math.floor((1 - item.priceNewAdult / item.priceAdult) * 100)) : 0;
    if (item.departureDate) item.departureDateFormat = moment(item.departureDate).utcOffset(7).format("DD/MM/YYYY");
  }
  return { tourList, sortOptions, activeSort: sortOption.key, pagination };
}

module.exports = { findTours };
