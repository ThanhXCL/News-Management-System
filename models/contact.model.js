const mongoose = require('mongoose');

const schema = new mongoose.Schema(
  {
    email: String,
    subscriptionEmail: String,
    deleted: {
      type: Boolean,
      default: false
    },
    deletedBy: String,
    deletedAt: Date
  },
  {
    timestamps: true // Tự động sinh ra trường createdAt và updatedAt 
  }
);

// Older subscriptions have no key. Keep them readable without rebuilding historical records.
schema.index({ subscriptionEmail: 1 }, {
  unique: true,
  partialFilterExpression: { deleted: false, subscriptionEmail: { $type: "string" } },
});

const Contact = mongoose.model('Contact', schema, "contacts");

module.exports = Contact;