const SettingWebsiteInfo = require("../../models/setting-website-info.model");
const { permissionList } = require("../../config/variable.config");
const Role = require("../../models/role.model");
const { normalizeRolePermissions, rolePermissionVersion } = require("../../helpers/role-permissions.helper");
const { STAFF, MANAGER, SYSTEM, roleLevels, canAssignRole, assignableRoles, hasGrantablePermissions, effectiveAccountPermissions } = require("../../helpers/role-hierarchy.helper");
const bcrypt = require("bcryptjs");
const moment = require("moment");
const AccountAdmin = require("../../models/account-admin.model");
const Category = require("../../models/category.model");
const categoryHelper = require("../../helpers/category.helper");
const { dateRange, escapeRegex } = require("../../helpers/list-filter.helper");
const { paginate } = require("../../helpers/pagination.helper");
const { isObjectIdOrHexString } = require("mongoose");


module.exports.list = async (req, res) => {
  res.render("admin/pages/setting-list", {
    pageTitle: "Cài đặt chung"
  });
}

module.exports.websiteInfo = async (req, res) => {
  const record = await SettingWebsiteInfo.findOne({}) || {};

  // Danh sách danh mục
  const categoryList = await Category.find({});
  const categoryTree = categoryHelper.buildCategoryTree(categoryList, "");
  // Hết Danh sách danh mục

  res.render("admin/pages/setting-website-info", {
    pageTitle: "Thông tin website",
    record: record,
    featuredOfferEndsAt: record.featuredOfferEndsAt
      ? moment(record.featuredOfferEndsAt).utcOffset(7).format("YYYY-MM-DDTHH:mm") : "",
    categoryList: categoryTree
  });
}

module.exports.websiteInfoPatch = async (req, res) => {
  delete req.body.logo;
  delete req.body.favicon;
  if (req.body.featuredOfferEndsAt === "") req.body.featuredOfferEndsAt = null;
  if (req.files && req.files.logo) {
    req.body.logo = req.files.logo[0].path;
  }

  if (req.files && req.files.favicon) {
    req.body.favicon = req.files.favicon[0].path;
  }

  const countRecord = await SettingWebsiteInfo.countDocuments({});
  if (countRecord > 0) {
    await SettingWebsiteInfo.updateOne({}, req.body);
  } else {
    const newRecord = new SettingWebsiteInfo(req.body);
    await newRecord.save();
  }

  res.json({
    code: "success",
    message: "Cập nhật thành công!"
  })
}

function denyDelegation(req, res) {
  const message = "Bạn chỉ có thể cấp quyền cho cấp dưới trong phạm vi quyền mình đang có.";
  if (req.method === "GET") {
    return res.status(403).render("admin/pages/access-denied", { pageTitle: "Không có quyền truy cập", message });
  }
  return res.status(403).json({ code: "error", message });
}

async function mayAssign(req, roleId) {
  if (!roleId) return true;
  return canAssignRole(req, await Role.findOne({ _id: roleId, deleted: false }));
}

function withinAccountScope(req, account) {
  return req.roleLevel >= MANAGER && account.id !== req.account.id &&
    (!Array.isArray(account.permissionOverrides) || hasGrantablePermissions(req, account.permissionOverrides));
}

async function mayEditAccount(req, account) {
  return withinAccountScope(req, account) && await mayAssign(req, account.role);
}

function grantablePermissions(req) {
  return permissionList.filter(permission => req.permissions.includes(permission.value));
}

