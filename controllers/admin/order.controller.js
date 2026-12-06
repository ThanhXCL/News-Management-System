const Order = require("../../models/order.model");
const City = require("../../models/city.model");
const { paymentMethodList, paymentStatusList, statusList, pathAdmin } = require("../../config/variable.config");
const moment = require("moment");

const { dateRange, escapeRegex } = require("../../helpers/list-filter.helper");
const { paginate } = require("../../helpers/pagination.helper");
const { formatOrder } = require("../../helpers/order-view.helper");

module.exports.list = async (req, res) => {
  const query = req.query;
  const find = { deleted: false };
  for (const [key, options] of [["status", statusList], ["paymentMethod", paymentMethodList], ["paymentStatus", paymentStatusList]]) {
    if (options.some(option => option.value === query[key])) find[key] = query[key];
  }
  const createdAt = dateRange(query.startDate, query.endDate);
  if (createdAt) find.createdAt = createdAt;
  if (typeof query.keyword === "string" && query.keyword.trim()) {
    const search = new RegExp(escapeRegex(query.keyword.trim().slice(0, 100)), "i");
    find.$or = [{ code: search }, { phone: search }, { fullName: search }];
  }
  const pagination = await paginate(Order, find, query);
  const orders = await Order.find(find).sort({ createdAt: -1, _id: -1 }).skip(pagination.skip).limit(pagination.limit);
  res.render("admin/pages/order-list", {
    pageTitle: "Quản lý đơn hàng",
    orderList: orders.map(formatOrder),
    paymentMethodList,
    paymentStatusList,
    pagination,
  });
}

module.exports.edit = async (req, res) => {
  try {
    const id = req.params.id;

    const orderDetail = await Order.findOne({
      _id: id,
      deleted: false
    })

    if (!orderDetail) {
      res.redirect(`/${pathAdmin}/order/list`);
      return;
    }

    orderDetail.createdAtFormat = moment(orderDetail.createdAt).format("YYYY-MM-DDTHH:mm");

    for (const item of orderDetail.items) {
      item.departureDateFormat = moment(item.departureDate).format("DD/MM/YYYY");
      const city = await City.findOne({
        _id: item.locationFrom
      })
      item.cityName = city?.name || "—";
    }

    res.render("admin/pages/order-edit", {
      pageTitle: `Đơn hàng: ${orderDetail.code}`,
      orderDetail: orderDetail,
      paymentMethodList: paymentMethodList,
      paymentStatusList: paymentStatusList,
      statusList: statusList
    });
  } catch (error) {
    res.redirect(`/${pathAdmin}/order/list`);
  }
}

module.exports.editPatch = async (req, res) => {
  try {
    const order = await Order.findOne({ _id: req.params.id, deleted: false });
    if (!order) return res.status(404).json({ code: "error", message: "Đơn hàng không tồn tại." });

    if (order.paymentMethod === "momo" || req.body.paymentMethod === "momo") {
      if (order.paymentMethod !== req.body.paymentMethod || order.paymentStatus !== req.body.paymentStatus) {
        return res.status(400).json({ code: "error", message: "Trạng thái thanh toán MoMo được cập nhật tự động." });
      }
      delete req.body.paymentStatus;
      delete req.body.paymentMethod;
    }
    await Order.updateOne({ _id: order.id, deleted: false, paymentMethod: order.paymentMethod },
      { $set: { ...req.body, updatedBy: req.account.id } });

    res.json({
      code: "success",
      message: "Cập nhật đơn hàng thành công!"
    })
  } catch (error) {
    res.json({
      code: "error",
      message: "Dữ liệu không hợp lệ!"
    })
  }
}