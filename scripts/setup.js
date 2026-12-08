require("dotenv").config({ quiet: true });
const mongoose = require("mongoose");
const moment = require("moment");
const database = require("../config/database.config");
const Category = require("../models/category.model");
const Tour = require("../models/tour.model");
const City = require("../models/city.model");
const Setting = require("../models/setting-website-info.model");
const seedDemo = require("./seed-demo");
require("../models/account-admin.model");
require("../models/role.model");
require("../models/contact.model");
require("../models/contact-request.model");

const intro = "Thông tin lịch khởi hành, điểm đón và giá được cập nhật theo từng chuyến.";
const categories = [
  { name: "Tour miền Bắc", slug: "tour-mien-bac", avatar: "/assets/images/banner-1.png" },
  { name: "Tour miền Nam", slug: "tour-mien-nam", avatar: "/assets/images/banner-3.png" },
];
const sampleTours = [
  ["Hạ Long – Vịnh di sản", "ha-long-vinh-di-san", 0, 0, 1890000, 1],
  ["Ninh Bình – Tràng An", "ninh-binh-trang-an", 0, 0, 2490000, 2],
  ["Phú Quốc – Đảo ngọc", "phu-quoc-dao-ngoc", 1, 1, 5490000, 3],
  ["Cần Thơ – Chợ nổi Cái Răng", "can-tho-cho-noi-cai-rang", 1, 1, 3290000, 4],
];

async function setup() {
  const connection = await database.connect();
  await Promise.all(Object.values(connection.models).map(model => model.init()));
  if (process.argv.includes("--empty")) {
    console.log("Đã khởi tạo MongoDB: " + connection.name);
    return;
  }
  if (process.argv.includes("--demo")) {
    await seedDemo();
    console.log("Đã khởi tạo catalog và dữ liệu vận hành mẫu: " + connection.name);
    return;
  }
  const savedCities = [];
  for (const name of ["Hà Nội", "TP. Hồ Chí Minh", "Đà Nẵng", "Hải Phòng", "Cần Thơ"]) {
    savedCities.push(await City.findOneAndUpdate({ name }, { $setOnInsert: { name } }, { upsert: true, returnDocument: "after" }));
  }
  const savedCategories = [];
  for (const item of categories) {
    const existing = await Category.findOne({ slug: item.slug });
    savedCategories.push(existing || await Category.create({ ...item, parent: "", status: "active", description: intro }));
  }
  for (const [name, slug, category, city, price, position] of sampleTours) {
    if (await Tour.exists({ slug })) continue;
    const avatar = "/assets/images/product-" + position + ".jpg";
    await Tour.create({
      name, slug, category: savedCategories[category].id, position, status: "active",
      avatar, images: [avatar], information: "<p>" + intro + "</p>", time: "3 ngày 2 đêm",
      vehicle: "Ô tô", locations: [savedCities[city].id],
      departureDate: moment.utc().add(7 + position * 2, "days").startOf("day").toDate(),
      priceAdult: price + 300000, priceNewAdult: price, stockAdult: 20,
      priceChildren: Math.round(price * 0.8), priceNewChildren: Math.round(price * 0.7), stockChildren: 10,
      priceBaby: 0, priceNewBaby: 0, stockBaby: 5,
      schedules: [{ title: "Ngày 1 – Khởi hành", description: "<p>Tập trung tại điểm hẹn.</p>" }],
    });
  }
  await Setting.updateOne({}, { $setOnInsert: {
    websiteName: "VietTravel",
    logo: "/assets/images/logo-viettravel.png",
    categoryIdSection4: savedCategories[0].id,
    categoryIdSection6: savedCategories[1].id,
  } }, { upsert: true });
  console.log("Đã khởi tạo MongoDB và dữ liệu mẫu: " + connection.name);
}

setup().catch(error => {
  console.error("Không thể khởi tạo dữ liệu:", error.name, error.code || "");
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
