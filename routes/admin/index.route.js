const router = require("express").Router();
const accountRoutes = require("./account.route");
const dashboardRoutes = require("./dashboard.route");
const categoryRoutes = require("./categoty.route");
const tourRoutes = require("./tour.route");
const orderRoutes = require("./order.route");
const userRoutes = require("./user.route");
const contactRoutes = require("./contact.route");
const settingtRoutes = require("./setting.route");
const profileRoutes = require("./profile.route");
const uploadRoutes = require("./upload.route");
const operationsRoutes = require("./operations.route");

const authMiddleware = require("../../middlewares/admin/auth.middleware");

const { verifyToken, requireAnyPermission: allow } = authMiddleware;

router.use('/account', accountRoutes);
router.use(verifyToken);
router.use(require("../../middlewares/admin/back-navigation.middleware"));
router.get('/', (req, res) => {
  const pages = [
    ["dashboard-view", "dashboard"], ["tour-view", "tour/list"],
    ["tour-create", "tour/create"], ["tour-trash", "tour/trash"],
    ["category-view", "category/list"], ["category-create", "category/create"],
    ["order-view", "order/list"], ["user-view", "user/list"],
    ["departure-view", "departure"],
    ["departure-report-view", "operations/report"], ["contact-request-view", "contact/requests"],
    ["newsletter-view", "contact/list"], ["website-manage", "setting/list"],
    ["account-manage", "setting/list"], ["role-manage", "setting/list"],
  ];
  const destination = pages.find(([permission]) => req.permissions.includes(permission));
  res.redirect(`/${pathAdmin}/${destination?.[1] || "profile/edit"}`);
});
router.use(operationsRoutes);
router.use('/dashboard', allow("dashboard-view"), dashboardRoutes);
router.use('/category', categoryRoutes);
router.use('/tour', tourRoutes);
router.use('/order', orderRoutes);
router.use('/user', allow("user-view"), userRoutes);
router.use('/contact', contactRoutes);
router.use('/setting', settingtRoutes);
router.use('/profile', profileRoutes);
router.use('/upload', allow("tour-create", "tour-edit", "category-create", "category-edit", "website-manage"), uploadRoutes);
router.use((req, res) => {
  res.status(404).render("admin/pages/error-404", { pageTitle: "Không tìm thấy trang" });
});

module.exports = router;
