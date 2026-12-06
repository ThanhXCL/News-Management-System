const mongoose = require('mongoose');

const schema = new mongoose.Schema(
  {
    code: String,
    isDemo: Boolean,
    checkoutId: { type: String, unique: true, sparse: true },
    checkoutHash: String,
    inventoryReserved: Boolean,
    inventoryReleasedAt: Date,
    momoReturnToken: { type: String, sparse: true, index: true },
    momoPayUrl: String,
    momoTransId: String,
    momoResultCode: Number,
    paidAt: Date,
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

const Order = mongoose.model('Order', schema, "orders");

module.exports = Order;