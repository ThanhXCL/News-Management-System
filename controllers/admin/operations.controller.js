const Departure = require("../../models/departure.model");
const Order = require("../../models/order.model");
const Tour = require("../../models/tour.model");
const Account = require("../../models/account-admin.model");
const { pageOptions, paginationFor } = require("../../helpers/pagination.helper");
const { displayOrderCode } = require("../../helpers/order-view.helper");
const { displayDate } = require("../../helpers/operations.helper");

module.exports.audit = async (req, res) => {
  const options = pageOptions(req.query);
  const requested = Math.min(options.requested, Math.floor(Number.MAX_SAFE_INTEGER / options.limit));
  const entries = (kind, name) => [
    { $match: { "operations.0": { $exists: true } } },
    { $unwind: "$operations" },
    { $project: { kind: { $literal: kind }, reference: "$" + name, lookupCode: "$lookupCode", entry: "$operations" } },
  ];
  const [result] = await Departure.aggregate([
    ...entries("Đợt khởi hành", "departureDate"),
    { $unionWith: { coll: Order.collection.name, pipeline: entries("Đơn hàng", "code") } },
    { $unionWith: { coll: Tour.collection.name, pipeline: entries("Tour", "name") } },
    { $sort: { "entry.at": -1, _id: -1 } },
    { $facet: { count: [{ $count: "total" }], rows: [{ $skip: (requested - 1) * options.limit }, { $limit: options.limit }] } },
  ]);
  const pagination = paginationFor(result.count[0]?.total || 0, options);
  if (pagination.canonicalLink) return res.redirect(pagination.canonicalLink);
  const actorIds = [...new Set(result.rows.map(row => row.entry.actor).filter(Boolean))];
  const actors = new Map((await Account.find({ _id: { $in: actorIds } }).select("fullName").lean())
    .map(account => [String(account._id), account.fullName]));
  res.set("Cache-Control", "no-store");
  res.render("admin/pages/operations-audit", {
    pageTitle: "Nhật ký điều hành", pagination, displayDate,
    rows: result.rows.map(row => ({
      ...row,
      reference: row.kind === "Đơn hàng" ? displayOrderCode(row.reference, row.lookupCode) : row.reference,
      actor: actors.get(row.entry.actor) || "Hệ thống",
    })),
  });
};
