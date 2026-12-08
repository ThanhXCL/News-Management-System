const Order = require("../../models/order.model");
const { isObjectIdOrHexString } = require("mongoose");
const Account = require("../../models/account-admin.model");
const City = require("../../models/city.model");
const { paymentMethodList, paymentStatusList, statusList, pathAdmin } = require("../../config/variable.config");
const moment = require("moment");
const { availableMethods, onlineMethods, isLocalPayment } = require("../../helpers/payment-method.helper");

const { phone } = require("../../validates/request.validate");
const { dateRange, escapeRegex } = require("../../helpers/list-filter.helper");
const { paginate } = require("../../helpers/pagination.helper");
const { formatOrder, formatOrders, setOrderTourImages, displayOrderCode, orderCodeSearch, displayOrderNote } = require("../../helpers/order-view.helper");
const { allowedStatuses } = require("../../helpers/order-status.helper");
const { activeHoldFilter } = require("../../helpers/order-hold.helper");
const releaseStock = require("../../helpers/release-stock.helper");
const { paidBalance, displayDate, operation, passengers } = require("../../helpers/operations.helper");
const Departure = require("../../models/departure.model");

module.exports.list = async (req, res) => {
  const query = req.query;
  const find = { deleted: false };
  for (const [key, options] of [["status", statusList], ["paymentMethod", paymentMethodList], ["paymentStatus", paymentStatusList]]) {
    if (options.some(option => option.value === query[key])) find[key] = query[key];
  }
  const createdAt = dateRange(query.startDate, query.endDate);
  if (createdAt) find.createdAt = createdAt;
  if (typeof query.keyword === "string" && query.keyword.trim()) {
    const keyword = query.keyword.trim().slice(0, 100);
    const search = new RegExp(escapeRegex(keyword), "i");
    const codeSearch = new RegExp(escapeRegex(orderCodeSearch(keyword)), "i");
    find.$or = [{ code: codeSearch }, { lookupCode: search }, { phone: search }, { fullName: search }];
  }
  const pagination = await paginate(Order, find, query);
  if (pagination.canonicalLink) return res.redirect(pagination.canonicalLink);
  const orders = await Order.find(find).sort({ createdAt: -1, _id: -1 }).skip(pagination.skip).limit(pagination.limit);
  res.render("admin/pages/order-list", {
    pageTitle: "Quản lý đơn hàng",
    orderList: await formatOrders(orders),
    paymentMethodList,
    paymentStatusList,
    statusList,
    pagination,
  });
}

async function orderCities(items) {
  const cityIds = [...new Set(items.map(item => item.locationFrom).filter(isObjectIdOrHexString))];
  const cities = await City.find({ _id: { $in: cityIds } }).select("name").lean();
  const names = new Map(cities.map(city => [String(city._id), city.name]));
  for (const item of items) {
    item.departureDateFormat = displayDate(item.departureDate);
    item.cityName = names.get(String(item.locationFrom)) || "—";
  }
}

module.exports.detail = async (req, res) => {
  res.set("Cache-Control", "no-store");
  const { id } = req.params;
  const document = isObjectIdOrHexString(id) && await Order.findOne({ _id: id, deleted: false });
  if (!document) {
    return res.status(404).render("admin/pages/error-404", { pageTitle: "Không tìm thấy đơn hàng" });
  }

  const order = formatOrder(document);
  const operations = [...(order.operations || [])].reverse();
  const actorIds = [...new Set(operations.map(entry => entry.actor).filter(isObjectIdOrHexString))];
  const [actors] = await Promise.all([
    Account.find({ _id: { $in: actorIds } }).select("fullName").lean(),
    orderCities(order.items),
    setOrderTourImages([order]),
  ]);
  const actorNames = new Map(actors.map(actor => [String(actor._id), actor.fullName]));
  res.render("admin/pages/order-detail", {
    pageTitle: "Chi tiết đơn " + order.displayCode,
    order,
    localPayment: isLocalPayment(order),
    displayDate,
    payment: paidBalance(order),
    passengerGroups: passengers.map((key, index) => ({ key, label: ["Người lớn", "Trẻ em", "Em bé"][index] })),
    entries: [...(order.paymentEntries || [])].reverse(),
    operations: operations.map(entry => ({
      ...entry,
      actorName: entry.actor ? actorNames.get(String(entry.actor)) || "Tài khoản đã lưu trữ" : "Hệ thống",
    })),
  });
};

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

    await Promise.all([orderCities(orderDetail.items), setOrderTourImages([orderDetail])]);

    res.render("admin/pages/order-edit", {
      pageTitle: "Đơn hàng " + displayOrderCode(orderDetail.code, orderDetail.lookupCode),
      displayCode: displayOrderCode(orderDetail.code, orderDetail.lookupCode),
      displayNote: displayOrderNote(orderDetail),
      orderDetail: orderDetail,
      localPayment: isLocalPayment(orderDetail),
      paymentMethodList: paymentMethodList.filter(method =>
        method.value === orderDetail.paymentMethod || (!onlineMethods.has(method.value) && availableMethods()[method.value])),
      gatewayPayment: onlineMethods.has(orderDetail.paymentMethod),
      ledgerManaged: Boolean(orderDetail.paymentEntries?.length),
      payment: paidBalance(orderDetail),
      paymentFeedback: req.query.payment,
      displayDate,
      paymentStatusList: paymentStatusList.filter(item => item.value !== "partial" || orderDetail.paymentStatus === "partial"),
      statusList: statusList.filter(status => allowedStatuses(orderDetail).includes(status.value))
    });
  } catch (error) {
    res.redirect(`/${pathAdmin}/order/list`);
  }
}

