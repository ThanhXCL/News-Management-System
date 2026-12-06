const Tour = require("../../models/tour.model");
const City = require("../../models/city.model");
const moment = require("moment");

module.exports.cart = async (req, res) => {
  const {
    WEBSITE_DOMAIN, ZALOPAY_APPID, ZALOPAY_KEY1, ZALOPAY_KEY2, ZALOPAY_DOMAIN,
    VNPAY_TMNCODE, VNPAY_SECRET, VNPAY_URL, BANK_NAME, BANK_ACCOUNT_NAME, BANK_ACCOUNT_NUMBER,
  } = process.env;
  res.render("client/pages/cart", {
    pageTitle: "Giỏ hàng",
    momoAvailable: Boolean(require("../../helpers/momo.helper").configuration()),
    zaloAvailable: Boolean(WEBSITE_DOMAIN && ZALOPAY_APPID && ZALOPAY_KEY1 && ZALOPAY_KEY2 && ZALOPAY_DOMAIN),
    vnpAvailable: Boolean(WEBSITE_DOMAIN && VNPAY_TMNCODE && VNPAY_SECRET && VNPAY_URL),
    bank: BANK_NAME && BANK_ACCOUNT_NAME && BANK_ACCOUNT_NUMBER
      ? { name: BANK_NAME, accountName: BANK_ACCOUNT_NAME, accountNumber: BANK_ACCOUNT_NUMBER }
      : null,
  });
}

module.exports.detailPost = async (req, res) => {
  try {
    const cart = req.body;
    const cartDetail = [];

    for (const item of cart) {
      const tourInfo = await Tour
        .findOne({
          _id: item.tourId,
          status: "active",
          deleted: false
        })
      if (tourInfo) {
        const cityInfo = await City.findOne({
          _id: item.locationFrom
        })

        const itemDetail = {
          ...item,
          avatar: tourInfo.avatar,
          name: tourInfo.name,
          slug: tourInfo.slug,
          departureDate: tourInfo.departureDate ? moment(tourInfo.departureDate).format("DD/MM/YYYY") : "Chưa công bố",
          cityName: cityInfo?.name || "—",
          priceNewAdult: tourInfo.priceNewAdult,
          priceNewChildren: tourInfo.priceNewChildren,
          priceNewBaby: tourInfo.priceNewBaby,
          stockAdult: tourInfo.stockAdult,
          stockChildren: tourInfo.stockChildren,
          stockBaby: tourInfo.stockBaby,
        };
        cartDetail.push(itemDetail);
      }
    }

    res.json({
      code: "success",
      message: "Thành công!",
      cart: cartDetail
    })
  } catch (error) {
    res.json({
      code: "error",
      message: "Dữ liệu không hợp lệ!"
    })
  }
}