const Tour = require("../../models/tour.model");
const Category = require("../../models/category.model");
const moment = require("moment");
const { summarizeTourList } = require("../../helpers/catalog-filter.helper");
const { featuredTours, expiredFeaturedIds } = require("../../helpers/featured-offer.helper");
const { getCategoryChild } = require("../../helpers/category.helper");

const active = { deleted: false, status: "active" };
const gridSize = 8;
const gridSort = { position: -1, _id: -1 };

function findTours(categories, limit = gridSize) {
  return Tour.find({ ...active, category: { $in: categories } }).sort(gridSort).limit(limit);
}

async function categoryIds(category) {
  return [category.id, ...(await getCategoryChild(category.id)).map(child => child.id)];
}

async function categoryTours(category) {
  return category ? findTours(await categoryIds(category)) : [];
}

async function internationalTours(category) {
  if (!category) return [];
  const continents = await Category.find({ ...active, parent: category.id }).sort({ position: 1, _id: 1 });
  const groups = await Promise.all(continents.map(async continent => findTours(await categoryIds(continent), 2)));
  const selected = new Map();
  // Show each continent before taking a second tour from any one continent.
  for (const index of [0, 1]) {
    for (const group of groups) {
      const tour = group[index];
      if (tour) selected.set(tour.id, tour);
      if (selected.size === gridSize) return [...selected.values()];
    }
  }
  if (selected.size < gridSize) {
    for (const tour of await categoryTours(category)) {
      if (!selected.has(tour.id)) selected.set(tour.id, tour);
      if (selected.size === gridSize) break;
    }
  }
  return [...selected.values()];
}

module.exports.home = async (req, res) => {
  const { categoryIdSection4, categoryIdSection6, featuredOfferEndsAt: deadline } = req.settingWebsiteInfo;
  const [categorySection4, categorySection6, internationalCategory, featured, expiredIds] = await Promise.all([
    categoryIdSection4 ? Category.findOne({ ...active, _id: categoryIdSection4 }) : null,
    categoryIdSection6 ? Category.findOne({ ...active, _id: categoryIdSection6 }) : null,
    Category.findOne({ ...active, slug: "tour-nuoc-ngoai" }),
    featuredTours(),
    expiredFeaturedIds(req.settingWebsiteInfo),
  ]);

  const grids = [categorySection4, categorySection6].filter(Boolean);
  if (internationalCategory) grids.push(internationalCategory);
  const uniqueGrids = [...new Map(grids.map(category => [category.id, category])).values()];

  const [tourListSection2, ...tourGrids] = await Promise.all([
    summarizeTourList(featured, expiredIds),
    ...uniqueGrids.map(async category => ({
      category,
      tours: await summarizeTourList(category.id === internationalCategory?.id
        ? await internationalTours(category)
        : await categoryTours(category), expiredIds),
    })),
  ]);
  if (deadline && deadline > new Date()) {
    const discounted = new Set(tourListSection2.filter(tour => tour.priceAdult > tour.priceNewAdult).map(tour => String(tour._id)));
    for (const tour of [...tourListSection2, ...tourGrids.flatMap(grid => grid.tours)]) {
      if (discounted.has(String(tour._id))) tour.featuredBasePrice = tour.priceAdult;
    }
  }
  const featuredOffer = deadline ? {
    timestamp: deadline.getTime(),
    iso: deadline.toISOString(),
    label: moment(deadline).utcOffset(7).format("HH:mm [ngày] DD/MM/YYYY"),
    expired: deadline <= new Date(),
  } : null;

  res.render("client/pages/home", {
    pageTitle: "Trang chủ",
    featuredOffer,
    tourListSection2,
    tourGrids,
    categorySection4,
    categorySection6,
    internationalCategory,
  });
};
