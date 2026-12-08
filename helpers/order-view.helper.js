const moment = require("moment");
const { isObjectIdOrHexString } = require("mongoose");
const Tour = require("../models/tour.model");
const { paymentMethodList, statusList } = require("../config/variable.config");
const { paymentLabel } = require("./operations.helper");

function displayOrderCode(code, lookupCode) {
  return lookupCode || code?.replace(/^DEMO-(\d{4})$/i, "VT-$1");
}

function orderCodeSearch(code) {
  return code.replace(/^VT-(?=\d|$)/i, "DEMO-");
}

function displayOrderNote(order) {
  if (order.isDemo && /^(?:Đơn mẫu dùng để kiểm thử quản trị|Đơn mô phỏng)\.?\s*$/i.test(order.note || "")) {
    return "";
  }
  return order.note;
}

function formatOrder(order) {
  const date = moment(order.createdAt).utcOffset(7);
  return {
    ...order.toObject(),
    id: order.id,
    displayCode: displayOrderCode(order.code, order.lookupCode),
    note: displayOrderNote(order),
    paymentMethodName: paymentMethodList.find(item => item.value === order.paymentMethod)?.label || "—",
    paymentStatusName: paymentLabel(order),
    statusInfo: statusList.find(item => item.value === order.status) || { label: "—", color: "orange" },
    createdAtTime: date.isValid() ? date.format("HH:mm") : "—",
    createdAtDate: date.isValid() ? date.format("DD/MM/YYYY") : "—",
  };
}

async function setOrderTourImages(orders) {
  const items = orders.flatMap(order => order.items || []).filter(Boolean);
  const ids = [...new Set(items.map(item => item.tourId).filter(isObjectIdOrHexString).map(String))];
  const tours = ids.length ? await Tour.find({ _id: { $in: ids } }).select("avatar images").lean() : [];
  const images = new Map(tours.map(tour => [String(tour._id), tour.avatar || tour.images?.find(Boolean)]));
  for (const item of items) {
    const savedImage = item.avatar === "/assets/images/logo-viettravel.png" ? "" : item.avatar;
    item.tourImage = images.get(String(item.tourId)) || savedImage || "";
  }
}

async function formatOrders(documents) {
  const orders = documents.map(formatOrder);
  await setOrderTourImages(orders);
  return orders;
}

module.exports = { formatOrder, formatOrders, setOrderTourImages, displayOrderCode, orderCodeSearch, displayOrderNote };
