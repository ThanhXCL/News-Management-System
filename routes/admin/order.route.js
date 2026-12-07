const router = require("express").Router();
const validation = require("../../validates/admin/management.validate");
const { requireAnyPermission: allow } = require("../../middlewares/admin/auth.middleware");
const orderController = require("../../controllers/admin/order.controller");
const payment = require("../../controllers/admin/order-payment.controller");
const { urlencoded } = require("express");

router.get('/list', allow("order-view"), orderController.list)
router.get("/detail/:id", allow("order-view"), orderController.detail)

router.get('/edit/:id', allow("order-edit"), orderController.edit)

router.patch('/edit/:id', allow("order-edit"), validation.order, orderController.editPatch)

router.post("/:id/payment", allow("order-edit"), urlencoded({ extended: false, limit: "4kb" }), payment.record);

module.exports = router;