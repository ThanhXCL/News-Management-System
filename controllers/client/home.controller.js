const Tour = require("../../models/tour.model");
const Category = require("../../models/category.model");
const moment = require("moment");
const categoryHelper = require("../../helpers/category.helper");

module.exports.home = async (req, res) => {
  // Section 2
  const tourListSection2 = await Tour
    .find({
      // featured: "yes",
      deleted: false,
      status: "active"
    })
    .sort({
      position: "desc"
    })
    .limit(6)

  for (const item of tourListSection2) {
    item.discount = Math.floor(((item.priceAdult - item.priceNewAdult) / item.priceAdult) * 100);

    if (item.departureDate) {
      item.departureDateFormat = moment(item.departureDate).format("DD/MM/YYYY");
    }
  }
  // End Section 2

  // Section 4
  const categoryIdSection4 = req.settingWebsiteInfo.categoryIdSection4;

  const categorySection4 = await Category
    .findOne({
      _id: categoryIdSection4 || null,
      deleted: false,
      status: "active"
    })

  const categoryChildSection4 = categoryIdSection4 ? await categoryHelper.getCategoryChild(categoryIdSection4) : [];
  const categoryChildIdSection4 = categoryChildSection4.map(item => item.id)

  const tourListSection4 = await Tour
    .find({
      category: {
        $in: [
          categoryIdSection4,
          ...categoryChildIdSection4
        ]
      },
      deleted: false,
      status: "active"
    })
    .sort({
      position: "desc"
    })
    .limit(8)

  for (const item of tourListSection4) {
    item.discount = Math.floor(((item.priceAdult - item.priceNewAdult) / item.priceAdult) * 100);

    if (item.departureDate) {
      item.departureDateFormat = moment(item.departureDate).format("DD/MM/YYYY");
    }
  }
  // End Section 4

  // Section 6
  const categoryIdSection6 = req.settingWebsiteInfo.categoryIdSection6;

  const categorySection6 = await Category
    .findOne({
      _id: categoryIdSection6 || null,
      deleted: false,
      status: "active"
    })

  const categoryChildSection6 = categoryIdSection6 ? await categoryHelper.getCategoryChild(categoryIdSection6) : [];
  const categoryChildIdSection6 = categoryChildSection6.map(item => item.id)

  const tourListSection6 = await Tour
    .find({
      category: {
        $in: [
          categoryIdSection6,
          ...categoryChildIdSection6
        ]
      },
      deleted: false,
      status: "active"
    })
    .sort({
      position: "desc"
    })
    .limit(8)

  for (const item of tourListSection6) {
    item.discount = Math.floor(((item.priceAdult - item.priceNewAdult) / item.priceAdult) * 100);

    if (item.departureDate) {
      item.departureDateFormat = moment(item.departureDate).format("DD/MM/YYYY");
    }
  }
  // End Section 6

  res.render("client/pages/home", {
    pageTitle: "Trang chủ",
    tourListSection2: tourListSection2,
    tourListSection4: tourListSection4,
    categorySection4: categorySection4,
    tourListSection6: tourListSection6,
    categorySection6: categorySection6
  });
}