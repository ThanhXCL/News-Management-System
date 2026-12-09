const express = require("express");
const path = require("node:path");
require("dotenv").config({ path: path.join(__dirname, ".env"), quiet: true });

const cookieParser = require("cookie-parser");
const database = require("./config/database.config");
const { reconcileOrderHolds } = require("./helpers/order-hold.helper");
const { migrateRolePermissions } = require("./helpers/role-permissions.helper");
const { initializeRoleHierarchy } = require("./helpers/role-hierarchy.helper");
const adminRoutes = require("./routes/admin/index.route");
const clientRoutes = require("./routes/client/index.route");
const { pathAdmin } = require("./config/variable.config");

const app = express();
app.set("views", path.join(__dirname, "views"));
app.set("view engine", "pug");
app.locals.pathAdmin = pathAdmin;
app.locals.systemName = "Hệ thống quản lý và điều hành tour du lịch";
app.locals.safeRichText = require("./helpers/rich-text.helper");
app.locals.tinyMceScript = process.env.TINYMCE_API_KEY
  ? "https://cdn.tiny.cloud/1/" + encodeURIComponent(process.env.TINYMCE_API_KEY) + "/tinymce/8/tinymce.min.js"
  : "";
global.pathAdmin = pathAdmin;

app.use((req, res, next) => {
  res.set("X-Content-Type-Options", "nosniff");
  res.set("Referrer-Policy", "same-origin");
  next();
});
app.use(express.static(path.join(__dirname, "public")));
app.use(express.json({ limit: "256kb" }));
app.use(cookieParser());
app.use("/" + pathAdmin, adminRoutes);
app.use("/", clientRoutes);
app.use((req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") return res.sendStatus(404);
  return res.status(404).render("client/pages/error-404", { pageTitle: "Không tìm thấy trang" });
});
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status = error.status === 413 ? 413 : error.status === 400 || error.name === "MulterError" ? 400 : 500;
  if (status === 500) console.error(error.stack || error.name);
  const message = status === 413 ? "Dữ liệu quá lớn." : status === 400 ? "Dữ liệu không hợp lệ." : "Hệ thống tạm thời không thể xử lý yêu cầu.";
  if (req.method === "GET") return res.status(status).send(message);
  res.status(status).json({ code: "error", message });
});

async function start() {
  if (!process.env.JWT_SECRECT || process.env.JWT_SECRECT.length < 32) {
    throw new Error("JWT_SECRECT cần ít nhất 32 ký tự.");
  }
  const connection = await database.connect();
  await Promise.all(Object.values(connection.models).map(model => model.init()));
  await migrateRolePermissions();
  await initializeRoleHierarchy();
  const port = Number(process.env.PORT || 3000);
  let sweeping = false;
  async function sweep() {
    if (sweeping) return;
    sweeping = true;
    try {
      await reconcileOrderHolds();
    } catch (error) {
      console.error("Đối soát giữ chỗ:", error.name);
    } finally {
      sweeping = false;
    }
  }
  await sweep();
  const timer = setInterval(sweep, 30_000).unref();
  const server = app.listen(port, process.env.HOST || "127.0.0.1", () => {
    console.log("Website đang chạy ở cổng " + port);
  });
  server.once("close", () => clearInterval(timer));
  return server;
}

if (require.main === module) {
  start().catch(error => {
    console.error("Không khởi động được ứng dụng:", error.name);
    process.exitCode = 1;
  });
}
module.exports = { app, start };
