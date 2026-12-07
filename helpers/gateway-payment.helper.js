const Order = require("../models/order.model");
const { activeHoldFilter } = require("./order-hold.helper");

async function recordGatewayPayment(order, fields = {}) {
  const now = new Date();
  const match = { _id: order.id, deleted: false, paymentStatus: "unpaid" };
  const changes = { ...fields, paymentStatus: "paid", paidAt: now };
  const active = await Order.updateOne({
    ...match, status: { $ne: "cancel" },
    $or: [{ status: { $ne: "initial" } }, ...activeHoldFilter(now).$or],
  }, { $set: changes });
  if (active.matchedCount) return true;

  const late = { ...changes, latePayment: true };
  const operations = { action: "Thanh toán sau khi hết giữ chỗ",
    detail: "Cần đối soát và hoàn tiền. Đơn vẫn ở trạng thái đã hủy.", at: now };
  const expired = await Order.updateOne({ ...match, status: "initial", holdExpiresAt: { $lte: now } }, {
    $set: { ...late, status: "cancel", expiredAt: now },
    $push: { operations },
  });
  if (expired.matchedCount) return true;
  const cancelled = await Order.updateOne({ ...match, status: "cancel" }, {
    $set: late, $push: { operations },
  });
  return Boolean(cancelled.matchedCount);
}

module.exports = { recordGatewayPayment };
