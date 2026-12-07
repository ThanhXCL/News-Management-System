const router = require("express").Router();
const { urlencoded } = require("express");
const { requireAnyPermission: allow } = require("../../middlewares/admin/auth.middleware");
const departure = require("../../controllers/admin/departure.controller");
const { audit } = require("../../controllers/admin/operations.controller");

router.get("/departure", allow("tour-view"), departure.list);
router.get("/departure/new", allow("tour-edit"), departure.form);
router.post("/departure/new", allow("tour-edit"), urlencoded({ extended: false, limit: "12kb" }), departure.save);
router.get("/departure/:id/edit", allow("tour-edit"), departure.form);
router.post("/departure/:id/edit", allow("tour-edit"), urlencoded({ extended: false, limit: "12kb" }), departure.save);
router.get("/departure/:id/roster", allow("tour-view"), allow("order-view"), departure.roster);
router.post("/departure/:id/roster", allow("tour-view"), allow("order-view"), allow("order-edit"),
  urlencoded({ extended: false, limit: "32kb" }), departure.recordGuests);
router.get("/operations/report", allow("dashboard-view"), departure.report);
router.get("/operations/audit", allow("role-manage"), audit);

module.exports = router;
