const mongoose = require("mongoose");

const capacity = { type: Number, required: true, min: 0 };
const schema = new mongoose.Schema({
  tourId: { type: String, required: true },
  departureDate: { type: Date, required: true },
  locationFrom: { type: String, required: true },
  pickupNote: String,
  guide: String,
  status: { type: String, enum: ["open", "closed", "completed"], required: true },
  capacityAdult: capacity,
  capacityChildren: capacity,
  capacityBaby: capacity,
  stockAdult: capacity,
  stockChildren: capacity,
  stockBaby: capacity,
  priceNewAdult: capacity,
  priceNewChildren: capacity,
  priceNewBaby: capacity,
  guestAdjustments: { type: mongoose.Schema.Types.Mixed, select: false },
  pendingReservationIds: { type: [String], default: undefined, select: false },
  restoredOrderIds: { type: [String], default: undefined, select: false },
  operations: { type: Array, default: undefined },
}, { timestamps: true });
schema.index({ tourId: 1, departureDate: 1 }, { unique: true });
schema.index({ departureDate: 1, status: 1 });

module.exports = mongoose.model("Departure", schema, "departures");
