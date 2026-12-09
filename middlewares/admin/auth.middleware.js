const jwt = require('jsonwebtoken');
const AccountAdmin = require('../../models/account-admin.model');
const Role = require('../../models/role.model');
const { effectiveAccountPermissions } = require("../../helpers/role-hierarchy.helper");

module.exports.verifyToken = (req, res, next) => authenticate(req, res, next, false);
module.exports.verifyResetToken = (req, res, next) => authenticate(req, res, next, true);

async function authenticate(req, res, next, reset) {
  try {
    const cookieName = reset ? "resetToken" : "token";
    const token = req.cookies[cookieName];

    if (!token) {
      res.redirect(`/${pathAdmin}/account/login`);
      return;
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRECT);
    if (reset !== (decoded.purpose === "password-reset")) throw new Error("Invalid token purpose");
    const { email, id } = decoded;

    const existAccount = await AccountAdmin.findOne({
      _id: id,
      email: email, status: "active", deleted: false
    })

    if (!existAccount || (reset && decoded.passwordVersion !== existAccount.password.slice(-16))) {
      res.clearCookie(cookieName);
      res.redirect(`/${pathAdmin}/account/login`);
      return;
    }

    req.permissions = [];
    req.roleLevel = 0;
    if (existAccount.role) {
      const roleInfo = await Role.findOne({
        _id: existAccount.role, deleted: false
      })
      if (roleInfo) {
        existAccount.roleName = roleInfo.name;
        req.roleLevel = roleInfo.level || 0;
        req.permissions = effectiveAccountPermissions(existAccount, roleInfo);
      }
    }

    res.locals.permissions = req.permissions;
    req.account = existAccount;
    res.locals.account = existAccount;

    next();
  } catch (error) {
    res.clearCookie(reset ? "resetToken" : "token");
    res.redirect(`/${pathAdmin}/account/login`);
  }
}
function deny(req, res, message = "Bạn không có quyền thực hiện thao tác này.") {
  if (req.method === "GET") {
    return res.status(403).render("admin/pages/access-denied", { pageTitle: "Không có quyền truy cập" });
  }
  return res.status(403).json({ code: "error", message });
}

module.exports.requireAnyPermission = (...permissions) => (req, res, next) => {
  if (permissions.some(permission => req.permissions.includes(permission))) return next();
  return deny(req, res);
};

module.exports.bulkPermissions = (resource, actions) => (req, res, next) => {
  const { value, ids } = req.body || {};
  const action = Object.hasOwn(actions, value) && actions[value];
  if (!action || !Array.isArray(ids) || ids.length === 0 || ids.length > 200 ||
      ids.some(id => typeof id !== "string" || !/^[a-f0-9]{24}$/i.test(id))) {
    return res.status(400).json({ code: "error", message: "Thao tác hoặc danh sách bản ghi không hợp lệ." });
  }
  const permissions = [action].flat().map(permission => resource + "-" + permission);
  if (!permissions.every(permission => req.permissions.includes(permission))) return deny(req, res);
  return next();
};
