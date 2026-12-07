const { mockEnabled, configuration: momoConfiguration } = require("./momo.helper");

const onlineMethods = new Set(["momo", "vnpay", "zalopay"]);

function availableMethods() {
  const {
    WEBSITE_DOMAIN, ZALOPAY_APPID, ZALOPAY_KEY1, ZALOPAY_KEY2, ZALOPAY_DOMAIN,
    VNPAY_TMNCODE, VNPAY_SECRET, VNPAY_URL, BANK_NAME, BANK_ACCOUNT_NAME, BANK_ACCOUNT_NUMBER,
  } = process.env;
  const https = value => {
    try { return new URL(value).protocol === "https:"; }
    catch { return false; }
  };
  return {
    money: true,
    momo: mockEnabled() || Boolean(momoConfiguration()),
    zalopay: Boolean(https(WEBSITE_DOMAIN) && ZALOPAY_APPID && ZALOPAY_KEY1 && ZALOPAY_KEY2 && https(ZALOPAY_DOMAIN)),
    vnpay: Boolean(https(WEBSITE_DOMAIN) && VNPAY_TMNCODE && VNPAY_SECRET && https(VNPAY_URL)),
    bank: Boolean(BANK_NAME && BANK_ACCOUNT_NAME && BANK_ACCOUNT_NUMBER),
  };
}

function receiptPath({ code, phone }, extra = {}) {
  return "/order/success?" + new URLSearchParams({ orderCode: code, phone, ...extra });
}

module.exports = { onlineMethods, availableMethods, receiptPath };
