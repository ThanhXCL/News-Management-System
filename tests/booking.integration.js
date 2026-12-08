const assert = require('node:assert/strict');
const { once } = require('node:events');
const { createHmac, randomUUID, randomBytes } = require("node:crypto");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");

process.env.MOMO_ENV = "mock";
process.env.VNPAY_ENV = "mock";
process.env.NODE_ENV = "test";
process.env.OPENAI_API_KEY = "";
process.env.HOST = "127.0.0.1";
process.env.JWT_SECRECT = randomBytes(32).toString("hex");

const { app } = require("../index");
const Account = require("../models/account-admin.model");
const Category = require("../models/category.model");
const City = require("../models/city.model");
const Departure = require("../models/departure.model");
const Order = require("../models/order.model");
const Role = require("../models/role.model");
const Setting = require("../models/setting-website-info.model");
const Tour = require("../models/tour.model");
const { permissionList } = require("../config/variable.config");
const { reconcileOrderHolds } = require("../helpers/order-hold.helper");
const { recordGatewayPayment } = require("../helpers/gateway-payment.helper");

const dbName = "tour_test_" + randomUUID().replace(/-/g, "");
let server;

const cookie = account => "token=" + jwt.sign({ id: account.id, email: account.email }, process.env.JWT_SECRECT, { expiresIn: "2m" });
const send = (base, path, { auth, json, form, ...options } = {}) => fetch(base + path, {
  redirect: "manual",
  ...options,
  headers: {
    ...(auth ? { cookie: auth } : {}),
    ...(json ? { "Content-Type": "application/json" } : {}),
  },
  body: json ? JSON.stringify(json) : form ? new URLSearchParams(form) : undefined,
});
const check = async (base, path, expected, options) => {
  const response = await send(base, path, options);
  assert.equal(response.status, expected, path);
  return response;
};

