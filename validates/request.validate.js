const Joi = require("joi");

const objectId = Joi.string().hex().length(24);
const phone = Joi.string().trim().pattern(/^(?:0|\+84)?(?:3[2-9]|5[25689]|7[06789]|8[0-9]|9[0-9])[0-9]{7}$/).max(13);
const fullName = Joi.string().trim().min(2).max(100);
const note = Joi.string().trim().max(1000).allow("");
const day = Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).isoDate();
function validate(schema, options) {
  return (req, res, next) => {
    const { error, value } = schema.validate(req.body, options);
    if (error) {
      const field = error.details[0].context.label;
      return res.status(400).json({ code: "error", message: "Vui lòng kiểm tra trường " + field + "." });
    }
    req.body = value;
    next();
  };
}

module.exports = { validate, objectId, phone, fullName, note, day };
