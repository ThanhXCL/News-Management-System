const Role = require("../models/role.model");
const { permissionList } = require("../config/variable.config");

const STAFF = 1;
const MANAGER = 2;
const SYSTEM = 3;
const roleLevels = { [STAFF]: "Nhân viên", [MANAGER]: "Quản lý", [SYSTEM]: "Quản trị hệ thống" };

function hasGrantablePermissions(req, permissions) {
  return Array.isArray(permissions) && permissions.every(permission => req.permissions.includes(permission));
}

function effectiveAccountPermissions(account, role) {
  if (!role) return [];
  if (Array.isArray(account.permissionOverrides)) return account.permissionOverrides;
  return Array.isArray(role.permissions) ? role.permissions : [];
}

function canAssignRole(req, role) {
  return Boolean(role && role.level >= STAFF && role.level < req.roleLevel &&
    hasGrantablePermissions(req, role.permissions));
}

function assignableRoles(req) {
  return Role.find({ deleted: false, level: { $gte: STAFF, $lt: req.roleLevel } })
    .sort({ level: -1, name: 1 }).then(roles => roles.filter(role => canAssignRole(req, role)));
}

async function initializeRoleHierarchy() {
  const unclassified = { deleted: false, level: { $exists: false } };
  await Role.updateMany({
    ...unclassified,
    name: "Quản trị hệ thống",
    permissions: { $all: permissionList.map(permission => permission.value) },
  }, { $set: { level: SYSTEM } });

  const operationsPermissions = [
    "dashboard-view", "category-view", "category-create", "category-edit", "tour-view", "tour-create",
    "tour-edit", "order-view", "order-edit", "user-view", "departure-view", "departure-edit", "departure-report-view",
  ];
  await Role.updateMany({
    ...unclassified,
    name: "Quản lý vận hành",
    permissions: { $all: operationsPermissions, $size: operationsPermissions.length },
  }, {
    $set: {
      level: MANAGER,
      description: "Quản lý vận hành tour, xử lý đơn hàng và cấp quyền cho nhân viên trong phạm vi được giao.",
    },
    $addToSet: { permissions: { $each: ["account-manage", "role-manage"] } },
  });

  await Role.updateMany(unclassified, { $set: { level: STAFF } });
}

module.exports = { STAFF, MANAGER, SYSTEM, roleLevels, canAssignRole, assignableRoles, initializeRoleHierarchy, hasGrantablePermissions, effectiveAccountPermissions };
