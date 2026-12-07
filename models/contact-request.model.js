const mongoose = require("mongoose");
const { contactTopics } = require("../config/variable.config");

const schema = new mongoose.Schema({
  fullName: { type: String, required: true, maxlength: 100 },
  email: { type: String, required: true, maxlength: 254 },
  phone: { type: String, maxlength: 13 },
  topic: { type: String, required: true, enum: Object.keys(contactTopics) },
  message: { type: String, required: true, maxlength: 2000 },
}, { timestamps: true });

schema.index({ createdAt: -1, _id: -1 });

module.exports = mongoose.model("ContactRequest", schema, "contact-requests");
