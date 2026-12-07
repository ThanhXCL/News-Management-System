const router = require("express").Router();
const orderController = require("../../controllers/client/order.controller");

const { checkout } = require("../../validates/client/order.validate");
const momoController = require("../../controllers/client/momo.controller");
const lookup = require("../../controllers/client/order-lookup.controller");
const { urlencoded } = require("express");

router.get("/lookup", lookup.form);
router.post("/lookup", urlencoded({ extended: false, limit: "4kb" }), lookup.lookup);

router.post('/create', checkout, orderController.createPost)
router.get('/payment-momo', momoController.start)
router.post('/payment-momo-mock', urlencoded({ extended: false, limit: '2kb' }), momoController.mockResult)
router.get('/payment-momo-return', momoController.returnPage)
router.post('/payment-momo-ipn', momoController.ipn)

router.get('/success', orderController.success)

router.get('/payment-zalopay', orderController.paymentZaloPay)

router.post('/payment-zalopay-result', orderController.paymentZaloPayResultPost)

router.get('/payment-vnpay', orderController.paymentVNPay)

router.get('/payment-vnpay-result', orderController.paymentVNPayResult)
router.get('/payment-vnpay-ipn', orderController.paymentVNPayIpn)

module.exports = router;