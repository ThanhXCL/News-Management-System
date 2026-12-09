const Joi = require("joi");
const moment = require("moment");
const { validate, objectId, phone, fullName, note } = require("../request.validate");
const { permissionList, paymentStatusList, paymentMethodList, statusList } = require("../../config/variable.config");
const Role = require("../../models/role.model");

const profile = {
  fullName: fullName.required().label("họ tên"),
  email: Joi.string().trim().lowercase().email({ tlds: false }).max(254).required().label("email"),
  phone: phone.allow("").label("số điện thoại"),
  avatar: Joi.string().allow(""),
  positionCompany: Joi.string().trim().max(100).allow("").label("chức vụ")
};

const password = Joi.string().min(8).max(72).custom((value, helpers) =>
  Buffer.byteLength(value) <= 72 && /[A-Z]/.test(value) && /[a-z]/.test(value) &&
    /[0-9]/.test(value) && /[^A-Za-z0-9\s]/.test(value) ? value : helpers.error("any.invalid")
).label("mật khẩu");

function values(list) {
  return list.map(item => item.value);
}

const account = {
  ...profile,
  role: objectId.empty("").label("nhóm quyền"),
  status: Joi.string().valid("active", "inactive", "initial").required().label("trạng thái")
};

module.exports.profile = validate(Joi.object(profile).required());
module.exports.password = validate(Joi.object({ password: password.required() }).required());
module.exports.accountCreate = validate(Joi.object({ ...account, password: password.required() }).required());
module.exports.accountEdit = validate(Joi.object({ ...account, password: password.empty("") }).required());
module.exports.accountPermissions = validate(Joi.object({
  mode: Joi.string().valid("group", "custom").required(),
  permissions: Joi.array().items(Joi.string().valid(...values(permissionList))).single().unique().default([]).label("quyền"),
  revision: Joi.string().isoDate().strict().required().label("phiên bản tài khoản"),
}).required());
module.exports.role = validate(Joi.object({
  name: Joi.string().trim().max(100).required().label("tên nhóm quyền"),
  description: Joi.string().trim().max(1000).allow("").label("mô tả"),
  level: Joi.number().integer().valid(1, 2).label("cấp bậc"),
  permissions: Joi.array().items(Joi.string().valid(...values(permissionList))).unique().required().label("quyền"),
}).required());
module.exports.order = validate(Joi.object({
  fullName: fullName.required().label("họ tên"),
  phone: Joi.string().trim().max(30).required().label("số điện thoại"),
  revision: Joi.string().isoDate().strict().label("phiên bản đơn hàng"),
  note: note.label("ghi chú"),
  status: Joi.string().valid(...values(statusList)).required().label("trạng thái đơn"),
  paymentMethod: Joi.string().valid(...values(paymentMethodList)).required().label("phương thức thanh toán"),
  paymentStatus: Joi.string().valid(...values(paymentStatusList)).label("trạng thái thanh toán"),
}).required());
module.exports.roleReference = async (req, res, next) => {
  if (req.body.role && !await Role.exists({ _id: req.body.role, deleted: false })) {
    return res.status(400).json({ code: "error", message: "Nhóm quyền không tồn tại." });
  }
  req.body.role ||= "";
  next();
};
module.exports.website = validate(Joi.object({
  websiteName: Joi.string().trim().max(150).required().label("tên website"),
  phone: Joi.string().trim().max(35).allow("").label("điện thoại"),
  email: Joi.string().trim().lowercase().email({ tlds: false }).max(254).allow("").label("email"),
  address: Joi.string().trim().max(300).allow("").label("địa chỉ"),
  logo: Joi.string().allow(""),
  favicon: Joi.string().allow(""),
  featuredOfferEndsAt: Joi.string().allow("").custom((value, helpers) => {
    const instant = moment.parseZone(value + "+07:00", "YYYY-MM-DDTHH:mmZ", true);
    return instant.isValid() && instant.format("YYYY-MM-DDTHH:mm") === value
      ? instant.toDate() : helpers.error("any.invalid");
  }).label("thời điểm kết thúc ưu đãi"),
  categoryIdSection4: objectId.allow("").label("danh mục nổi bật thứ nhất"),
  categoryIdSection6: objectId.allow("").label("danh mục nổi bật thứ hai"),
}).required());
