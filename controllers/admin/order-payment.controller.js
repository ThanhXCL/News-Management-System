const { isObjectIdOrHexString } = require("mongoose");
const { activeHoldFilter } = require("../../helpers/order-hold.helper");
const Order = require("../../models/order.model");
const { onlineMethods } = require("../../helpers/payment-method.helper");
const { paidBalance, operation } = require("../../helpers/operations.helper");

module.exports.record = async (req, res) => {
  const { id } = req.params;
  if (!isObjectIdOrHexString(id)) return res.sendStatus(404);
  const location = "/admin/order/edit/" + id;
  const reply = key => res.redirect(303, location + "?payment=" + key + "#payment-ledger");
  const { kind, amount: raw, reference, revision } = req.body || {};
  const amount = typeof raw === "string" && /^[1-9]\d{0,13}$/.test(raw) ? Number(raw) : 0;
  if (!["receipt", "refund"].includes(kind) || !amount || typeof reference !== "string" ||
      reference.trim().length < 3 || reference.length > 160) return reply("invalid");
  const order = await Order.findOne({ _id: id, deleted: false });
  if (!order) return res.sendStatus(404);
  if (revision !== order.updatedAt.toISOString()) return reply("stale");
  const gateway = onlineMethods.has(order.paymentMethod);
  const { paid, balance } = paidBalance(order);
  const receipt = kind === "receipt";
  if (receipt ? gateway || order.status === "cancel" || amount > balance : amount > paid) return reply("limit");
  const now = new Date();
  const nextPaid = paid + (receipt ? amount : -amount);
  const paymentStatus = gateway ? order.paymentStatus :
    nextPaid >= order.total ? "paid" : nextPaid > 0 ? "partial" : "unpaid";
  const changes = { paidAmount: nextPaid, paymentStatus, updatedBy: req.account.id };
  if (!order.paymentOpening?.at && !order.paymentEntries?.length) changes.paymentOpening = {
    amount: paid, at: order.paidAt || order.createdAt,
  };
  if (!gateway && paymentStatus === "paid" && order.paymentStatus !== "paid") changes.paidAt = now;
  const action = receipt ? "Ghi nhận khoản thu" : "Ghi nhận hoàn tiền";
  const hold = receipt && order.status === "initial" && order.paymentStatus === "unpaid" ? activeHoldFilter(now) : {};
  const result = await Order.updateOne({ _id: id, deleted: false, pendingGuestChange: null, updatedAt: order.updatedAt, ...hold }, {
    $set: changes,
    $push: {
      paymentEntries: { kind, amount, reference: reference.trim(), at: now, actor: req.account.id },
      operations: operation(req.account, action, amount.toLocaleString("vi-VN") + " đ"),
    },
  });
  return reply(result.matchedCount ? "saved" : "stale");
};
