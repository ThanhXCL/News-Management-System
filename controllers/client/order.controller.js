const { isObjectIdOrHexString } = require("mongoose");
const Order = require("../../models/order.model");
const City = require("../../models/city.model");
const Departure = require("../../models/departure.model");
const { paymentMethodList, statusList } = require("../../config/variable.config");
const moment = require("moment");
const axios = require('axios').default;
const CryptoJS = require("crypto-js");
const { availableMethods, receiptPath, vnpayLocalEnabled, vnpayConfigured, isLocalPayment } = require("../../helpers/payment-method.helper");
const { createHmac, timingSafeEqual, randomInt } = require("node:crypto");

const { placeOrder, CheckoutError } = require("../../helpers/checkout.helper");
const { configuration: momoConfig, mockEnabled } = require("../../helpers/momo.helper");
const { unpaidHoldEnded } = require("../../helpers/order-hold.helper");
const { recordGatewayPayment } = require("../../helpers/gateway-payment.helper");
const { rememberOrder, savedOrderPath } = require("../../helpers/guest-order.helper");
const { displayOrderCode, displayOrderNote } = require("../../helpers/order-view.helper");
const { paidBalance, displayDate, paymentLabel } = require("../../helpers/operations.helper");

module.exports.createPost = async (req, res) => {
  try {
    const order = await placeOrder(req.body, req.settingWebsiteInfo);
    let paymentUrl;
    if (order.momoReturnToken) {
      paymentUrl = "/order/payment-momo?token=" + order.momoReturnToken;
    } else if (order.paymentMethod === "vnpay") {
      paymentUrl = order.vnpayReturnToken
        ? "/order/payment-vnpay-confirm?token=" + order.vnpayReturnToken
        : "/order/payment-vnpay?" + new URLSearchParams({ orderCode: order.code, phone: order.phone });
    }
    rememberOrder(req, res, order.id);
    res.json({
      code: "success",
      message: "Đặt tour thành công.",
      orderCode: order.code,
      phone: order.phone,
      paymentUrl,
      receiptUrl: savedOrderPath(order.id),
    });
  } catch (error) {
    if (!(error instanceof CheckoutError)) console.error("Checkout:", error.name);
    res.status(error instanceof CheckoutError ? 400 : 500).json({
      code: "error",
      reason: error instanceof CheckoutError ? error.reason : undefined,
      message: error instanceof CheckoutError ? error.message : "Chưa thể đặt tour. Vui lòng thử lại."
    });
  }
};

function validLookup(code, phone) {
  return typeof code === "string" && /^OD[0-9A-F]{1,24}$/i.test(code) &&
    typeof phone === "string" && /^\+?\d{8,15}$/.test(phone);
}

async function findGatewayOrder(reference, fields) {
  const [code, phone] = String(reference || "").split("-");
  if (!validLookup(code, phone)) return null;
  // Current order codes embed the immutable order ID. Older orders can still use the original phone.
  const id = code.slice(2);
  const filter = { ...fields, deleted: false };
  if (id.length === 24) {
    const order = await Order.findOne({ ...filter, _id: id, code: code.toUpperCase() });
    if (order) return order;
  }
  return Order.findOne({ ...filter, code, phone });
}

