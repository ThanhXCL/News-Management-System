# Quản lý tour du lịch

Ứng dụng Node.js, Express, Pug và MongoDB. Giao diện đặt tour nằm ở `/`, khu vực quản trị ở `/admin`.

## Chạy trên máy

Cần Node.js 22.12 trở lên và MongoDB. Nếu cài lại các gói, dùng `yarn install --frozen-lockfile`. Dự án bàn giao trên máy đã có `.env` với cơ sở dữ liệu riêng `quan_ly_tour_du_lich` và khóa phiên ngẫu nhiên. Khi dựng ở máy khác, sao chép `.env.example` thành `.env` và đặt `JWT_SECRECT` bằng chuỗi ngẫu nhiên từ 32 ký tự trở lên.

```sh
npm run setup
npm run admin:create -- email-cua-ban@example.com
npm start
```

Lệnh tạo quản trị in mật khẩu một lần trên terminal. Đăng nhập ở `http://localhost:3000/admin` rồi có thể đổi mật khẩu trong **Thông tin cá nhân**. `npm run setup` bổ sung danh mục, thành phố và bốn tour mẫu nếu chưa có. Dùng `npm run setup -- --empty` để chỉ tạo collection và index. Ảnh tải lên được lưu ở `public/uploads` khi chưa cấu hình Cloudinary.

## Mở cơ sở dữ liệu trong MongoDB Compass

Thêm một kết nối với `mongodb://127.0.0.1:27017/quan_ly_tour_du_lich`, chọn **Connect** rồi mở database **quan_ly_tour_du_lich**. Các collection chính gồm `tours`, `categories`, `orders` và `accounts-admin`.

## Tính năng quản trị

- Danh sách tour lọc theo danh mục, khoảng giá bán người lớn, người tạo, trạng thái, ngày tạo và ngày khởi hành. Danh sách đơn hàng lọc thêm theo phương thức và trạng thái thanh toán, tìm theo mã đơn, tên hoặc số điện thoại.
- Tạo nhóm quyền trong **Cài đặt chung → Nhóm quyền**. Gán nhóm trong **Tài khoản quản trị**. Quyền được kiểm tra ở máy chủ cho từng thao tác. Sửa và tạo tài khoản yêu cầu cả quyền quản lý tài khoản lẫn quyền quản lý nhóm.
- Dashboard hiển thị tối đa năm đơn mới nhất cho tài khoản có quyền xem đơn hàng. Biểu đồ chỉ tính đơn đã thanh toán theo ngày thu tiền và giờ Việt Nam.
- Checkout kiểm tra số chỗ và tính lại giá trên máy chủ. MongoDB replica set dùng giao dịch nhiều tài liệu. Khi chạy MongoDB standalone, ứng dụng hoàn lại số chỗ đã trừ nếu quá trình tạo đơn gặp lỗi và kết nối MongoDB vẫn hoạt động. Đơn tiền mặt hoặc chuyển khoản chưa thanh toán được hoàn chỗ khi hủy. Giao dịch trực tuyến và đơn đã thu tiền cần đối soát trước khi hủy.

## Phương thức thanh toán trong giỏ hàng

Tiền mặt có sẵn. ZaloPay và VNPay xuất hiện khi có đủ thông tin cổng thanh toán và địa chỉ website HTTPS. Để hiển thị lựa chọn chuyển khoản với thông tin nhận tiền, cấu hình `BANK_NAME`, `BANK_ACCOUNT_NAME` và `BANK_ACCOUNT_NUMBER` trong `.env`.

Nếu dùng trình soạn thảo TinyMCE Cloud, đặt khóa của bạn trong `TINYMCE_API_KEY`. Có thể nhập nội dung bằng ô văn bản khi biến này để trống.

## Email đặt lại mật khẩu

Thiết lập `GMAIL_USER` và `GMAIL_PASS` trong môi trường chạy nếu muốn gửi mã xác thực qua Gmail. Mã có hạn 5 phút và chỉ dùng được một lần.

## Cấu hình MoMo

Ví MoMo được bật khi điền `MOMO_PARTNER_CODE`, `MOMO_ACCESS_KEY`, `MOMO_SECRET_KEY` và cấu hình IPN HTTPS công khai. `WEBSITE_DOMAIN` là địa chỉ khách quay về sau thanh toán. `MOMO_IPN_URL` có thể dùng URL khác với miền này và phải trỏ tới `POST /order/payment-momo-ipn`. Mặc định ứng dụng gọi MoMo Sandbox. Chỉ đặt `MOMO_ENV=production` khi dùng thông tin đối tác production.

Trình duyệt quay về trang đơn hàng để xem trạng thái. Máy chủ đánh dấu đã thanh toán khi nhận IPN hợp lệ với chữ ký HMAC, mã đối tác, mã đơn, số tiền và mã giao dịch khớp. IPN có thể được gửi lại mà không ghi nhận thêm một khoản thanh toán.

[Xem tài liệu MoMo](https://developers.momo.vn/v3/vi/docs/payment/api/wallet/onetime/)
