require("dotenv").config({ quiet: true });
const { randomBytes } = require("node:crypto");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const database = require("../config/database.config");
const Account = require("../models/account-admin.model");
const Role = require("../models/role.model");
const { rolePermissionVersion } = require("../helpers/role-permissions.helper");
const { SYSTEM } = require("../helpers/role-hierarchy.helper");
const { permissionList } = require("../config/variable.config");

async function run() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw new Error("Cách dùng: npm run admin:create -- email@example.com");
  }
  await database.connect();
  if (await Account.exists({ email })) throw new Error("Email đã tồn tại. Hãy dùng địa chỉ khác.");
  const permissions = permissionList.map(item => item.value);
  const role = await Role.findOneAndUpdate(
    { name: "Quản trị hệ thống", deleted: false },
    { $set: { permissions, permissionVersion: rolePermissionVersion, level: SYSTEM }, $setOnInsert: { description: "Toàn quyền quản trị hệ thống" } },
    { upsert: true, returnDocument: "after" }
  );
  const password = randomBytes(24).toString("base64url") + "aA9!";
  await Account.create({
    email, fullName: "Quản trị hệ thống", status: "active", role: role.id, password: await bcrypt.hash(password, 12),
  });
  console.log("Email: " + email);
  console.log("Mật khẩu tạo tự động: " + password);
}

run().catch(error => {
  console.error(error instanceof mongoose.Error ? error.name : error.message);
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