module.exports.renderReceipt = async (req, res, orderDetail, fromLookup = false) => {
  orderDetail.paymentMethodName = paymentMethodList.find(item => item.value == orderDetail.paymentMethod)?.label || "—";
  orderDetail.paymentStatusName = paymentLabel(orderDetail);
  orderDetail.statusName = statusList.find(item => item.value === orderDetail.status)?.label || "—";

  orderDetail.createdAtFormat = displayDate(orderDetail.createdAt);

  const items = orderDetail.items || [];
  const departureIds = items.map(item => item.departureId).filter(isObjectIdOrHexString);
  const cityIds = items.map(item => item.locationFrom).filter(isObjectIdOrHexString);
  const [departures, cities] = await Promise.all([
    Departure.find({ _id: { $in: departureIds } }).select("pickupNote").lean(),
    City.find({ _id: { $in: cityIds } }).select("name").lean(),
  ]);
  const pickupNotes = new Map(departures.map(departure => [String(departure._id), departure.pickupNote]));
  const cityNames = new Map(cities.map(city => [String(city._id), city.name]));
  for (const item of items) {
    item.pickupNote = pickupNotes.get(String(item.departureId)) ?? item.pickupNote;
    item.departureDateFormat = displayDate(item.departureDate);
    item.cityName = cityNames.get(String(item.locationFrom)) || "—";
  }

  const expired = Boolean(orderDetail.expiredAt || unpaidHoldEnded(orderDetail));
  const awaitingPayment = !expired && orderDetail.status !== "cancel" && orderDetail.paymentStatus === "unpaid";
  const { BANK_NAME, BANK_ACCOUNT_NAME, BANK_ACCOUNT_NUMBER } = process.env;
  res.set("Cache-Control", "no-store");
  res.render("client/pages/order-success", {
    pageTitle: fromLookup ? "Tra cứu đơn đặt tour" : "Đơn đặt tour",
    refreshUrl: savedOrderPath(orderDetail.id),
    payment: paidBalance(orderDetail),
    orderDetail,
    displayCode: displayOrderCode(orderDetail.code, orderDetail.lookupCode),
    displayNote: displayOrderNote(orderDetail),
    expired,
    holdDeadlineLabel: displayDate(orderDetail.holdExpiresAt),
    bank: !expired && orderDetail.status !== "cancel" && orderDetail.paymentMethod === "bank" && availableMethods().bank
      ? { name: BANK_NAME, accountName: BANK_ACCOUNT_NAME, accountNumber: BANK_ACCOUNT_NUMBER } : null,
    awaitingPayment,
    momoPending: awaitingPayment && orderDetail.paymentMethod === "momo",
    gatewayPending: awaitingPayment && (orderDetail.paymentMethod === "zalopay" ||
      (orderDetail.paymentMethod === "vnpay" && orderDetail.vnpayMode !== "mock")),
    momoAvailable: orderDetail.momoMode === "mock" ? mockEnabled() : Boolean(momoConfig()),
    momoUnavailable: req.query.momo === "unavailable",
    localPayment: isLocalPayment(orderDetail),
    vnpayContinue: awaitingPayment && vnpayLocalEnabled() && orderDetail.vnpayMode === "mock" && orderDetail.vnpayReturnToken
      ? "/order/payment-vnpay-confirm?token=" + orderDetail.vnpayReturnToken : null,
    paymentUnavailable: req.query.payment === "unavailable",
  });
};

module.exports.success = async (req, res) => {
  const { orderCode, phone } = req.query;
  const order = validLookup(orderCode, phone) && await Order.findOne({
    code: orderCode.toUpperCase(), phone, deleted: false,
  });
  if (!order) {
    return res.status(404).set("Cache-Control", "no-store").render("client/pages/order-lookup", {
      pageTitle: "Tra cứu đơn đặt tour",
      message: "Không mở được đơn từ đường dẫn này. Nhập lại mã đơn và số điện thoại để tra cứu.",
    });
  }
  rememberOrder(req, res, order.id);
  return module.exports.renderReceipt(req, res, order);
};

