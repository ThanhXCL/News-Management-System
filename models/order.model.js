const mongoose = require('mongoose');

const schema = new mongoose.Schema(
  {
    code: String,
    lookupCode: { type: String, unique: true, sparse: true },
    isDemo: Boolean,
    checkoutId: { type: String, unique: true, sparse: true },
    checkoutHash: String,
    inventoryReserved: Boolean,
    pendingGuestChange: mongoose.Schema.Types.Mixed,
    inventoryReleasedAt: Date,
    holdExpiresAt: Date,
    expiredAt: Date,
    reservationState: String,
    reservationDeadline: Date,
    reservationPurgeAt: { type: Date, expires: 0 },
    momoMode: String,
    vnpayMode: String,
    vnpayReturnToken: { type: String, sparse: true, index: true },
    latePayment: Boolean,
    momoReturnToken: { type: String, sparse: true, index: true },
    momoPayUrl: String,
    momoTransId: String,
    gatewayTransId: String,
    momoResultCode: Number,
    paidAt: Date,
    paidAmount: Number,
    paymentOpening: { amount: Number, at: Date },
    paymentEntries: { type: Array, default: undefined },
    operations: { type: Array, default: undefined },
    fullName: String,
    phone: String,
    note: String,
    items: Array,
    subTotal: Number,
    discount: Number,
    total: Number,
    paymentMethod: String, //momo, bank, money, vnpay, zalopay
    paymentStatus: String,  //unpaid, paid 
    status: String, //initial, done, cancel
    updatedBy: String,
    deleted: {
      type: Boolean,
      default: false
    },
    deletedAt: Date,
    deletedBy: String,
  },
  {
    timestamps: true //Tự động tạo ra 2 trường createdAt và updatedAt 
  }
);

schema.index({ "items.departureId": 1 });
schema.index({ "items.tourId": 1 });
schema.index({ status: 1, paymentStatus: 1, holdExpiresAt: 1 });
schema.index({ reservationState: 1, reservationDeadline: 1 });
schema.index({ code: 1, phone: 1 });

const Order = mongoose.model('Order', schema, "orders");

module.exports = Order;