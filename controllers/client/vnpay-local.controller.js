const { displayOrderCode } = require("../../helpers/order-view.helper");
const Order = require("../../models/order.model");
const { vnpayLocalEnabled, receiptPath } = require("../../helpers/payment-method.helper");
const { isLocalPaymentRequest } = require("../../helpers/local-payment.helper");
const { activeHoldFilter, unpaidHoldEnded } = require("../../helpers/order-hold.helper");
const { displayDate } = require("../../helpers/operations.helper");

async function findLocalOrder(req, res, token) {
  res.set("Cache-Control", "no-store");
  if (!vnpayLocalEnabled() || !isLocalPaymentRequest(req) ||
      typeof token !== "string" || !/^[0-9a-f]{48}$/.test(token)) return null;
  return Order.findOne({ vnpayReturnToken: token, paymentMethod: "vnpay", vnpayMode: "mock", deleted: false });
}

module.exports.start = async (req, res) => {
  const order = await findLocalOrder(req, res, req.query.token);
  if (!order) return res.sendStatus(404);
  if (order.paymentStatus !== "unpaid" || order.status === "cancel" || unpaidHoldEnded(order)) {
    return res.redirect(receiptPath(order));
  }
  return res.render("client/pages/payment-confirmation", {
    pageTitle: "Thanh toán VNPay", order, displayCode: displayOrderCode(order.code, order.lookupCode), token: order.vnpayReturnToken,
    action: "/order/payment-vnpay-confirm", deadline: displayDate(order.holdExpiresAt), receipt: receiptPath(order),
    paymentNotice: "Bước xác nhận này không phát sinh giao dịch tiền thật.",
  });
};

module.exports.confirm = async (req, res) => {
  const { token, result } = req.body || {};
  const order = await findLocalOrder(req, res, token);
  if (!order) return res.sendStatus(404);
  if (!["success", "failure"].includes(result)) return res.sendStatus(400);
  if (order.paymentStatus !== "unpaid" || order.status === "cancel" || unpaidHoldEnded(order)) {
    return res.redirect(303, receiptPath(order));
  }
  if (result === "failure") return res.redirect(303, receiptPath(order, { payment: "unavailable" }));
  const now = new Date();
  await Order.updateOne({
    _id: order.id, deleted: false, status: { $ne: "cancel" }, paymentStatus: "unpaid", ...activeHoldFilter(now),
  }, { $set: { paymentStatus: "paid", gatewayTransId: "mock-" + order.id, paidAt: now } });
  return res.redirect(303, receiptPath(order));
};
