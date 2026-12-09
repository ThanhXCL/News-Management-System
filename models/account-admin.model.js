const mongoose = require('mongoose');

const schema = new mongoose.Schema(
  {
    fullName: String,
    email: String,
    phone: String,
    role: String,
    permissionOverrides: { type: [String], default: undefined },
    positionCompany: String,
    status: String, // initial: Khởi tạo, active: Hoạt động, inactive: Tạm dừng
    password: String,
    avatar: String,
    createdBy: String,
    updatedBy: String,
    deleted: {
      type: Boolean,
      default: false
    },
    deletedAt: Date,
    deletedBy: String
  },
  {
    timestamps: true //Tự động tạo ra 2 trường createdAt và updatedAt 
  }
);

const AccountAdmin = mongoose.model('AccountAdmin', schema, "accounts-admin");

module.exports = AccountAdmin;