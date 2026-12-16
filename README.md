# Axiom Café POS – Phần mềm bán hàng và quản lý nguyên liệu cho quán Rovix cà phê, tích hợp chatbot AI

Đề tài QL10-D · Môn Quản lý dự án CNTT (MAN104) · Nhóm 5 Axiom · Tống Nhật Bảo An – 2380600023 – 23DTHB4 (HUTECH)

Bản demo chạy được trên máy cá nhân, dùng để quay video và nộp bài giữa kỳ.

## 1. Chức năng chính

| Phân hệ | Trang | Nội dung |
|---|---|---|
| Bán hàng tại quầy | `/pos.html` | Chọn món theo nhóm và size, tích điểm theo SĐT (có hỏi khách đồng ý), thu tiền mặt có tính tiền thối, tạo mã QR chuyển khoản động (VietQR) theo từng đơn, mở ca và chốt ca có đối chiếu tiền mặt |
| Đối soát chuyển khoản | webhook `/api/sepay/webhook` | Nhận báo có từ SePay, đọc mã đơn `AXxxxxxx` trong nội dung CK, chỉ xác nhận khi nhận **đủ** tiền, cộng dồn nếu khách CK thiếu rồi CK thêm, bỏ qua giao dịch trùng |
| Khách gọi món tại bàn | `/order.html?ban=5` | Khách quét QR trên bàn, xem menu, gọi món, ghi chú, xem trạng thái đơn, chatbot gợi ý món và tạo giỏ hàng nháp |
| Pha chế | `/bar.html` | Màn hình đơn theo thời gian thực: Mới → Đang làm → Xong, xem công thức từng món |
| Kho nguyên liệu | `/admin.html#kho` | Nhập kho theo lô (hạn dùng, nhà cung cấp, đơn giá), tự trừ kho theo công thức khi bán (lô hết hạn trước xuất trước – FEFO), hủy hàng có lý do, kiểm kê và báo chênh lệch, cảnh báo sắp hết / sắp hết hạn, gợi ý số lượng cần nhập |
| Thực đơn và giá vốn | `/admin.html#thucdon` | Món, size, giá bán, công thức định lượng; giá vốn và biên lãi tự tính, cảnh báo món có biên lãi dưới ngưỡng |
| Báo cáo | `/admin.html` | Doanh thu, lãi gộp, tiền mặt/CK theo ngày, 7 ngày, 30 ngày; doanh thu theo món, theo giờ; xuất CSV |
| Chatbot AI | mọi trang | Gemini API có gọi hàm (function calling). Chatbot **chỉ đọc** dữ liệu, quyền xem theo vai trò, không lộ SĐT khách. Không có API key thì chạy chế độ trả lời theo từ khóa |
| Quản trị | `/admin.html` | Tài khoản nhân viên 5 vai trò, khóa/mở, đổi mật khẩu; cài đặt ngưỡng; nhật ký thao tác |

## 2. Cài đặt và chạy

Yêu cầu: Node.js 18 trở lên (khuyên dùng bản LTS 22).

```bash
npm install
npm start            # lần đầu tự tạo CSDL + dữ liệu bán hàng mẫu 7 ngày
npm run reset-db     # khi muốn xóa sạch và làm lại dữ liệu mẫu (trước khi quay video)
```

Mở trình duyệt: http://localhost:3000

Cấu hình (không bắt buộc): sao chép `.env.example` thành `.env` rồi điền

- `GEMINI_API_KEY`: key miễn phí tại https://aistudio.google.com/apikey để chatbot dùng AI thật.
- `BANK_ID`, `BANK_ACCOUNT`, `BANK_ACCOUNT_NAME`: tài khoản nhận tiền để mã QR là QR thật.
- `SEPAY_API_KEY`: khóa dùng khi tạo webhook trên SePay (header `Authorization: Apikey <key>`).
- `DEMO_MODE=true`: hiện nút "Giả lập ngân hàng" trên màn hình QR để demo không cần chuyển tiền thật.