module.exports.paymentZaloPay = async (req, res) => {
  if (!availableMethods().zalopay) return res.redirect("/cart");
  try {
    const { orderCode, phone } = req.query;

    if (!validLookup(orderCode, phone)) {
      res.redirect("/");
      return;
    }

    const orderDetail = await Order.findOne({
      code: orderCode,
      phone: phone,
      deleted: false
    })

    if (!orderDetail || orderDetail.paymentMethod !== "zalopay" || orderDetail.paymentStatus === "paid" || orderDetail.status === "cancel" || unpaidHoldEnded(orderDetail)) {
      res.redirect("/");
      return;
    }

    // APP INFO
    const config = {
      app_id: process.env.ZALOPAY_APPID,
      key1: process.env.ZALOPAY_KEY1,
      key2: process.env.ZALOPAY_KEY2,
      endpoint: `${process.env.ZALOPAY_DOMAIN}/v2/create`
    };

    const embed_data = {
      redirecturl: new URL(receiptPath(orderDetail), process.env.WEBSITE_DOMAIN).href
    };

    const items = [{}];
    const transID = randomInt(100000, 1000000);
    const order = {
      app_id: config.app_id,
      app_trans_id: `${moment().format('YYMMDD')}_${transID}`, // translation missing: vi.docs.shared.sample_code.comments.app_trans_id
      app_user: `${orderCode}-${phone}`,
      app_time: Date.now(), // miliseconds
      item: JSON.stringify(items),
      embed_data: JSON.stringify(embed_data),
      amount: orderDetail.total,
      description: `Thanh toán đơn hàng ${orderCode}`,
      bank_code: "",
      callback_url: `${process.env.WEBSITE_DOMAIN}/order/payment-zalopay-result`
    };

    // appid|app_trans_id|appuser|amount|apptime|embeddata|item
    const data = config.app_id + "|" + order.app_trans_id + "|" + order.app_user + "|" + order.amount + "|" + order.app_time + "|" + order.embed_data + "|" + order.item;
    order.mac = CryptoJS.HmacSHA256(data, config.key1).toString();

    const { data: response } = await axios.post(config.endpoint, null, { params: order, timeout: 8000, maxRedirects: 0 });
    if (Number(response.return_code) === 1 && new URL(response.order_url).protocol === "https:") {
      return res.redirect(response.order_url);
    }
    return res.redirect(receiptPath(orderDetail, { payment: "unavailable" }));
  } catch (error) {
    console.error("Không mở được ZaloPay:", error.code || error.name);
    return res.redirect(validLookup(req.query.orderCode, req.query.phone)
      ? receiptPath({ code: req.query.orderCode, phone: req.query.phone }, { payment: "unavailable" })
      : "/");
  }
}

module.exports.paymentZaloPayResultPost = async (req, res) => {
  const key = process.env.ZALOPAY_KEY2;
  if (!key) return res.status(503).json({ return_code: 0, return_message: "Unavailable" });
  try {
    const { data, mac } = req.body || {};
    if (typeof data !== "string" || !equalSignature(mac, createHmac("sha256", key).update(data).digest("hex"))) {
      return res.json({ return_code: -1, return_message: "Invalid notification" });
    }
    const payment = JSON.parse(data);
    if (!/^\d+$/.test(String(payment.zp_trans_id)) || String(payment.app_id) !== String(process.env.ZALOPAY_APPID)) {
      return res.json({ return_code: -1, return_message: "Invalid order" });
    }
    const order = await findGatewayOrder(payment.app_user, { paymentMethod: "zalopay", total: payment.amount });
    if (!order) return res.json({ return_code: -1, return_message: "Order not found" });
    if (order.gatewayTransId && order.gatewayTransId !== String(payment.zp_trans_id)) {
      return res.json({ return_code: -1, return_message: "Transaction mismatch" });
    }
    await recordGatewayPayment(order, { gatewayTransId: String(payment.zp_trans_id) });
    return res.json({ return_code: 1, return_message: "Success" });
  } catch {
    return res.json({ return_code: 0, return_message: "Please retry" });
  }
};

function equalSignature(provided, expected) {
  return typeof provided === "string" && provided.length === expected.length &&
    /^[a-f0-9]+$/i.test(provided) && timingSafeEqual(Buffer.from(provided, "hex"), Buffer.from(expected, "hex"));
}

