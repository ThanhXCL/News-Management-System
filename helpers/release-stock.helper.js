const Tour = require("../models/tour.model");
const Order = require("../models/order.model");
const Departure = require("../models/departure.model");

async function releaseStock(order) {
  if (!order.inventoryReserved || order.inventoryReleasedAt) return;
  for (const item of order.items) {
    const increase = {};
    for (const group of ["Adult", "Children", "Baby"]) {
      const quantity = item["quantity" + group];
      if (Number.isSafeInteger(quantity) && quantity > 0) increase["stock" + group] = quantity;
    }
    if (!Object.keys(increase).length) continue;

    // The marker and the stock update are atomic on both standalone MongoDB and replica sets.
    const inventory = item.departureId ? Departure : Tour;
    await inventory.updateOne(
      { _id: item.departureId || item.tourId, restoredOrderIds: { $ne: order.id } },
      { $inc: increase, $addToSet: { restoredOrderIds: order.id } }
    );
  }
  await Order.updateOne({ _id: order.id, status: "cancel", inventoryReleasedAt: null }, {
    $set: { inventoryReleasedAt: new Date() },
  });
}

module.exports = releaseStock;
