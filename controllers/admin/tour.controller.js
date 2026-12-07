const Category = require("../../models/category.model");
const categoryHelper = require("../../helpers/category.helper");
const City = require("../../models/city.model");
const Tour = require("../../models/tour.model");
const AccountAdmin = require("../../models/account-admin.model");
const moment = require('moment');
const slugify = require('slugify');

const { tourPrices, dateRange, escapeRegex, applyDatesAndCreator } = require("../../helpers/list-filter.helper");
const { findAdminOffers } = require("../../helpers/catalog-filter.helper");
const { paginate } = require("../../helpers/pagination.helper");
const { isObjectIdOrHexString } = require("mongoose");
const { passengers, operation } = require("../../helpers/operations.helper");

module.exports.list = async (req, res) => {
  const find = { deleted: false };
  const query = req.query;
  if (["active", "inactive"].includes(query.status)) find.status = query.status;
  applyDatesAndCreator(find, query);
  if (typeof query.keyword === "string" && query.keyword.trim()) {
    find.slug = new RegExp(escapeRegex(slugify(query.keyword.trim().slice(0, 100))), "i");
  }
  if (isObjectIdOrHexString(query.category)) find.category = query.category;
  const price = tourPrices.find(item => item.value === query.price);
  const departureDate = dateRange(query.departureFrom, query.departureTo);
  const { pagination, rows: tourList } = await findAdminOffers(query, find, price?.range, departureDate);
  if (pagination.canonicalLink) return res.redirect(pagination.canonicalLink);

  for (const item of tourList) {
    item.id = String(item._id);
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

  res.render("admin/pages/tour-list", {
    pageTitle: "Quản lý tour",
    tourList: tourList,
    categoryOptions: await Category.find({ deleted: false }).sort({ name: 1 }).select("name"),
    priceOptions: tourPrices,
    accountAdminList: accountAdminList,
    pagination: pagination
  });
}

module.exports.create = async (req, res) => {
  const categoryList = await Category.find({});

  const categoryTree = categoryHelper.buildCategoryTree(categoryList, "");

  const cityList = await City.find({});

  res.render("admin/pages/tour-create", {
    pageTitle: "Tạo tour",
    categoryList: categoryTree,
    cityList: cityList
  });
}

module.exports.trash = async (req, res) => {
  const find = { deleted: true };
  const keyword = req.query.keyword;
  if (typeof keyword === "string" && keyword.trim()) {
    find.slug = new RegExp(escapeRegex(slugify(keyword.trim().slice(0, 100))), "i");
  }
  const pagination = await paginate(Tour, find, req.query);
  const tourList = await Tour.find(find).sort({ deletedAt: -1, _id: -1 })
    .skip(pagination.skip).limit(pagination.limit);

  for (const item of tourList) {
    if (item.createdBy) {
      const infoAccount = await AccountAdmin.findOne({
        _id: item.createdBy
      })
      if (infoAccount) {
        item.createdByFullName = infoAccount.fullName;
      }
    }

    if (item.deletedBy) {
      const infoAccount = await AccountAdmin.findOne({
        _id: item.deletedBy
      })
      if (infoAccount) {
        item.deletedByFullName = infoAccount.fullName;
      }
    }

    item.createdAtFormat = moment(item.createdAt).format("HH:mm - DD/MM/YYYY");
    item.deletedAtFormat = moment(item.deletedAt).format("HH:mm - DD/MM/YYYY");
  }

  res.render("admin/pages/tour-trash", {
    pageTitle: "Thùng rác tour",
    tourList,
    pagination
  });
}

module.exports.createPost = async (req, res) => {
  try {
    if (req.body.position) {
      req.body.position = parseInt(req.body.position);
    } else {
      const totalRecord = await Tour.countDocuments({});
      req.body.position = totalRecord + 1;
    }

    req.body.priceAdult = req.body.priceAdult ? parseInt(req.body.priceAdult) : 0;
    req.body.priceChildren = req.body.priceChildren ? parseInt(req.body.priceChildren) : 0;
    req.body.priceBaby = req.body.priceBaby ? parseInt(req.body.priceBaby) : 0;
    req.body.priceNewAdult = req.body.priceNewAdult ?? req.body.priceAdult;
    req.body.priceNewChildren = req.body.priceNewChildren ?? req.body.priceChildren;
    req.body.priceNewBaby = req.body.priceNewBaby ?? req.body.priceBaby;
    req.body.stockAdult = req.body.stockAdult ? parseInt(req.body.stockAdult) : 0;
    req.body.stockChildren = req.body.stockChildren ? parseInt(req.body.stockChildren) : 0;
    req.body.stockBaby = req.body.stockBaby ? parseInt(req.body.stockBaby) : 0;
    req.body.locations = req.body.locations ? JSON.parse(req.body.locations) : [];
    req.body.departureDate = req.body.departureDate ? new Date(req.body.departureDate) : null;
    req.body.schedules = req.body.schedules ? JSON.parse(req.body.schedules) : [];

    req.body.createdBy = req.account.id;
    req.body.updatedBy = req.account.id;
    if (req.files && req.files.avatar && req.files.avatar.length > 0) {
      req.body.avatar = req.files.avatar[0].path;
    } else {
      req.body.avatar = "";
    }

    if (req.files && req.files.images && req.files.images.length > 0) {
      req.body.images = req.files.images.map(item => item.path);
    } else {
      req.body.images = [];
    }

    const newRecord = new Tour(req.body);
    await newRecord.save();

    res.json({
      code: "success",
      message: "Tạo tour thành công!"
    })
  } catch (error) {
    res.json({
      code: "error",
      message: "Dữ liệu không hợp lệ!"
    })
  }
}

module.exports.edit = async (req, res) => {
  try {
    const id = req.params.id;

    const tourDetail = await Tour.findOne({
      _id: id,
      deleted: false
    })

    if (!tourDetail) {
      res.redirect(`/${pathAdmin}/tour/list`);
      return;
    }

    if (tourDetail.departureDate) {
      tourDetail.departureDateFormat = moment(tourDetail.departureDate).format("YYYY-MM-DD");
    }

    const categoryList = await Category.find({});

    const categoryTree = categoryHelper.buildCategoryTree(categoryList, "");

    const cityList = await City.find({});

    res.render("admin/pages/tour-edit", {
      pageTitle: "Chỉnh sửa tour",
      categoryList: categoryTree,
      tourDetail: tourDetail,
      cityList: cityList
    });
  } catch (error) {
    res.redirect(`/${pathAdmin}/tour/list`);
  }
}

module.exports.editPatch = async (req, res) => {
  try {
    const id = req.params.id;
    const current = await Tour.findOne({ _id: id, deleted: false }).select("images updatedAt priceAdult priceChildren priceBaby priceNewAdult priceNewChildren priceNewBaby stockAdult stockChildren stockBaby");
    if (!current) return res.status(404).json({ code: "error", message: "Tour không tồn tại." });

    const revision = req.body.revision || current.updatedAt;
    if (revision?.valueOf() !== current.updatedAt?.valueOf()) {
      return res.status(409).json({ code: "error", message: "Tour đã thay đổi, có thể do khách vừa đặt chỗ. Hãy tải lại trang." });
    }
    delete req.body.revision;

    if (req.body.position) {
      req.body.position = parseInt(req.body.position);
    } else {
      const totalRecord = await Tour.countDocuments({});
      req.body.position = totalRecord + 1;
    }

    req.body.priceAdult = req.body.priceAdult ? parseInt(req.body.priceAdult) : 0;
    req.body.priceChildren = req.body.priceChildren ? parseInt(req.body.priceChildren) : 0;
    req.body.priceBaby = req.body.priceBaby ? parseInt(req.body.priceBaby) : 0;
    req.body.priceNewAdult = req.body.priceNewAdult ?? req.body.priceAdult;
    req.body.priceNewChildren = req.body.priceNewChildren ?? req.body.priceChildren;
    req.body.priceNewBaby = req.body.priceNewBaby ?? req.body.priceBaby;
    req.body.stockAdult = req.body.stockAdult ? parseInt(req.body.stockAdult) : 0;
    req.body.stockChildren = req.body.stockChildren ? parseInt(req.body.stockChildren) : 0;
    req.body.stockBaby = req.body.stockBaby ? parseInt(req.body.stockBaby) : 0;
    req.body.locations = req.body.locations ? JSON.parse(req.body.locations) : [];
    req.body.departureDate = req.body.departureDate ? new Date(req.body.departureDate) : null;
    req.body.schedules = req.body.schedules ? JSON.parse(req.body.schedules) : [];
    req.body.updatedBy = req.account.id;
    req.body.avatar = req.file ? req.file.path : "";
    if (req.files && req.files.avatar && req.files.avatar.length > 0) {
      req.body.avatar = req.files.avatar[0].path;
    } else {
      delete req.body.avatar;
    }

    const uploaded = (req.files?.images || []).map(item => item.path);
    const retained = req.body.retainedImages === undefined
      ? current.images || []
      : [...new Set(JSON.parse(req.body.retainedImages))].filter(image => current.images?.includes(image));
    delete req.body.retainedImages;
    delete req.body.images;
    if (retained.length + uploaded.length > 10) {
      return res.status(400).json({ code: "error", message: "Mỗi tour được lưu tối đa 10 ảnh." });
    }
    req.body.images = [...retained, ...uploaded];

    const changed = key => Object.hasOwn(req.body, key) && req.body[key] !== current[key];
    const fields = [
      ...(passengers.some(group => changed("price" + group) || changed("priceNew" + group)) ? ["giá"] : []),
      ...(passengers.some(group => changed("stock" + group)) ? ["số chỗ"] : []),
    ];
    const modifications = { $set: req.body };
    if (fields.length) modifications.$push = { operations: operation(req.account, "Cập nhật tour", fields.join(", ")) };
    const result = await Tour.updateOne({ _id: id, deleted: false, updatedAt: current.updatedAt }, modifications);
    if (!result.matchedCount) {
      return res.status(409).json({ code: "error", message: "Tour vừa thay đổi. Hãy tải lại trang trước khi lưu." });
    }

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

module.exports.deletePatch = async (req, res) => {
  try {
    const id = req.params.id;

    await Tour.updateOne({
      _id: id,
    }, {
      deleted: true,
      deletedAt: Date.now(),
      deletedBy: req.account.id
    });

    res.json({
      code: "success",
      message: "Xoá tour thành công!"
    })
  } catch (error) {
    res.json({
      code: "error",
      message: "Dữ liệu không hợp lệ!"
    })
  }
}

module.exports.undoPatch = async (req, res) => {
  try {
    const id = req.params.id;

    await Tour.updateOne({
      _id: id, deleted: true,
    }, {
      deleted: false,
    });

    res.json({
      code: "success",
      message: "Đã khôi phục!"
    })
  } catch (error) {
    res.json({
      code: "error",
      message: "Dữ liệu không hợp lệ!"
    })
  }
}

module.exports.destroyDelete = async (req, res) => {
  try {
    const id = req.params.id;

    await Tour.deleteOne({
      _id: id, deleted: true,
    });

    res.json({
      code: "success",
      message: "Đã xoá vĩnh viễn!"
    })
  } catch (error) {
    res.json({
      code: "error",
      message: "Dữ liệu không hợp lệ!"
    })
  }
}

module.exports.changeMultiPatch = async (req, res) => {
  try {
    const { value, ids } = req.body;

    switch (value) {
      case "active":
      case "inactive":
        await Tour.updateMany({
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
        await Tour.updateMany({
          _id: { $in: ids }, deleted: false
        }, {
          deleted: true,
          deletedAt: Date.now(),
          deletedBy: req.account.id
        })
        res.json({
          code: "success",
          message: "Đã xoá thành công!"
        })
        break;
      case "undo":
        await Tour.updateMany({
          _id: { $in: ids }, deleted: true
        }, {
          deleted: false
        })
        res.json({
          code: "success",
          message: "Đã khôi phục thành công!"
        })
        break;
      case "destroy":
        await Tour.deleteMany({
          _id: { $in: ids }, deleted: true
        })
        res.json({
          code: "success",
          message: "Đã xoá vĩnh viễn!"
        })
        break;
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