const moment = require("moment");
const { paymentStatusList } = require("../config/variable.config");

const passengers = ["Adult", "Children", "Baby"];
const states = { open: "Mở bán", closed: "Đóng bán", completed: "Hoàn thành" };

function vietnamDate(value) {
  if (typeof value !== "string") return null;
  const date = moment.parseZone(value + "+07:00", "YYYY-MM-DDTHH:mmZ", true);
  return date.isValid() && date.format("YYYY-MM-DDTHH:mm") === value ? date.toDate() : null;
}

function displayDate(value) {
  return value ? moment(value).utcOffset(7).format("DD/MM/YYYY HH:mm") : "—";
}

function operation(account, action, detail) {
  return { actor: account?.id, action, detail, at: new Date() };
}

function bookedSeats(departure) {
  return passengers.reduce((sum, group) => sum + departure["capacity" + group] - departure["stock" + group], 0);
}

function bookedValue(item) {
  return passengers.reduce((sum, group) => sum + (item["quantity" + group] || 0) * (item["priceNew" + group] || 0), 0);
}

function paidBalance(order) {
  const paid = Number.isSafeInteger(order.paidAmount) ? order.paidAmount :
    order.paymentStatus === "paid" ? (order.total || 0) : 0;
  return { paid, balance: order.status === "cancel" ? 0 : Math.max(0, (order.total || 0) - paid) };
}

function allocatedValue(order, amount, index) {
  const gross = order.items.map(bookedValue);
  const total = gross.reduce((sum, value) => sum + value, 0);
  if (!total || !amount) return 0;
  const prior = gross.slice(0, index).reduce((sum, value) => sum + value, 0);
  return Number(BigInt(amount) * BigInt(prior + gross[index]) / BigInt(total) -
    BigInt(amount) * BigInt(prior) / BigInt(total));
}

function paymentLabel(order) {
  const { paid } = paidBalance(order);
  if (order.paymentEntries?.some(entry => entry.kind === "refund")) {
    if (paid === 0) return "Đã hoàn tiền";
    if (paid < order.total) return "Đã hoàn một phần";
  }
  const status = order.paymentStatus === "paid" && paid < order.total
    ? paid > 0 ? "partial" : "unpaid"
    : order.paymentStatus;
  return paymentStatusList.find(item => item.value === status)?.label || "—";
}

module.exports = { passengers, states, vietnamDate, displayDate, operation, bookedSeats, bookedValue, paidBalance, allocatedValue, paymentLabel };
