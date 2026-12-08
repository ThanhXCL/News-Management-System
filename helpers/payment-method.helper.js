const { mockEnabled, configuration: momoConfiguration } = require("./momo.helper");

const { localPaymentEnabled } = require("./local-payment.helper");

const onlineMethods = new Set(["momo", "vnpay", "zalopay"]);

function https(value) {
  try { return new URL(value).protocol === "https:"; }
  catch { return false; }
}

function vnpayLocalEnabled() {
  return localPaymentEnabled(process.env.VNPAY_ENV);
}

function vnpayConfigured() {
  const { WEBSITE_DOMAIN, VNPAY_ENV, VNPAY_TMNCODE, VNPAY_SECRET, VNPAY_URL } = process.env;
  return Boolean(VNPAY_ENV !== "mock" && https(WEBSITE_DOMAIN) &&
    VNPAY_TMNCODE && VNPAY_SECRET && https(VNPAY_URL));
}

function isLocalPayment(order) {
  return order.momoMode === "mock" || order.vnpayMode === "mock";
}

function availableMethods() {
  const {
    WEBSITE_DOMAIN, ZALOPAY_APPID, ZALOPAY_KEY1, ZALOPAY_KEY2, ZALOPAY_DOMAIN,
    BANK_NAME, BANK_ACCOUNT_NAME, BANK_ACCOUNT_NUMBER,
  } = process.env;
  return {
    money: true,
    momo: mockEnabled() || Boolean(momoConfiguration()),
    zalopay: Boolean(https(WEBSITE_DOMAIN) && ZALOPAY_APPID && ZALOPAY_KEY1 && ZALOPAY_KEY2 && https(ZALOPAY_DOMAIN)),
    vnpay: vnpayLocalEnabled() || vnpayConfigured(),
    bank: Boolean(BANK_NAME && BANK_ACCOUNT_NAME && BANK_ACCOUNT_NUMBER),
  };
}

function receiptPath({ code, phone }, extra = {}) {
  return "/order/success?" + new URLSearchParams({ orderCode: code, phone, ...extra });
}

module.exports = { onlineMethods, availableMethods, receiptPath, vnpayLocalEnabled, vnpayConfigured, isLocalPayment };
