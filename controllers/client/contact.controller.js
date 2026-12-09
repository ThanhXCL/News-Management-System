const Joi = require("joi");
const ContactRequest = require("../../models/contact-request.model");
const { contactTopics } = require("../../config/variable.config");
const { fullName, phone } = require("../../validates/request.validate");
const Contact = require("../../models/contact.model");

module.exports.createPost = async (req, res) => {
  const { email } = req.body;

  const duplicate = { code: "error", message: "Email của bạn đã từng đăng ký!" };
  const existing = await Contact.exists({ email, deleted: false }).collation({ locale: "en", strength: 2 });
  if (existing) return res.json(duplicate);

  try {
    await Contact.create({ email, subscriptionEmail: email });
  } catch (error) {
    if (error.code === 11000) return res.json(duplicate);
    throw error;
  }

  return res.json({ code: "success", message: "Chúc mừng bạn đã đăng kí nhận tin thành công!" });
};

const fields = {
  fullName: fullName.required().label("Họ và tên"),
  email: Joi.string().trim().lowercase().email({ tlds: false }).max(254).required().label("Email"),
  phone: phone.required().label("Số điện thoại").messages({
    "any.required": "Vui lòng nhập số điện thoại.",
    "string.empty": "Vui lòng nhập số điện thoại.",
    "string.pattern.base": "Vui lòng nhập số điện thoại hợp lệ.",
    "string.max": "Vui lòng nhập số điện thoại hợp lệ.",
  }),
  topic: Joi.string().valid(...Object.keys(contactTopics)).required().label("Chủ đề"),
  message: Joi.string().trim().min(10).max(2000).required().label("Nội dung"),
};
const contactForm = Joi.object(fields).required();
const attempts = new Map();
const windowMs = 10 * 60_000;

function allowSubmission(ip, now = Date.now()) {
  let entry = attempts.get(ip);
  if (!entry || entry.endsAt <= now) {
    if (attempts.size >= 5000) {
      for (const [key, value] of attempts) if (value.endsAt <= now) attempts.delete(key);
      if (attempts.size >= 5000) return false;
    }
    entry = { count: 0, endsAt: now + windowMs };
    attempts.set(ip, entry);
  }
  if (entry.count >= 8) return false;
  entry.count++;
  return true;
}

function renderContact(res, extra = {}, status = 200) {
  return res.status(status).set("Cache-Control", "no-store").render("client/pages/contact", {
    pageTitle: "Liên hệ",
    topics: contactTopics,
    values: {},
    ...extra,
  });
}

module.exports.page = (req, res) => {
  const topic = req.query.topic;
  const values = typeof topic === "string" && Object.hasOwn(contactTopics, topic) ? { topic } : {};
  return renderContact(res, { values, sent: req.query.sent === "1" });
};

module.exports.send = async (req, res) => {
  const body = req.body || {};
  if (typeof body.website === "string" && body.website.trim()) return res.redirect(303, "/contact?sent=1");
  const values = Object.fromEntries(Object.keys(fields).map(key => [
    key, typeof body[key] === "string" ? body[key].slice(0, 4000) : "",
  ]));
  values.phone = values.phone.replace(/[\s.()-]/g, "");
  const { error, value } = contactForm.validate(values);
  if (error) {
    const { context, message } = error.details[0];
    const feedback = context.key === "phone" ? message : "Vui lòng kiểm tra trường " + context.label + ".";
    return renderContact(res, { values, error: feedback }, 400);
  }
  if (!allowSubmission(req.ip)) {
    return renderContact(res, { values, error: "Bạn đã gửi nhiều yêu cầu. Vui lòng thử lại sau 10 phút." }, 429);
  }
  await ContactRequest.create(value);
  return res.redirect(303, "/contact?sent=1");
};
