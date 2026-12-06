const AccountAdmin = require("../../models/account-admin.model");
const bcrypt = require("bcryptjs");
const jwt = require('jsonwebtoken');
const { createHash, createHmac, randomInt } = require("node:crypto");
const { Types } = require("mongoose");
const ForgotPassword = require("../../models/forgot-password.model");
const mailHelper = require("../../helpers/mail.helper");
const { pathAdmin } = require("../../config/variable.config");

module.exports.login = async (req, res) => {
  res.render("admin/pages/login", {
    pageTitle: "Đăng nhập"
  });
}

module.exports.loginPost = async (req, res) => {
  const { email, password, rememberPassword } = req.body;

  const existAccount = await AccountAdmin.findOne({
    email: email, deleted: false
  });

  if (!existAccount?.password || !await bcrypt.compare(password, existAccount.password)) {
    res.json({
      code: "error",
      message: "Email hoặc mật khẩu không đúng."
    })
    return;
  }

  if (existAccount.status != "active") {
    res.json({
      code: "error",
      message: "Tài khoản chưa được kích hoạt!"
    })
    return;
  }

  const token = jwt.sign(
    {
      id: existAccount.id,
      email: existAccount.email,
    },
    process.env.JWT_SECRECT,
    {
      expiresIn: rememberPassword ? "7d" : "1d"
    }
  );

  res.cookie("token", token, {
    maxAge: rememberPassword ? (7 * 24 * 60 * 60 * 1000) : (24 * 60 * 60 * 1000),
    httpOnly: true,
    secure: req.secure,
    sameSite: "strict"
  })

  res.json({
    code: "success",
    message: "Đăng nhập thành công!"
  })
}

module.exports.register = async (req, res) => {
  res.render("admin/pages/register", {
    pageTitle: "Đăng ký"
  });
}

module.exports.registerPost = async (req, res) => {
  const existAccount = await AccountAdmin.findOne({
    email: req.body.email
  })

  if (existAccount) {
    res.json({
      code: "error",
      message: "Email đã tồn tại trong hệ thống!"
    })
    return;
  }

  req.body.status = "initial";

  // Mã hoá mật khẩu 
  const salt = bcrypt.genSaltSync(10);
  req.body.password = bcrypt.hashSync(req.body.password, salt);

  const newAccount = new AccountAdmin(req.body);
  await newAccount.save();

  res.json({
    code: "success",
    message: "Đăng ký tài khoản thành công!"
  })
}

module.exports.registerInitial = async (req, res) => {
  res.render("admin/pages/register-initial", {
    pageTitle: "Tài khoản đã được khởi tạo"
  });
}

const resetLifetimeMs = 5 * 60 * 1000;
const maxOtpAttempts = 5;

function resetId(email) {
  return new Types.ObjectId(createHash("sha256").update(email).digest("hex").slice(0, 24));
}

function otpHash(email, otp) {
  return createHmac("sha256", process.env.JWT_SECRECT).update(email + ":" + otp).digest("hex");
}

module.exports.forgotPassword = (req, res) => {
  res.render("admin/pages/forgot-password", { pageTitle: "Quên mật khẩu", mailAvailable: mailHelper.configured() });
};

module.exports.forgotPasswordPost = async (req, res) => {
  if (!mailHelper.configured()) {
    return res.status(503).json({ code: "error", message: "Gửi mã qua email chưa được cấu hình. Hãy liên hệ quản trị viên." });
  }
  const { email } = req.body;
  const success = { code: "success", message: "Nếu email đã được đăng ký, bạn sẽ nhận được mã xác thực." };
  if (!await AccountAdmin.exists({ email, status: "active", deleted: false })) return res.json(success);

  const now = new Date();
  const id = resetId(email);
  const otp = String(randomInt(100000, 1000000));
  const hash = otpHash(email, otp);
  try {
    await ForgotPassword.updateOne(
      { _id: id, expireAt: { $lte: now } },
      { $set: { email, otp: hash, attempts: 0, expireAt: new Date(now.getTime() + resetLifetimeMs) } },
      { upsert: true }
    );
  } catch (error) {
    if (error.code === 11000) return res.json(success);
    throw error;
  }

  try {
    await mailHelper.sendMail(email, "Mã xác thực VietTravel",
      "<p>Mã đặt lại mật khẩu của bạn là <strong>" + otp + "</strong>.</p><p>Mã có hiệu lực trong 5 phút.</p>");
  } catch (error) {
    await ForgotPassword.deleteOne({ _id: id, otp: hash });
    console.error("Không gửi được email đặt lại mật khẩu:", error.code || error.name);
    return res.status(503).json({ code: "error", message: "Chưa gửi được mã qua email. Vui lòng thử lại sau." });
  }
  return res.json(success);
};

module.exports.otpPassword = (req, res) => {
  res.render("admin/pages/otp-password", { pageTitle: "Nhập mã OTP" });
};

module.exports.otpPasswordPost = async (req, res) => {
  const { email, otp } = req.body;
  const hash = otpHash(email, otp);
  const active = { _id: resetId(email), expireAt: { $gt: new Date() }, attempts: { $lt: maxOtpAttempts } };
  const reset = await ForgotPassword.findOneAndDelete({ ...active, otp: hash });
  const existAccount = reset && await AccountAdmin.findOne({ email, status: "active", deleted: false });
  if (!existAccount) {
    await ForgotPassword.updateOne({ ...active, otp: { $ne: hash } }, { $inc: { attempts: 1 } });
    return res.status(400).json({ code: "error", message: "Mã không hợp lệ hoặc hết hạn. Hãy yêu cầu mã mới nếu đã thử nhiều lần." });
  }

  const token = jwt.sign(
    {
      id: existAccount.id,
      email: existAccount.email,
      purpose: "password-reset",
      passwordVersion: existAccount.password.slice(-16),
    },
    process.env.JWT_SECRECT,
    {
      expiresIn: "5m"
    }
  );

  res.cookie("resetToken", token, {
    maxAge: 5 * 60 * 1000,
    httpOnly: true,
    secure: req.secure,
    sameSite: "strict"
  })

  res.json({
    code: "success",
    message: "Xác thực thành công!"
  })
}

module.exports.resetPassword = async (req, res) => {
  res.render("admin/pages/reset-password", {
    pageTitle: "Đổi mật khẩu"
  });
}

module.exports.resetPasswordPost = async (req, res) => {
  const { password } = req.body;
  const result = await AccountAdmin.updateOne(
    { _id: req.account.id, password: req.account.password },
    { $set: { password: await bcrypt.hash(password, 12) } }
  );
  res.clearCookie("resetToken");
  if (!result.modifiedCount) return res.status(409).json({ code: "error", message: "Phiên đổi mật khẩu đã được sử dụng." });
  return res.json({ code: "success", message: "Đã đổi mật khẩu thành công!" });
};

module.exports.logoutPost = (req, res) => {
  res.clearCookie("token");
  res.clearCookie("resetToken");
  if (req.is("application/x-www-form-urlencoded")) return res.redirect(303, "/" + pathAdmin + "/account/login");
  res.json({ code: "success", message: "Đã đăng xuất!" });
};
