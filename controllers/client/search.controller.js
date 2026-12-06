const Category = require("../../models/category.model");
const { isObjectIdOrHexString } = require("mongoose");
const { getCategoryChild } = require("../../helpers/category.helper");
const { findTours } = require("../../helpers/catalog-filter.helper");

module.exports.list = async (req, res) => {
  const selected = req.query.category;
  let categories;
  if (isObjectIdOrHexString(selected)) {
    const exists = await Category.exists({ _id: selected, deleted: false, status: "active" });
    categories = exists ? [selected, ...(await getCategoryChild(selected)).map(item => item.id)] : [];
  }
  const catalog = await findTours(req.query, categories);
  res.render("client/pages/search", { pageTitle: "Kết quả tìm kiếm", ...catalog });
};
