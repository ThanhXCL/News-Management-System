const Order = require("../../models/order.model");
const City = require("../../models/city.model");
const { paymentMethodList, paymentStatusList, statusList, pathAdmin } = require("../../config/variable.config");
const moment = require("moment");
const { availableMethods, onlineMethods } = require("../../helpers/payment-method.helper");

const { dateRange, escapeRegex } = require("../../helpers/list-filter.helper");
const { paginate } = require("../../helpers/pagination.helper");
const { formatOrder } = require("../../helpers/order-view.helper");
const releaseStock = require("../../helpers/release-stock.helper");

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
      paymentMethodList: paymentMethodList.filter(method =>
        method.value === orderDetail.paymentMethod || (!onlineMethods.has(method.value) && availableMethods()[method.value])),
      gatewayPayment: onlineMethods.has(orderDetail.paymentMethod),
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

    const nextOrder = { ...req.body, updatedBy: req.account.id };
    if (onlineMethods.has(order.paymentMethod)) {
      if (order.paymentMethod !== nextOrder.paymentMethod) {
        return res.status(400).json({ code: "error", message: "Phương thức của đơn thanh toán trực tuyến được giữ theo giao dịch gốc." });
      }
      delete nextOrder.paymentStatus;
      delete nextOrder.paymentMethod;
    } else if (onlineMethods.has(nextOrder.paymentMethod) ||
      (nextOrder.paymentMethod !== order.paymentMethod && !availableMethods()[nextOrder.paymentMethod])) {
      return res.status(400).json({ code: "error", message: "Phương thức thanh toán không khả dụng cho đơn này." });
    }

    if (order.status === "cancel" && nextOrder.status !== "cancel") {
      return res.status(409).json({ code: "error", message: "Đơn đã hủy không thể mở lại. Hãy tạo đơn mới nếu khách đặt lại." });
    }
    if (order.status !== "cancel" && nextOrder.status === "cancel" &&
      (onlineMethods.has(order.paymentMethod) || order.paymentStatus === "paid" || nextOrder.paymentStatus === "paid")) {
      return res.status(409).json({ code: "error", message: "Cần đối soát giao dịch trước khi hủy đơn đã thanh toán hoặc thanh toán qua cổng." });
    }

    const changes = { $set: nextOrder };
    if (nextOrder.paymentStatus === "paid" && order.paymentStatus !== "paid") nextOrder.paidAt = new Date();
    if (nextOrder.paymentStatus === "unpaid" && order.paymentStatus === "paid") changes.$unset = { paidAt: 1 };
    const result = await Order.updateOne({ _id: order.id, deleted: false, updatedAt: order.updatedAt }, changes);
    if (!result.matchedCount) return res.status(409).json({ code: "error", message: "Đơn vừa được cập nhật. Hãy tải lại trang." });
    if (nextOrder.status === "cancel") await releaseStock(order);

    res.json({
      code: "success",
      message: "Cập nhật đơn hàng thành công!"
    })
  } catch (error) {
    console.error("Không cập nhật được đơn hàng:", error.name);
    res.status(500).json({ code: "error", message: "Chưa hoàn tất cập nhật. Hãy tải lại đơn và thử lưu lại." });
  }
}