Để SePay gọi được webhook vào máy cá nhân, cần đưa máy ra Internet (ví dụ `ngrok http 3000`) hoặc chạy trên VPS, rồi khai báo URL `https://<địa-chỉ>/api/sepay/webhook` trong SePay.

## 3. Tài khoản đăng nhập (ID + mật khẩu)

| Vai trò | ID | Mật khẩu | Được dùng |
|---|---|---|---|
| Chủ quán | `chuquan` | `chuquan123` | Toàn bộ hệ thống |
| Quản lý ca | `quanly` | `quanly123` | Bán hàng, pha chế, báo cáo, kho, đối soát (SĐT khách bị che) |
| Thu ngân | `thungan` | `thungan123` | Bán hàng, ca làm, xem màn hình pha chế |
| Pha chế | `phache` | `phache123` | Màn hình pha chế, công thức, tồn kho qua chatbot |
| Kho | `kho` | `kho123` | Nhập kho, hủy hàng, kiểm kê, cảnh báo, gợi ý nhập |

Khách gọi món không cần tài khoản: http://localhost:3000/order.html?ban=5

Đây là mật khẩu demo. Khi chạy thật, đăng nhập `chuquan` vào **Quản lý → Nhân viên** để đổi mật khẩu.

## 4. Kịch bản demo nhanh (khoảng 5 phút)

1. Đăng nhập `chuquan` → tab **Tổng quan**: doanh thu, lãi gộp, biểu đồ 7 ngày, cảnh báo kho.
2. **Bán hàng**: chọn 1 Cà phê sữa đá M + 2 Bạc xỉu L → **Chuyển khoản QR** → bấm *CK thiếu* → trạng thái "còn thiếu" → bấm *CK đủ tiền* → đơn tự xác nhận.
3. **Pha chế**: đơn vừa trả tiền nằm ở cột Mới → Bắt đầu làm → Xong.
4. Điện thoại/tab khác mở `order.html?ban=5` → hỏi chatbot "cho mình 2 bạc xỉu size L" → Thêm vào giỏ → Gửi đơn. Màn hình thu ngân báo bàn 5 vừa gọi món.
5. **Kho**: nhập lô sữa tươi mới, hủy 2 bánh croissant hết hạn, kiểm kê; xem gợi ý nhập hàng.
6. **Trợ lý AI**: hỏi "nguyên liệu nào sắp hết", "doanh thu hôm qua". Đăng nhập `thungan` hỏi doanh thu → bị từ chối đúng quyền.
7. **Đối soát chuyển khoản**: thấy giao dịch thiếu tiền, đủ tiền, trùng.

## 5. Cấu trúc mã nguồn

```
server.js            API (Express), phân quyền theo vai trò, webhook SePay, sự kiện thời gian thực (SSE)
src/db.js            Lược đồ SQLite (sql.js) + dữ liệu khởi tạo, băm mật khẩu scrypt
src/logic.js         Nghiệp vụ: đơn hàng, thanh toán, đối soát, kho FEFO, ca, báo cáo, cảnh báo
src/chatbot.js       Chatbot: Gemini function calling + chế độ không cần mạng; công cụ chỉ đọc theo vai trò
src/seedHistory.js   Sinh dữ liệu bán hàng mẫu 7 ngày (cố định, chạy lại ra cùng kết quả)
public/              Giao diện: login, pos, bar, order (khách), admin
data/cafe.db         CSDL (tự tạo, không đưa lên GitHub)
```

## 6. Giới hạn của bản demo

- Phiên đăng nhập lưu trong bộ nhớ: khởi động lại server thì cần đăng nhập lại.
- Chưa xuất hóa đơn điện tử, chưa in bill ra máy in nhiệt (nằm ngoài phạm vi giữa kỳ).
- Ảnh QR lấy từ img.vietqr.io nên cần Internet; thông tin chuyển khoản vẫn hiện khi offline.
