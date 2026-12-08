const mongoose = require("mongoose");
const { createHash, randomBytes } = require("node:crypto");
const Order = require("../models/order.model");
const Tour = require("../models/tour.model");
const Departure = require("../models/departure.model");
const { readOffer, openDepartureFilter, futureDepartureFilter, displayDeparture } = require("./departure-booking.helper");
const momo = require("./momo.helper");
const { availableMethods, onlineMethods, vnpayLocalEnabled } = require("./payment-method.helper");

const { expiredFeaturedIds, salesPrice } = require("./featured-offer.helper");
const { holdDeadline, unpaidHoldEnded, rollbackReservation } = require("./order-hold.helper");

const { createLookupCode } = require("./guest-order.helper");

const groups = ["Adult", "Children", "Baby"];

class CheckoutError extends Error {
  constructor(message, reason) {
    super(message);
    this.reason = reason;
  }
}

async function placeOrder(input, settings) {
  const { checkoutId, items, paymentMethod, fullName, phone, note, expectedTotal } = input;
  const checkoutHash = checkoutId ? createHash("sha256").update(JSON.stringify(input)).digest("hex") : undefined;
  async function previousOrder() {
    if (!checkoutId) return null;
    const order = await Order.findOne({ checkoutId });
    if (order && order.checkoutHash !== checkoutHash) throw new CheckoutError("Yêu cầu đặt tour đã được dùng.");
    if (order?.reservationState === "pending") throw new CheckoutError("Đang xử lý giữ chỗ. Vui lòng thử lại sau.");
    if (order && (order.status === "cancel" || unpaidHoldEnded(order))) {
      throw new CheckoutError("Đơn trước đã hủy hoặc hết hạn. Bấm Đặt tour để tạo đơn mới nếu tour còn chỗ.", "restart-checkout");
    }
    return order;
  }
  const previous = await previousOrder();
  if (previous) return previous;
  if (!availableMethods()[paymentMethod]) throw new CheckoutError("Phương thức thanh toán chưa khả dụng.");

  const localVNPay = paymentMethod === "vnpay" && vnpayLocalEnabled();
  const order = new Order({
    fullName, phone, note, paymentMethod, checkoutId, checkoutHash, lookupCode: createLookupCode(),
    discount: 0, paymentStatus: "unpaid", status: "initial", inventoryReserved: true,
    momoMode: paymentMethod === "momo" ? (momo.mockEnabled() ? "mock" : "live") : undefined,
    vnpayMode: paymentMethod === "vnpay" ? (localVNPay ? "mock" : "live") : undefined,
    vnpayReturnToken: localVNPay ? randomBytes(24).toString("hex") : undefined,
    momoReturnToken: paymentMethod === "momo" ? randomBytes(24).toString("hex") : undefined,
  });
  order.code = "OD" + order.id.toUpperCase();
  const usesTransactions = ["ReplicaSetWithPrimary", "ReplicaSetNoPrimary", "Sharded"]
    .includes(mongoose.connection.client.topology.description.type);

  async function reserveAndSave(session) {
    const expiredTours = new Set((await expiredFeaturedIds(settings)).map(String));
    const snapshots = [];
    let total = 0;
    for (const item of items) {
      const tour = await Tour.findOne({ _id: item.tourId, deleted: false, status: "active" }).session(session || null);
      const offer = tour && await readOffer(tour, item, session);
      if (!offer) throw new CheckoutError("Đợt khởi hành đã đóng hoặc cần chọn lại.", "refresh-cart");
      const inventory = item.departureId ? Departure : Tour;
      const filter = item.departureId
        ? { ...openDepartureFilter(), _id: offer.id, tourId: tour.id }
        : { _id: tour.id, deleted: false, status: "active", ...futureDepartureFilter() };
      if (!session) {
        filter.$expr = { $lt: ["$$NOW", order.reservationDeadline] };
        filter.pendingReservationIds = { $ne: order.id };
      }
      const stock = {};
      if (item.locationFrom) filter[item.departureId ? "locationFrom" : "locations"] = item.locationFrom;
      for (const group of groups) {
        const quantity = item["quantity" + group];
        if (quantity) {
          filter["stock" + group] = { $gte: quantity };
          stock["stock" + group] = -quantity;
        }
      }
      const changes = { $inc: stock };
      if (!session) changes.$addToSet = { pendingReservationIds: order.id };
      const reserved = await inventory.findOneAndUpdate(filter, changes, { session, returnDocument: "before" });
      if (!reserved) throw new CheckoutError("Tour đã hết chỗ hoặc điểm khởi hành đã thay đổi.", "refresh-cart");

      const { departureDate, locationFrom, pickupNote } = displayDeparture(reserved, item);
      const snapshot = {
        ...item, name: tour.name, avatar: tour.avatar, slug: tour.slug,
        departureDate, locationFrom, pickupNote,
      };
      for (const group of groups) {
        const price = salesPrice(reserved, group, !item.departureId && expiredTours.has(tour.id));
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
    if (expectedTotal !== undefined && total !== expectedTotal) {
      throw new CheckoutError("Giá tour đã thay đổi. Kiểm tra lại giá mới trước khi đặt.", "refresh-cart");
    }
    const fields = { items: snapshots, subTotal: total, total, holdExpiresAt: holdDeadline(paymentMethod, snapshots) };
    if (session) {
      order.set(fields);
      await order.save({ session });
      return order;
    }
    const finalized = await Order.findOneAndUpdate({
      _id: order.id, reservationState: "pending", $expr: { $lt: ["$$NOW", "$reservationDeadline"] },
    }, { $set: { ...fields, deleted: false, reservationState: "finalized" } }, { returnDocument: "after" });
    if (!finalized) throw new CheckoutError("Đã hết thời gian xử lý giữ chỗ. Vui lòng thử lại.");
    return finalized;
  }

  let journalCreated = false;
  try {
    if (usesTransactions) return await mongoose.connection.transaction(reserveAndSave);
    order.set({
      items, deleted: true, reservationState: "pending",
      reservationDeadline: new Date(Date.now() + 120_000),
    });
    await order.save();
    journalCreated = true;
    return await reserveAndSave(null);
  } catch (error) {
    if (journalCreated) {
      const saved = await Order.findById(order.id);
      if (saved && !saved.deleted) return saved;
      if (saved?.reservationState === "pending") await rollbackReservation(saved);
    }
    const savedByRequest = await previousOrder();
    if (savedByRequest) return savedByRequest;
    throw error;
  }
}

module.exports = { placeOrder, CheckoutError };
