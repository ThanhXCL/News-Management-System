const Joi = require("joi");
const moment = require("moment");
const { isObjectIdOrHexString } = require("mongoose");
const City = require("../../models/city.model");
const Tour = require("../../models/tour.model");
const Order = require("../../models/order.model");
const { displayOrderCode } = require("../../helpers/order-view.helper");
const Departure = require("../../models/departure.model");
const { paginate } = require("../../helpers/pagination.helper");
const { dateRange } = require("../../helpers/list-filter.helper");
const { objectId } = require("../../validates/request.validate");
const { passengers, states, vietnamDate, displayDate, operation, bookedSeats, paidBalance, allocatedValue } =
  require("../../helpers/operations.helper");

const listUrl = "/admin/departure";
const numberFields = Object.fromEntries(passengers.flatMap(group => [
  ["capacity" + group, Joi.number().integer().min(0).max(10000).required()],
  ["priceNew" + group, Joi.number().integer().min(0).max(1000000000).required()],
]));
const schema = Joi.object({
  tourId: objectId.required(),
  locationFrom: objectId.required(),
  departureDate: Joi.string().required(),
  revision: Joi.string(),
  pickupNote: Joi.string().trim().allow("").max(250).default(""),
  guide: Joi.string().trim().allow("").max(120).default(""),
  status: Joi.string().valid(...Object.keys(states)).required(),
  ...numberFields,
}).required();

async function choices() {
  const [tours, cities] = await Promise.all([
    Tour.find({ deleted: false }).select("name status").sort("name").lean(),
    City.find().select("name").sort("name").lean(),
  ]);
  return { tours, cities };
}

module.exports.list = async (req, res) => {
  const options = await choices();
  const filter = {};
  if (isObjectIdOrHexString(req.query.tourId)) filter.tourId = req.query.tourId;
  if (typeof req.query.status === "string" && Object.hasOwn(states, req.query.status)) filter.status = req.query.status;
  const dates = dateRange(req.query.startDate, req.query.endDate);
  if (dates) filter.departureDate = dates;
  const pagination = await paginate(Departure, filter, req.query);
  if (pagination.canonicalLink) return res.redirect(pagination.canonicalLink);
  const rows = await Departure.find(filter).sort({ departureDate: -1, _id: -1 }).skip(pagination.skip).limit(pagination.limit).lean();
  const tourNames = new Map(options.tours.map(tour => [String(tour._id), tour.name]));
  const cityNames = new Map(options.cities.map(city => [String(city._id), city.name]));
  res.render("admin/pages/departure-list", {
    pageTitle: "Điều hành đợt khởi hành", ...options, pagination, states, query: req.query,
    listUrl, displayDate, bookedSeats,
    rows: rows.map(row => ({ ...row, tourName: tourNames.get(row.tourId) || "Tour đã lưu trữ",
      cityName: cityNames.get(row.locationFrom) || "—" })),
  });
};

async function renderForm(res, departure, message, status = 200) {
  const data = await choices();
  return res.status(status).render("admin/pages/departure-form", {
    pageTitle: departure._id ? "Cập nhật đợt khởi hành" : "Tạo đợt khởi hành",
    ...data, departure, message, listUrl, states, passengers,
  });
}

module.exports.form = async (req, res) => {
  if (!req.params.id) return renderForm(res, { tourId: req.query.tourId, status: "open" });
  if (!isObjectIdOrHexString(req.params.id)) return res.sendStatus(404);
  const departure = await Departure.findById(req.params.id).lean();
  if (!departure) return res.sendStatus(404);
  departure.revision = departure.updatedAt.toISOString();
  departure.departureDate = moment(departure.departureDate).utcOffset(7).format("YYYY-MM-DDTHH:mm");
  return renderForm(res, departure);
};