module.exports.accountAdminList = async (req, res) => {
  const query = req.query;
  const find = { deleted: false };
  const canManage = req.roleLevel >= MANAGER &&
    req.permissions.includes("role-manage");
  const lowerRoles = canManage ? await assignableRoles(req) : [];
  const allowedRoleIds = new Set(lowerRoles.map(role => role.id));
  const roleList = req.roleLevel === SYSTEM
    ? await Role.find({ deleted: false }).select("name level").sort({ name: 1 })
    : lowerRoles;
  if (req.roleLevel !== SYSTEM) {
    find.$and = [{ $or: canManage
      ? [{ _id: req.account.id }, { role: { $in: [...allowedRoleIds, "", null] } }]
      : [{ _id: req.account.id }] }];
  }
  if (["active", "inactive", "initial"].includes(query.status)) find.status = query.status;
  if (isObjectIdOrHexString(query.role)) find.role = query.role;
  const createdAt = dateRange(query.startDate, query.endDate);
  if (createdAt) find.createdAt = createdAt;
  if (typeof query.keyword === "string" && query.keyword.trim()) {
    const keyword = new RegExp(escapeRegex(query.keyword.trim().slice(0, 100)), "i");
    find.$or = [{ fullName: keyword }, { email: keyword }, { phone: keyword }];
  }
  const pagination = await paginate(AccountAdmin, find, query);
  if (pagination.canonicalLink) return res.redirect(pagination.canonicalLink);
  const accountAdminList = await AccountAdmin.find(find).select("-password")
    .sort({ createdAt: -1, _id: -1 }).skip(pagination.skip).limit(pagination.limit);
  const roleNames = new Map(roleList.map(role => [role.id, role.name]));
  for (const item of accountAdminList) {
    item.roleName = roleNames.get(item.role) || (item.id === req.account.id ? req.account.roleName : "");
    item.canEdit = canManage && withinAccountScope(req, item) && (!item.role || allowedRoleIds.has(item.role));
  }
  res.render("admin/pages/setting-account-admin-list", {
    pageTitle: "Tài khoản quản trị",
    accountAdminList,
    roleList,
    pagination,
    canManage,
    filters: Object.fromEntries(["keyword", "status", "role", "startDate", "endDate"].map(key =>
      [key, typeof query[key] === "string" ? query[key] : ""])),
  });
};

module.exports.accountAdminCreate = async (req, res) => {
  if (req.roleLevel < MANAGER) return denyDelegation(req, res);
  res.render("admin/pages/setting-account-admin-create", {
    pageTitle: "Tạo tài khoản quản trị",
    roleList: await assignableRoles(req),
    roleLevels,
  });
};

module.exports.accountAdminCreatePost = async (req, res) => {
  try {
    if (req.roleLevel < MANAGER || !await mayAssign(req, req.body.role)) return denyDelegation(req, res);
    const existAccount = await AccountAdmin.findOne({
      email: req.body.email
    })

    if (existAccount) {
      res.json({
        code: "error",
        message: "Email đã tồn tại trong hệ thống!"
      })
      return;
    }

    // Mã hoá mật khẩu 
    const salt = bcrypt.genSaltSync(10);
    req.body.password = bcrypt.hashSync(req.body.password, salt);

    req.body.createdBy = req.account.id;
    req.body.updatedBy = req.account.id;
    req.body.avatar = req.file ? req.file.path : "";

    const newRecord = new AccountAdmin(req.body);
    await newRecord.save();

    res.json({
      code: "success",
      message: "Tạo tài khoản thành công!"
    })
  } catch (error) {
    res.json({
      code: "error",
      message: "Dữ liệu không hợp lệ!"
    })
  }
}

module.exports.accountAdminEdit = async (req, res) => {
  try {
    const id = req.params.id;

    const accountDetail = await AccountAdmin.findOne({
      _id: id,
      deleted: false
    })

    if (!accountDetail) {
      res.redirect(`/${pathAdmin}/setting/account-admin/list`);
      return;
    }

    if (!await mayEditAccount(req, accountDetail)) return denyDelegation(req, res);

    res.render("admin/pages/setting-account-admin-edit", {
      pageTitle: "Chỉnh sửa tài khoản quản trị",
      roleList: await assignableRoles(req),
      roleLevels,
      accountDetail,
    });
  } catch (error) {
    res.redirect(`/${pathAdmin}/setting/account-admin/list`);
  }
}

module.exports.accountAdminEditPatch = async (req, res) => {
  try {
    const id = req.params.id;

    const accountDetail = await AccountAdmin.findOne({
      _id: id,
      deleted: false
    })

    if (!accountDetail) {
      res.json({
        code: "error",
        message: "Bản ghi không tồn tại!"
      })
      return;
    }

    if (!await mayEditAccount(req, accountDetail) || !await mayAssign(req, req.body.role)) {
      return denyDelegation(req, res);
    }

    const existEmail = await AccountAdmin.findOne({
      _id: { $ne: id }, // ne: not equal
      email: req.body.email
    })

    if (existEmail) {
      res.json({
        code: "error",
        message: "Email đã tồn tại trong hệ thống!"
      })
      return;
    }

    if (req.body.password) {
      const salt = bcrypt.genSaltSync(10);
      req.body.password = bcrypt.hashSync(req.body.password, salt);
    } else {
      delete req.body.password;
    }

    req.body.updatedBy = req.account.id;
    delete req.body.avatar;
    if (req.file) req.body.avatar = req.file.path;

    const changes = { $set: req.body };
    if (accountDetail.role !== req.body.role) changes.$unset = { permissionOverrides: 1 };
    const updated = await AccountAdmin.updateOne({
      _id: id,
      deleted: false,
      role: accountDetail.role ?? null,
      updatedAt: accountDetail.updatedAt,
    }, changes);
    if (!updated.matchedCount) {
      return res.status(409).json({ code: "error", message: "Tài khoản vừa thay đổi. Hãy tải lại trang." });
    }

    res.json({
      code: "success",
      message: "Cập nhật tài khoản thành công!"
    })
  } catch (error) {
    res.json({
      code: "error",
      message: "Dữ liệu không hợp lệ!"
    })
  }
}

