const Order = require("../../models/order.model");
const { statusList } = require("../../config/variable.config");
const { displayOrderCode, orderCodeSearch } = require("../../helpers/order-view.helper");
const { displayDate } = require("../../helpers/operations.helper");
const { lookupCodePattern, savedOrders, rememberOrder, forgetOrders, savedOrderPath } =
  require("../../helpers/guest-order.helper");
const { renderReceipt } = require("./order.controller");
const attempts = new Map();
const maxAttempts = 12;
const windowMs = 10 * 60 * 1000;

async function render(req, res, extra = {}, status = 200) {
  const ids = savedOrders(req);
  const orders = ids.length ? await Order.find({ _id: { $in: ids }, deleted: false })
    .select("code lookupCode status createdAt items.name").sort({ createdAt: -1, _id: -1 }).lean() : [];
  const history = orders.map(order => ({
    code: displayOrderCode(order.code, order.lookupCode),
    url: savedOrderPath(String(order._id)),
    date: displayDate(order.createdAt),
    names: (order.items || []).map(item => item.name).filter(Boolean).join(" · "),
    status: statusList.find(state => state.value === order.status)?.label,
  }));
  return res.status(status).set("Cache-Control", "no-store").render("client/pages/order-lookup", {
    pageTitle: "Tra cứu đơn đặt tour", history, ...extra,
  });
}

module.exports.form = (req, res) => render(req, res);

module.exports.saved = async (req, res) => {
  const { id } = req.params;
  const order = savedOrders(req).includes(id) && await Order.findOne({ _id: id, deleted: false });
  if (!order) return render(req, res, { message: "Đơn này chưa được lưu trên trình duyệt. Bạn có thể nhập mã đơn và số điện thoại để tra cứu." }, 404);
  return renderReceipt(req, res, order, true);
};

module.exports.forget = (req, res) => {
  forgetOrders(req, res);
  return res.redirect(303, "/order/lookup");
};

module.exports.lookup = async (req, res) => {
  const now = Date.now();
  const ip = req.ip;
  if (!attempts.has(ip) || attempts.get(ip).until <= now) {
    for (const [key, entry] of attempts) if (entry.until <= now) attempts.delete(key);
    if (attempts.size >= 5000) return render(req, res, { message: "Tra cứu đang bận. Vui lòng thử lại sau." }, 429);
    attempts.set(ip, { count: 0, until: now + windowMs });
  }
  if (++attempts.get(ip).count > maxAttempts) {
    return render(req, res, { message: "Bạn đã tra cứu quá nhiều lần. Vui lòng thử lại sau 10 phút." }, 429);
  }
  const body = req.body || {};
  const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim().replace(/[\s.()-]/g, "") : "";
  const message = "Không tìm thấy đơn khớp với mã và số điện thoại.";
  const storedCode = orderCodeSearch(code);
  const shortCode = lookupCodePattern.test(code);
  if ((!shortCode && !/^(?:OD[0-9A-F]{1,24}|DEMO-\d{4})$/.test(storedCode)) || !/^\+?\d{8,15}$/.test(phone)) {
    return render(req, res, { code, message }, 404);
  }
  const local = phone.replace(/^(?:\+?84|0)/, "");
  const variants = [...new Set([phone, local, "0" + local, "+84" + local, "84" + local])];
  const identity = shortCode ? { lookupCode: code } : { code: storedCode };
  const order = await Order.findOne({ ...identity, phone: { $in: variants }, deleted: false });
  if (!order) return render(req, res, { code, message }, 404);
  rememberOrder(req, res, order.id);
  return renderReceipt(req, res, order, true);
};