module.exports.paymentVNPay = async (req, res) => {
  if (!vnpayConfigured()) return res.redirect("/cart");
  try {
    const { orderCode, phone } = req.query;

    if (!validLookup(orderCode, phone)) {
      res.redirect("/");
      return;
    }

    const orderDetail = await Order.findOne({
      code: orderCode,
      phone: phone,
      deleted: false
    })

    if (!orderDetail || orderDetail.paymentMethod !== "vnpay" || orderDetail.vnpayMode === "mock") {
      return res.redirect("/");
    }
    if (orderDetail.paymentStatus !== "unpaid" || orderDetail.status === "cancel" || unpaidHoldEnded(orderDetail)) {
      return res.redirect(receiptPath(orderDetail));
    }

    let date = new Date();
    let createDate = moment(date).utcOffset(7).format('YYYYMMDDHHmmss');

    const ipAddr = req.ip || req.socket.remoteAddress;

    let tmnCode = process.env.VNPAY_TMNCODE;
    let secretKey = process.env.VNPAY_SECRET;
    let vnpUrl = process.env.VNPAY_URL;
    let returnUrl = `${process.env.WEBSITE_DOMAIN}/order/payment-vnpay-result`;
    let orderId = `${orderCode}-${phone}-${Date.now()}`;
    let amount = orderDetail.total;
    let bankCode = "";

    let locale = "vn";
    let currCode = 'VND';
    let vnp_Params = {};
    vnp_Params['vnp_Version'] = '2.1.0';
    vnp_Params['vnp_Command'] = 'pay';
    vnp_Params['vnp_TmnCode'] = tmnCode;
    vnp_Params['vnp_Locale'] = locale;
    vnp_Params['vnp_CurrCode'] = currCode;
    vnp_Params['vnp_TxnRef'] = orderId;
    vnp_Params['vnp_OrderInfo'] = 'Thanh toan cho ma GD:' + orderId;
    vnp_Params['vnp_OrderType'] = 'other';
    vnp_Params['vnp_Amount'] = amount * 100;
    vnp_Params['vnp_ReturnUrl'] = returnUrl;
    vnp_Params['vnp_IpAddr'] = ipAddr;
    vnp_Params['vnp_CreateDate'] = createDate;
    if (bankCode !== null && bankCode !== '') {
      vnp_Params['vnp_BankCode'] = bankCode;
    }

    const query = encodeGatewayParams(vnp_Params);
    const signature = createHmac("sha512", secretKey).update(query).digest("hex");
    const paymentUrl = new URL(vnpUrl);
    paymentUrl.search = query + "&vnp_SecureHash=" + signature;
    res.redirect(paymentUrl.href);
  } catch (error) {
    console.error("Không mở được VNPay:", error.code || error.name);
    res.redirect("/");
  }
}

function verifyVNPay(query) {
  const secret = process.env.VNPAY_SECRET;
  if (!vnpayConfigured() || !secret) return null;
  const { vnp_SecureHash, vnp_SecureHashType, ...params } = query;
  if (Object.values(params).some(value => typeof value !== "string")) return null;
  const signed = createHmac("sha512", secret).update(encodeGatewayParams(params)).digest("hex");
  return equalSignature(vnp_SecureHash, signed) && params.vnp_TmnCode === process.env.VNPAY_TMNCODE ? params : null;
}

function findVNPayOrder(params) {
  return findGatewayOrder(params.vnp_TxnRef, { paymentMethod: "vnpay", vnpayMode: { $ne: "mock" } });
}

function vnPaySuccessful(params) {
  return params.vnp_ResponseCode === "00" && params.vnp_TransactionStatus === "00";
}

module.exports.paymentVNPayResult = async (req, res) => {
  const params = verifyVNPay(req.query);
  if (!params) return res.redirect("/");
  const order = await findVNPayOrder(params);
  if (!order) return res.redirect("/");
  const paymentAccepted = vnPaySuccessful(params) && Number(params.vnp_Amount) === order.total * 100;
  return res.redirect(receiptPath(order, paymentAccepted ? {} : { payment: "unavailable" }));
};

module.exports.paymentVNPayIpn = async (req, res) => {
  const reply = (RspCode, Message) => res.json({ RspCode, Message });
  try {
    const params = verifyVNPay(req.query);
    if (!params) return reply("97", "Invalid signature");
    const order = await findVNPayOrder(params);
    if (!order) return reply("01", "Order not found");
    if (Number(params.vnp_Amount) !== order.total * 100) return reply("04", "Invalid amount");
    if (order.paymentStatus === "paid") return reply("02", "Order already confirmed");
    if (vnPaySuccessful(params)) {
      if (!/^\d+$/.test(params.vnp_TransactionNo || "")) return reply("99", "Invalid transaction");
      await recordGatewayPayment(order, { gatewayTransId: params.vnp_TransactionNo });
    }
    return reply("00", "Confirm success");
  } catch {
    return reply("99", "Unknown error");
  }
};

function encodeGatewayParams(params) {
  const formValue = value => encodeURIComponent(value).replace(/%20/g, "+");
  return Object.keys(params).sort().map(key => formValue(key) + "=" + formValue(params[key])).join("&");
}
