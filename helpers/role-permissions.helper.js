const Role = require("../models/role.model");

const rolePermissionVersion = 1;
const presets = new Map([
  ["[Demo] Theo dõi nhận tin", {
    name: "Theo dõi nhận tin",
    description: "Chỉ xem danh sách đăng ký nhận tin.",
    permissions: ["newsletter-view"],
  }],
  ["[Demo] Theo dõi danh mục tour", {
    name: "Theo dõi danh mục tour",
    description: "Chỉ xem danh mục và danh sách tour.",
    permissions: ["category-view", "tour-view"],
  }],
  ["[Demo] Theo dõi đơn hàng", {
    name: "Theo dõi đơn hàng",
    description: "Chỉ xem tổng quan, đơn hàng và khách đặt tour.",
    permissions: ["dashboard-view", "order-view", "user-view"],
  }],
]);

function normalizeRolePermissions(permissions) {
  const normalized = new Set(permissions);
  if (normalized.has("departure-edit")) normalized.add("departure-view");
  return [...normalized];
}

function updateRolePermissions(role) {
  if (presets.has(role.name)) return presets.get(role.name);

  const permissions = new Set(role.permissions || []);
  const tourReader = role.name === "Nhân viên xem tour" && permissions.size === 2 &&
    permissions.has("category-view") && permissions.has("tour-view");
  if (permissions.has("tour-view") && !tourReader) permissions.add("departure-view");
  if (permissions.has("tour-edit")) permissions.add("departure-edit");
  if (permissions.has("dashboard-view")) permissions.add("departure-report-view");
  if (permissions.delete("contact-view")) {
    permissions.add("contact-request-view");
    permissions.add("newsletter-view");
  }
  const changes = { permissions: normalizeRolePermissions(permissions) };
  if (role.name === "Quản lý vận hành" && ["departure-view", "departure-edit", "departure-report-view"]
    .every(permission => permissions.has(permission))) {
    changes.description = "Xem tổng quan và báo cáo theo đợt, quản lý tour, danh mục và lịch khởi hành, xử lý đơn hàng và xem khách đặt tour.";
  }
  return changes;
}

async function migrateRolePermissions() {
  const legacy = { deleted: false, permissionVersion: { $ne: rolePermissionVersion } };
  const roles = await Role.find(legacy).select("name permissions").lean();
  for (const role of roles) {
    await Role.updateOne({ ...legacy, _id: role._id }, {
      $set: { ...updateRolePermissions(role), permissionVersion: rolePermissionVersion },
    });
  }
}

module.exports = { migrateRolePermissions, normalizeRolePermissions, rolePermissionVersion };
