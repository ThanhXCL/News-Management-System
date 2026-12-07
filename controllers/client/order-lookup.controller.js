const Order = require("../../models/order.model");
const { renderReceipt } = require("./order.controller");
const attempts = new Map();
const maxAttempts = 12;
const windowMs = 10 * 60 * 1000;

function render(res, extra = {}, status = 200) {
  res.set("Cache-Control", "no-store");
  return res.status(status).render("client/pages/order-lookup", { pageTitle: "Tra cứu đơn đặt tour", ...extra });
}

module.exports.form = (req, res) => render(res);

module.exports.lookup = async (req, res) => {
  const now = Date.now();
  const ip = req.ip;
  if (!attempts.has(ip) || attempts.get(ip).until <= now) {
    for (const [key, entry] of attempts) if (entry.until <= now) attempts.delete(key);
    if (attempts.size >= 5000) return render(res, { message: "Tra cứu đang bận. Vui lòng thử lại sau." }, 429);
    attempts.set(ip, { count: 0, until: now + windowMs });
  }
  if (++attempts.get(ip).count > maxAttempts) {
    return render(res, { message: "Bạn đã tra cứu quá nhiều lần. Vui lòng thử lại sau 10 phút." }, 429);
  }
  const body = req.body || {};
  const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim().replace(/[\s.()-]/g, "") : "";
  const message = "Không tìm thấy đơn khớp với mã và số điện thoại.";
  if (!/^(?:OD[0-9A-F]{1,24}|DEMO-\d{4})$/.test(code) || !/^\+?\d{8,15}$/.test(phone)) {
    return render(res, { code, message }, 404);
  }
  const local = phone.replace(/^(?:\+?84|0)/, "");
  const variants = [...new Set([phone, local, "0" + local, "+84" + local, "84" + local])];
  const order = await Order.findOne({ code, phone: { $in: variants }, deleted: false });
  if (!order) return render(res, { code, message }, 404);
  return renderReceipt(req, res, order, true);
};
