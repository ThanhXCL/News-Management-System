const AccountAdmin = require("../../models/account-admin.model");
const Order = require("../../models/order.model");
const { formatOrders } = require("../../helpers/order-view.helper");
const { pageOptions, paginationFor } = require("../../helpers/pagination.helper");

module.exports.dashboard = async (req, res) => {
  const [totalAdmin, [totals]] = await Promise.all([
    AccountAdmin.countDocuments({ deleted: false }),
    Order.aggregate([
      { $match: { deleted: false } },
      { $group: {
        _id: null,
        totalOrder: { $sum: 1 },
        totalSales: { $sum: { $cond: [{ $ne: ["$status", "cancel"] }, "$total", 0] } },
        pendingOrder: { $sum: { $cond: [{ $eq: ["$status", "initial"] }, 1, 0] } },
        totalRevenue: { $sum: { $ifNull: ["$paidAmount", { $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$total", 0] }] } },
      } },
    ]),
  ]);
  let recentOrders = [];
  let recentOrdersPagination;

  if (req.permissions.includes("order-view")) {
    recentOrdersPagination = paginationFor(totals?.totalOrder || 0, pageOptions(req.query, { defaultSize: 5 }));
    if (recentOrdersPagination.canonicalLink) {
      return res.redirect(recentOrdersPagination.canonicalLink + "#recent-orders");
    }
    if (recentOrdersPagination.totalRecord) {
      recentOrders = await Order.find({ deleted: false })
        .sort({ createdAt: -1, _id: -1 })
        .skip(recentOrdersPagination.skip)
        .limit(recentOrdersPagination.limit);
    }
  }

  res.render("admin/pages/dashboard", {
    pageTitle: "Tổng quan",
    overview: {
      totalAdmin,
      totalOrder: totals?.totalOrder || 0,
      pendingOrder: totals?.pendingOrder || 0,
      totalSales: totals?.totalSales || 0,
      totalRevenue: totals?.totalRevenue || 0,
    },
    recentOrders: await formatOrders(recentOrders),
    recentOrdersPagination,
  });
};

function startOfMonth(year, month) {
  return new Date(Date.UTC(year, month - 1, 1) - 7 * 60 * 60 * 1000);
}

async function paidRevenue(year, month, days) {
  const rows = await Order.aggregate([
    { $match: { deleted: false, $or: [{ paymentStatus: "paid" }, { "paymentEntries.0": { $exists: true } }, { "paymentOpening.at": { $exists: true } }] } },
    { $project: { movements: {
      $cond: [
        { $or: [{ $ne: [{ $ifNull: ["$paymentOpening.at", null] }, null] }, { $gt: [{ $size: { $ifNull: ["$paymentEntries", []] } }, 0] }] },
        { $concatArrays: [
          [{ at: "$paymentOpening.at", value: "$paymentOpening.amount" }],
          { $map: { input: { $ifNull: ["$paymentEntries", []] }, as: "entry", in: {
            at: "$$entry.at",
            value: { $cond: [{ $eq: ["$$entry.kind", "receipt"] }, "$$entry.amount", { $multiply: [-1, "$$entry.amount"] }] },
          } } },
        ] },
        [{ at: { $ifNull: ["$paidAt", "$createdAt"] }, value: { $ifNull: ["$paidAmount", "$total"] } }],
      ],
    } } },
    { $unwind: "$movements" },
    { $match: { "movements.at": { $gte: startOfMonth(year, month), $lt: startOfMonth(year, month + 1) } } },
    { $group: { _id: { $dayOfMonth: { date: "$movements.at", timezone: "+07:00" } }, total: { $sum: "$movements.value" } } },
  ]);
  const values = new Map(rows.map(row => [row._id, row.total]));
  return days.map(day => values.get(day) || 0);
}

module.exports.revenueChartPost = async (req, res) => {
  const { currentMonth, currentYear, prevMonth, prevYear, arrayDay } = req.body || {};
  const within = (value, min, max) => Number.isInteger(Number(value)) && Number(value) >= min && Number(value) <= max;
  if (![currentMonth, prevMonth].every(value => within(value, 1, 12)) ||
      !within(currentYear, 1900, 2200) || !within(prevYear, 1899, 2200) ||
      !Array.isArray(arrayDay) || arrayDay.length > 31 || !arrayDay.every(value => within(value, 1, 31))) {
    return res.status(400).json({ code: "error", message: "Tháng hoặc ngày không hợp lệ." });
  }
  const days = arrayDay.map(Number);
  const [dataCurrentMonth, dataPrevMonth] = await Promise.all([
    paidRevenue(Number(currentYear), Number(currentMonth), days),
    paidRevenue(Number(prevYear), Number(prevMonth), days),
  ]);
  return res.json({ code: "success", dataCurrentMonth, dataPrevMonth });
};
