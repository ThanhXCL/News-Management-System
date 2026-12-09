const { randomUUID } = require("node:crypto");
const { Types } = require("mongoose");
const Departure = require("../models/departure.model");
const Order = require("../models/order.model");
const { onlineMethods } = require("./payment-method.helper");
const { bookedValue, operation, paidBalance, passengers } = require("./operations.helper");

const quantityFields = passengers.map(group => "quantity" + group);

function canAdjustGuests(order, departure, now = new Date()) {
  return Boolean(order.inventoryReserved && !order.inventoryReleasedAt && !onlineMethods.has(order.paymentMethod) &&
    ["initial", "confirmed"].includes(order.status) &&
    !(order.status === "initial" && order.paymentStatus === "unpaid" && order.holdExpiresAt && order.holdExpiresAt <= now) && departure.status !== "completed" && departure.departureDate > now);
}

async function finishGuestAdjustment(orderId, change) {
  const marker = "guestAdjustments." + change.id;
  const departureId = new Types.ObjectId(change.departureId);
  const canApply = { $and: [
    { $ne: ["$status", "completed"] },
    { $gt: ["$departureDate", new Date()] },
    ...Object.entries(change.stock).filter(([, delta]) => delta < 0)
      .map(([field, delta]) => ({ $gte: ["$" + field, -delta] })),
  ] };
  // Record the stock decision in the same write as the inventory changes.
  const update = { [marker]: canApply };
  for (const [field, delta] of Object.entries(change.stock)) {
    update[field] = { $cond: [canApply, { $add: ["$" + field, delta] }, "$" + field] };
  }
  const changed = await Departure.collection.findOneAndUpdate({ _id: departureId, [marker]: { $exists: false } },
    [{ $set: { ...update, updatedAt: "$$NOW" } }], { returnDocument: "after", projection: { [marker]: 1 } });
  const departure = changed || await Departure.collection.findOne({ _id: departureId }, { projection: { [marker]: 1 } });
  const accepted = departure?.guestAdjustments?.[change.id] === true;
  const writes = { $unset: { pendingGuestChange: 1 } };
  if (accepted) {
    writes.$set = change.values;
    writes.$push = { operations: change.log };
  }
  await Order.updateOne({ _id: orderId, "pendingGuestChange.id": change.id }, writes);
  return accepted ? "saved" : "stock";
}

async function changeRoster(order, departure, line, quantities, fullName, names, account, now) {
  const match = { _id: order.id, deleted: false, updatedAt: order.updatedAt, pendingGuestChange: null };
  const items = order.items.map(item => item === line ? { ...item, ...quantities, guestNames: names } : item);
  const editableFields = { items, fullName };
  const changedQuantity = quantityFields.some(field => (line[field] || 0) !== quantities[field]);
  if (!changedQuantity) {
    const saved = await Order.updateOne(match, {
      $set: editableFields,
      $push: { operations: operation(account, "Cập nhật khách khởi hành", names.length + " tên hành khách") },
    });
    return saved.matchedCount ? "saved" : "stale";
  }
  if (!canAdjustGuests(order, departure, now)) return "locked";

  const subTotal = items.reduce((sum, item) => sum + bookedValue(item), 0);
  const discount = Math.min(Math.max(order.discount || 0, 0), subTotal);
  const total = subTotal - discount;
  if (!Number.isSafeInteger(total) || total < 0) return "invalid";
  const { paid } = paidBalance(order);
  if (total < paid) return "refund";
  const paymentStatus = paid >= total ? "paid" : paid > 0 ? "partial" : "unpaid";
  const values = { ...editableFields, subTotal, discount, total, paidAmount: paid, paymentStatus };
  if (paid && !order.paymentOpening?.at && !order.paymentEntries?.length) {
    values.paymentOpening = { amount: paid, at: order.paidAt || order.createdAt };
  }
  const change = {
    id: randomUUID(),
    departureId: departure.id,
    stock: Object.fromEntries(passengers.map(group => ["stock" + group,
      (line["quantity" + group] || 0) - quantities["quantity" + group]])),
    values,
    log: operation(account, "Điều chỉnh số khách", (order.total || 0).toLocaleString("vi-VN") + " đ → " + total.toLocaleString("vi-VN") + " đ"),
  };
  const locked = await Order.updateOne(match, { $set: { pendingGuestChange: change } });
  if (!locked.matchedCount) return "stale";
  return finishGuestAdjustment(order.id, change);
}

async function reconcileGuestAdjustments() {
  const pending = await Order.find({ "pendingGuestChange.id": { $exists: true } }).select("pendingGuestChange").limit(100);
  for (const order of pending) await finishGuestAdjustment(order.id, order.pendingGuestChange);
}

module.exports = { canAdjustGuests, changeRoster, reconcileGuestAdjustments };
