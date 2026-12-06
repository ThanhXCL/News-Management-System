const AccountAdmin = require("../../models/account-admin.model");
const Order = require("../../models/order.model");

const { formatOrder } = require("../../helpers/order-view.helper");

module.exports.dashboard = async (req, res) => {
  const [totalAdmin, [totals], recentOrders] = await Promise.all([
    AccountAdmin.countDocuments({ deleted: false }),
    Order.aggregate([
      { $match: { deleted: false } },
      { $group: { _id: null, totalOrder: { $sum: 1 }, totalRevenue: { $sum: "$total" } } },
    ]),
    req.permissions.includes("order-view")
      ? Order.find({ deleted: false }).sort({ createdAt: -1, _id: -1 }).limit(5)
      : [],
  ]);

  res.render("admin/pages/dashboard", {
    pageTitle: "Tổng quan",
    overview: { totalAdmin, totalOrder: totals?.totalOrder || 0, totalRevenue: totals?.totalRevenue || 0 },
    recentOrders: recentOrders.map(formatOrder),
  });
}

module.exports.revenueChartPost = async (req, res) => {
  const { currentMonth, currentYear, prevMonth, prevYear, arrayDay } = req.body;
  const within = (value, min, max) => Number.isInteger(Number(value)) && Number(value) >= min && Number(value) <= max;
  if (![currentMonth, prevMonth].every(value => within(value, 1, 12)) ||
      ![currentYear, prevYear].every(value => within(value, 1900, 2200)) ||
      !Array.isArray(arrayDay) || arrayDay.length > 31 || !arrayDay.every(value => within(value, 1, 31))) {
    return res.status(400).json({ code: "error", message: "Tháng hoặc ngày không hợp lệ." });
  }

  // Truy vấn tất cả đơn hàng trong tháng hiện tại
  const orderListCurrentMonth = await Order
    .find({
      deleted: false,
      createdAt: {
        $gte: new Date(currentYear, currentMonth - 1, 1),
        $lt: new Date(currentYear, currentMonth, 1)
      }
    })

  // Truy vấn tất cả đơn hàng trong tháng trước 
  const orderListPrevMonth = await Order
    .find({
      deleted: false,
      createdAt: {
        $gte: new Date(prevYear, prevMonth - 1, 1),
        $lt: new Date(prevYear, prevMonth, 1)
      }
    })

  // Tạo mảng doanh thu theo từng ngày 
  const dataCurrentMonth = [];
  const dataPrevMonth = [];

  for (const day of arrayDay) {
    // Tính doanh thu từng ngày của tháng hiện tại
    let revenueCurrent = 0;
    for (const order of orderListCurrentMonth) {
      const orderDay = new Date(order.createdAt).getDate();
      if (day == orderDay) {
        revenueCurrent += order.total;
      }
    }
    dataCurrentMonth.push(revenueCurrent);

    // Tính doanh thu từng ngày của tháng trước 
    let revenuePrev = 0;
    for (const order of orderListPrevMonth) {
      const orderDay = new Date(order.createdAt).getDate();
      if (day == orderDay) {
        revenuePrev += order.total;
      }
    }
    dataPrevMonth.push(revenuePrev);
  }

  res.json({
    code: "success",
    message: "Thành công!",
    dataCurrentMonth: dataCurrentMonth,
    dataPrevMonth: dataPrevMonth
  })
}