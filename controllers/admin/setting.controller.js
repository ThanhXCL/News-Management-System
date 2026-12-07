const SettingWebsiteInfo = require("../../models/setting-website-info.model");
const { permissionList } = require("../../config/variable.config");
const Role = require("../../models/role.model");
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

module.exports.accountAdminList = async (req, res) => {
  const query = req.query;
  const find = { deleted: false };
  if (["active", "inactive", "initial"].includes(query.status)) find.status = query.status;
  if (isObjectIdOrHexString(query.role)) find.role = query.role;
  const createdAt = dateRange(query.startDate, query.endDate);
  if (createdAt) find.createdAt = createdAt;
  if (typeof query.keyword === "string" && query.keyword.trim()) {
    const keyword = new RegExp(escapeRegex(query.keyword.trim().slice(0, 100)), "i");
    find.$or = [{ fullName: keyword }, { email: keyword }, { phone: keyword }];
  }
  const pagination = await paginate(AccountAdmin, find, query);
  const [accountAdminList, roleList] = await Promise.all([
    AccountAdmin.find(find).select("-password").sort({ createdAt: -1, _id: -1 }).skip(pagination.skip).limit(pagination.limit),
    Role.find({ deleted: false }).select("name").sort({ name: 1 })
  ]);
  const roleNames = new Map(roleList.map(role => [role.id, role.name]));
  for (const item of accountAdminList) item.roleName = roleNames.get(item.role);
  res.render("admin/pages/setting-account-admin-list", {
    pageTitle: "Tài khoản quản trị",
    accountAdminList,
    roleList,
    pagination,
  });
}

module.exports.accountAdminCreate = async (req, res) => {
  const roleList = await Role
    .find({
      deleted: false
    })
    .sort({
      createdAt: "desc"
    })

  res.render("admin/pages/setting-account-admin-create", {
    pageTitle: "Tạo tài khoản quản trị",
    roleList: roleList
  });
}

module.exports.accountAdminCreatePost = async (req, res) => {
  try {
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

    const roleList = await Role
      .find({
        deleted: false
      })
      .sort({
        createdAt: "desc"
      })

    res.render("admin/pages/setting-account-admin-edit", {
      pageTitle: "Chỉnh sửa tài khoản quản trị",
      roleList: roleList,
      accountDetail: accountDetail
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

    await AccountAdmin.updateOne({
      _id: id
    }, req.body)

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

module.exports.roleList = async (req, res) => {
  const find = { deleted: false };
  if (typeof req.query.keyword === "string" && req.query.keyword.trim()) {
    find.name = new RegExp(escapeRegex(req.query.keyword.trim().slice(0, 100)), "i");
  }
  const pagination = await paginate(Role, find, req.query);
  const roleList = await Role.find(find).sort({ createdAt: -1, _id: -1 }).skip(pagination.skip).limit(pagination.limit);
  res.render("admin/pages/setting-role-list", { pageTitle: "Nhóm quyền", roleList, pagination });
}

module.exports.roleCreate = async (req, res) => {
  res.render("admin/pages/setting-role-create", {
    pageTitle: "Tạo nhóm quyền",
    permissionList: permissionList
  });
}

module.exports.roleCreatePost = async (req, res) => {
  try {
    req.body.createdBy = req.account.id;
    req.body.updatedBy = req.account.id;

    const newRecord = new Role(req.body);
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

    res.render("admin/pages/setting-role-edit", {
      pageTitle: "Chỉnh sửa nhóm quyền",
      permissionList: permissionList,
      roleDetail: roleDetail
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

    req.body.updatedBy = req.account.id;

    await Role.updateOne({
      _id: id,
      deleted: false
    }, req.body);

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