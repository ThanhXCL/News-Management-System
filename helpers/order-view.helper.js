const moment = require("moment");
const { paymentMethodList, paymentStatusList, statusList } = require("../config/variable.config");

function formatOrder(order) {
  const date = moment(order.createdAt).utcOffset(7);
  return {
    ...order.toObject(),
    id: order.id,
    paymentMethodName: paymentMethodList.find(item => item.value === order.paymentMethod)?.label || "—",
    paymentStatusName: paymentStatusList.find(item => item.value === order.paymentStatus)?.label || "—",
    statusInfo: statusList.find(item => item.value === order.status) || { label: "—", color: "orange" },
    createdAtTime: date.isValid() ? date.format("HH:mm") : "—",
    createdAtDate: date.isValid() ? date.format("DD/MM/YYYY") : "—",
  };
}

module.exports = { formatOrder };
