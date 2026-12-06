const Contact = require("../../models/contact.model");
const moment = require("moment");
const { dateRange, escapeRegex } = require("../../helpers/list-filter.helper");
const { paginate } = require("../../helpers/pagination.helper");

module.exports.list = async (req, res) => {
  const find = { deleted: false };
  const createdAt = dateRange(req.query.startDate, req.query.endDate);
  if (createdAt) find.createdAt = createdAt;
  if (typeof req.query.keyword === "string" && req.query.keyword.trim()) {
    find.email = new RegExp(escapeRegex(req.query.keyword.trim().slice(0, 100)), "i");
  }
  const pagination = await paginate(Contact, find, req.query);
  const contactList = await Contact.find(find).sort({ createdAt: -1, _id: -1 }).skip(pagination.skip).limit(pagination.limit);
  for (const item of contactList) item.createdAtFormat = moment(item.createdAt).utcOffset(7).format("DD/MM/YYYY HH:mm");
  res.render("admin/pages/contact-list", { pageTitle: "Đăng ký nhận tin", contactList, pagination });
};
