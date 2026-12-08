const { displayOrderCode } = require("../../helpers/order-view.helper");
const Order = require("../../models/order.model");
const momo = require("../../helpers/momo.helper");

const { isLocalPaymentRequest } = require("../../helpers/local-payment.helper");
const { displayDate } = require("../../helpers/operations.helper");
const { activeHoldFilter, unpaidHoldEnded } = require("../../helpers/order-hold.helper");
const { recordGatewayPayment } = require("../../helpers/gateway-payment.helper");
const { receiptPath } = require("../../helpers/payment-method.helper");

function allowMock(req) {
  return momo.mockEnabled() && isLocalPaymentRequest(req);
}

function findByToken(token, extra = {}) {
  if (typeof token !== "string" || !/^[0-9a-f]{48}$/.test(token)) return null;
  return Order.findOne({ momoReturnToken: token, paymentMethod: "momo", deleted: false, ...extra });
}

function holdsEnded(order) {
  return order.status === "cancel" || unpaidHoldEnded(order);
}

module.exports.mockResult = async (req, res) => {
  if (!allowMock(req)) return res.sendStatus(404);
  const { token, result } = req.body || {};
  if (!["success", "failure"].includes(result)) return res.sendStatus(400);
  const order = await findByToken(token, { momoMode: "mock" });
  if (!order) return res.sendStatus(404);
  if (!holdsEnded(order) && order.paymentStatus === "unpaid") {
    const update = result === "success"
      ? { paymentStatus: "paid", momoTransId: "mock-" + order.id, momoResultCode: 0, paidAt: new Date() }
      : { momoResultCode: 1006 };
    await Order.updateOne({ _id: order.id, deleted: false, status: { $ne: "cancel" },
      paymentStatus: "unpaid", ...activeHoldFilter() }, { $set: update });
  }
  return res.redirect(303, receiptPath(order));
};

module.exports.start = async (req, res) => {
  res.set("Cache-Control", "no-store");
  const { token } = req.query;
  const order = await findByToken(token);
  if (!order) return res.redirect("/");
  if (order.paymentStatus === "paid" || holdsEnded(order)) return res.redirect(receiptPath(order));
  if (order.momoMode === "mock") {
    if (!allowMock(req)) return res.sendStatus(404);
    return res.render("client/pages/payment-confirmation", {
      pageTitle: "Thanh toán MoMo", order, displayCode: displayOrderCode(order.code, order.lookupCode), token: order.momoReturnToken,
      action: "/order/payment-momo-mock", deadline: displayDate(order.holdExpiresAt), receipt: receiptPath(order),
      paymentNotice: "Xác nhận kết quả thanh toán cho đơn hàng. Bước này không trừ tiền trong ví.",
    });
  }

  const config = momo.configuration();
  if (!config) return res.redirect(receiptPath(order, { momo: "unavailable" }));
  try {
    if (order.momoPayUrl) {
      const url = new URL(order.momoPayUrl);
      if (url.protocol === "https:" && url.hostname === config.host) return res.redirect(url.href);
    }
    const paymentUrl = await momo.create(order, config);
    await Order.updateOne({ _id: order.id }, { $set: { momoPayUrl: paymentUrl } });
    res.redirect(paymentUrl);
  } catch (error) {
    console.error("MoMo create:", error.code || error.message);
    res.redirect(receiptPath(order, { momo: "unavailable" }));
  }
};

module.exports.returnPage = async (req, res) => {
  res.set("Cache-Control", "no-store");
  const { token } = req.query;
  if (typeof token !== "string" || !/^[0-9a-f]{48}$/.test(token)) return res.redirect("/");
  const order = await Order.findOne({ momoReturnToken: token, paymentMethod: "momo", deleted: false });
  res.redirect(order ? receiptPath(order) : "/");
};

module.exports.ipn = async (req, res) => {
  const config = momo.configuration();
  if (!config) return res.sendStatus(503);
  const data = req.body || {};
  if (!momo.verify(data, config) || typeof data.orderId !== "string" || typeof data.orderInfo !== "string" ||
      !/^momo-[0-9a-f]{24}$/.test(data.orderId) || data.requestId !== data.orderId) {
    return res.sendStatus(400);
  }
  const filter = {
    _id: data.orderId.slice(5), paymentMethod: "momo",
    total: data.amount, deleted: false, momoMode: { $ne: "mock" }, code: data.orderInfo.replace(/^Thanh toán đơn /, ""),
  };
  const order = await Order.findOne(filter);
  if (!order || data.orderInfo !== "Thanh toán đơn " + order.code) return res.sendStatus(400);
  if (data.resultCode === 0 && data.transId <= 0) return res.sendStatus(400);
  if (data.resultCode === 0) {
    if (order.momoTransId && order.momoTransId !== String(data.transId)) return res.sendStatus(409);
    await recordGatewayPayment(order, { momoTransId: String(data.transId), momoResultCode: 0 });
  } else if (data.resultCode !== 0) {
    await Order.updateOne({ ...filter, paymentStatus: "unpaid" }, { $set: { momoResultCode: data.resultCode } });
  }
  res.status(204).end();
};