async function fixtures() {
  await Promise.all(Object.values(mongoose.connection.models).map(model => model.init()));
  server = app.listen(0,'127.0.0.1');
  await once(server,'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const adminRole = await Role.create({name:'Test admin',permissions:permissionList.map(permission=>permission.value)});
  const viewerRole = await Role.create({name:'Test viewer',permissions:['dashboard-view']});
  const password = randomUUID() + '@Z';
  const admin = await Account.create({fullName:'Test Admin',email:'admin@example.test',role:adminRole.id,status:'active',password:await bcrypt.hash(password,10)});
  const viewer = await Account.create({fullName:'Test Viewer',email:'viewer@example.test',role:viewerRole.id,status:'active'});
  const login = await check(base,'/admin/account/login',200,{method:'POST',json:{email:admin.email,password}});
  assert.equal((await login.json()).code,'success');
  const auth = login.headers.get('set-cookie').split(';')[0];
  assert.equal((await send(base,'/admin/order/list',{auth:cookie(viewer)})).status,403);
  const adminPages = [
    "/admin/dashboard", "/admin/tour/list", "/admin/tour/create", "/admin/tour/trash",
    "/admin/category/list", "/admin/category/create", "/admin/order/list", "/admin/departure",
    "/admin/operations/report", "/admin/operations/audit", "/admin/user/list",
    "/admin/contact/list", "/admin/contact/requests", "/admin/setting/list",
    "/admin/setting/website-info", "/admin/setting/account-admin/list", "/admin/setting/account-admin/create",
    "/admin/setting/role/list", "/admin/setting/role/create", "/admin/profile/edit", "/admin/profile/change-password",
  ];
  const publicPages = ["/", "/search", "/cam-nang", "/cart", "/contact", "/order/lookup",
    "/admin/account/login", "/admin/account/forgot-password"];
  for (const [paths, options] of [[adminPages, { auth }], [publicPages, {}]]) {
    for (const path of paths) {
      const page = await check(base, path, 200, options);
      assert.match(await page.text(), /<title>[^<]+<\/title>/, path);
    }
  }
  const viewerDashboard = await check(base,'/admin/dashboard',200,{auth:cookie(viewer)});
  assert.doesNotMatch(await viewerDashboard.text(), /id="recent-orders"/);
  const contact = await check(base, "/contact", 200);
  const contactPage = await contact.text();
  assert.match(contactPage, /<h1>Liên hệ<\/h1>/);
  assert.match(contactPage, /name="topic"/);
  assert.match(contactPage, /<input[^>]+name="phone"[^>]+\brequired\b/);
  const contactFields = {
    fullName: "Test Customer", email: "test-contact@example.com", phone: "090 000 0001",
    topic: "booking", message: "Cần tư vấn lịch khởi hành cho gia đình.",
  };
  const invalidContact = await check(base, "/contact", 400, {
    method: "POST", form: { ...contactFields, email: "invalid" },
  });
  assert.match(await invalidContact.text(), /Vui lòng kiểm tra trường Email/);
  const missingPhone = await check(base, "/contact", 400, {
    method: "POST", form: { ...contactFields, phone: " " },
  });
  assert.match(await missingPhone.text(), /Vui lòng nhập số điện thoại\./);
  const invalidPhone = await check(base, "/contact", 400, {
    method: "POST", form: { ...contactFields, phone: "123" },
  });
  assert.match(await invalidPhone.text(), /Vui lòng nhập số điện thoại hợp lệ/);
  const sent = await check(base, "/contact", 303, { method: "POST", form: contactFields });
  assert.equal(sent.headers.get("location"), "/contact?sent=1");
  const success = await check(base, sent.headers.get("location"), 200);
  assert.match(await success.text(), /Đã gửi yêu cầu/);
  const inbox = await check(base, "/admin/contact/requests?topic=booking", 200, { auth });
  assert.match(await inbox.text(), /Cần tư vấn lịch khởi hành cho gia đình/);
  await check(base, "/admin/contact/requests", 403, { auth: cookie(viewer) });
  const newsletter = await check(base, "/admin/contact/list", 200, { auth });
  assert.doesNotMatch(await newsletter.text(), /test-contact@example.com/);
  const subscriber = await check(base, "/contact/create", 200, {
    method: "POST", json: { email: "test-newsletter@example.com" },
  });
  assert.equal((await subscriber.json()).code, "success");
  const city = await City.create({name:'Test City'});
  const category = await Category.create({name:'Test Category',status:'active'});
  const makeTour = (name, date) => Tour.create({name, category:category.id, status:'active', locations:[city.id], departureDate:date,
    avatar:'/assets/images/product-1.jpg', priceAdult:120000,priceNewAdult:100000,stockAdult:3,stockChildren:0,stockBaby:0});
  const future = new Date(Date.now()+86400000*3);
  const legacy = await makeTour('Test Legacy',future);
  const past = await makeTour('Test Past',new Date(Date.now()-86400000));
  const managed = await makeTour('Test Managed',future);
  const closed = await makeTour('Test Closed',future);
  const soldOut = await makeTour('Test Sold Out',future);
  const makeSlot = (tour, status, stockAdult) => Departure.create({tourId:tour.id,departureDate:future,locationFrom:city.id,status,
    capacityAdult:3,capacityChildren:0,capacityBaby:0,stockAdult,stockChildren:0,stockBaby:0,priceNewAdult:250000,priceNewChildren:0,priceNewBaby:0});
  const slot = await makeSlot(managed,'open',3);
  const closedSlot = await makeSlot(closed,'closed',3);
  const emptySlot = await makeSlot(soldOut,'open',0);
  const secondSlot = await Departure.create({
    ...slot.toObject(), _id: new mongoose.Types.ObjectId(), departureDate: new Date(+future + 86_400_000),
    priceNewAdult: 275000,
  });
  await Tour.updateOne({ _id: managed.id }, { $set: {
    information: "<p>Điểm tập trung tại Test City.</p>",
    schedules: [{ title: "Ngày 1 – Khởi hành", description: "<p>Đón khách tại điểm hẹn.</p>" }],
  } });
  const home = await check(base, "/", 200);
  assert.match(await home.text(), /class="product-detail-link"[^>]*href="\/tour\/detail\/[^"]+"/);
  const tourPage = await check(base, "/tour/detail/" + managed.slug + "?departure=" + secondSlot.id, 200);
  const detailText = await tourPage.text();
  assert.match(detailText, /data-book-now[^>]*>Đặt tour ngay/);
  assert.match(detailText, /<h1 id="tour-name">Test Managed<\/h1>/);
  assert.match(detailText, /Ảnh chuyến đi/);
  assert.match(detailText, /Lịch trình tour/);
  assert.match(detailText, /Đón khách tại điểm hẹn/);
  assert.match(detailText, new RegExp('data-departure-id="' + secondSlot.id + '"'));
  assert.match(detailText, /275\.000 đ/);
  const homeChat = await check(base, "/", 200);
  assert.match(await homeChat.text(), /data-tour-chat/);
  const getChat = async (message, extras = {}) => (await check(base, "/chat", 200, {
    method: "POST", json: { message, ...extras },
  })).json();
  const tourHelp = await getChat("Test Managed giá bao nhiêu?");
  assert.equal(tourHelp.mode, "catalog");
  assert.equal(tourHelp.tours[0].name, managed.name);
  assert.equal(tourHelp.tours[0].price, "250.000 đ / người lớn");
  assert.equal(tourHelp.tours[0].path, "/tour/detail/" + managed.slug);
  assert.ok(!Object.hasOwn(tourHelp.tours[0], "overview"));
  const followUp = await getChat("Còn chỗ không?", { earlier: ["Test Managed"] });
  assert.equal(followUp.tours[0].name, managed.name);
  const unavailable = await getChat("Test Past");
  assert.deepEqual(unavailable.tours, []);
  const budgetChat = await getChat("Tour dưới 1 triệu");
  assert.ok(budgetChat.tours.some(tour => tour.name === legacy.name || tour.name === managed.name));
  const privateHelp = await getChat("Tra cứu đơn hàng của tôi");
  assert.deepEqual(privateHelp.tours, []);
  assert.ok(privateHelp.links.some(item => item.path === "/order/lookup"));
  await check(base, "/chat", 400, { method: "POST", json: { message: "x".repeat(501) } });

  const normalFetch = global.fetch;
  process.env.OPENAI_API_KEY = "fixture-key";
  try {
    global.fetch = async (url, options) => {
      if (url !== "https://api.openai.com/v1/responses") return normalFetch(url, options);
      const payload = JSON.parse(options.body);
      assert.equal(payload.store, false);
      assert.ok(!payload.tools);
      const input = JSON.parse(payload.input);
      assert.doesNotMatch(input.question, /0900000001|guest@example\.com/);
      assert.ok(input.publicTours.some(tour => tour.name === managed.name));
      assert.ok(input.publicTours.every(tour => !Object.hasOwn(tour, "path") && !Object.hasOwn(tour, "phone")));
      return Response.json({ status: "completed", output: [{ type: "message", content: [
        { type: "output_text", text: "Bạn có thể tham khảo tour được gợi ý bên dưới." },
      ] }] });
    };
    const aiHelp = await getChat("Test Managed 0900000001 guest@example.com");
    assert.equal(aiHelp.mode, "ai");
    assert.match(aiHelp.reply, /tour được gợi ý/);
    global.fetch = (url, options) => url === "https://api.openai.com/v1/responses"
      ? Promise.resolve(new Response(null, { status: 503 })) : normalFetch(url, options);
    assert.equal((await getChat("Test Managed")).mode, "catalog");
  } finally {
    global.fetch = normalFetch;
    delete process.env.OPENAI_API_KEY;
  }
  const checkout = (tour, departureId, qty=1) => ({fullName:'Test Customer',phone:'0900000001',paymentMethod:'money',checkoutId:randomUUID(),
    items:[{tourId:tour.id,departureId,locationFrom:city.id,quantityAdult:qty}]});
  const place = (json, status=200) => check(base,'/order/create',status,{method:'POST',json});
  const closedResponse = await place(checkout(closed,closedSlot.id),400);
  assert.equal((await closedResponse.json()).reason, "refresh-cart");
  await place(checkout(soldOut,emptySlot.id),400);
  const staleCart = await check(base, "/cart/detail", 200, { method: "POST",
    json: [...checkout(closed, closedSlot.id).items, ...checkout(soldOut, emptySlot.id).items,
      { ...checkout(legacy).items[0], locationFrom: String(new mongoose.Types.ObjectId()) }],
  });
  const [closedItem, soldOutItem, locationItem] = (await staleCart.json()).cart;
  assert.equal(closedItem.name, "Test Closed");
  assert.equal(closedItem.unavailable, true);
  assert.equal(soldOutItem.unavailable, true);
  assert.equal(locationItem.locationChanged, true);
  assert.equal(locationItem.locationFrom, city.id);
  await check(base, "/tour/detail/test-missing", 404);
  await check(base, "/category/test-missing", 404);
  const brokenReceipt = await check(base, "/order/success", 404);
  assert.match(await brokenReceipt.text(), /Tra cứu đơn đặt tour/);
  const duplicate = checkout(legacy);
  duplicate.items.push({ ...duplicate.items[0], tourId: legacy.id.toUpperCase() });
  await place(duplicate, 400);
  const input = checkout(managed,slot.id);
  const booked = await place(input);
  const browserCookie = booked.headers.get("set-cookie").split(";")[0];
  assert.match(booked.headers.get("set-cookie"), /HttpOnly/);
  const confirmed = await booked.json();
  await place(input);
  const created = await Order.findOne({code:confirmed.orderCode});
  assert.equal(created.total,250000);
  assert.match(created.lookupCode, /^VT-[A-HJ-NP-Z2-9]{8}$/);
  assert.equal(confirmed.receiptUrl, "/order/lookup/" + created.id);
  const browserList = await check(base, "/order/lookup", 200, { auth: browserCookie });
  const historyHtml = await browserList.text();
  assert.match(historyHtml, /Đơn đã đặt trên trình duyệt này/);
  assert.match(historyHtml, new RegExp(created.lookupCode));
  assert.match(historyHtml, /Test Managed/);
  assert.doesNotMatch(historyHtml, new RegExp(created.phone));
  const browserReceipt = await check(base, confirmed.receiptUrl, 200, { auth: browserCookie });
  assert.match(await browserReceipt.text(), new RegExp(created.lookupCode));
  await check(base, confirmed.receiptUrl, 404);
  const wrongPhone = await check(base, "/order/lookup", 404, {
    method: "POST", form: { code: created.lookupCode, phone: "0900000009" },
  });
  assert.doesNotMatch(await wrongPhone.text(), /Test Managed/);
  const shortLookup = await check(base, "/order/lookup", 200, {
    method: "POST", form: { code: created.lookupCode, phone: created.phone },
  });
  assert.match(shortLookup.headers.get("set-cookie"), /tour_bookings=/);
  const clear = await check(base, "/order/lookup/forget", 303, { method: "POST", auth: browserCookie });
  assert.match(clear.headers.get("set-cookie"), /^tour_bookings=;/);
  const findShort = await check(base, "/admin/order/list?keyword=" + created.lookupCode, 200, { auth });
  assert.match(await findShort.text(), new RegExp(created.lookupCode));
  assert.equal((await Departure.findById(slot.id)).stockAdult,2);
  await check(base,'/order/lookup',200,{method:'POST',form:{code:created.code,phone:created.phone}});
  const edit = (order, status, paymentStatus, expected = 200) => check(base,'/admin/order/edit/'+order.id,expected,{auth,method:'PATCH',
    json:{fullName:order.fullName,phone:order.phone,paymentMethod:'money',status,paymentStatus}});
  const record = (order, kind, amount) => check(base,'/admin/order/'+order.id+'/payment',303,{auth,method:'POST',
    form:{kind,amount,reference:'Test reference',revision:order.updatedAt.toISOString()}});
  assert.match((await record(created,'receipt',50000)).headers.get('location'), /payment=saved/);
  const partial = await Order.findById(created.id);
  assert.equal(partial.paymentStatus,'partial');
  assert.equal(partial.paidAmount,50000);
  const currentTourPhoto = "/assets/images/tours/ninh-binh-trang-an.jpg";
  await Tour.updateOne({ _id: managed.id }, { $set: { avatar: currentTourPhoto } });
  const bankOrder = await Order.create({
    code: "ODBA0C", phone: "0900000099", paymentMethod: "bank", paymentStatus: "unpaid",
    status: "cancel", total: 100000, items: [],
  });
  const savedBankName = process.env.BANK_NAME;
  const savedBankAccount = process.env.BANK_ACCOUNT_NAME;
  const savedBankNumber = process.env.BANK_ACCOUNT_NUMBER;
  Object.assign(process.env, { BANK_NAME: "Test Transfer Bank", BANK_ACCOUNT_NAME: "Test account", BANK_ACCOUNT_NUMBER: "000001" });
  try {
    const receiptPath = "/order/success?" + new URLSearchParams({ orderCode: bankOrder.code, phone: bankOrder.phone });
    const canceledReceipt = await check(base, receiptPath, 200);
    assert.doesNotMatch(await canceledReceipt.text(), /Test Transfer Bank/);
    await Order.updateOne({ _id: bankOrder.id }, { $set: { status: "initial" } });
    const pendingReceipt = await check(base, receiptPath, 200);
    assert.match(await pendingReceipt.text(), /Test Transfer Bank/);
  } finally {
    for (const [key, value] of Object.entries({
      BANK_NAME: savedBankName, BANK_ACCOUNT_NAME: savedBankAccount, BANK_ACCOUNT_NUMBER: savedBankNumber,
    })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    await bankOrder.deleteOne();
  }
  const detailUrl = "/admin/order/detail/" + created.id;
  const detail = await check(base, detailUrl, 200, { auth });
  assert.match(detail.headers.get("cache-control"), /no-store/);
  const content = await detail.text();
  assert.ok(content.includes(created.lookupCode));
  assert.match(content, /Test Managed/);
  assert.ok(content.includes(currentTourPhoto));
  assert.match(content, /Test City/);
  assert.match(content, /Test reference/);
  assert.match(content, /50\.000 đ/);
  assert.ok(content.includes("/admin/order/edit/" + created.id));
  await check(base, detailUrl, 403, { auth: cookie(viewer) });
  await check(base, "/admin/order/detail/khong-ton-tai", 404, { auth });
  await check(base, "/admin/order/detail/" + new mongoose.Types.ObjectId(), 404, { auth });
  const orderReader = await Role.create({ name: "Order reader", permissions: ["order-view"] });
  const reader = await Account.create({ fullName: "Order Reader", email: "reader@example.test",
    role: orderReader.id, status: "active" });
  const readerAuth = cookie(reader);
  const readerPage = await check(base, detailUrl, 200, { auth: readerAuth });
  assert.doesNotMatch(await readerPage.text(), /Cập nhật đơn/);
  await check(base, "/admin/order/edit/" + created.id, 403, { auth: readerAuth });
  for (const path of ["/admin/order/list", "/admin/dashboard"]) {
    const source = await check(base, path, 200, { auth });
    const html = await source.text();
    assert.ok(html.includes(detailUrl));
    assert.ok(html.includes(currentTourPhoto));
  }
  assert.match((await record(partial,'refund',50000)).headers.get('location'), /payment=saved/);
  const refunded = await Order.findById(created.id);
  assert.equal(refunded.paidAmount,0);
  assert.equal((await (await edit(refunded,'cancel','unpaid')).json()).code,'success');
  assert.equal((await Departure.findById(slot.id)).stockAdult,3);
  await edit(refunded,'cancel','unpaid');
  assert.equal((await Departure.findById(slot.id)).stockAdult,3);
  await place(checkout(past),400);
  const stalePage = await check(base,'/tour/detail/'+past.slug,200);
  const stalePageHtml = await stalePage.text();
  assert.match(stalePageHtml, /Tour đã đóng đặt chỗ/);
  assert.doesNotMatch(stalePageHtml, /data-book-now/);
  const pendingResult = await (await place(checkout(legacy))).json();
  const pending = await Order.findOne({code:pendingResult.orderCode});
  await edit(pending,'done','unpaid',409);
  await edit(pending,'confirmed','unpaid');
  await edit(pending,'in_progress','unpaid');
  await edit(pending,'done','unpaid',409);
  await edit(pending,'done','paid');
  assert.equal((await Order.findById(pending.id)).status,'done');
  const confirmedOrder = await Order.create({
    code: "DEMO-0805", fullName: "An", phone: "0000010805", status: "confirmed", paymentMethod: "money",
    paymentStatus: "unpaid", total: 100000, subTotal: 100000, discount: 0, isDemo: true,
  });
  const filterResult = await check(base, "/admin/order/list?status=confirmed", 200, { auth });
  const filterContents = await filterResult.text();
  assert.match(filterContents, /value="confirmed"/);
  assert.match(filterContents, /value="in_progress"/);
  assert.ok(filterContents.includes("VT-0805"));
  assert.doesNotMatch(filterContents, /DEMO-0805/);
  const aliasSearch = await check(base, "/admin/order/list?keyword=VT-0805", 200, { auth });
  assert.match(await aliasSearch.text(), /VT-0805/);
  for (const code of ["VT-0805", "DEMO-0805"]) {
    const receipt = await check(base, "/order/lookup", 200, {
      method: "POST", form: { code, phone: confirmedOrder.phone },
    });
    assert.match(await receipt.text(), /VT-0805/);
  }
  const details = {
    fullName: confirmedOrder.fullName, phone: confirmedOrder.phone, paymentMethod: "money",
    paymentStatus: "unpaid", status: "in_progress",
  };
  const change = (options, status) => check(base, "/admin/order/edit/" + confirmedOrder.id, status,
    { auth, method: "PATCH", json: { ...details, ...options } });
  await change({ revision: "2001-01-01T00:00:00.000Z" }, 409);
  await change({ revision: confirmedOrder.updatedAt.toISOString(), phone: "123" }, 400);
  await change({ revision: confirmedOrder.updatedAt.toISOString() }, 200);
  const afterReview = await Order.findById(confirmedOrder.id);
  assert.equal(afterReview.status, "in_progress");
  assert.equal(afterReview.phone, confirmedOrder.phone);
  await change({ revision: confirmedOrder.updatedAt.toISOString(), status: "done" }, 409);
  const batch = checkout(legacy);
  batch.items.push(checkout(soldOut,emptySlot.id).items[0]);
  const beforeFailure = (await Tour.findById(legacy.id)).stockAdult;
  await place(batch,400);
  assert.equal((await Tour.findById(legacy.id)).stockAdult,beforeFailure);
  const buyers = await Promise.all(Array.from({length:5}, () =>
    send(base,'/order/create',{method:'POST',json:checkout(managed,slot.id)})));
  const buyerStatuses = buyers.map(response => response.status).sort();
  assert.deepEqual(buyerStatuses,[200,200,200,400,400]);
  assert.equal((await Departure.findById(slot.id)).stockAdult,0);
  const freshTour = await makeTour('Test Pricing Difference',future);
  const freshSlot = await makeSlot(freshTour,'open',3);
  await Departure.updateOne({_id:freshSlot.id},{$set:{priceNewAdult:2000000}});
  const priceUrl = '/search?price=1000000-2999999';
  assert.match(await (await check(base,priceUrl,200)).text(),/Test Pricing Difference/);
  const adminPrices = await (await check(base,'/admin/tour/list?price=2m-4m',200,{auth})).text();
  assert.match(adminPrices,/Test Pricing Difference/);
  assert.match(adminPrices,/2\.000\.000 đ/);
  await check(base,'/admin/departure/'+slot.id+'/roster',200,{auth});
  await check(base,'/admin/operations/report',200,{auth});

  const night = await makeTour("Test Hold", future);
  const abandonedInput = checkout(night);
  const abandonedResult = await (await place(abandonedInput)).json();
  const abandoned = await Order.findOne({ code: abandonedResult.orderCode });
  const expired = new Date(Date.now() - 1000);
  await Order.updateOne({ _id: abandoned.id }, { $set: { holdExpiresAt: expired } });
  await edit(abandoned, "confirmed", "unpaid", 409);
  await reconcileOrderHolds();
  await reconcileOrderHolds();
  const expiredOrder = await Order.findById(abandoned.id);
  assert.equal(expiredOrder.status, "cancel");
  assert.ok(expiredOrder.inventoryReleasedAt);
  assert.equal((await Tour.findById(night.id)).stockAdult, 3);
  const retryExpired = await place(abandonedInput, 400);
  assert.equal((await retryExpired.json()).reason, "restart-checkout");

  const interrupted = await Order.create({
    items: checkout(night).items, deleted: true, reservationState: "pending", reservationDeadline: expired,
  });
  await Tour.updateOne({ _id: night.id }, {
    $inc: { stockAdult: -1 }, $addToSet: { pendingReservationIds: interrupted.id },
  });
  await reconcileOrderHolds();
  assert.equal((await Tour.findById(night.id)).stockAdult, 3);
  assert.equal((await Order.findById(interrupted.id)).reservationState, "abandoned");

  const mockInput = { ...checkout(night), paymentMethod: "momo" };
  const mocked = await (await place(mockInput)).json();
  const mockOrder = await Order.findOne({ code: mocked.orderCode });
  const momoPage = await (await check(base, mocked.paymentUrl, 200)).text();
  assert.match(momoPage, /Thanh toán MoMo/);
  assert.doesNotMatch(momoPage, /giả lập/i);
  const cartPage = await (await check(base, "/cart", 200)).text();
  assert.match(cartPage, /Ví MoMo/);
  assert.doesNotMatch(cartPage, /giả lập/i);
  const submitMock = result => check(base, "/order/payment-momo-mock", 303, {
    method: "POST", form: { token: mockOrder.momoReturnToken, result },
  });
  await submitMock("failure");
  assert.equal((await Order.findById(mockOrder.id)).paymentStatus, "unpaid");
  await submitMock("success");
  const paid = await Order.findById(mockOrder.id);
  assert.equal(paid.paymentStatus, "paid");
  await submitMock("success");
  assert.equal(+(await Order.findById(mockOrder.id)).paidAt, +paid.paidAt);

  const lateInput = { ...checkout(night), paymentMethod: "momo" };
  const lateResult = await (await place(lateInput)).json();
  const late = await Order.findOne({ code: lateResult.orderCode });
  await Order.updateOne({ _id: late.id }, { $set: { holdExpiresAt: expired } });
  await check(base, "/order/payment-momo-mock", 303, {
    method: "POST", form: { token: late.momoReturnToken, result: "success" },
  });
  assert.equal((await Order.findById(late.id)).paymentStatus, "unpaid");
  await recordGatewayPayment(late);
  await reconcileOrderHolds();
  const latePaid = await Order.findById(late.id);
  assert.equal(latePaid.status, "cancel");
  assert.equal(latePaid.latePayment, true);
  assert.equal((await Tour.findById(night.id)).stockAdult, 2);

  const vnpayCart = await check(base, "/cart", 200);
  assert.match(await vnpayCart.text(), /value="vnpay"/);
  const localTour = await makeTour("Test Local VNPay", future);
  const localResult = await (await place({ ...checkout(localTour), paymentMethod: "vnpay" })).json();
  const localOrder = await Order.findOne({ code: localResult.orderCode });
  assert.equal(localOrder.vnpayMode, "mock");
  assert.match(localResult.paymentUrl, /^\/order\/payment-vnpay-confirm\?token=/);
  const confirmation = await check(base, localResult.paymentUrl, 200);
  const confirmationHtml = await confirmation.text();
  assert.match(confirmationHtml, /Thanh toán VNPay/);
  assert.match(confirmationHtml, /value="success">Thanh toán<\/button>/);
  assert.doesNotMatch(confirmationHtml, /value="failure"/);
  const backToOrder = confirmationHtml.match(/href="([^"]+)">Quay lại đơn hàng/);
  assert.ok(backToOrder);
  const pendingReceipt = await check(base, backToOrder[1].replaceAll("&amp;", "&"), 200);
  assert.match(await pendingReceipt.text(), /Chưa thanh toán/);
  assert.equal((await Order.findById(localOrder.id)).paymentStatus, "unpaid");
  assert.doesNotMatch(confirmationHtml, /không phát sinh giao dịch tiền thật/i);
  const confirmVNPay = result => check(base, "/order/payment-vnpay-confirm", 303, {
    method: "POST", form: { token: localOrder.vnpayReturnToken, result },
  });
  const rejected = await confirmVNPay("failure");
  assert.equal((await Order.findById(localOrder.id)).paymentStatus, "unpaid");
  const retry = await check(base, rejected.headers.get("location"), 200);
  assert.match(await retry.text(), /Tiếp tục thanh toán VNPay/);
  const accepted = await confirmVNPay("success");
  const afterVNPay = await Order.findById(localOrder.id);
  assert.equal(afterVNPay.paymentStatus, "paid");
  const receipt = await check(base, accepted.headers.get("location"), 200);
  const receiptHtml = await receipt.text();
  assert.match(receiptHtml, /Đã xác nhận thanh toán/);
  assert.doesNotMatch(receiptHtml, /không phát sinh giao dịch tiền thật/i);
  await confirmVNPay("success");
  assert.equal(+(await Order.findById(localOrder.id)).paidAt, +afterVNPay.paidAt);
  assert.equal((await Tour.findById(localTour.id)).stockAdult, 2);

  process.env.VNPAY_ENV = "live";
  await check(base, localResult.paymentUrl, 404);
  process.env.WEBSITE_DOMAIN = "https://checkout.example.test";
  process.env.VNPAY_URL = "https://pay.example.test";
  process.env.VNPAY_TMNCODE = "TESTSHOP";
  process.env.VNPAY_SECRET = randomBytes(32).toString("hex");
  process.env.ZALOPAY_DOMAIN = "https://wallet.example.test";
  process.env.ZALOPAY_APPID = "1234";
  process.env.ZALOPAY_KEY1 = randomBytes(32).toString("hex");
  process.env.ZALOPAY_KEY2 = randomBytes(32).toString("hex");
  const gatewayTour = await makeTour("Test Gateway", future);
  const vnpResult = await (await place({ ...checkout(gatewayTour), paymentMethod: "vnpay" })).json();
  const vnpOrder = await Order.findOne({ code: vnpResult.orderCode });
  assert.match(vnpResult.paymentUrl, /^\/order\/payment-vnpay\?/);
  const gatewayRedirect = await check(base, vnpResult.paymentUrl, 302);
  const gatewayUrl = new URL(gatewayRedirect.headers.get("location"));
  assert.equal(gatewayUrl.origin, "https://pay.example.test");
  assert.equal(gatewayUrl.searchParams.get("vnp_Amount"), String(vnpOrder.total * 100));
  assert.equal(gatewayUrl.searchParams.get("vnp_ReturnUrl"), "https://checkout.example.test/order/payment-vnpay-result");
  assert.match(gatewayUrl.searchParams.get("vnp_SecureHash"), /^[a-f0-9]{128}$/);
  assert.equal((await Order.findById(vnpOrder.id)).paymentStatus, "unpaid");
  const vnp = new URLSearchParams({
    vnp_TmnCode: process.env.VNPAY_TMNCODE,
    vnp_TxnRef: vnpOrder.code + "-" + vnpOrder.phone + "-123",
    vnp_Amount: vnpOrder.total * 100,
    vnp_TransactionNo: "123456",
    vnp_ResponseCode: "00",
    vnp_TransactionStatus: "00",
  });
  vnp.sort();
  vnp.set("vnp_SecureHash", createHmac("sha512", process.env.VNPAY_SECRET).update(vnp.toString()).digest("hex"));
  await check(base, "/order/payment-vnpay-result?" + vnp, 302);
  assert.equal((await Order.findById(vnpOrder.id)).paymentStatus, "unpaid");
  const vnpIpn = async () => (await check(base, "/order/payment-vnpay-ipn?" + vnp, 200)).json();
  assert.equal((await vnpIpn()).RspCode, "00");
  assert.equal((await vnpIpn()).RspCode, "02");
  assert.equal((await Order.findById(vnpOrder.id)).paymentStatus, "paid");

  const zaloResult = await (await place({ ...checkout(gatewayTour), paymentMethod: "zalopay" })).json();
  const zaloOrder = await Order.findOne({ code: zaloResult.orderCode });
  const data = JSON.stringify({ app_id: 1234, app_user: zaloOrder.code + "-" + zaloOrder.phone,
    amount: zaloOrder.total, zp_trans_id: 123456789 });
  const mac = createHmac("sha256", process.env.ZALOPAY_KEY2).update(data).digest("hex");
  const zaloIpn = await check(base, "/order/payment-zalopay-result", 200, { method: "POST", json: { data, mac } });
  assert.equal((await zaloIpn.json()).return_code, 1);
  assert.equal((await Order.findById(zaloOrder.id)).gatewayTransId, "123456789");

  const promo = await makeTour("Test Promotion", future);
  await Tour.updateOne({ _id: promo.id }, { $set: { position: 1000 } });
  await Setting.create({ websiteName: "Test", featuredOfferEndsAt: expired });
  const promoCart = await (await check(base, "/cart/detail", 200, {
    method: "POST", json: checkout(promo).items,
  })).json();
  assert.equal(promoCart.cart[0].priceNewAdult, 120000);
  const changedPrice = await place({ ...checkout(promo), expectedTotal: 100000 }, 400);
  assert.equal((await changedPrice.json()).reason, "refresh-cart");
  const correct = await (await place({ ...checkout(promo), expectedTotal: 120000 })).json();
  assert.equal((await Order.findOne({ code: correct.orderCode })).total, 120000);
  console.log("Đạt: đăng nhập, phân quyền, lịch cũ và lịch đợt, đặt đồng thời, thử lại, báo cáo, lọc giá, thu cọc và hoàn tiền, trạng thái, hết hạn, phục hồi giữ chỗ, MoMo giả lập, thông báo VNPay và ZaloPay mô phỏng, và hết ưu đãi.");
}

(async () => {
  await mongoose.connect(process.env.TEST_MONGODB_URI || "mongodb://127.0.0.1:27017", {
    dbName, serverSelectionTimeoutMS: 5000,
  });
  await fixtures();
})().catch(error => {
  console.error(error.stack);
  process.exitCode = 1;
}).finally(async () => {
  server?.close();
  if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});
