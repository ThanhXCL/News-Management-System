const Category = require("../../models/category.model");
const categoryHelper = require("../../helpers/category.helper");
const { findTours } = require("../../helpers/catalog-filter.helper");

module.exports.list = async (req, res) => {
  const slug = req.params.slug;

  // Thông tin chi tiết danh mục 
  const categoryDetail = await Category
    .findOne({
      slug: slug,
      deleted: false,
      status: "active"
    })

  if (!categoryDetail) {
    return res.status(404).render("client/pages/error-404", { pageTitle: "Không tìm thấy danh mục" });
  }
  // Hết Thông tin chi tiết danh mục 

  // Breadcrumb 
  const breadcrumb = [];

  if (categoryDetail.parent) {
    const categoryParentList = await categoryHelper.getCategoryParent(categoryDetail.parent);
    for (const item of categoryParentList) {
      breadcrumb.push(item);
    }
  }

  breadcrumb.push({
    id: categoryDetail.id,
    name: categoryDetail.name,
    avatar: categoryDetail.avatar,
    slug: categoryDetail.slug
  });
  // End Breadcrumb 

  const categoryIds = [categoryDetail.id, ...(await categoryHelper.getCategoryChild(categoryDetail.id)).map(item => item.id)];
  const catalog = await findTours(req.query, categoryIds);
  res.render("client/pages/tour-list", {
    pageTitle: "Danh sách tour",
    categoryDetail: categoryDetail,
    breadcrumb: breadcrumb,
    ...catalog
  });
}