module.exports.editPatch = async (req, res) => {
  try {
    const order = await Order.findOne({ _id: req.params.id, deleted: false });
    if (!order) return res.status(404).json({ code: "error", message: "Đơn hàng không tồn tại." });

    const { revision, ...fields } = req.body;
    if (revision && revision !== order.updatedAt.toISOString()) {
      return res.status(409).json({ code: "error", message: "Đơn đã thay đổi kể từ lúc bạn mở trang. Hãy tải lại trước khi lưu." });
    }
    if (fields.phone !== order.phone && phone.validate(fields.phone).error) {
      return res.status(400).json({ code: "error", message: "Số điện thoại mới không đúng định dạng." });
    }
    const nextOrder = { ...fields, updatedBy: req.account.id };
    const ledgerManaged = Boolean(order.paymentEntries?.length);
    if (!ledgerManaged && nextOrder.paymentStatus === "partial") {
      return res.status(400).json({ code: "error", message: "Hãy ghi số tiền thực nhận trong sổ thu và hoàn tiền." });
    }
    if (ledgerManaged) {
      if (order.paymentMethod !== nextOrder.paymentMethod || order.paymentStatus !== nextOrder.paymentStatus) {
        return res.status(400).json({ code: "error", message: "Đơn đã có sổ thanh toán. Hãy ghi nhận thu hoặc hoàn tiền trong sổ." });
      }
      delete nextOrder.paymentMethod;
      delete nextOrder.paymentStatus;
    }
    if (onlineMethods.has(order.paymentMethod)) {
      if (!ledgerManaged && order.paymentMethod !== nextOrder.paymentMethod) {
        return res.status(400).json({ code: "error", message: "Phương thức của đơn thanh toán trực tuyến được giữ theo giao dịch gốc." });
      }
      delete nextOrder.paymentStatus;
      delete nextOrder.paymentMethod;
    } else if (!ledgerManaged && (onlineMethods.has(nextOrder.paymentMethod) ||
      (nextOrder.paymentMethod !== order.paymentMethod && !availableMethods()[nextOrder.paymentMethod]))) {
      return res.status(400).json({ code: "error", message: "Phương thức thanh toán không khả dụng cho đơn này." });
    }

    const changingStatus = order.status !== nextOrder.status;
    if (!allowedStatuses(order).includes(nextOrder.status)) {
      return res.status(409).json({ code: "error", message: "Không thể chuyển trực tiếp sang trạng thái này." });
    }
    const paymentAfterEdit = nextOrder.paymentStatus || order.paymentStatus;
    if (nextOrder.status === "done" && paymentAfterEdit !== "paid" && order.total > 0 &&
        (changingStatus || paymentAfterEdit !== order.paymentStatus)) {
      return res.status(409).json({ code: "error", message: "Cần thu đủ tiền trước khi hoàn thành đơn." });
    }
    if (changingStatus && nextOrder.status === "confirmed" && onlineMethods.has(order.paymentMethod) &&
        paidBalance(order).balance > 0) {
      return res.status(409).json({ code: "error", message: "Cần nhận thanh toán trước khi xác nhận đơn trực tuyến." });
    }
    if (order.status === "cancel" && nextOrder.paymentStatus === "paid" && order.paymentStatus !== "paid") {
      return res.status(409).json({ code: "error", message: "Không thể ghi thu cho đơn đã hủy." });
    }
    if (order.status !== "cancel" && nextOrder.status === "cancel" &&
      (paidBalance(order).paid > 0 || nextOrder.paymentStatus === "paid" ||
        (onlineMethods.has(order.paymentMethod) && !ledgerManaged && order.paymentStatus !== "unpaid"))) {
      return res.status(409).json({ code: "error", message: "Cần đối soát giao dịch trước khi hủy đơn đã thanh toán hoặc thanh toán qua cổng." });
    }

    if (order.status !== "cancel" && nextOrder.status === "cancel") {
      const departureIds = order.items.map(item => item.departureId).filter(Boolean);
      if (await Departure.exists({ _id: { $in: departureIds }, status: "completed" })) {
        return res.status(409).json({ code: "error", message: "Đơn thuộc đợt đã hoàn thành. Có thể ghi nhận hoàn tiền trong sổ thanh toán." });
      }
    }
    const labels = { fullName: "tên khách", phone: "số điện thoại", note: "ghi chú",
      status: "trạng thái đơn", paymentStatus: "trạng thái thanh toán", paymentMethod: "phương thức thanh toán" };
    const changed = Object.keys(labels).filter(key => Object.hasOwn(nextOrder, key) && (nextOrder[key] ?? "") !== (order[key] ?? ""));
    const changes = { $set: nextOrder };
    if (changed.length) {
      const action = nextOrder.status === "cancel" && order.status !== "cancel" ? "Hủy đơn hàng" : "Cập nhật đơn hàng";
      const summary = changed.map(key => key === "status" ?
        labels[key] + " → " + (statusList.find(state => state.value === nextOrder.status)?.label || "—") : labels[key]).join(", ");
      changes.$push = { operations: operation(req.account, action, summary) };
    }
    if (nextOrder.paymentStatus === "paid" && order.paymentStatus !== "paid") nextOrder.paidAt = new Date();
    if (nextOrder.paymentStatus === "unpaid" && order.paymentStatus === "paid") changes.$unset = { paidAt: 1 };
    const hold = order.status === "initial" && order.paymentStatus === "unpaid" && nextOrder.status !== "cancel"
      ? activeHoldFilter() : {};
    const result = await Order.updateOne({ _id: order.id, deleted: false, updatedAt: order.updatedAt, ...hold }, changes);
    if (!result.matchedCount) return res.status(409).json({ code: "error", message: "Đơn vừa thay đổi hoặc đã hết thời gian giữ chỗ. Hãy tải lại trang." });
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