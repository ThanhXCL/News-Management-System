<img src="public/assets/images/logo-viettravel.png" alt="VietTravel" width="240">

# VietTravel — Hệ thống quản lý và điều hành tour du lịch

VietTravel phục vụ hai nhóm người dùng. Khách tìm tour, chọn đợt khởi hành, đặt chỗ, thanh toán và tra cứu đơn trên website. Nhân sự vận hành dùng **Admin VietTravel** để quản lý tour, sức chứa, danh sách khách, đơn hàng và tiền thu theo từng chuyến.

Ứng dụng dùng **Node.js 22.12+**, **Express 5**, **Pug**, **MongoDB** và **Mongoose**. Hai khu vực dùng chung dữ liệu và các quy tắc nghiệp vụ ở máy chủ.

## Chạy cục bộ

**Yêu cầu** gồm Node.js từ 22.12, Yarn Classic 1.x và MongoDB đang chạy. Cấu hình mẫu kết nối MongoDB tại `127.0.0.1:27017`.

Trên máy mới, lấy mã nguồn và tạo tệp cấu hình.

```sh
git clone https://github.com/ThanhXCL/Tour-Management-and-Operations-System.git
cd Tour-Management-and-Operations-System
yarn install --frozen-lockfile
cp .env.example .env
```

Tạo khóa ký phiên bằng lệnh sau, rồi dán giá trị vào `JWT_SECRECT` trong `.env`. Khóa phải dài ít nhất 32 ký tự. Sửa `DATABASE` nếu MongoDB dùng địa chỉ hoặc tên cơ sở dữ liệu khác.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Để xem đầy đủ luồng vận hành, nạp dữ liệu trình diễn vào cơ sở dữ liệu phát triển mới. Thay email ví dụ bằng địa chỉ tài khoản bạn muốn tạo.

```sh
npm run setup -- --demo
npm run admin:create -- admin@example.com
npm start
```

Lệnh tạo quản trị in mật khẩu tự sinh một lần trên terminal. Đăng nhập rồi đổi mật khẩu trong **Thông tin cá nhân**. Dùng `npm run dev` khi cần tự khởi động lại ứng dụng sau khi sửa mã.

