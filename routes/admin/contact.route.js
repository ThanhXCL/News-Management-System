const router = require("express").Router();
const { requireAnyPermission: allow } = require("../../middlewares/admin/auth.middleware");
const contactController = require("../../controllers/admin/contact.controller");

router.get('/list', allow("newsletter-view"), contactController.list)
router.get('/requests', allow("contact-request-view"), contactController.requests)

module.exports = router;