async function loadAccountPermissions(id) {
  if (!isObjectIdOrHexString(id)) return {};
  const account = await AccountAdmin.findOne({ _id: id, deleted: false }).select("fullName email role permissionOverrides updatedAt");
  const role = account?.role && await Role.findOne({ _id: account.role, deleted: false });
  return { account, role };
}

function renderAccountPermissions(req, res, account, role, options = {}) {
  return res.status(options.status || 200).render("admin/pages/setting-account-permissions", {
    pageTitle: "Quyền riêng của tài khoản",
    accountDetail: account,
    role,
    roleLevels,
    permissionList: grantablePermissions(req),
    selectedPermissions: options.selectedPermissions || effectiveAccountPermissions(account, role),
    mode: options.mode || (Array.isArray(account.permissionOverrides) ? "custom" : "group"),
    errorMessage: options.errorMessage,
    saved: req.query.saved === "1",
  });
}

module.exports.accountPermissions = async (req, res) => {
  const { account, role } = await loadAccountPermissions(req.params.id);
  if (!account) return res.sendStatus(404);
  if (!withinAccountScope(req, account) || !canAssignRole(req, role)) return denyDelegation(req, res);
  return renderAccountPermissions(req, res, account, role);
};

module.exports.accountPermissionsPost = async (req, res) => {
  const { account, role } = await loadAccountPermissions(req.params.id);
  if (!account) return res.sendStatus(404);
  if (!withinAccountScope(req, account) || !canAssignRole(req, role)) return denyDelegation(req, res);

  const { mode, revision } = req.body;
  const permissions = normalizeRolePermissions(req.body.permissions);
  if (mode === "custom" && !hasGrantablePermissions(req, permissions)) return denyDelegation(req, res);

  if (revision === account.updatedAt.toISOString()) {
    const changes = mode === "custom" ? { $set: { permissionOverrides: permissions } } : { $unset: { permissionOverrides: 1 } };
    const updated = await AccountAdmin.updateOne({
      _id: account.id, deleted: false, role: account.role, updatedAt: account.updatedAt,
    }, { ...changes, $set: { ...changes.$set, updatedBy: req.account.id } });
    if (updated.matchedCount) return res.redirect(303, req.baseUrl + req.path + "?saved=1");
  }

  return renderAccountPermissions(req, res, account, role, {
    status: 409, selectedPermissions: permissions, mode,
    errorMessage: "Tài khoản vừa thay đổi. Hãy kiểm tra lại quyền trước khi lưu.",
  });
};

