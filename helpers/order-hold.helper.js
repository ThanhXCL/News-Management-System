const Order = require("../models/order.model");
const Tour = require("../models/tour.model");
const Departure = require("../models/departure.model");
const releaseStock = require("./release-stock.helper");
const { reconcileGuestAdjustments } = require("./roster-adjustment.helper");
const { passengers } = require("./operations.helper");

function holdDeadline(method, items, now = new Date()) {
  const cash = method === "money";
  const configured = Number(cash ? process.env.CASH_BOOKING_HOLD_MINUTES : process.env.BOOKING_HOLD_MINUTES);
  const minutes = Number.isInteger(configured) && configured > 0 ? configured : cash ? 1440 : 30;
  const departureTimes = items.map(item => +item.departureDate).filter(time => Number.isFinite(time) && time > 0);
  return new Date(Math.min(+now + minutes * 60000, ...departureTimes));
}

function unpaidHoldEnded(order, now = new Date()) {
  return Boolean(order.status === "initial" && order.paymentStatus === "unpaid" &&
    order.holdExpiresAt && order.holdExpiresAt <= now);
}

function activeHoldFilter(now = new Date()) {
  return { $or: [{ holdExpiresAt: null }, { holdExpiresAt: { $gt: now } }] };
}

function inventoryEntries(order) {
  return order.items.map(item => ({
    model: item.departureId ? Departure : Tour,
    id: item.departureId || item.tourId,
    quantities: Object.fromEntries(passengers.filter(group => item["quantity" + group] > 0)
      .map(group => ["stock" + group, item["quantity" + group]])),
  }));
}

async function clearReservationMarkers(order, restore) {
  for (const { model, id, quantities } of inventoryEntries(order)) {
    const changes = { $pull: { pendingReservationIds: order.id } };
    if (restore) changes.$inc = quantities;
    await model.updateOne({ _id: id, pendingReservationIds: order.id }, changes);
  }
}

async function rollbackReservation(order) {
  await clearReservationMarkers(order, true);
  await Order.updateOne({ _id: order.id, reservationState: "pending" }, {
    $set: { reservationState: "abandoned", reservationPurgeAt: new Date(Date.now() + 86_400_000) },
    $unset: { checkoutId: 1, checkoutHash: 1, reservationDeadline: 1 },
  });
}

async function reconcileOrderHolds(now = new Date()) {
  await reconcileGuestAdjustments();
  const pending = await Order.find({ reservationState: "pending", reservationDeadline: { $lte: now } })
    .sort({ reservationDeadline: 1 }).limit(100);
  for (const order of pending) await rollbackReservation(order);

  const finalized = await Order.find({ reservationState: "finalized" }).limit(100);
  for (const order of finalized) {
    await clearReservationMarkers(order, false);
    await Order.updateOne({ _id: order.id, reservationState: "finalized" }, {
      $unset: { reservationState: 1, reservationDeadline: 1 },
    }, { timestamps: false });
  }

  const legacy = { deleted: false, status: "initial", paymentStatus: "unpaid",
    inventoryReserved: true, isDemo: { $ne: true }, holdExpiresAt: null };
  const olderOrders = await Order.find(legacy).sort({ createdAt: 1 }).limit(100);
  for (const order of olderOrders) {
    await Order.updateOne({ ...legacy, _id: order.id }, {
      $set: { holdExpiresAt: holdDeadline(order.paymentMethod, order.items, now) },
    });
  }

  const due = { deleted: false, pendingGuestChange: null, status: "initial", paymentStatus: "unpaid",
    holdExpiresAt: { $type: "date", $lte: now } };
  const expiring = await Order.find(due).sort({ holdExpiresAt: 1 }).limit(100).select("_id");
  if (expiring.length) {
    await Order.updateMany({ ...due, _id: { $in: expiring.map(order => order.id) } }, {
      $set: { status: "cancel", expiredAt: now },
      $push: { operations: { action: "Hết hạn giữ chỗ", detail: "Tự động hủy đơn chưa xác nhận và chưa thu tiền", at: now } },
    });
  }

  const cancelled = await Order.find({ deleted: false, status: "cancel", inventoryReserved: true, inventoryReleasedAt: null })
    .sort({ updatedAt: 1 }).limit(100);
  for (const order of cancelled) await releaseStock(order);
}

module.exports = { holdDeadline, unpaidHoldEnded, activeHoldFilter, clearReservationMarkers, rollbackReservation, reconcileOrderHolds };
