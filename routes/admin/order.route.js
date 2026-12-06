const router = require("express").Router();
const validation = require("../../validates/admin/management.validate");
const { requireAnyPermission: allow } = require("../../middlewares/admin/auth.middleware");
const orderController = require("../../controllers/admin/order.controller");

router.get('/list', allow("order-view"), orderController.list)

router.get('/edit/:id', allow("order-edit"), orderController.edit)

router.patch('/edit/:id', allow("order-edit"), validation.order, orderController.editPatch)

module.exports = router;