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
  { label: "Xem đơn hàng", value: "order-view" },
  { label: "Cập nhật đơn hàng", value: "order-edit" },
  { label: "Xem người dùng", value: "user-view" },
  { label: "Xem thông tin liên hệ", value: "contact-view" },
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
    label: "Ví momo",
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
  {
    label: "Chưa thanh toán",
    value: "unpaid"
  },
  {
    label: "Đã thanh toán",
    value: "paid"
  },
]

module.exports.paymentStatusList = [
  {
    label: "Chưa thanh toán",
    value: "unpaid"
  },
  {
    label: "Đã thanh toán",
    value: "paid"
  },
]

module.exports.statusList = [
  {
    label: "Khởi tạo",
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