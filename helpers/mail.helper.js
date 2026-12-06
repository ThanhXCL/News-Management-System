const nodemailer = require("nodemailer");

function configured() {
  return Boolean(process.env.GMAIL_USER && process.env.GMAIL_PASS);
}

async function sendMail(email, title, content) {
  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 587,
    requireTLS: true,
    connectionTimeout: 7000,
    greetingTimeout: 7000,
    socketTimeout: 10000,
    auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_PASS },
  });
  return transporter.sendMail({ from: process.env.GMAIL_USER, to: email, subject: title, html: content });
}

module.exports = { configured, sendMail };
