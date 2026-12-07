const moment = require("moment");
const Category = require("../models/category.model");
const City = require("../models/city.model");
const Contact = require("../models/contact.model");
const Departure = require("../models/departure.model");
const Order = require("../models/order.model");
const Setting = require("../models/setting-website-info.model");
const Tour = require("../models/tour.model");
const catalog = require("./demo-catalog.json");

const intro = "Tour mẫu để trải nghiệm tìm kiếm, đặt chỗ và điều hành.";
const passengers = ["Adult", "Children", "Baby"];
const stock = { stockAdult: 24, stockChildren: 12, stockBaby: 6 };
const capacity = { capacityAdult: 24, capacityChildren: 12, capacityBaby: 6 };
const start = () => moment.utc().startOf("day");

function ensure(model, match, values) {
  return model.findOneAndUpdate(match, { $setOnInsert: values }, {
    upsert: true, returnDocument: "after", timestamps: false,
  });
}

async function seedDemo() {
  const now = new Date();
  const cities = new Map();
  for (const name of new Set(catalog.tours.flatMap(tour => tour.cities))) {
    const city = await ensure(City, { name }, { name });
    cities.set(name, city.id);
  }

  const categories = new Map();
  for (const row of [...catalog.categories.filter(item => !item.parent), ...catalog.categories.filter(item => item.parent)]) {
    const parent = row.parent ? categories.get(row.parent) : "";
    const category = await ensure(Category, { slug: row.slug }, {
      ...row, parent, status: "active", description: intro, createdAt: now, updatedAt: now,
    });
    categories.set(row.slug, category.id);
  }

  const tours = [];
  for (const [index, row] of catalog.tours.entries()) {
    const { cities: departureCities, ...tour } = row;
    const locations = departureCities.map(city => cities.get(city));
    const saved = await ensure(Tour, { slug: tour.slug }, {
      ...tour, category: categories.get(tour.category), locations, status: "active", ...stock,
      priceChildren: Math.round(tour.priceAdult * 0.75), priceNewChildren: Math.round(tour.priceNewAdult * 0.75),
      priceBaby: 0, priceNewBaby: 0,
      departureDate: start().add(14 + index, "days").toDate(),
      information: "<p>" + intro + "</p>",
      schedules: [{ title: "Ngày 1 – Khởi hành", description: "<p>Tập trung tại điểm hẹn và bắt đầu lịch trình.</p>" }],
      createdAt: now, updatedAt: now,
    });
    tours.push(saved);
  }

  const departures = new Map();
  for (const [index, tour] of tours.slice(0, 3).entries()) {
    const slots = [];
    for (const offset of [0, 14]) {
      const date = moment.utc(tour.departureDate).add(offset, "days").hour(1).toDate();
      const slot = await ensure(Departure, { tourId: tour.id, departureDate: date }, {
        tourId: tour.id, departureDate: date, locationFrom: tour.locations[0],
        pickupNote: "Có mặt trước giờ khởi hành 20 phút.", guide: "Hướng dẫn viên mẫu", status: "open",
        ...capacity, ...stock, stockAdult: capacity.capacityAdult - (offset === (index % 2) * 14 ? 1 + index % 3 : 0),
        priceNewAdult: tour.priceNewAdult, priceNewChildren: tour.priceNewChildren,
        priceNewBaby: tour.priceNewBaby, createdAt: now, updatedAt: now,
      });
      slots.push(slot);
    }
    departures.set(tour.id, slots);
  }

  const names = ["Nguyễn An", "Trần Bình", "Lê Chi", "Phạm Dũng", "Vũ Hà", "Đỗ Linh"];
  for (let index = 0; index < 52; index++) {
    const tour = tours[index % tours.length];
    const slot = departures.get(tour.id)?.[index % 2];
    const offer = slot || tour;
    const createdAt = start().subtract(index + 1, "days").add(9, "hours").toDate();
    const quantityAdult = 1 + index % 3;
    const status = slot ? "confirmed" : ["done", "initial", "confirmed", "cancel"][index % 4];
    const paid = status === "done" || (status === "confirmed" && index % 2 === 0);
    const total = offer.priceNewAdult * quantityAdult;
    const code = "DEMO-" + String(index + 1).padStart(4, "0");
    const item = {
      tourId: tour.id, departureId: slot?.id, name: tour.name, slug: tour.slug, avatar: tour.avatar,
      departureDate: status === "done" ? moment.utc(createdAt).add(1, "day").toDate() : offer.departureDate,
      locationFrom: slot?.locationFrom || tour.locations[0],
      quantityAdult, quantityChildren: 0, quantityBaby: 0,
      ...Object.fromEntries(passengers.map(group => ["priceNew" + group, offer["priceNew" + group]])),
    };
    await ensure(Order, { code }, {
      code, isDemo: true, fullName: names[index % names.length], phone: "000001" + String(index + 1).padStart(4, "0"),
      note: "Đơn mô phỏng", inventoryReserved: Boolean(slot), items: [item], subTotal: total, total, discount: 0,
      status, paymentMethod: "money", paymentStatus: paid ? "paid" : "unpaid",
      paidAt: paid ? createdAt : undefined, createdAt, updatedAt: createdAt,
    });
  }

  for (let index = 0; index < 24; index++) {
    const email = "nhan-tin." + String(index + 1).padStart(2, "0") + "@viettravel.example";
    const createdAt = start().subtract(index * 2, "days").toDate();
    await ensure(Contact, { email }, { email, createdAt, updatedAt: createdAt });
  }

  await ensure(Setting, {}, {
    websiteName: "VietTravel", logo: "/assets/images/logo-viettravel.png",
    categoryIdSection4: categories.get("tour-mien-bac"), categoryIdSection6: categories.get("tour-mien-nam"),
    featuredOfferEndsAt: start().add(30, "days").toDate(),
  });
}

module.exports = seedDemo;
