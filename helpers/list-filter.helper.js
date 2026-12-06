const { isObjectIdOrHexString } = require("mongoose");
const moment = require("moment");

const tourPrices = [
  { value: "under-2m", label: "Dưới 2 triệu", range: { $lt: 2000000 } },
  { value: "2m-4m", label: "Từ 2 đến dưới 4 triệu", range: { $gte: 2000000, $lt: 4000000 } },
  { value: "4m-8m", label: "Từ 4 đến dưới 8 triệu", range: { $gte: 4000000, $lt: 8000000 } },
  { value: "over-8m", label: "Từ 8 triệu", range: { $gte: 8000000 } },
];

function dateRange(startDate, endDate) {
  const range = {};
  for (const [value, operator] of [[startDate, "$gte"], [endDate, "$lt"]]) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) continue;
    const day = moment.parseZone(value + "T00:00:00+07:00", "YYYY-MM-DDTHH:mm:ssZ", true);
    if (day.isValid()) range[operator] = day.add(operator === "$lt" ? 1 : 0, "day").toDate();
  }
  return Object.keys(range).length ? range : undefined;
}

function escapeRegex(text) {
  return text.split("").map(character => "\\^$.*+?()[]{}|".includes(character) ? "\\" + character : character).join("");
}

async function paginate(model, find, requested, limit = 10) {
  const totalRecord = await model.countDocuments(find);
  const totalPage = Math.ceil(totalRecord / limit);
  const parsed = typeof requested === "string" && /^\d+$/.test(requested) ? Number(requested) : 1;
  const page = Math.min(Math.max(1, totalPage), Math.max(1, parsed));
  return { skip: (page - 1) * limit, totalPage, totalRecord, page, limit };
}

function applyDatesAndCreator(find, query) {
  const createdAt = dateRange(query.startDate, query.endDate);
  if (createdAt) find.createdAt = createdAt;
  if (isObjectIdOrHexString(query.createdBy)) find.createdBy = query.createdBy;
}

module.exports = { tourPrices, dateRange, escapeRegex, paginate, applyDatesAndCreator };
