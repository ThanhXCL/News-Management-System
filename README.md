# Hệ thống quản lý và điều hành tour du lịch

Ứng dụng Node.js, Express, Pug và MongoDB. Giao diện đặt tour nằm ở `/`, khu vực quản trị ở `/admin`.

## Chạy trên máy

Cần Node.js 22.12 trở lên và MongoDB. Nếu cài lại các gói, dùng `yarn install --frozen-lockfile`. Dự án bàn giao trên máy đã có `.env` với cơ sở dữ liệu riêng `quan_ly_tour_du_lich` và khóa phiên ngẫu nhiên. Khi dựng ở máy khác, sao chép `.env.example` thành `.env` và đặt `JWT_SECRECT` bằng chuỗi ngẫu nhiên từ 32 ký tự trở lên.

```sh
npm run setup -- --demo
npm run admin:create -- email-cua-ban@example.com
npm start
```

Lệnh tạo quản trị in mật khẩu một lần trên terminal. Đăng nhập ở `http://localhost:3000/admin` rồi có thể đổi mật khẩu trong **Thông tin cá nhân**. `npm run setup` bổ sung danh mục, thành phố và bốn tour mẫu nếu chưa có. Dùng `npm run setup -- --demo` trên database mới để thêm 60 tour, 8 danh mục, 6 đợt khởi hành, 52 đơn và 24 đăng ký nhận tin mô phỏng. Bộ dữ liệu dùng ảnh trong dự án, không chứa dữ liệu khách thật. Dùng `npm run setup -- --empty` để chỉ tạo collection và index. Ảnh tải lên được lưu ở `public/uploads` khi chưa cấu hình Cloudinary.

## Mở cơ sở dữ liệu trong MongoDB Compass

Thêm một kết nối với `mongodb://127.0.0.1:27017/quan_ly_tour_du_lich`, chọn **Connect** rồi mở database **quan_ly_tour_du_lich**. Các collection chính gồm `tours`, `categories`, `orders` và `accounts-admin`.

## Tính năng quản trị

- Danh sách tour lọc theo danh mục, khoảng giá bán người lớn, người tạo, trạng thái, ngày tạo và ngày khởi hành. Danh sách đơn hàng lọc thêm theo phương thức và trạng thái thanh toán, tìm theo mã đơn, tên hoặc số điện thoại.
- Tạo nhóm quyền trong **Cài đặt chung → Nhóm quyền**. Gán nhóm trong **Tài khoản quản trị**. Quyền được kiểm tra ở máy chủ cho từng thao tác. Sửa và tạo tài khoản yêu cầu cả quyền quản lý tài khoản lẫn quyền quản lý nhóm.
- Dashboard phân trang đơn mới nhất, mặc định năm đơn mỗi trang, cho tài khoản có quyền xem đơn hàng. Biểu đồ tính khoản thu trừ khoản hoàn theo ngày ghi nhận và giờ Việt Nam.
- Checkout kiểm tra lịch tương lai, số chỗ và giá trên máy chủ. Nếu giá khác số tiền khách vừa xem, giỏ hàng yêu cầu khách tải lại để xác nhận giá mới.
- Đơn đi qua **Chờ xác nhận → Đã xác nhận → Đang thực hiện → Hoàn thành**. Đơn trực tuyến cần thanh toán trước khi xác nhận. Đơn có giá trị dương cần thu đủ trước khi hoàn thành. Đơn đã hủy không mở lại.
- Đơn chưa xác nhận và chưa thu tiền giữ chỗ tối đa 30 phút với cổng thanh toán hoặc chuyển khoản, 24 giờ với tiền mặt, và không quá giờ khởi hành. Đổi bằng `BOOKING_HOLD_MINUTES` và `CASH_BOOKING_HOLD_MINUTES`. Khi ứng dụng khởi động và mỗi 30 giây, tiến trình rà lại đơn hết hạn, trả chỗ và xử lý lượt giữ chỗ bị gián đoạn. Đơn thật đang giữ chỗ từ phiên bản cũ được cấp thời hạn khi lần đầu đối soát.
- MongoDB replica set sử dụng giao dịch nhiều tài liệu. Trên MongoDB standalone, chỗ giữ và dấu đối soát được ghi cùng lần cập nhật tồn kho. Nếu máy chủ dừng giữa chừng, lần chạy kế tiếp hoàn chỗ dựa trên nhật ký MongoDB. Khoản thanh toán đến muộn được ghi để đối soát và hoàn tiền, đơn đã hủy vẫn đóng.
- Bộ lọc giá và ngày khởi hành dùng đợt mở bán phù hợp. Với tour chưa có đợt, danh sách sử dụng chi tiết lịch và giá của tour. Giờ kết thúc ưu đãi trong **Thông tin website** áp dụng cho giá giảm của tour nổi bật dùng lịch cũ. Đợt có bảng giá riêng giữ giá đã cấu hình.

## Điều hành và theo dõi đơn

