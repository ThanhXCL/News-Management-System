const router = require("express").Router();
const homeController = require("../../controllers/client/home.controller");

router.get("/", homeController.home);
router.get("/cam-nang", (req, res) => res.render("client/pages/booking-guide", {
  pageTitle: "Cẩm nang đặt tour",
}));

module.exports = router;