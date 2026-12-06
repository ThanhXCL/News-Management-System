const Joi = require('joi');

module.exports.registerPost = async (req, res, next) => {
  const schema = Joi.object({
    fullName: Joi.string()
      .min(5)
      .max(50)
      .required()
      .messages({
        "string.empty": "Vui lòng nhập họ tên!",
        "string.min": "Họ tên phải có ít nhất 5 ký tự!",
        "string.max": "Họ tên không được vượt quá 50 ký tự!",
      }),
    email: Joi.string()
      .trim().lowercase().email({ tlds: false })
      .required()
      .messages({
        "string.empty": "Vui lòng nhập email!",
        "string.email": "Email không đúng định dạng!",
      }),
    password: Joi.string()
      .min(8).max(72)
      .custom((value, helpers) => {
        if (Buffer.byteLength(value) > 72) return helpers.error("string.max", { limit: 72 });
        if (!/[A-Z]/.test(value)) {
          return helpers.error('password.uppercase');
        }
        if (!/[a-z]/.test(value)) {
          return helpers.error('password.lowercase');
        }
        if (!/\d/.test(value)) {
          return helpers.error('password.number');
        }
        if (!/[~!@#$%^&*]/.test(value)) {
          return helpers.error('password.special');
        }
        return value;
      })
      .required()
      .messages({
        "string.empty": "Vui lòng nhập mật khẩu!",
        "string.min": "Mật khẩu phải có ít nhất 8 ký tự!",
        "password.uppercase": "Mật khẩu phải có ít nhất 1 ký tự viết hoa!",
        "password.lowercase": "Mật khẩu phải có ít nhất 1 ký tự viết thường!",
        "password.number": "Mật khẩu phải có ít nhất 1 chữ số!",
        "password.special": "Mật khẩu phải có ít nhất 1 ký tự đặc biệt! ([~!@#$%^&*)",
      }),
  })

  const { error, value } = schema.validate(req.body);

  if (error) {
    const errorMessage = error.details[0].message;

    res.json({
      code: "error",
      message: errorMessage
    })
    return;
  }

  req.body = value;
  next();
}

module.exports.loginPost = async (req, res, next) => {
  const schema = Joi.object({
    email: Joi.string()
      .trim().lowercase().email({ tlds: false })
      .required()
      .messages({
        "string.empty": "Vui lòng nhập email!",
        "string.email": "Email không đúng định dạng!",
      }),
    password: Joi.string()
      .required()
      .messages({
        "string.empty": "Vui lòng nhập mật khẩu!",
      }),
    rememberPassword: Joi.boolean(),
  })

  const { error, value } = schema.validate(req.body);

  if (error) {
    const errorMessage = error.details[0].message;

    res.json({
      code: "error",
      message: errorMessage
    })
    return;
  }

  req.body = value;
  next();
}

module.exports.forgotPasswordPost = async (req, res, next) => {
  const schema = Joi.object({
    email: Joi.string()
      .trim().lowercase().email({ tlds: false })
      .required()
      .messages({
        "string.empty": "Vui lòng nhập email!",
        "string.email": "Email không đúng định dạng!",
      }),
  })

  const { error, value } = schema.validate(req.body);

  if (error) {
    const errorMessage = error.details[0].message;

    res.json({
      code: "error",
      message: errorMessage
    })
    return;
  }

  req.body = value;
  next();
}

module.exports.otpPasswordPost = async (req, res, next) => {
  const schema = Joi.object({
    email: Joi.string()
      .trim().lowercase().email({ tlds: false })
      .required()
      .messages({
        "string.empty": "Vui lòng nhập email!",
        "string.email": "Email không đúng định dạng!",
      }),
    otp: Joi.string().trim().pattern(/^\d{6}$/)
      .required()
      .messages({
        "string.empty": "Vui lòng nhập mã OTP!",
      }),
  })

  const { error, value } = schema.validate(req.body);

  if (error) {
    const errorMessage = error.details[0].message;

    res.json({
      code: "error",
      message: errorMessage
    })
    return;
  }

  req.body = value;
  next();
}

module.exports.resetPasswordPost = async (req, res, next) => {
  const schema = Joi.object({
    password: Joi.string()
      .min(8).max(72)
      .custom((value, helpers) => {
        if (Buffer.byteLength(value) > 72) return helpers.error("string.max", { limit: 72 });
        if (!/[A-Z]/.test(value)) {
          return helpers.error('password.uppercase');
        }
        if (!/[a-z]/.test(value)) {
          return helpers.error('password.lowercase');
        }
        if (!/\d/.test(value)) {
          return helpers.error('password.number');
        }
        if (!/[~!@#$%^&*]/.test(value)) {
          return helpers.error('password.special');
        }
        return value;
      })
      .required()
      .messages({
        "string.empty": "Vui lòng nhập mật khẩu!",
        "string.min": "Mật khẩu phải có ít nhất 8 ký tự!",
        "password.uppercase": "Mật khẩu phải có ít nhất 1 ký tự viết hoa!",
        "password.lowercase": "Mật khẩu phải có ít nhất 1 ký tự viết thường!",
        "password.number": "Mật khẩu phải có ít nhất 1 chữ số!",
        "password.special": "Mật khẩu phải có ít nhất 1 ký tự đặc biệt! ([~!@#$%^&*)",
      }),
  })

  const { error, value } = schema.validate(req.body);

  if (error) {
    const errorMessage = error.details[0].message;

    res.json({
      code: "error",
      message: errorMessage
    })
    return;
  }

  req.body = value;
  next();
}