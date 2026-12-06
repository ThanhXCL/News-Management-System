const Joi = require("joi");
const { validate, objectId } = require("../request.validate");
const Category = require("../../models/category.model");

module.exports.createPost = validate(Joi.object({
  name: Joi.string().trim().max(150).required().label("tên danh mục"),
  parent: objectId.allow("").label("danh mục cha"),
  position: Joi.number().integer().min(1).max(1000000).empty("").label("vị trí"),
  status: Joi.string().valid("active", "inactive").required().label("trạng thái"),
  avatar: Joi.string().allow(""),
  description: Joi.string().max(30000).allow("").label("mô tả"),
}).required());

module.exports.parent = async (req, res, next) => {
  const ancestors = new Set([req.params.id]);
  let parent = req.body.parent;
  while (parent) {
    const category = ancestors.has(parent) ? null : await Category.findOne({ _id: parent, deleted: false }).select("parent");
    if (!category) {
      return res.status(400).json({ code: "error", message: "Danh mục cha không tồn tại hoặc tạo vòng lặp." });
    }
    ancestors.add(parent);
    parent = category.parent;
  }
  next();
};
