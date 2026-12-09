const { pathAdmin } = require("../../config/variable.config");

const destinations = [
  [/^\/tour\/(?:create|edit\/[^/]+|trash)$/, ["tour-view"], "/tour/list", "Quản lý tour"],
  [/^\/category\/(?:create|edit\/[^/]+)$/, ["category-view"], "/category/list", "Danh mục"],
  [/^\/departure\/(?:new|[^/]+\/(?:edit|roster))$/, ["departure-view"], "/departure", "Đợt khởi hành"],
  [/^\/order\/edit\/([a-f0-9]{24})$/i, ["order-view"], match => "/order/detail/" + match[1], "Chi tiết đơn hàng"],
  [/^\/order\/(?:detail|edit)\/[^/]+$/, ["order-view"], "/order/list", "Đơn hàng"],
  [/^\/setting\/account-admin\/(?:create|edit\/[^/]+|[^/]+\/permissions)$/, ["account-manage"], "/setting/account-admin/list", "Tài khoản quản trị"],
  [/^\/setting\/role\/(?:create|edit\/[^/]+)$/, ["role-manage"], "/setting/role/list", "Nhóm quyền"],
  [/^\/(?:setting\/(?:website-info|role\/list|account-admin\/list)|operations\/audit)$/, ["website-manage", "account-manage", "role-manage"], "/setting/list", "Cài đặt chung"],
  [/^\/profile\/change-password$/, [], "/profile/edit", "Thông tin cá nhân"],
];

module.exports = (req, res, next) => {
  const current = req.path.replace(/\/+$/, "");
  if (current === "/dashboard") return next();

  for (const [pattern, permissions, destination, label] of destinations) {
    const match = current.match(pattern);
    if (!match || (permissions.length && !permissions.some(permission => req.permissions.includes(permission)))) continue;
    const path = typeof destination === "function" ? destination(match) : destination;
    res.locals.adminBack = { href: "/" + pathAdmin + path, label };
    return next();
  }

  res.locals.adminBack = req.permissions.includes("dashboard-view")
    ? { href: "/" + pathAdmin + "/dashboard", label: "Tổng quan" }
    : { href: "/", label: "Trang chủ website" };
  return next();
};
