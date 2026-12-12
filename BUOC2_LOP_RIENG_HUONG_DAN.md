# BẢN SỬA THỬ NGHIỆM: LỚP TÍCH ĐIỂM RIÊNG

## Đã sửa trong index.html
1. **Admin → Quản lý giáo viên → Phân lớp**: có thể chọn bộ lọc `⭐ Chỉ lớp tích điểm riêng` và giao lớp độc lập cho giáo viên bằng ô tích.
2. **Giáo viên tự do**: hiện hộp phân lớp để Admin giao lớp riêng (trước đó hộp này bị ẩn).
3. **Lưu phân quyền**: không xóa mã lớp riêng khi thay đổi vai trò giáo viên sang `independent_teacher`, `foreign_teacher` hoặc `dept_head`. Với hai vai trò sau, chỉ giữ các quyền lớp riêng, không cấp lớp nhập điểm.
4. **Trang Điểm tích lũy**: giáo viên thấy lớp riêng mình tạo **hoặc** lớp được Admin giao (`assignedClassIds`). Không đưa lớp riêng sang khu nhập điểm cuối khóa.
5. **Giảm nguy cơ lớp biến mất tạm thời**: khi đang đồng bộ dữ liệu chính, snapshot Firestore sẽ hợp nhất thay vì ngay lập tức thay toàn bộ bản đang chỉnh.

## Kiểm tra được
- Đã chạy `node --check` trên JavaScript module: không có lỗi cú pháp.
- Đã kiểm tra bản sao lưu ngày 12/12/2026: chứa một lớp độc lập có owner là `admin`.
- Giữ nguyên tệp ảnh trứng và quái vật, âm thanh và các tài nguyên trong repository.

## GIỚI HẠN QUAN TRỌNG
- **CHƯA SỬA** phân quyền ở phía Firebase: Rules hiện tại còn quá rộng. Đây chỉ là bản sửa luồng giao diện và lưu quyền, chưa đủ an toàn để triển khai sản xuất.
- Cơ chế `main_database_v1` vẫn đọc/ghi cả khối JSON; vẫn có nguy cơ xung đột khi nhiều thiết bị ghi cùng lúc. Phải chuyển sang tài liệu riêng/transactions khi nâng cấp bảo mật.
- Bộ sao lưu JSON không chứa đầy đủ các tài liệu điểm `dojo_class_...` độc lập; trước khi khôi phục dữ liệu, phải xuất các tài liệu đó riêng.
- **Đừng triển khai ngay trên site chính thức**. Thử trên bản Vercel preview và Firebase TEST riêng sau khi đổi firebaseConfig, xác thực và Rules tương thích.
- Không thêm bản sao lưu thật lên GitHub hoặc vào file zip này. File sao lưu chứa mật khẩu và dữ liệu trẻ em, nên yêu cầu đặt lại mật khẩu khi chuyển sang xác thực mới.

## Quy trình thử nghiệm với DỮ LIỆU GIẢ
1. Sao lưu và giữ bản ứng dụng cũ.
2. Trên dự án Firebase thử nghiệm (không dùng dữ liệu thật), tạo Admin và 1 giáo viên tự do.
3. Admin tạo lớp tích điểm riêng "Demo"; xác nhận reload vẫn tồn tại.
4. Admin → quản lý giáo viên → chọn tài khoản → bộ lọc `⭐ Chỉ lớp tích điểm riêng` → đánh dấu lớp Demo → Lưu.
5. Đăng nhập giáo viên, vào Điểm tích lũy, xác nhận thấy lớp Demo, không thấy Demo trong Nhập điểm cuối khóa.
6. Thử trên hai máy, nhiều lần tải lại. Nếu lớp biến mất, kiểm tra Firestore main_database_v1 và nhật ký trình duyệt; chưa triển khai lên site chính thức.
