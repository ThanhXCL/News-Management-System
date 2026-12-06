const mongoose = require("mongoose");
const { createHash, randomBytes } = require("node:crypto");
const Order = require("../models/order.model");
const Tour = require("../models/tour.model");
const momo = require("./momo.helper");
const { availableMethods, onlineMethods } = require("./payment-method.helper");

const groups = ["Adult", "Children", "Baby"];

class CheckoutError extends Error {}

async function placeOrder(input) {
  const { checkoutId, items, paymentMethod, fullName, phone, note } = input;
  const checkoutHash = checkoutId ? createHash("sha256").update(JSON.stringify(input)).digest("hex") : undefined;
  async function previousOrder() {
    if (!checkoutId) return null;
    const order = await Order.findOne({ checkoutId });
    if (order && order.checkoutHash !== checkoutHash) throw new CheckoutError("Yêu cầu đặt tour đã được dùng.");
    return order;
  }
  const previous = await previousOrder();
  if (previous) return previous;
  if (!availableMethods()[paymentMethod]) throw new CheckoutError("Phương thức thanh toán chưa khả dụng.");

  const order = new Order({
    fullName, phone, note, paymentMethod, checkoutId, checkoutHash,
    discount: 0, paymentStatus: "unpaid", status: "initial", inventoryReserved: true,
    momoReturnToken: paymentMethod === "momo" ? randomBytes(24).toString("hex") : undefined,
  });
  order.code = "OD" + order.id.toUpperCase();
  const reservations = [];

  async function reserveAndSave(session) {
    const snapshots = [];
    let total = 0;
    for (const item of items) {
      const filter = { _id: item.tourId, deleted: false, status: "active" };
      const stock = {};
      if (item.locationFrom) filter.locations = item.locationFrom;
      for (const group of groups) {
        const quantity = item["quantity" + group];
        if (quantity) {
          filter["stock" + group] = { $gte: quantity };
          stock["stock" + group] = -quantity;
        }
      }
      const tour = await Tour.findOneAndUpdate(filter, { $inc: stock }, { session, returnDocument: "before" });
      if (!tour) throw new CheckoutError("Tour đã hết chỗ hoặc điểm khởi hành không hợp lệ.");
      if (!session) reservations.push({ tourId: item.tourId, stock });

      const snapshot = {
        ...item, name: tour.name, avatar: tour.avatar, slug: tour.slug,
        departureDate: tour.departureDate, locationFrom: item.locationFrom || tour.locations[0] || "",
      };
      for (const group of groups) {
        const price = tour["priceNew" + group] ?? tour["price" + group] ?? 0;
        if (!Number.isSafeInteger(price) || price < 0) throw new CheckoutError("Giá tour không hợp lệ.");
        snapshot["priceNew" + group] = price;
        total += item["quantity" + group] * price;
      }
      snapshots.push(snapshot);
    }
    if (!Number.isSafeInteger(total) || (paymentMethod === "momo" && !momo.validAmount(total))) {
      throw new CheckoutError("Số tiền thanh toán MoMo phải từ 1.000đ đến 50.000.000đ.");
    }
    if (onlineMethods.has(paymentMethod) && total === 0) {
      throw new CheckoutError("Đơn hàng miễn phí không cần thanh toán qua cổng trực tuyến.");
    }
    order.items = snapshots;
    order.subTotal = total;
    order.total = total;
    await order.save({ session });
    return order;
  }

  try {
    if (mongoose.connection.client.topology.description.type.startsWith("ReplicaSet") ||
        mongoose.connection.client.topology.description.type === "Sharded") {
      return await mongoose.connection.transaction(reserveAndSave);
    }
    return await reserveAndSave(null);
  } catch (error) {
    if (reservations.length) {
      // If the save committed before a connection error, the reservation still belongs to the saved order.
      const saved = await Order.findById(order.id);
      if (saved) return saved;
      await Promise.all(reservations.map(({ tourId, stock }) => Tour.updateOne(
        { _id: tourId }, { $inc: Object.fromEntries(Object.entries(stock).map(([field, delta]) => [field, -delta])) }
      )));
    }
    const savedByRequest = await previousOrder();
    if (savedByRequest) return savedByRequest;
    throw error;
  }
}

module.exports = { placeOrder, CheckoutError };
