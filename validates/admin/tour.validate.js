const Joi = require("joi");
const Category = require("../../models/category.model");
const City = require("../../models/city.model");
const moment = require("moment");
const { validate, objectId } = require("../request.validate");
const price = Joi.number().integer().min(0).max(1000000000);
const optionalNumber = schema => schema.empty("");
const stock = Joi.number().integer().min(0).max(100000).empty("");
const text = Joi.string().trim().allow("").max(200);
const jsonArray = items => Joi.string().empty("").custom((raw, helpers) => {
  try {
    const parsed = JSON.parse(raw);
    return Joi.array().max(100).items(items).validate(parsed).error ? helpers.error("any.invalid") : raw;
  } catch {
    return helpers.error("any.invalid");
  }
});
const schema = Joi.object({
  name: Joi.string().trim().max(200).required().label("tên tour"),
  category: objectId.required().label("danh mục"),
  position: optionalNumber(Joi.number().integer().min(1).max(1000000)).label("vị trí"),
  status: Joi.string().valid("active", "inactive").required().label("trạng thái"),
  avatar: Joi.string().allow(""),
  images: Joi.string().allow(""),
  revision: Joi.date().iso().empty("").label("phiên bản tour"),
  retainedImages: jsonArray(Joi.string().max(2000)).label("ảnh đang sử dụng"),
  priceAdult: optionalNumber(price).required().label("giá người lớn"),
  priceChildren: optionalNumber(price).label("giá trẻ em"),
  priceBaby: optionalNumber(price).label("giá em bé"),
  priceNewAdult: optionalNumber(price).max(Joi.ref("priceAdult")).label("giá ưu đãi người lớn"),
  priceNewChildren: optionalNumber(price).max(Joi.ref("priceChildren")).label("giá ưu đãi trẻ em"),
  priceNewBaby: optionalNumber(price).max(Joi.ref("priceBaby")).label("giá ưu đãi em bé"),
  stockAdult: stock.label("số chỗ người lớn"),
  stockChildren: stock.label("số chỗ trẻ em"),
  stockBaby: stock.label("số chỗ em bé"),
  locations: jsonArray(objectId).label("điểm khởi hành"),
  time: text.label("thời gian tour"),
  vehicle: text.label("phương tiện"),
  departureDate: Joi.string().empty("").custom((value, helpers) =>
    moment(value, "YYYY-MM-DD", true).isValid() ? value : helpers.error("any.invalid")
  ).label("ngày khởi hành"),
  information: Joi.string().allow("").max(100000).label("thông tin tour"),
  schedules: jsonArray(Joi.object({
    title: text,
    description: Joi.string().allow("").max(30000),
    content: Joi.string().allow("").max(30000),
  })).label("lịch trình"),
}).required();

module.exports.createPost = validate(schema);
module.exports.references = async (req, res, next) => {
  const locations = [...new Set(JSON.parse(req.body.locations || "[]"))];
  const [category, cities] = await Promise.all([
    Category.exists({ _id: req.body.category, deleted: false }),
    City.countDocuments({ _id: { $in: locations } }),
  ]);
  if (!category || cities !== locations.length) {
    return res.status(400).json({ code: "error", message: "Danh mục hoặc điểm khởi hành không tồn tại." });
  }
  next();
};
