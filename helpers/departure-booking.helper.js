const Departure = require("../models/departure.model");
const { salesPrice } = require("./featured-offer.helper");
const { passengers } = require("./operations.helper");

function futureDepartureFilter(now = new Date()) {
  return { departureDate: { $gt: now } };
}

function isFutureDeparture(date, now = new Date()) {
  return Boolean(date && +date > +now);
}

function openDepartureFilter() {
  return { status: "open", ...futureDepartureFilter() };
}

async function readOffer(tour, item, session) {
  if (!item.departureId) {
    if (!isFutureDeparture(tour.departureDate)) return null;
    return await Departure.exists({ tourId: tour.id }).session(session || null) ? null : tour;
  }
  return Departure.findOne({ ...openDepartureFilter(), _id: item.departureId, tourId: tour.id })
    .session(session || null);
}

function displayDeparture(offer, item, expired = false) {
  return {
    departureId: item.departureId,
    departureDate: offer.departureDate,
    locationFrom: offer.locationFrom || item.locationFrom || offer.locations?.[0] || "",
    pickupNote: offer.pickupNote,
    ...Object.fromEntries(passengers.flatMap(group => [
      ["stock" + group, offer["stock" + group] || 0],
      ["priceNew" + group, salesPrice(offer, group, expired)],
    ])),
  };
}

module.exports = { futureDepartureFilter, isFutureDeparture, openDepartureFilter, readOffer, displayDeparture };