module.exports.roleList = async (req, res) => {
  const canManageAccounts = req.roleLevel >= MANAGER && req.permissions.includes("account-manage");
  const accountId = req.query.accountId;
  if (accountId !== undefined) {
    if (!canManageAccounts) return denyDelegation(req, res);
    if (!isObjectIdOrHexString(accountId)) {
      return res.redirect(303, `/${pathAdmin}/setting/role/list`);
    }
    const { account, role } = await loadAccountPermissions(accountId);
    if (!account) return res.sendStatus(404);
    if (!withinAccountScope(req, account) || !canAssignRole(req, role)) return denyDelegation(req, res);
    return res.redirect(303, `/${pathAdmin}/setting/account-admin/${account.id}/permissions`);
  }

  const find = { deleted: false };
  if (typeof req.query.keyword === "string" && req.query.keyword.trim()) {
    find.name = new RegExp(escapeRegex(req.query.keyword.trim().slice(0, 100)), "i");
  }
  const pagination = await paginate(Role, find, req.query);
  const roleList = await Role.find(find).sort({ createdAt: -1, _id: -1 }).skip(pagination.skip).limit(pagination.limit);
  const lowerRoles = canManageAccounts ? await assignableRoles(req) : [];
  const accountScope = lowerRoles.length ? await AccountAdmin.find({
    deleted: false, _id: { $ne: req.account.id }, role: { $in: lowerRoles.map(role => role.id) },
  }).select("fullName email role permissionOverrides").sort({ fullName: 1, _id: 1 }) : [];
  const roleRanks = new Map(lowerRoles.map(role => [role.id, role.level]));
  const byLevel = Map.groupBy(accountScope.filter(account => withinAccountScope(req, account)),
    account => roleRanks.get(account.role));
  const accountGroups = [MANAGER, STAFF].filter(level => byLevel.has(level))
    .map(level => ({ label: roleLevels[level], accounts: byLevel.get(level) }));
  res.render("admin/pages/setting-role-list", {
    pageTitle: "Nhóm quyền", roleList, pagination, permissionList, roleLevels,
    keyword: typeof req.query.keyword === "string" ? req.query.keyword : "",
    canManageAccounts,
    accountGroups,
    canCreateRole: req.roleLevel >= MANAGER,
    editableRoleIds: new Set(roleList.filter(role => canAssignRole(req, role)).map(role => role.id)),
  });
}

module.exports.roleCreate = async (req, res) => {
  if (req.roleLevel < MANAGER) return denyDelegation(req, res);
  res.render("admin/pages/setting-role-create", {
    pageTitle: "Tạo nhóm quyền",
    permissionList: grantablePermissions(req),
    availableLevels: [STAFF, MANAGER].filter(level => level < req.roleLevel),
    roleLevels,
  });
}

module.exports.roleCreatePost = async (req, res) => {
  try {
    const level = req.body.level ?? STAFF;
    const permissions = normalizeRolePermissions(req.body.permissions);
    if (!canAssignRole(req, { level, permissions })) return denyDelegation(req, res);

    const newRecord = new Role({
      ...req.body, permissions, level,
      permissionVersion: rolePermissionVersion, createdBy: req.account.id, updatedBy: req.account.id,
    });
    await newRecord.save();

    res.json({
      code: "success",
      message: "Tạo nhóm quyền thành công!"
    })
  } catch (error) {
    res.json({
      code: "error",
      message: "Dữ liệu không hợp lệ!"
    })
  }
}

module.exports.roleEdit = async (req, res) => {
  try {
    const id = req.params.id;

    const roleDetail = await Role.findOne({
      _id: id,
      deleted: false
    })

    if (!roleDetail) {
      res.redirect(`/${pathAdmin}/setting/role/list`);
      return;
    }

    if (!canAssignRole(req, roleDetail)) return denyDelegation(req, res);
    res.render("admin/pages/setting-role-edit", {
      pageTitle: "Chỉnh sửa nhóm quyền",
      permissionList: grantablePermissions(req),
      roleDetail,
      roleLevels,
    });
  } catch (error) {
    res.redirect(`/${pathAdmin}/setting/role/list`);
  }
}

module.exports.roleEditPatch = async (req, res) => {
  try {
    const id = req.params.id;

    const roleDetail = await Role.findOne({
      _id: id,
      deleted: false
    })

    if (!roleDetail) {
      res.json({
        code: "error",
        message: "Bản ghi không tồn tại!"
      })
      return;
    }

    const { level, ...fields } = req.body;
    const permissions = normalizeRolePermissions(fields.permissions);
    if (!canAssignRole(req, roleDetail) || (level !== undefined && level !== roleDetail.level) ||
        !canAssignRole(req, { level: roleDetail.level, permissions })) {
      return denyDelegation(req, res);
    }

    const updated = await Role.updateOne({ _id: id, deleted: false, updatedAt: roleDetail.updatedAt }, {
      ...fields, permissions, updatedBy: req.account.id, permissionVersion: rolePermissionVersion,
    });
    if (!updated.matchedCount) {
      return res.status(409).json({ code: "error", message: "Nhóm quyền vừa thay đổi. Hãy tải lại trang." });
    }

    res.json({
      code: "success",
      message: "Cập nhật nhóm quyền thành công!"
    })
  } catch (error) {
    res.json({
      code: "error",
      message: "Dữ liệu không hợp lệ!"
    })
  }
}