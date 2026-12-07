const { isObjectIdOrHexString } = require("mongoose");
const Category = require("../models/category.model");

// buildCategoryTree
const buildCategoryTree = (categories, parentId = "") => {
  // Tạo một mảng để lưu các danh mục con 
  const tree = [];

  // Lặp qua từng danh mục trong mảng 
  categories.forEach(item => {
    // Nếu parent của danh mục hiện tại khớp với parentId 
    if (item.parent === parentId) {
      // Đệ quy tìm các danh mục con của danh mục hiện tại 
      const children = buildCategoryTree(categories, item.id);

      // Thêm danh mục hiện tại vào cây cùng với danh mục con 
      tree.push({
        id: item.id,
        name: item.name,
        slug: item.slug,
        children: children // Gắn mảng children (có thể rỗng)
      });
    }
  });

  // Trả về cây danh mục 
  return tree;
}
module.exports.buildCategoryTree = buildCategoryTree;
// End buildCategoryTree 

// getCategoryChild
const getCategoryChild = async (parentId, seen = new Set()) => {
  if (seen.has(parentId)) return [];
  seen.add(parentId);
  const result = [];

  const childList = await Category
    .find({
      parent: parentId,
      deleted: false,
      status: "active"
    })

  for (const item of childList) {
    result.push({
      id: item.id,
      name: item.name
    });
    result.push(...await getCategoryChild(item.id, seen));
  }

  return result;
}
module.exports.getCategoryChild = getCategoryChild;
// End getCategoryChild

module.exports.getCategoryParent = async function getCategoryParent(parentId) {
  const ancestors = [];
  const seen = new Set();
  let id = parentId;

  while (isObjectIdOrHexString(id) && !seen.has(String(id))) {
    seen.add(String(id));
    const category = await Category.findOne({ _id: id, deleted: false, status: "active" })
      .select("name avatar slug parent");
    if (!category) break;
    ancestors.push({ id: category.id, name: category.name, avatar: category.avatar, slug: category.slug });
    id = category.parent;
  }

  return ancestors.reverse();
};
