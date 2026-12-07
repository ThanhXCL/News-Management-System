const router = require("express").Router();
const contactController = require("../../controllers/admin/contact.controller");

router.get('/list', contactController.list)
router.get('/requests', contactController.requests)

module.exports = router;