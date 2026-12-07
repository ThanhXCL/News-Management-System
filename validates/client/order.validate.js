const Joi = require("joi");
const { objectId, phone, fullName, note, validate } = require("../request.validate");
const { paymentMethodList } = require("../../config/variable.config");

const quantity = Joi.number().integer().min(0).max(100).default(0);
const item = Joi.object({
  tourId: objectId.lowercase().required().label("tour"),
  departureId: objectId.lowercase().label("đợt khởi hành"),
  locationFrom: objectId.lowercase().allow("").default("").label("điểm khởi hành"),
  quantityAdult: quantity.label("số người lớn"),
  quantityChildren: quantity.label("số trẻ em"),
  quantityBaby: quantity.label("số em bé"),
}).custom((value, helpers) =>
  value.quantityAdult + value.quantityChildren + value.quantityBaby > 0 ? value : helpers.error("any.invalid")
);
const checkout = Joi.object({
  fullName: fullName.required().label("họ tên"),
  phone: phone.required().label("số điện thoại"),
  note: note.default("").label("ghi chú"),
  paymentMethod: Joi.string().valid(...paymentMethodList.map(item => item.value)).required().label("phương thức thanh toán"),
  items: Joi.array().min(1).max(20).unique((a, b) => a.tourId === b.tourId && a.departureId === b.departureId).items(item).required().label("danh sách tour"),
  expectedTotal: Joi.number().integer().min(0).max(Number.MAX_SAFE_INTEGER),
  checkoutId: Joi.string().guid({ version: "uuidv4" }).label("mã yêu cầu đặt tour"),
}).required();
module.exports.checkout = validate(checkout, { stripUnknown: { objects: true } });
