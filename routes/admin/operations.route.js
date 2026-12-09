const router = require("express").Router();
const { urlencoded } = require("express");
const { requireAnyPermission: allow } = require("../../middlewares/admin/auth.middleware");
const departure = require("../../controllers/admin/departure.controller");
const { audit } = require("../../controllers/admin/operations.controller");

router.get("/departure", allow("departure-view"), departure.list);
router.get("/departure/new", allow("departure-edit"), departure.form);
router.post("/departure/new", allow("departure-edit"), urlencoded({ extended: false, limit: "12kb" }), departure.save);
router.get("/departure/:id/edit", allow("departure-edit"), departure.form);
router.post("/departure/:id/edit", allow("departure-edit"), urlencoded({ extended: false, limit: "12kb" }), departure.save);
router.get("/departure/:id/roster", allow("departure-view"), allow("order-view"), departure.roster);
router.post("/departure/:id/roster", allow("departure-view"), allow("order-view"), allow("order-edit"),
  urlencoded({ extended: false, limit: "32kb" }), departure.recordGuests);
router.get("/operations/report", allow("departure-report-view"), departure.report);
router.get("/operations/audit", allow("role-manage"), audit);

module.exports = router;