module.exports.save = async (req, res) => {
  const id = req.params.id;
  const { error, value } = schema.validate(req.body);
  const input = { ...req.body, _id: id };
  const displayError = (text, status = 400) => renderForm(res, input, text, status);
  if (error) return displayError("Kiểm tra trường " + error.details[0].context.label + ".");
  const date = vietnamDate(value.departureDate);
  if (!date) return displayError("Ngày giờ khởi hành không hợp lệ.");
  if (value.status === "open" && date <= new Date()) return displayError("Đợt mở bán cần có thời điểm khởi hành trong tương lai.");
  if (value.status === "completed" && date > new Date()) return displayError("Chỉ hoàn thành đợt đã đến ngày khởi hành.");
  const [tour, city, current] = await Promise.all([
    Tour.exists({ _id: value.tourId, deleted: false }),
    City.exists({ _id: value.locationFrom }),
    id && isObjectIdOrHexString(id) ? Departure.findById(id) : null,
  ]);
  if (!tour || !city) return displayError("Tour hoặc điểm đón đã chọn không tồn tại.");
  if (id && !current) return res.sendStatus(404);
  if (current && current.updatedAt.toISOString() !== value.revision) {
    return displayError("Đợt khởi hành vừa được cập nhật. Tải lại trang để lấy số chỗ mới nhất.", 409);
  }
  if (current && bookedSeats(current) > 0 &&
      (current.tourId !== value.tourId || +current.departureDate !== +date || current.locationFrom !== value.locationFrom)) {
    return displayError("Đợt đã có khách. Giữ nguyên tour, giờ và thành phố đón hoặc tạo đợt mới.");
  }
  const changes = { ...value, departureDate: date };
  delete changes.revision;
  for (const group of passengers) {
    const sold = current ? current["capacity" + group] - current["stock" + group] : 0;
    if (changes["capacity" + group] < sold) return displayError("Sức chứa phải đủ cho số khách đã đặt.");
    changes["stock" + group] = changes["capacity" + group] - sold;
  }
  if (!passengers.some(group => changes["capacity" + group] > 0)) return displayError("Đợt khởi hành cần có ít nhất một chỗ.");
  const modifications = current ? Object.keys(changes).filter(key => String(current[key] ?? "") !== String(changes[key])) : [];
  const labels = [
    ...passengers.map(group => ["priceNew" + group, "giá"]),
    ...passengers.map(group => ["capacity" + group, "sức chứa"]),
    ["departureDate", "giờ khởi hành"], ["locationFrom", "điểm đón"], ["pickupNote", "hướng dẫn đón"],
    ["status", "trạng thái"], ["guide", "hướng dẫn viên"], ["tourId", "tour"],
  ];
  const detail = [...new Set(labels.filter(([key]) => modifications.includes(key)).map(([, label]) => label))].join(", ");
  try {
    if (!current) {
      const created = await Departure.create({ ...changes, operations: [operation(req.account, "Tạo đợt khởi hành", "")] });
      return res.redirect(303, listUrl + "?tourId=" + created.tourId);
    }
    if (detail) {
      const result = await Departure.updateOne({ _id: current.id, updatedAt: current.updatedAt },
        { $set: changes, $push: { operations: operation(req.account, "Cập nhật đợt khởi hành", detail) } });
      if (!result.matchedCount) return displayError("Đợt vừa thay đổi. Tải lại trang trước khi lưu.", 409);
    }
    return res.redirect(303, listUrl + "?tourId=" + changes.tourId);
  } catch (error) {
    if (error.code === 11000) return displayError("Tour này đã có đợt cùng giờ khởi hành.", 409);
    throw error;
  }
};

