const { isObjectIdOrHexString } = require("mongoose");
const Tour = require("../../models/tour.model");
const Category = require("../../models/category.model");
const AccountAdmin = require("../../models/account-admin.model");
const categoryHelper = require("../../helpers/category.helper");
const moment = require('moment');
const slugify = require('slugify');

const { escapeRegex, applyDatesAndCreator } = require("../../helpers/list-filter.helper");
const { paginate } = require("../../helpers/pagination.helper");

module.exports.list = async (req, res) => {
  const find = { deleted: false };
  const query = req.query;
  if (["active", "inactive"].includes(query.status)) find.status = query.status;
  applyDatesAndCreator(find, query);
  if (typeof query.keyword === "string" && query.keyword.trim()) {
    find.slug = new RegExp(escapeRegex(slugify(query.keyword.trim().slice(0, 100))), "i");
  }
  const pagination = await paginate(Category, find, query, { defaultSize: 4 });
  if (pagination.canonicalLink) return res.redirect(pagination.canonicalLink);

  const categoryList = await Category
    .find(find)
    .sort({
      position: "desc", _id: -1
    })
    .limit(pagination.limit)
    .skip(pagination.skip)

  for (const item of categoryList) {
    if (item.createdBy) {
      const infoAccount = await AccountAdmin.findOne({
        _id: item.createdBy
      })
      if (infoAccount) {
        item.createdByFullName = infoAccount.fullName;
      }
    }

    if (item.updatedBy) {
      const infoAccount = await AccountAdmin.findOne({
        _id: item.updatedBy
      })
      if (infoAccount) {
        item.updatedByFullName = infoAccount.fullName;
      }
    }

    item.createdAtFormat = moment(item.createdAt).format("HH:mm - DD/MM/YYYY");
    item.updatedAtFormat = moment(item.updatedAt).format("HH:mm - DD/MM/YYYY");
  }

  // Danh sách tài khoản admin
  const accountAdminList = await AccountAdmin.find({});
  // Hết Danh sách tài khoản admin 

  res.render("admin/pages/category-list", {
    pageTitle: "Quản lý danh mục",
    categoryList: categoryList,
    accountAdminList: accountAdminList,
    pagination: pagination
  });
}

module.exports.create = async (req, res) => {
  const categoryList = await Category.find({});

  const categoryTree = categoryHelper.buildCategoryTree(categoryList, "");

  res.render("admin/pages/category-create", {
    pageTitle: "Tạo danh mục",
    categoryList: categoryTree
  });
}

module.exports.createPost = async (req, res) => {
  if (req.body.position) {
    req.body.position = parseInt(req.body.position);
  } else {
    const totalRecord = await Category.countDocuments({});
    req.body.position = totalRecord + 1;
  }

  req.body.createdBy = req.account.id;
  req.body.updatedBy = req.account.id;
  req.body.avatar = req.file ? req.file.path : "";

  const newRecord = new Category(req.body);
  await newRecord.save();

  res.json({
    code: "success",
    message: "Tạo danh mục thành công!"
  })
}

module.exports.edit = async (req, res) => {
  try {
    const id = req.params.id;

    const categoryDetail = await Category.findOne({
      _id: id,
      deleted: false
    })

    if (!categoryDetail) {
      res.redirect(`/${pathAdmin}/category/list`);
      return;
    }

    const categoryList = await Category.find({});

    const categoryTree = categoryHelper.buildCategoryTree(categoryList, "");

    res.render("admin/pages/category-edit", {
      pageTitle: "Chỉnh sửa danh mục",
      categoryList: categoryTree,
      categoryDetail: categoryDetail
    });
  } catch (error) {
    res.redirect(`/${pathAdmin}/category/list`);
  }
}

module.exports.editPatch = async (req, res) => {
  try {
    const id = req.params.id;

    if (req.body.position) {
      req.body.position = parseInt(req.body.position);
    } else {
      const totalRecord = await Category.countDocuments({});
      req.body.position = totalRecord + 1;
    }

    req.body.updatedBy = req.account.id;
    // req.body.avatar = req.file ? req.file.path : "";
    if (req.file) {
      req.body.avatar = req.file.path;
    } else {
      delete req.body.avatar;
    }

    await Category.updateOne({
      _id: id,
      deleted: false
    }, req.body);

    res.json({
      code: "success",
      message: "Cập nhật thành công!"
    })
  } catch (error) {
    res.json({
      code: "error",
      message: "Dữ liệu không hợp lệ!"
    })
  }
}

async function deleteCategories(req, res, ids) {
  if (!Array.isArray(ids) || !ids.length || !ids.every(id => typeof id === "string" && isObjectIdOrHexString(id))) {
    return res.status(400).json({ code: "error", message: "Danh mục đã chọn không hợp lệ." });
  }

  const categoryIds = [...new Set(ids.map(id => id.toLowerCase()))];
  const selected = { _id: { $in: categoryIds }, deleted: false };
  if (await Category.countDocuments(selected) !== categoryIds.length) {
    return res.status(404).json({ code: "error", message: "Có danh mục đã thay đổi hoặc không còn tồn tại." });
  }

  const [child, tour] = await Promise.all([
    Category.exists({ parent: { $in: categoryIds }, _id: { $nin: categoryIds }, deleted: false }),
    Tour.exists({ category: { $in: categoryIds } }),
  ]);
  if (child || tour) {
    return res.status(409).json({
      code: "error",
      message: "Danh mục còn tour hoặc danh mục con. Hãy chuyển các mục liên quan sang danh mục khác trước khi xóa.",
    });
  }

  await Category.updateMany(selected, {
    $set: { deleted: true, deletedAt: new Date(), deletedBy: req.account.id },
  });
  return res.json({ code: "success", message: "Đã xóa danh mục." });
}

module.exports.deletePatch = (req, res) => deleteCategories(req, res, [req.params.id]);

module.exports.changeMultiPatch = async (req, res) => {
  try {
    const { value, ids } = req.body;

    switch (value) {
      case "active":
      case "inactive":
        await Category.updateMany({
          _id: { $in: ids }, deleted: false
        }, {
          status: value
        })
        res.json({
          code: "success",
          message: "Đổi trạng thái thành công!"
        })
        break;
      case "delete":
        return await deleteCategories(req, res, ids);
      default:
        res.json({
          code: "error",
          message: "Dữ liệu không hợp lệ!"
        })
        break;
    }
  } catch (error) {
    res.json({
      code: "error",
      message: "Dữ liệu không hợp lệ!"
    })
  }
}