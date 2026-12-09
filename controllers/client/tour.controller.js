const { isObjectIdOrHexString } = require("mongoose");
const Tour = require("../../models/tour.model");
const City = require("../../models/city.model");
const categoryHelper = require("../../helpers/category.helper");
const moment = require("moment");
const Departure = require("../../models/departure.model");
const { expiredFeaturedIds, applyLegacyPrices } = require("../../helpers/featured-offer.helper");
const { openDepartureFilter, isFutureDeparture } = require("../../helpers/departure-booking.helper");
const { displayDate } = require("../../helpers/operations.helper");
const photoCredits = require("../../public/assets/images/tours/credits.json");

module.exports.detail = async (req, res) => {
  const slug = req.params.slug;

  // Thông tin chi tiết tour
  const tourDetail = await Tour
    .findOne({
      slug: slug,
      deleted: false,
      status: "active"
    })

  if (!tourDetail) {
    return res.status(404).render("client/pages/error-404", { pageTitle: "Không tìm thấy tour" });
  }
  // Hết Thông tin chi tiết tour

  // Breadcrumb 
  const breadcrumb = [];

  if (tourDetail.category) {
    const categoryList = await categoryHelper.getCategoryParent(tourDetail.category);
    for (const item of categoryList) {
      breadcrumb.push(item);
    }
  }

  breadcrumb.push({
    id: tourDetail.id,
    name: tourDetail.name,
    avatar: tourDetail.avatar,
    slug: tourDetail.slug
  });
  // End Breadcrumb 

  if (tourDetail.departureDate) {
    tourDetail.departureDateFormat = moment(tourDetail.departureDate).utcOffset(7).format("DD/MM/YYYY");
  }

  const [managedDeparture, departures] = await Promise.all([
    Departure.exists({ tourId: tourDetail.id }),
    Departure.find({ tourId: tourDetail.id, ...openDepartureFilter(),
      $or: [{ stockAdult: { $gt: 0 } }, { stockChildren: { $gt: 0 } }, { stockBaby: { $gt: 0 } }],
    }).sort({ departureDate: 1 }).lean(),
  ]);
  const legacyBookable = !managedDeparture && isFutureDeparture(tourDetail.departureDate);
  if (!managedDeparture) applyLegacyPrices(tourDetail, await expiredFeaturedIds(req.settingWebsiteInfo));
  const requestedDeparture = typeof req.query.departure === "string" && req.query.departure;
  const selectedDeparture = departures.find(row => String(row._id) === requestedDeparture);
  const unavailableDeparture = Boolean(managedDeparture && requestedDeparture && !selectedDeparture);
  const bookingOffer = selectedDeparture || departures[0];
  if (bookingOffer) tourDetail.departureDateFormat = displayDate(bookingOffer.departureDate);
  const locationIds = (bookingOffer ? [bookingOffer.locationFrom] : (tourDetail.locations || []))
    .filter(isObjectIdOrHexString);
  tourDetail.cityList = await City.find({ _id: { $in: locationIds } }).select("name").sort({ name: 1 });
  res.render("client/pages/tour-detail", {
    managedDeparture, legacyBookable, departures, bookingOffer, unavailableDeparture, displayDate,
    pageTitle: tourDetail.name,
    breadcrumb: breadcrumb,
    tourDetail,
    photoCredits: [...new Set([tourDetail.avatar, ...(tourDetail.images || [])])]
      .filter(image => Object.hasOwn(photoCredits, image))
      .map(image => photoCredits[image]),
  });
}