const Order = require("../../models/order.model");
const moment = require("moment");
const { escapeRegex } = require("../../helpers/list-filter.helper");

module.exports.list = async (req, res) => {
  const requestedPage = typeof req.query.page === "string" && /^\d+$/.test(req.query.page) ? Number(req.query.page) : 1;
  const page = Math.max(1, Math.min(10000, requestedPage || 1));
  const limit = 10;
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
  const totalRecord = result.total[0]?.count || 0;
  const totalPage = Math.ceil(totalRecord / limit);
  if (page > Math.max(1, totalPage)) {
    const query = new URLSearchParams({ page: String(Math.max(1, totalPage)) });
    if (typeof req.query.keyword === "string") query.set("keyword", req.query.keyword);
    return res.redirect("?" + query);
  }
  const customers = result.customers.map(customer => ({
    ...customer, lastOrder: moment(customer.lastOrder).utcOffset(7).format("DD/MM/YYYY HH:mm"),
  }));
  res.render("admin/pages/user-list", {
    pageTitle: "Khách đặt tour", customers,
    pagination: { skip: (page - 1) * limit, page, totalPage, totalRecord },
  });
};
