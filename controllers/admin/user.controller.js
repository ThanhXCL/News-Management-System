const Order = require("../../models/order.model");
const moment = require("moment");
const { escapeRegex } = require("../../helpers/list-filter.helper");
const { pageOptions, paginationFor } = require("../../helpers/pagination.helper");

module.exports.list = async (req, res) => {
  const options = pageOptions(req.query);
  const { limit, requested } = options;
  const page = Math.min(requested, Math.floor(Number.MAX_SAFE_INTEGER / limit));
  const filters = [];
  if (typeof req.query.keyword === "string" && req.query.keyword.trim()) {
    const keyword = new RegExp(escapeRegex(req.query.keyword.trim().slice(0, 100)), "i");
    filters.push({ $match: { $or: [{ _id: keyword }, { fullName: keyword }] } });
  }
  const [result] = await Order.aggregate([
    { $match: { deleted: false, phone: { $type: "string", $ne: "" } } },
    { $sort: { createdAt: -1, _id: -1 } },
    { $group: { _id: "$phone", fullName: { $first: "$fullName" }, lastOrder: { $first: "$createdAt" }, count: { $sum: 1 } } },
    ...filters,
    { $sort: { lastOrder: -1, _id: 1 } },
    { $facet: { customers: [{ $skip: (page - 1) * limit }, { $limit: limit }], total: [{ $count: "count" }] } },
  ]);
  const pagination = paginationFor(result.total[0]?.count || 0, options);
  if (page > pagination.page) return res.redirect(pagination.link(pagination.page));
  const customers = result.customers.map(customer => ({
    ...customer, lastOrder: moment(customer.lastOrder).utcOffset(7).format("DD/MM/YYYY HH:mm"),
  }));
  res.render("admin/pages/user-list", {
    pageTitle: "Khách đặt tour", customers,
    pagination,
  });
};