| Điểm truy cập | Đường dẫn mặc định |
| --- | --- |
| Website khách hàng | [Trang chủ](http://localhost:3000/) · [Tìm tour](http://localhost:3000/search) |
| Tra cứu đơn | [Tra cứu đơn](http://localhost:3000/order/lookup) |
| Khu vực quản trị | [Đăng nhập quản trị](http://localhost:3000/admin/account/login) |

### Chọn dữ liệu khởi tạo

| Lệnh | Dữ liệu được tạo |
| --- | --- |
| `npm run setup` | Danh mục, thành phố và 4 tour cơ bản. |
| `npm run setup -- --demo` | Trên cơ sở dữ liệu mới, tạo 60 tour, 8 danh mục, 6 đợt, 52 đơn và 24 đăng ký nhận tin. Dữ liệu khách là dữ liệu mô phỏng. |
| `npm run setup -- --empty` | Khởi tạo các mô hình và chỉ mục được nạp bởi lệnh setup, phù hợp khi muốn tự nhập dữ liệu. |

Có thể mở MongoDB Compass bằng chuỗi kết nối trong `DATABASE`. Tên cơ sở dữ liệu mặc định là `quan_ly_tour_du_lich`.

## Chức năng

| Khu vực | Chức năng chính |
| --- | --- |
| Website khách hàng | Tìm theo điểm đến, ngày, nơi đi và giá. Xem thông tin tour, chọn đợt và số khách, đặt qua giỏ hàng. Tra cứu đơn bằng mã và số điện thoại. |
| Tour và danh mục | Quản lý nội dung, ảnh, lịch trình, giá và phân loại. Chuyển tour vào thùng rác, khôi phục hoặc xóa vĩnh viễn khi đủ quyền và không còn dữ liệu liên quan. |
| Đợt khởi hành | Lên lịch theo giờ Việt Nam, cấu hình điểm đón, hướng dẫn viên, giá và sức chứa theo nhóm hành khách. Xem và cập nhật danh sách khách của từng đợt. |
| Đơn và thanh toán | Tìm đơn theo mã, tên hoặc số điện thoại. Cập nhật liên hệ, xử lý trạng thái, ghi cọc, thu phần còn lại và ghi nhận khoản đã hoàn. |
| Báo cáo và nhật ký | Xem số đơn, lượng khách, tỷ lệ lấp đầy, doanh số và tiền thu ròng theo đợt. Theo dõi dòng tiền theo tháng và lịch sử thao tác. |
| Tài khoản và hỗ trợ | Quản lý nhóm quyền và quyền riêng của tài khoản cấp dưới. Tiếp nhận yêu cầu liên hệ, đăng ký nhận tin và hỗ trợ khách bằng chat tư vấn. |

## Quy tắc nghiệp vụ

- **Giá và lịch đặt.** Máy chủ kiểm tra lịch, giá và tồn chỗ trước khi lưu. Giá hoặc lịch thay đổi sẽ yêu cầu khách rà lại giỏ. Sau khi tour có đợt đầu tiên, khách đặt qua các đợt đang mở bán. Mỗi dòng đơn lưu giá, lịch và điểm đón tại thời điểm đặt.
- **Giữ chỗ.** Đơn chưa xác nhận và chưa thu tiền giữ chỗ mặc định 30 phút với cổng trực tuyến hoặc chuyển khoản, 24 giờ với tiền mặt, và tối đa đến giờ khởi hành. Tác vụ định kỳ chạy mỗi 30 giây để xử lý hết hạn và trả chỗ. Replica set dùng giao dịch nhiều tài liệu. MongoDB standalone dùng dấu giữ chỗ để tiếp tục đối soát khi xử lý bị gián đoạn.
- **Trạng thái đơn.** Đơn đi từ **Chờ xác nhận → Đã xác nhận → Đang thực hiện → Hoàn thành**. Đơn trực tuyến cần thanh toán trước khi xác nhận. Đơn có giá trị dương cần thu đủ để hoàn thành. Đơn đã hủy là trạng thái kết thúc.
- **Danh sách khách.** Xem danh sách của đợt cần quyền xem đợt và xem đơn. Sửa cần thêm quyền cập nhật đơn. Đổi tên giữ nguyên giá. Đổi số lượng ở đơn đủ điều kiện sẽ cập nhật tồn và tính lại tổng theo đơn giá đã lưu. Nếu tiền đã thu vượt tổng mới, cần xử lý phần hoàn trước.
- **Báo cáo.** Doanh số theo đợt tính từ các đơn chưa hủy. Tiền thu ròng trừ khoản đã hoàn và có thể gồm phần còn giữ của đơn đã hủy. Với đơn nhiều dòng, số tiền được phân bổ theo giá trị từng dòng. Biểu đồ tháng dùng ngày ghi nhận thu hoặc hoàn.
- **Cấp quyền.** Trong **Cài đặt chung → Nhóm quyền**, chọn tài khoản cấp dưới để gán quyền theo nhóm hoặc chọn quyền riêng. Cấp quản lý chỉ được giao quyền mình đang có cho cấp thấp hơn. Tạo, sửa tài khoản và cấp quyền riêng yêu cầu cả quyền quản lý tài khoản lẫn quyền quản lý nhóm. Máy chủ kiểm tra quyền theo từng thao tác.

## Cấu hình tích hợp

Dùng [.env.example](.env.example) để tra tên biến. Đặt bí mật trong `.env` cục bộ hoặc môi trường triển khai.

| Tính năng | Cấu hình |
| --- | --- |
| Kết nối và phiên | `DATABASE`, `HOST`, `PORT`, `JWT_SECRECT`, `WEBSITE_DOMAIN`. |
| Thời hạn giữ chỗ | `BOOKING_HOLD_MINUTES`, `CASH_BOOKING_HOLD_MINUTES`. |
| Tải ảnh | `CLOUDINARY_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`. Khi chưa cấu hình Cloudinary, ảnh tải lên được lưu ở `public/uploads`. |
| Soạn nội dung | `TINYMCE_API_KEY` để dùng TinyMCE Cloud. Khi để trống, form dùng ô văn bản. |
| Email đặt lại mật khẩu | `GMAIL_USER`, `GMAIL_PASS`. Mã xác nhận có hạn 5 phút và dùng một lần. |
| Chat tư vấn | Chat tra catalog công khai khi chưa có khóa AI. Đặt `OPENAI_API_KEY` để bật AI và dùng `OPENAI_MODEL` để chọn mô hình. Chat quay về tra catalog nếu AI không phản hồi. |

### Thanh toán

| Phương thức | Cách bật và điểm nhận kết quả |
| --- | --- |
| Tiền mặt | Có sẵn. Nhân sự ghi khoản đã thu vào sổ của đơn. |
| Chuyển khoản | Điền đủ `BANK_NAME`, `BANK_ACCOUNT_NAME`, `BANK_ACCOUNT_NUMBER`. Nhân sự ghi thu sau khi đối chiếu. |
| MoMo | Cục bộ dùng `MOMO_ENV=mock`. Khi kết nối cổng, dùng `sandbox` hoặc `production` và điền `MOMO_PARTNER_CODE`, `MOMO_ACCESS_KEY`, `MOMO_SECRET_KEY`. IPN HTTPS công khai trỏ đến `POST /order/payment-momo-ipn`, có thể đặt riêng bằng `MOMO_IPN_URL`. |
| VNPay | Cục bộ dùng `VNPAY_ENV=mock`. Khi kết nối cổng, đặt `VNPAY_ENV=live` và điền `VNPAY_TMNCODE`, `VNPAY_SECRET`, `VNPAY_URL`. Dùng `WEBSITE_DOMAIN` HTTPS và đăng ký `GET /order/payment-vnpay-ipn`. |
| ZaloPay | Điền `ZALOPAY_APPID`, `ZALOPAY_KEY1`, `ZALOPAY_KEY2`, `ZALOPAY_DOMAIN` và `WEBSITE_DOMAIN` HTTPS. Callback tại `POST /order/payment-zalopay-result`. |

Chế độ mô phỏng chỉ hoạt động trên máy cục bộ ngoài `NODE_ENV=production`. Khi bật cổng, thông báo máy chủ hợp lệ xác nhận khoản thu. Trang khách quay về hiển thị kết quả tra cứu. Nếu tiền đến sau khi đơn hết hạn, hệ thống ghi nhận để đối soát và xử lý hoàn tiền. Hoàn tiền qua cổng được thực hiện tại cổng trước khi ghi vào sổ.

## Kiểm thử

Chạy khi MongoDB cục bộ hoạt động.

```sh
npm test
```

Có thể chỉ định máy chủ kiểm thử khác bằng `TEST_MONGODB_URI`. Bộ kiểm thử dùng cơ sở dữ liệu tạm, gọi các tuyến HTTP và dọn dữ liệu khi kết thúc. Các kịch bản bao gồm xác thực, phân quyền, tranh chỗ, gửi lại yêu cầu, giữ chỗ hết hạn, điều chỉnh số khách, báo cáo, đăng ký nhận tin và phản hồi từ cổng thanh toán mô phỏng. Xem [bộ kiểm thử tích hợp](tests/booking.integration.js).

### Luồng trình diễn

1. Vào **Đợt khởi hành** và tìm một đợt đang mở bán, còn chỗ.
2. Mở tour ở website khách, chọn đúng đợt và đặt bằng tiền mặt hoặc phương thức mô phỏng. Lưu mã tra cứu.
3. Vào **Đơn hàng** để tìm đơn. Mở **Danh sách khách** của đợt để đối chiếu số chỗ đã giữ và thử sửa tên.
4. Với đơn tiền mặt, ghi một khoản thu rồi kiểm tra số dư ở chi tiết đơn và phân bổ trên **Báo cáo theo đợt**.
5. Dùng tài khoản cấp dưới để kiểm tra các chức năng theo nhóm quyền đã gán.

## Cấu trúc mã nguồn

| Vị trí | Trách nhiệm |
| --- | --- |
| [index.js](index.js) | Khởi động Express, kết nối MongoDB, khởi tạo quyền và lên lịch đối soát giữ chỗ. |
| [routes/client](routes/client) và [routes/admin](routes/admin) | Tuyến công khai, tuyến quản trị và điều kiện truy cập. |
| [controllers](controllers), [middlewares](middlewares), [validates](validates) | Xử lý yêu cầu, xác thực, phân quyền và kiểm tra dữ liệu. |
| [helpers](helpers) | Tính giá, giữ chỗ, xử lý thanh toán, lọc catalog và phân bổ báo cáo. |
| [models](models) | Mô hình Mongoose cho tour, đợt, đơn, tài khoản, quyền và dữ liệu hỗ trợ. |
| [views](views) và [public](public) | Mẫu Pug, CSS, JavaScript và ảnh giao diện. |
| [scripts](scripts) | Khởi tạo dữ liệu và tạo tài khoản quản trị. |
| [tests](tests) | Kiểm thử tích hợp với ứng dụng và MongoDB. |
