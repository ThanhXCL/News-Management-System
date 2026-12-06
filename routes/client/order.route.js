const router = require("express").Router();
const orderController = require("../../controllers/client/order.controller");

const { checkout } = require("../../validates/client/order.validate");
const momoController = require("../../controllers/client/momo.controller");

router.post('/create', checkout, orderController.createPost)
router.get('/payment-momo', momoController.start)
router.get('/payment-momo-return', momoController.returnPage)
router.post('/payment-momo-ipn', momoController.ipn)

router.get('/success', orderController.success)

router.get('/payment-zalopay', orderController.paymentZaloPay)

router.post('/payment-zalopay-result', orderController.paymentZaloPayResultPost)

router.get('/payment-vnpay', orderController.paymentVNPay)

router.get('/payment-vnpay-result', orderController.paymentVNPayResult)

module.exports = router;