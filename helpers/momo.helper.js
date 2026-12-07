const { createHmac, timingSafeEqual } = require("node:crypto");
const axios = require("axios");

const createFields = ["accessKey", "amount", "extraData", "ipnUrl", "orderId", "orderInfo",
  "partnerCode", "redirectUrl", "requestId", "requestType"];
const notificationFields = ["accessKey", "amount", "extraData", "message", "orderId", "orderInfo",
  "orderType", "partnerCode", "payType", "requestId", "responseTime", "resultCode", "transId"];

function mockEnabled() {
  return process.env.MOMO_ENV === "mock" && process.env.NODE_ENV !== "production" &&
    ["localhost", "127.0.0.1", "::1"].includes(process.env.HOST || "127.0.0.1");
}

function configuration() {
  const { MOMO_PARTNER_CODE, MOMO_ACCESS_KEY, MOMO_SECRET_KEY, MOMO_ENV, WEBSITE_DOMAIN, MOMO_IPN_URL } = process.env;
  if (MOMO_ENV === "mock") return null;
  if (!MOMO_PARTNER_CODE || !MOMO_ACCESS_KEY || !MOMO_SECRET_KEY || !WEBSITE_DOMAIN) return null;

  try {
    const redirectUrl = new URL("/order/payment-momo-return", WEBSITE_DOMAIN);
    const ipnUrl = new URL(MOMO_IPN_URL || "/order/payment-momo-ipn", WEBSITE_DOMAIN);
    if (ipnUrl.protocol !== "https:" || !["http:", "https:"].includes(redirectUrl.protocol)) return null;
    const host = MOMO_ENV === "production" ? "payment.momo.vn" : "test-payment.momo.vn";
    return {
      partnerCode: MOMO_PARTNER_CODE, accessKey: MOMO_ACCESS_KEY, secretKey: MOMO_SECRET_KEY,
      host, redirectUrl, ipnUrl
    };
  } catch {
    return null;
  }
}

function sign(fields, payload, config) {
  const values = { ...payload, accessKey: config.accessKey };
  const raw = fields.map(field => field + "=" + values[field]).join("&");
  return createHmac("sha256", config.secretKey).update(raw).digest("hex");
}

function transactionId(order) {
  return "momo-" + order.id;
}

async function create(order, config) {
  const orderId = transactionId(order);
  const redirectUrl = new URL(config.redirectUrl);
  redirectUrl.searchParams.set("token", order.momoReturnToken);
  const payload = {
    partnerCode: config.partnerCode,
    requestId: orderId,
    amount: order.total,
    orderId,
    orderInfo: "Thanh toán đơn " + order.code,
    redirectUrl: redirectUrl.href,
    ipnUrl: config.ipnUrl.href,
    requestType: "captureWallet",
    extraData: "",
    autoCapture: true,
    lang: "vi",
  };
  payload.signature = sign(createFields, payload, config);
  const { data } = await axios.post("https://" + config.host + "/v2/gateway/api/create", payload, {
    timeout: 10000,
    maxRedirects: 0,
  });
  if (data.resultCode !== 0 || data.orderId !== orderId || data.requestId !== orderId || data.amount !== order.total) {
    throw new Error("MoMo did not create the requested transaction");
  }
  const payUrl = new URL(data.payUrl);
  if (payUrl.protocol !== "https:" || payUrl.hostname !== config.host || payUrl.username || payUrl.password) {
    throw new Error("Invalid MoMo payment URL");
  }
  return payUrl.href;
}

function verify(notification, config) {
  const { signature, partnerCode, orderType, amount, resultCode, transId } = notification;
  if (partnerCode !== config.partnerCode || orderType !== "momo_wallet" ||
      typeof signature !== "string" || !/^[a-f0-9]{64}$/i.test(signature) ||
      !Number.isSafeInteger(amount) || !Number.isSafeInteger(resultCode) || !Number.isSafeInteger(transId) ||
      notificationFields.filter(field => field !== "accessKey").some(field =>
        !["string", "number"].includes(typeof notification[field]))) {
    return false;
  }
  const expected = sign(notificationFields, notification, config);
  return timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(signature, "hex"));
}

function validAmount(amount) {
  return Number.isSafeInteger(amount) && amount >= 1000 && amount <= 50000000;
}

module.exports = { mockEnabled, configuration, create, verify, transactionId, validAmount };
