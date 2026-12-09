module.exports.pathAdmin = "admin";

module.exports.permissionList = [
  {
    label: "Xem trang Tổng quan",
    value: "dashboard-view"
  },
  {
    label: "Xem danh mục",
    value: "category-view"
  },
  {
    label: "Tạo danh mục",
    value: "category-create"
  },
  {
    label: "Sửa danh mục",
    value: "category-edit"
  },
  {
    label: "Xóa danh mục",
    value: "category-delete"
  },
  {
    label: "Thùng rác danh mục",
    value: "category-trash"
  },
  {
    label: "Xem tour",
    value: "tour-view"
  },
  {
    label: "Tạo tour",
    value: "tour-create"
  },
  {
    label: "Sửa tour",
    value: "tour-edit"
  },
  {
    label: "Xóa tour",
    value: "tour-delete"
  },
  {
    label: "Thùng rác tour",
    value: "tour-trash"
  },
  { label: "Xem đợt khởi hành", value: "departure-view" },
  { label: "Tạo và sửa đợt khởi hành", value: "departure-edit" },
  { label: "Xem báo cáo theo đợt", value: "departure-report-view" },
  { label: "Xem đơn hàng", value: "order-view" },
  { label: "Cập nhật đơn hàng", value: "order-edit" },
  { label: "Xem người dùng", value: "user-view" },
  { label: "Xem yêu cầu liên hệ", value: "contact-request-view" },
  { label: "Xem danh sách đăng ký nhận tin", value: "newsletter-view" },
  { label: "Quản lý thông tin website", value: "website-manage" },
  { label: "Quản lý tài khoản quản trị", value: "account-manage" },
  { label: "Quản lý nhóm quyền", value: "role-manage" },
];

module.exports.paymentMethodList = [
  {
    label: "Tiền mặt",
    value: "money"
  },
  {
    label: "Chuyển khoản",
    value: "bank"
  },
  {
    label: "Ví MoMo",
    value: "momo"
  },
  {
    label: "VNPay",
    value: "vnpay"
  },
  {
    label: "Zalo Pay",
    value: "zalopay"
  },
]

module.exports.paymentStatusList = [
  { label: "Chưa thanh toán", value: "unpaid" },
  { label: "Đã cọc / thu một phần", value: "partial" },
  { label: "Đã thanh toán", value: "paid" },
];

module.exports.statusList = [
  { label: "Đã xác nhận", value: "confirmed", color: "blue" },
  { label: "Đang thực hiện", value: "in_progress", color: "blue" },
  {
    label: "Chờ xác nhận",
    value: "initial",
    color: "orange"
  },
  {
    label: "Hoàn thành",
    value: "done",
    color: "green"
  },
  {
    label: "Đã huỷ",
    value: "cancel",
    color: "red"
  },
]
module.exports.contactTopics = {
  booking: "Tư vấn và đặt tour",
  existing: "Hỗ trợ đơn đã đặt",
  payment: "Thanh toán và hoàn tiền",
  other: "Nội dung khác",
};