- **Đợt khởi hành** lưu giờ đi theo giờ Việt Nam, điểm đón, hướng dẫn viên, giá và sức chứa theo nhóm hành khách. Sau khi tạo đợt đầu tiên, tour chỉ nhận đặt chỗ trên các đợt đang mở bán. Đơn cũ vẫn giữ lịch và giá tại thời điểm đặt.
- Mở **Danh sách khách** ở từng đợt để xem đơn và bổ sung tên hành khách. Mục này yêu cầu quyền xem tour và xem đơn hàng. Bổ sung tên yêu cầu quyền cập nhật đơn.
- Mở **Sổ thu và hoàn tiền** trong chi tiết đơn để ghi nhận tiền cọc, thanh toán phần còn lại hoặc khoản đã hoàn. Với giao dịch trực tuyến, hoàn tiền tại cổng và đối soát trước khi ghi sổ.
- **Báo cáo theo đợt** hiển thị số khách, tỷ lệ lấp đầy, doanh số và tiền thu ròng. Khoản tiền của đơn nhiều tour được phân bổ theo giá trị giao dịch từng dòng. **Nhật ký điều hành** ghi người và thời gian cập nhật đợt, sửa giá, số chỗ, nhóm trạng thái và các khoản thu hoặc hoàn.
- Trang khách có **Tra cứu đơn** tại /order/lookup. Đơn mới có mã ngắn và được lưu trên trình duyệt đặt đơn. Trên thiết bị khác, dùng mã đơn và số điện thoại hoặc gửi yêu cầu hỗ trợ.

## Phương thức thanh toán trong giỏ hàng

Tiền mặt có sẵn. ZaloPay xuất hiện khi có đủ thông tin cổng thanh toán và địa chỉ website HTTPS. Để thử VNPay trên localhost, đặt `VNPAY_ENV=mock` rồi chọn **VNPay** trong giỏ hàng. Màn xác nhận cục bộ không thu tiền. Khi dùng cổng thật, đặt `VNPAY_ENV=live` và điền `VNPAY_TMNCODE`, `VNPAY_SECRET`, `VNPAY_URL` cùng địa chỉ website HTTPS. Với VNPay, đăng ký `GET /order/payment-vnpay-ipn` làm URL thông báo máy chủ. Trang khách quay về chỉ xem trạng thái. Để hiển thị lựa chọn chuyển khoản với thông tin nhận tiền, cấu hình `BANK_NAME`, `BANK_ACCOUNT_NAME` và `BANK_ACCOUNT_NUMBER` trong `.env`.

Nếu dùng trình soạn thảo TinyMCE Cloud, đặt khóa của bạn trong `TINYMCE_API_KEY`. Có thể nhập nội dung bằng ô văn bản khi biến này để trống.

## Email đặt lại mật khẩu

Thiết lập `GMAIL_USER` và `GMAIL_PASS` trong môi trường chạy nếu muốn gửi mã xác thực qua Gmail. Mã có hạn 5 phút và chỉ dùng được một lần.

## Cấu hình MoMo

Với `MOMO_ENV=mock`, truy cập từ localhost và chọn **Ví MoMo** trong giỏ. Có thể mô phỏng thành công, thất bại rồi thử lại. Chế độ này dùng đơn MongoDB thật của môi trường local, không gọi API MoMo và không trừ tiền. Ứng dụng từ chối chế độ giả lập khi chạy với `NODE_ENV=production` hoặc trên địa chỉ máy chủ công khai.

Với `MOMO_ENV=sandbox` hoặc `MOMO_ENV=production`, ví MoMo được bật khi điền `MOMO_PARTNER_CODE`, `MOMO_ACCESS_KEY`, `MOMO_SECRET_KEY` và cấu hình IPN HTTPS công khai. `WEBSITE_DOMAIN` là địa chỉ khách quay về sau thanh toán. `MOMO_IPN_URL` có thể dùng URL khác với miền này và phải trỏ tới `POST /order/payment-momo-ipn`. Mặc định ứng dụng gọi MoMo Sandbox. Chỉ đặt `MOMO_ENV=production` khi dùng thông tin đối tác production.

Trình duyệt quay về trang đơn hàng để xem trạng thái. Máy chủ đánh dấu đã thanh toán khi nhận IPN hợp lệ với chữ ký HMAC, mã đối tác, mã đơn, số tiền và mã giao dịch khớp. IPN có thể được gửi lại mà không ghi nhận thêm một khoản thanh toán.

## Kiểm thử

Chạy `npm test` khi MongoDB local đang chạy. Có thể đặt `TEST_MONGODB_URI` cho máy chủ kiểm thử riêng. Bộ kiểm thử tạo database tạm, kiểm tra các luồng đặt tour, tình trạng đơn, số chỗ, lọc giá, ưu đãi và MoMo giả lập, rồi dọn dữ liệu tạm sau khi chạy.

[Tài liệu MoMo](https://developers.momo.vn/v3/vi/docs/payment/api/wallet/onetime/) · [Tài liệu VNPay](https://sandbox.vnpayment.vn/apis/docs/thanh-toan-pay/pay.html) · [Tài liệu ZaloPay](https://docs.zalopay.vn/vi/docs/specs/callback-api/)

## Chat tư vấn tour

Khung **Chat tư vấn** xuất hiện trên các trang khách. Khi chưa có khóa OpenAI, chat tra cứu các tour đang mở bán từ MongoDB, hỗ trợ giới hạn ngân sách cơ bản và dẫn khách tới trang tra cứu đơn hoặc Liên hệ khi cần.

Đặt `OPENAI_API_KEY` trong `.env` và khởi động lại để bật trả lời bằng AI. `OPENAI_MODEL` mặc định là `gpt-6.1-terra`. Khóa nằm ở máy chủ. Chat chỉ truy vấn catalog công khai và gửi câu hỏi đã lọc các định dạng liên hệ phổ biến cùng các tour phù hợp tới OpenAI. Ứng dụng dùng `store: false` cho Responses API và chuyển về tra cứu tự động nếu dịch vụ AI không phản hồi.
