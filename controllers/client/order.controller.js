const Order = require("../../models/order.model");
const City = require("../../models/city.model");
const { paymentMethodList, paymentStatusList, statusList } = require("../../config/variable.config");
const moment = require("moment");
const axios = require('axios').default;
const CryptoJS = require("crypto-js");
const { availableMethods, receiptPath } = require("../../helpers/payment-method.helper");
const { createHmac, timingSafeEqual, randomInt } = require("node:crypto");

const { placeOrder, CheckoutError } = require("../../helpers/checkout.helper");
const { configuration: momoConfig } = require("../../helpers/momo.helper");

module.exports.createPost = async (req, res) => {
  try {
    const order = await placeOrder(req.body);
    res.json({
      code: "success",
      message: "Đặt tour thành công.",
      orderCode: order.code,
      phone: order.phone,
      paymentUrl: order.paymentMethod === "momo" ? "/order/payment-momo?token=" + order.momoReturnToken : undefined,
    });
  } catch (error) {
    if (!(error instanceof CheckoutError)) console.error("Checkout:", error.name);
    res.status(error instanceof CheckoutError ? 400 : 500).json({
      code: "error",
      message: error instanceof CheckoutError ? error.message : "Chưa thể đặt tour. Vui lòng thử lại."
    });
  }
};

function validLookup(code, phone) {
  return typeof code === "string" && /^OD[0-9A-F]{1,24}$/i.test(code) &&
    typeof phone === "string" && /^[+0-9]{8,15}$/.test(phone);
}

module.exports.success = async (req, res) => {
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

    if (!orderDetail) {
      res.redirect("/");
      return;
    }

    orderDetail.paymentMethodName = paymentMethodList.find(item => item.value == orderDetail.paymentMethod)?.label || "—";
    orderDetail.paymentStatusName = paymentStatusList.find(item => item.value == orderDetail.paymentStatus)?.label || "—";
    orderDetail.statusName = statusList.find(item => item.value == orderDetail.status)?.label || "—";

    orderDetail.createdAtFormat = moment(orderDetail.createdAt).format("HH:mm - DD/MM/YYYY");

    for (const item of orderDetail.items) {
      item.departureDateFormat = item.departureDate ? moment(item.departureDate).format("DD/MM/YYYY") : "—";
      const city = await City.findOne({
        _id: item.locationFrom
      })
      item.cityName = city?.name || "—";
    }

    res.set("Cache-Control", "no-store");
    res.render("client/pages/order-success", {
      pageTitle: "Đặt hàng thành công",
      orderDetail: orderDetail,
      momoPending: orderDetail.paymentMethod === "momo" && orderDetail.paymentStatus !== "paid" && orderDetail.status !== "cancel",
      momoAvailable: Boolean(momoConfig()),
      momoUnavailable: req.query.momo === "unavailable",
      paymentUnavailable: req.query.payment === "unavailable",
    });
  } catch (error) {
    res.redirect("/");
  }
}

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

    if (!orderDetail || orderDetail.paymentMethod !== "zalopay" || orderDetail.paymentStatus === "paid" || orderDetail.status === "cancel") {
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
    const [code, phone] = String(payment.app_user || "").split("-");
    if (!validLookup(code, phone) || String(payment.app_id) !== String(process.env.ZALOPAY_APPID)) {
      return res.json({ return_code: -1, return_message: "Invalid order" });
    }
    const matching = { code, phone, paymentMethod: "zalopay", total: payment.amount, deleted: false };
    const order = await Order.findOne(matching);
    if (!order) return res.json({ return_code: -1, return_message: "Order not found" });
    await Order.updateOne({ ...matching, paymentStatus: "unpaid" }, { $set: { paymentStatus: "paid", paidAt: new Date() } });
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
  if (!availableMethods().vnpay) return res.redirect("/cart");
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

    if (!orderDetail || orderDetail.paymentMethod !== "vnpay" || orderDetail.paymentStatus === "paid" || orderDetail.status === "cancel") {
      res.redirect("/");
      return;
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

module.exports.paymentVNPayResult = async (req, res) => {
  const secret = process.env.VNPAY_SECRET;
  if (!secret) return res.redirect("/");
  try {
    const { vnp_SecureHash, vnp_SecureHashType, ...params } = req.query;
    if (Object.values(params).some(value => typeof value !== "string")) return res.redirect("/");
    const query = encodeGatewayParams(params);
    const signed = createHmac("sha512", secret).update(query).digest("hex");
    if (!equalSignature(vnp_SecureHash, signed) || params.vnp_TmnCode !== process.env.VNPAY_TMNCODE) return res.redirect("/");
    const [code, phone] = String(params.vnp_TxnRef || "").split("-");
    if (!validLookup(code, phone)) return res.redirect("/");
    const order = await Order.findOne({
      code, phone, paymentMethod: "vnpay", total: Number(params.vnp_Amount) / 100, deleted: false,
    });
    if (!order) return res.redirect("/");
    const paid = params.vnp_ResponseCode === "00" && params.vnp_TransactionStatus === "00";
    if (paid) {
      await Order.updateOne({ _id: order.id, paymentStatus: "unpaid" }, { $set: { paymentStatus: "paid", paidAt: new Date() } });
    }
    return res.redirect(receiptPath(order, paid ? {} : { payment: "unavailable" }));
  } catch {
    return res.redirect("/");
  }
};

function encodeGatewayParams(params) {
  const formValue = value => encodeURIComponent(value).replace(/%20/g, "+");
  return Object.keys(params).sort().map(key => formValue(key) + "=" + formValue(params[key])).join("&");
}
