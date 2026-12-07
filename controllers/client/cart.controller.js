const Tour = require("../../models/tour.model");
const City = require("../../models/city.model");
const moment = require("moment");
const { isObjectIdOrHexString } = require("mongoose");
const { expiredFeaturedIds } = require("../../helpers/featured-offer.helper");
const { readOffer, displayDeparture } = require("../../helpers/departure-booking.helper");
const { passengers } = require("../../helpers/operations.helper");
const { mockEnabled } = require("../../helpers/momo.helper");
const { availableMethods } = require("../../helpers/payment-method.helper");

module.exports.cart = async (req, res) => {
  const { BANK_NAME, BANK_ACCOUNT_NAME, BANK_ACCOUNT_NUMBER } = process.env;
  const methods = availableMethods();
  res.render("client/pages/cart", {
    pageTitle: "Giỏ hàng",
    momoAvailable: methods.momo,
    momoMock: mockEnabled(),
    zaloAvailable: methods.zalopay,
    vnpAvailable: methods.vnpay,
    bank: methods.bank
      ? { name: BANK_NAME, accountName: BANK_ACCOUNT_NAME, accountNumber: BANK_ACCOUNT_NUMBER }
      : null,
  });
}

module.exports.detailPost = async (req, res) => {
  try {
    const cart = req.body;
    if (!Array.isArray(cart) || cart.length > 100) return res.status(400).json({ code: "error", message: "Giỏ hàng không hợp lệ." });
    const expiredTours = new Set((await expiredFeaturedIds(req.settingWebsiteInfo)).map(String));
    const cartDetail = [];

    for (const item of cart) {
      if (!item || !isObjectIdOrHexString(item.tourId) || (item.departureId && !isObjectIdOrHexString(item.departureId))) continue;
      const tourInfo = await Tour
        .findOne({
          _id: item.tourId,
          status: "active",
          deleted: false
        })
      const offer = tourInfo && await readOffer(tourInfo, item);
      if (!tourInfo) continue;
      const metadata = { ...item, avatar: tourInfo.avatar, name: tourInfo.name, slug: tourInfo.slug };
      if (!offer) {
        cartDetail.push({ ...metadata, unavailable: true, availabilityMessage: "Lịch khởi hành không còn mở bán. Bạn có thể chọn lịch khác." });
        continue;
      }
      const locations = (tourInfo.locations || []).map(String);
      const locationFrom = item.departureId ? offer.locationFrom :
        locations.includes(item.locationFrom) ? item.locationFrom : locations[0] || "";
      const booking = displayDeparture(offer, { ...item, locationFrom }, !item.departureId && expiredTours.has(tourInfo.id));
      const cityInfo = isObjectIdOrHexString(booking.locationFrom) ? await City.findById(booking.locationFrom).select("name") : null;
      const unavailable = !passengers.some(group => booking["stock" + group] > 0);
      cartDetail.push({
        ...metadata, ...booking, unavailable,
        availabilityMessage: unavailable ? "Đợt khởi hành đã hết chỗ." : undefined,
        locationChanged: Boolean(item.locationFrom && item.locationFrom !== booking.locationFrom),
        departureDate: booking.departureDate ? moment(booking.departureDate).utcOffset(7).format(item.departureId ? "DD/MM/YYYY HH:mm" : "DD/MM/YYYY") : "Chưa công bố",
        cityName: cityInfo?.name || "—",
      });
    }

    res.json({
      code: "success",
      message: "Thành công!",
      cart: cartDetail
    })
  } catch (error) {
    console.error("Giỏ hàng:", error.name);
    res.status(500).json({ code: "error", message: "Chưa tải được giỏ hàng. Vui lòng thử lại." });
  }
}