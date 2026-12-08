const sanitizeHtml = require("sanitize-html");
const Tour = require("../models/tour.model");
const Category = require("../models/category.model");
const { summarizeTourList } = require("./catalog-filter.helper");
const { expiredFeaturedIds } = require("./featured-offer.helper");

const publicRecords = { deleted: false, status: "active" };
const ignoredWords = new Set(("ai ban bao bao-nhieu minh toi em anh chi muon can hoi tim xem tu van cho xin co con " +
  "khong gia tien tour du lich di den cua vao thang ngay lich khoi-hanh diem don tra loi duoc the nao " +
  "nhung nhieu tat ca goi y nao phu hop sap toi duoi tren toi-da ngan sach trieu tr ty dong " +
  "nguoi lon tre em may bay xe khach phuong tien trong gioi thieu dang mo mo-ban tot dep gi hay gan").replaceAll("-", " ").split(" "));
const money = new Intl.NumberFormat("vi-VN");

function unaccent(text) {
  return text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d");
}

function words(text) {
  return unaccent(text).match(/[a-z0-9]+/g) || [];
}

function keywords(text) {
  const query = unaccent(text).replace(/\bgan nhat\b/g, "");
  const terms = words(query).filter(word => /^[a-z]{2,}$/.test(word) && !ignoredWords.has(word));
  if (/\bchau a\b/.test(query)) terms.push("a");
  return [...new Set(terms)].slice(0, 10);
}

function budgetLimit(message) {
  const match = unaccent(message).match(/(?:duoi|toi da|khong qua)\s+(\d{1,4}(?:[.,]\d{1,2})?)\s*(trieu|tr|ty)\b/);
  if (!match) return null;
  return Number(match[1].replace(",", ".")) * (match[2] === "ty" ? 1e9 : 1e6);
}

function categoryNames(categories) {
  const byId = new Map(categories.map(category => [String(category._id), category]));
  function names(id) {
    const names = [];
    const seen = new Set();
    while (byId.has(id) && !seen.has(id)) {
      seen.add(id);
      const category = byId.get(id);
      names.push(category.name);
      id = category.parent;
    }
    return names.join(" ");
  }
  return names;
}

function brief(html) {
  return sanitizeHtml(String(html || "").slice(0, 3000), { allowedTags: [], allowedAttributes: {} })
    .replace(/\s+/g, " ").trim().slice(0, 270);
}

async function tourMatches(message, { earlier = [], tourSlug, settings } = {}) {
  const budget = budgetLimit(message);
  const directKeys = keywords(message);
  const contextKeys = directKeys.length ? directKeys : (earlier.map(keywords).reverse().find(list => list.length) || []);
  const selectedSlug = typeof tourSlug === "string" && /^[a-z0-9-]{1,180}$/.test(tourSlug) ? tourSlug : null;
  const categories = await Category.find(publicRecords).select("name parent").lean();
  const names = categoryNames(categories);
  const categoryIds = categories.filter(category => {
    const terms = new Set(words(names(String(category._id))));
    return contextKeys.length && contextKeys.every(key => terms.has(key));
  }).map(category => String(category._id));
  const filters = [];
  if (contextKeys.length) {
    filters.push({ slug: { $regex: "(?:^|-)(" + contextKeys.join("|") + ")(?:-|$)" } });
    if (categoryIds.length) filters.push({ category: { $in: categoryIds } });
  }
  if (!directKeys.length && selectedSlug) filters.push({ slug: selectedSlug });
  const results = await Tour.find({
    ...publicRecords, ...(filters.length ? { $or: filters } : {}),
  }).select("name slug category departureDate priceAdult priceNewAdult stockAdult stockChildren stockBaby time vehicle information")
    .sort({ position: -1, _id: -1 }).limit(100);

  const matches = results.map(tour => {
    const nameWords = new Set(words(tour.name));
    const groupWords = new Set(words(names(tour.category)));
    const hits = contextKeys.filter(key => nameWords.has(key) || groupWords.has(key)).length;
    const score = hits * 3 + contextKeys.filter(key => nameWords.has(key)).length;
    const onPage = !directKeys.length && tour.slug === selectedSlug;
    return { tour, score: onPage ? 1000 : score, accepted: onPage || !contextKeys.length || hits >= Math.min(contextKeys.length, 2) };
  }).filter(row => row.accepted).sort((a, b) => b.score - a.score);
  const expired = await expiredFeaturedIds(settings);
  const list = await summarizeTourList(matches.map(row => row.tour), expired);
  const available = list.filter(tour => tour.departureDate > new Date() && (tour.stockAdult || tour.stockChildren || tour.stockBaby));
  const withinBudget = budget === null ? available : available.filter(tour => tour.stockAdult && tour.priceNewAdult != null && tour.priceNewAdult <= budget)
    .sort((a, b) => a.priceNewAdult - b.priceNewAdult);
  const cards = withinBudget.slice(0, 3).map(tour => ({
    name: tour.name,
    path: "/tour/detail/" + encodeURIComponent(tour.slug),
    price: tour.stockAdult && tour.priceNewAdult != null ? money.format(tour.priceNewAdult) + " đ / người lớn" : null,
    departure: tour.departureDateFormat,
    remaining: tour.stockAdult,
    duration: tour.time,
    vehicle: tour.vehicle,
    overview: brief(tour.information),
  }));
  return { cards, budget, hasRequestedTour: contextKeys.length > 0 || Boolean(selectedSlug) };
}

module.exports = { tourMatches, unaccent };
