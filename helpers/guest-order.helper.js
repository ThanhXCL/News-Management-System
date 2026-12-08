const { randomBytes } = require("node:crypto");
const jwt = require("jsonwebtoken");

const cookieName = "tour_bookings";
const purpose = "guest-bookings";
const maxOrders = 20;
const lifetimeDays = 90;
const orderIdPattern = /^[0-9a-f]{24}$/;
const lookupCodePattern = /^VT-[A-HJ-NP-Z2-9]{8}$/;
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function createLookupCode() {
  return "VT-" + Array.from(randomBytes(8), byte => alphabet[byte & 31]).join("");
}

function savedOrders(req) {
  const cookie = req.cookies[cookieName];
  if (typeof cookie !== "string") return [];
  try {
    const claims = jwt.verify(cookie, process.env.JWT_SECRECT, { algorithms: ["HS256"] });
    if (claims.purpose !== purpose || !Array.isArray(claims.orders)) return [];
    return claims.orders.filter(id => typeof id === "string" && orderIdPattern.test(id)).slice(0, maxOrders);
  } catch {
    return [];
  }
}

function cookieOptions(req) {
  return { httpOnly: true, sameSite: "lax", secure: req.secure, path: "/order" };
}

function rememberOrder(req, res, id) {
  const orders = [id, ...savedOrders(req).filter(savedId => savedId !== id)].slice(0, maxOrders);
  const value = jwt.sign({ purpose, orders }, process.env.JWT_SECRECT, { expiresIn: lifetimeDays + "d" });
  res.cookie(cookieName, value, { ...cookieOptions(req), maxAge: lifetimeDays * 86_400_000 });
}

function forgetOrders(req, res) {
  res.clearCookie(cookieName, cookieOptions(req));
}

function savedOrderPath(id) {
  return "/order/lookup/" + id;
}

module.exports = { createLookupCode, lookupCodePattern, savedOrders, rememberOrder, forgetOrders, savedOrderPath };
