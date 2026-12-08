const { availableMethods, vnpayLocalEnabled } = require("../../helpers/payment-method.helper");
const { mockEnabled } = require("../../helpers/momo.helper");
const { paymentMethodList } = require("../../config/variable.config");
const { aiTourReply } = require("../../helpers/tour-chat-ai.helper");
const { tourMatches, unaccent } = require("../../helpers/tour-chat.helper");

const attempts = new Map();
const maxMessage = 500;
const support = { label: "Liên hệ hỗ trợ", path: "/contact" };
const lookup = { label: "Tra cứu đơn", path: "/order/lookup" };
const catalog = { label: "Xem tất cả tour", path: "/search" };
const guide = { label: "Cẩm nang đặt tour", path: "/cam-nang" };

function rateAllowed(ip, now = Date.now()) {
  let entry = attempts.get(ip);
  if (!entry || entry.until <= now) {
    if (attempts.size >= 1024) {
      for (const [key, value] of attempts) if (value.until <= now) attempts.delete(key);
      if (attempts.size >= 1024) return false;
    }
    entry = { until: now + 60_000, count: 0 };
    attempts.set(ip, entry);
  }
  return ++entry.count <= 10;
}

function paymentReply() {
  const enabled = availableMethods();
  const methods = paymentMethodList.filter(method => enabled[method.value]).map(method => method.label);
  const note = mockEnabled() || vnpayLocalEnabled()
    ? " Một số lựa chọn trên môi trường cục bộ chỉ xác nhận kết quả và không thu tiền." : "";
  return "Các phương thức hiện có gồm " + methods.join(", ") + "." + note +
    " Bạn sẽ thấy lựa chọn khả dụng khi đặt tour trong giỏ hàng.";
}

module.exports.reply = async (req, res) => {
  res.set("Cache-Control", "no-store");
  const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  if (!message || message.length > maxMessage) {
    return res.status(400).json({ message: "Vui lòng nhập câu hỏi từ 1 đến 500 ký tự." });
  }
  if (!rateAllowed(req.ip)) {
    res.set("Retry-After", "60");
    return res.status(429).json({ message: "Bạn đang gửi hơi nhanh. Vui lòng chờ một lát rồi hỏi tiếp." });
  }
  const text = unaccent(message);
  const respond = (reply, links, tours = [], mode = "catalog") => res.json({ reply, links, tours, mode });
  if (/tra cuu|ma don|quen ma|don hang|don da dat|don cua (toi|minh|em)|kiem tra don/.test(text)) {
    return respond("Bạn có thể xem đơn đã lưu trên trình duyệt hoặc nhập mã đơn và số điện thoại ở trang tra cứu.", [lookup, support]);
  }
  if (/hoan tien|huy don|doi lich|lien he|hotline/.test(text)) {
    return respond("Việc đổi lịch, hủy đơn hoặc hoàn tiền cần được hỗ trợ theo từng đơn. Bạn có thể gửi yêu cầu tại trang liên hệ.", [support, lookup]);
  }
  if (/thanh toan|phuong thuc|vnpay|mo ?mo|chuyen khoan/.test(text)) {
    return respond(paymentReply(), [guide]);
  }

  const earlier = Array.isArray(req.body.earlier) ? req.body.earlier.slice(-2)
    .filter(turn => typeof turn === "string" && turn.length <= maxMessage) : [];
  const { cards, hasRequestedTour, budget } = await tourMatches(message, { earlier, tourSlug: req.body.tourSlug });
  if (!cards.length) {
    const reply = budget !== null
      ? "Chưa tìm thấy tour còn chỗ phù hợp với mức giá bạn hỏi. Bạn muốn thử mức giá hoặc điểm đến khác không?"
      : "Chưa tìm thấy lịch còn chỗ phù hợp. Bạn có thể cho mình tên điểm đến khác hoặc xem các tour đang mở bán.";
    return respond(reply, [catalog, support]);
  }
  const tours = cards.map(({ overview, ...card }) => card);
  const ai = await aiTourReply(message, cards);
  const fallback = hasRequestedTour || budget !== null
    ? "Đây là các tour còn chỗ phù hợp với câu hỏi của bạn. Mỗi thẻ hiện giá người lớn và lịch gần nhất tìm được."
    : "Bạn muốn đi đâu hoặc dự trù bao nhiêu mỗi người? Trong lúc đó, bạn có thể tham khảo các tour đang mở bán dưới đây.";
  return respond(ai || fallback, [catalog], tours, ai ? "ai" : "catalog");
};