function summarize(rows, id) {
  const result = { sales: 0, revenue: 0, orders: 0, guests: 0, roster: [] };
  for (const order of rows) {
    let hasBooking = false;
    for (const [index, item] of order.items.entries()) {
      if (item.departureId !== id) continue;
      const guestCount = passengers.reduce((sum, group) => sum + (item["quantity" + group] || 0), 0);
      const paid = allocatedValue(order, paidBalance(order).paid, index);
      result.revenue += paid;
      if (order.status === "cancel") continue;
      hasBooking = true;
      result.guests += guestCount;
      result.sales += allocatedValue(order, order.total, index);
      result.roster.push({ order, item, guestCount, paid });
    }
    if (hasBooking) result.orders++;
  }
  return result;
}

module.exports.roster = async (req, res) => {
  const id = req.params.id;
  if (!isObjectIdOrHexString(id)) return res.sendStatus(404);
  const departure = await Departure.findById(id).lean();
  if (!departure) return res.sendStatus(404);
  const [tour, city, orders] = await Promise.all([
    Tour.findById(departure.tourId).select("name").lean(),
    City.findById(departure.locationFrom).select("name").lean(),
    Order.find({ deleted: false, "items.departureId": id }).sort({ createdAt: 1 }).lean(),
  ]);
  res.set("Cache-Control", "no-store");
  res.render("admin/pages/departure-roster", {
    pageTitle: "Danh sách khách khởi hành", departure, tour, city, displayDate, states, passengers, listUrl,
    totals: summarize(orders, id), displayOrderCode, bookedSeats, guestUpdate: req.query.guestUpdate,
  });
};

module.exports.report = async (req, res) => {
  const filter = {};
  const dates = dateRange(req.query.startDate, req.query.endDate);
  if (dates) filter.departureDate = dates;
  const pagination = await paginate(Departure, filter, req.query);
  if (pagination.canonicalLink) return res.redirect(pagination.canonicalLink);
  const rows = await Departure.find(filter).sort({ departureDate: -1, _id: -1 }).skip(pagination.skip).limit(pagination.limit).lean();
  const ids = rows.map(row => String(row._id));
  const [orders, tours] = await Promise.all([
    Order.find({ deleted: false, "items.departureId": { $in: ids } }).select("items total paidAmount paymentStatus status").lean(),
    Tour.find({ _id: { $in: rows.map(row => row.tourId) } }).select("name").lean(),
  ]);
  const tourNames = new Map(tours.map(tour => [String(tour._id), tour.name]));
  res.render("admin/pages/departure-report", {
    pageTitle: "Báo cáo theo đợt khởi hành", pagination, query: req.query, listUrl, displayDate,
    rows: rows.map(row => ({ ...row, tourName: tourNames.get(row.tourId) || "Tour đã lưu trữ",
      capacity: passengers.reduce((sum, group) => sum + row["capacity" + group], 0),
      ...summarize(orders, String(row._id)) })),
  });
};

module.exports.recordGuests = async (req, res) => {
  const { id } = req.params;
  const { orderId, revision, guestNames } = req.body || {};
  if (![id, orderId].every(isObjectIdOrHexString)) return res.sendStatus(404);
  const reply = key => res.redirect(303, listUrl + "/" + id + "/roster?guestUpdate=" + key);
  const order = await Order.findOne({ _id: orderId, "items.departureId": id, deleted: false, status: { $ne: "cancel" } });
  if (!order) return res.sendStatus(404);
  if (revision !== order.updatedAt.toISOString()) return reply("stale");
  if (typeof guestNames !== "string") return reply("invalid");
  const names = guestNames.split(/\r?\n/).map(name => name.trim()).filter(Boolean);
  const line = order.items.find(item => item.departureId === id);
  const count = passengers.reduce((total, group) => total + (line["quantity" + group] || 0), 0);
  if (names.length > count || names.some(name => name.length > 120)) return reply("invalid");
  const result = await Order.updateOne({ _id: order.id, updatedAt: order.updatedAt, "items.departureId": id }, {
    $set: { "items.$.guestNames": names },
    $push: { operations: operation(req.account, "Cập nhật danh sách khách", names.length + " tên hành khách") },
  });
  return reply(result.matchedCount ? "saved" : "stale");
};
