const mongoose = require('mongoose');

const schema = new mongoose.Schema(
  {
    name: String,
    description: String,
    permissions: Array,
    createdBy: String,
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

const Role = mongoose.model('Role', schema, "roles");

module.exports = Role;