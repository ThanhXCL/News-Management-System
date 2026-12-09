const ContactRequest = require("../../models/contact-request.model");
const { contactTopics } = require("../../config/variable.config");
const { displayDate } = require("../../helpers/operations.helper");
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
  if (pagination.canonicalLink) return res.redirect(pagination.canonicalLink);
  const contactList = await Contact.find(find).sort({ createdAt: -1, _id: -1 }).skip(pagination.skip).limit(pagination.limit);
  for (const item of contactList) item.createdAtFormat = moment(item.createdAt).utcOffset(7).format("DD/MM/YYYY HH:mm");
  res.render("admin/pages/contact-list", { pageTitle: "Đăng ký nhận tin", contactList, pagination });
};


module.exports.requests = async (req, res) => {
  const query = req.query;
  const find = {};
  if (typeof query.topic === "string" && Object.hasOwn(contactTopics, query.topic)) find.topic = query.topic;
  const createdAt = dateRange(query.startDate, query.endDate);
  if (createdAt) find.createdAt = createdAt;
  if (typeof query.keyword === "string" && query.keyword.trim()) {
    const keyword = new RegExp(escapeRegex(query.keyword.trim().slice(0, 100)), "i");
    find.$or = [{ email: keyword }, { fullName: keyword }, { phone: keyword }];
  }
  const pagination = await paginate(ContactRequest, find, query);
  res.set("Cache-Control", "no-store");
  if (pagination.canonicalLink) return res.redirect(pagination.canonicalLink);
  const requests = await ContactRequest.find(find).sort({ createdAt: -1, _id: -1 })
    .skip(pagination.skip).limit(pagination.limit).lean();
  return res.render("admin/pages/contact-requests", {
    pageTitle: "Yêu cầu liên hệ", requests, pagination, topics: contactTopics, displayDate,
  });
};
