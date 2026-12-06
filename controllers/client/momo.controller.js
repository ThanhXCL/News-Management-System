const Order = require("../../models/order.model");
const momo = require("../../helpers/momo.helper");

function detailsUrl(order, extra = {}) {
  const query = new URLSearchParams({ orderCode: order.code, phone: order.phone, ...extra });
  return "/order/success?" + query.toString();
}

module.exports.start = async (req, res) => {
  res.set("Cache-Control", "no-store");
  const { token } = req.query;
  if (typeof token !== "string" || !/^[0-9a-f]{48}$/.test(token)) return res.redirect("/");
  const order = await Order.findOne({ momoReturnToken: token, paymentMethod: "momo", deleted: false });
  if (!order) return res.redirect("/");
  if (order.paymentStatus === "paid" || order.status === "cancel") return res.redirect(detailsUrl(order));

  const config = momo.configuration();
  if (!config) return res.redirect(detailsUrl(order, { momo: "unavailable" }));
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
    res.redirect(detailsUrl(order, { momo: "unavailable" }));
  }
};

module.exports.returnPage = async (req, res) => {
  res.set("Cache-Control", "no-store");
  const { token } = req.query;
  if (typeof token !== "string" || !/^[0-9a-f]{48}$/.test(token)) return res.redirect("/");
  const order = await Order.findOne({ momoReturnToken: token, paymentMethod: "momo", deleted: false });
  res.redirect(order ? detailsUrl(order) : "/");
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
    total: data.amount, deleted: false, code: data.orderInfo.replace(/^Thanh toán đơn /, ""),
  };
  const order = await Order.findOne(filter);
  if (!order || data.orderInfo !== "Thanh toán đơn " + order.code) return res.sendStatus(400);
  if (data.resultCode === 0 && data.transId > 0) {
    if (order.momoTransId && order.momoTransId !== String(data.transId)) return res.sendStatus(409);
    await Order.updateOne(
      { ...filter, paymentStatus: "unpaid" },
      { $set: { paymentStatus: "paid", momoTransId: String(data.transId), paidAt: new Date(), momoResultCode: 0 } }
    );
  } else if (data.resultCode !== 0) {
    await Order.updateOne({ ...filter, paymentStatus: "unpaid" }, { $set: { momoResultCode: data.resultCode } });
  }
  res.status(204).end();
};

module.exports.detailsUrl = detailsUrl;
