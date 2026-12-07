const { Router, urlencoded } = require("express");
const router = Router();
const contactController = require("../../controllers/client/contact.controller");

const Joi = require("joi");
const { validate } = require("../../validates/request.validate");
const email = validate(Joi.object({ email: Joi.string().trim().lowercase().email({ tlds: false }).max(254).required() }).required());

router.get("/", contactController.page);
router.post("/", urlencoded({ extended: false, limit: "24kb" }), contactController.send);

router.post('/create', email, contactController.createPost)

module.exports = router;