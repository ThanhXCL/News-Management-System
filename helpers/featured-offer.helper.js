const Tour = require("../models/tour.model");
const Setting = require("../models/setting-website-info.model");
const { passengers } = require("./operations.helper");

const featuredSort = { position: -1, _id: -1 };
const featuredLimit = 6;

function featuredTours() {
  return Tour.find({ deleted: false, status: "active" }).sort(featuredSort).limit(featuredLimit);
}

async function expiredFeaturedIds(settings, now = new Date()) {
  const website = settings ?? await Setting.findOne().select("featuredOfferEndsAt").lean() ?? {};
  if (!website.featuredOfferEndsAt || website.featuredOfferEndsAt > now) return [];
  return (await featuredTours().select("_id").lean()).map(tour => tour._id);
}

function salesPrice(offer, group, expired) {
  const original = offer["price" + group];
  const sale = offer["priceNew" + group] ?? original ?? 0;
  return expired && Number.isSafeInteger(original) && original > sale ? original : sale;
}

function applyLegacyPrices(tour, expiredIds) {
  const expired = expiredIds.some(id => String(id) === String(tour._id));
  if (expired) {
    for (const group of passengers) tour["priceNew" + group] = salesPrice(tour, group, true);
  }
  return tour;
}

function legacyPriceFields(expiredIds) {
  if (!expiredIds.length) return [];
  return [{ $set: Object.fromEntries(passengers.map(group => {
    const sale = { $ifNull: ["$priceNew" + group, "$price" + group, 0] };
    const original = { $ifNull: ["$price" + group, 0] };
    return ["priceNew" + group, { $cond: [{ $in: ["$_id", expiredIds] }, { $max: [sale, original] }, sale] }];
  })) }];
}

module.exports = { featuredTours, expiredFeaturedIds, salesPrice, applyLegacyPrices, legacyPriceFields };
