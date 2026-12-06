const router = require("express").Router();
const contactController = require("../../controllers/client/contact.controller");

const Joi = require("joi");
const { validate } = require("../../validates/request.validate");
const email = validate(Joi.object({ email: Joi.string().trim().lowercase().email({ tlds: false }).max(254).required() }).required());

router.post('/create', email, contactController.createPost)

module.exports = router;