# Bản vá bước 1 – KHÔNG triển khai lên hệ thống thật khi chưa kiểm thử

## Đã thực hiện
- Bổ sung `charset=UTF-8` và `viewport` cho điện thoại.
- Khắc phục lỗi nhận chuỗi SHA-256 (64 ký tự hex) như thể đã băm sẵn trong hàm `sha256Hex`.
- Nếu Web Crypto không khả dụng, không trả về mật khẩu dạng rõ.
- Sửa huy hiệu đồng bộ nhằm **không tuyên bố sai** rằng Firebase đã có phân quyền an toàn.
- Giữ nguyên logic điểm, trứng, quái vật, toàn bộ `assets`, giao diện và cấu hình Vercel.
- Thêm công cụ kiểm tra dữ liệu sao lưu **ngoại tuyến** (không đính kèm bản sao lưu thật).

## Chưa sửa – VẪN CÒN LỖ HỔNG NGHIÊM TRỌNG
Bản vá này KHÔNG bảo đảm an toàn cho hệ thống. Các dữ liệu `main_database_v1`, `staff_accounts_v1`, `audit_logs_v1`... hiện có thể được đọc/ghi không cần xác thực theo Rules người dùng cung cấp. Quyền Admin/giáo viên vẫn kiểm tra trong trình duyệt, và tài liệu có thể chứa mật khẩu. Chưa sửa xung đột ghi dữ liệu và tra cứu phụ huynh.

**Không coi việc cập nhật ZIP này là giải pháp bảo mật hoàn chỉnh.**

## Kế hoạch sửa bảo mật đúng cách
1. Sao lưu Firestore thực tế, bao gồm mọi `dojo_class_*`, không chỉ file sao lưu JSON trong ứng dụng; xác nhận bản sao lưu có thể đọc lại.
2. Tạo **Firebase project mới** phục vụ thử nghiệm, dùng dữ liệu giả lập (không đưa tên hoặc mật khẩu học sinh/giáo viên vào môi trường test).
3. Thiết kế đăng nhập Firebase Auth theo UID và phân vai qua tài liệu quyền do máy chủ quản lý. Không tin `currentSessionRole` do trình duyệt tự gán. Với tài khoản tên đăng nhập không có Gmail, dùng tài khoản định danh nội bộ qua backend an toàn hoặc triển khai ánh xạ tên đăng nhập -> tài khoản email nội bộ qua một dịch vụ đăng nhập an toàn; không nhúng khóa Admin SDK vào HTML.
4. Di chuyển dữ liệu khỏi JSON lớn dùng chung sang `/centers/{centerId}/classes/{classId}/students/{studentId}` và `/users/{uid}`, cập nhật Firestore Rules theo trung tâm/lớp/UID. Dùng giao dịch hoặc atomic update để chống ghi đè.
5. Chuyển tất cả mật khẩu cũ sang trạng thái bắt buộc đặt lại; **không** chuyển nguyên mật khẩu hoặc SHA-256 cũ thành thông tin xác thực mới. Xóa mật khẩu cũ khỏi payload gửi xuống client.
6. Phụ huynh dùng mã truy cập riêng xác minh server-side; chỉ trả về dữ liệu của con, không tải cả danh sách học sinh về trình duyệt.
7. Chạy thử tài khoản Admin, trưởng phòng, GV hai trung tâm, GV tự do, phụ huynh; đặc biệt thử truy cập trái phép bằng REST/API và đồng thời hai thiết bị.
8. Triển khai mã + Rules theo kế hoạch chuyển đổi đồng bộ, dùng tên miền test; chỉ chuyển production sau kiểm thử và sao lưu cuối.

## Cách kiểm tra bản vá trên máy tính
`python kiem_tra_sao_luu.py /duong-dan/ban-sao-luu.json`

**Không tải file sao lưu JSON lên GitHub, Vercel hay công cụ chia sẻ công cộng.**

## Rollback
Giữ commit GitHub trước khi thay; khôi phục bằng `git revert` nếu cần. Nếu sau này đổi Firestore Rules/schema cần rollback theo phương án dữ liệu riêng, không chỉ revert HTML.
