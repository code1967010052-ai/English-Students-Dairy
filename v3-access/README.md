# Phân quyền V3 trên Firestore Emulator

Đây là bản thử cục bộ. Không dùng với tài khoản hoặc dữ liệu thật. Không Publish riêng firestore.rules. Trang đang phát hành vẫn dùng MAIN và không chạy mã trong thư mục này.

## Chạy trên máy hiện tại

Trong PowerShell, mở thư mục C:\English-Students-Dairy\v3-access. Dùng npm.cmd test để chạy các kiểm tra tự động hoặc npm.cmd start để mở dịch vụ thử. Không chạy hai lệnh đồng thời. Nếu cần cài lại gói dùng npm.cmd ci --ignore-scripts.

Dịch vụ chỉ nghe tại http://127.0.0.1:4183 và khởi chạy Firestore Emulator trên 127.0.0.1:18246. Dùng Node 26 và Java 21 cùng firestore.jar đã chuẩn bị tại %USERPROFILE%\ESD-V3-Rollback\preview-8a141d6a\runtime. Không cần tài khoản Google, dự án hay khóa Firebase mới. Ctrl+C dừng máy chủ. Mỗi lần chạy tạo lại dữ liệu giả trong RAM và in mật khẩu ngẫu nhiên ra terminal của người vận hành. Đóng phiên thử trước khi chạy lại. Không mở Emulator ra mạng.

1. Đăng nhập Quản trị viên bằng adminA và mật khẩu trên terminal. Tài khoản adminB có cùng vai trò ở trung tâm khác.
2. Mở chức năng quản lý giáo viên. Mục Quyền của tôi liệt kê quyền đang có. Chọn giáo viên rồi đánh dấu hoặc bỏ dấu ở từng lớp. Không có nút cấp quyền cho chính mình.
3. Mở cửa sổ riêng để thử tài khoản empty, teacherA, teacherB, head, foreign hoặc solo. Không được giao lớp thì danh sách trống. Quyền bị thu hồi được kiểm tra lại ở lần đọc hoặc ghi tiếp theo. Giao diện kiểm tra khi lấy lại tiêu điểm hoặc mỗi tám giây. Dữ liệu người dùng đã tải trước đó không thể được thu hồi từ xa.
4. adminA mặc định xem Demo North, chỉ sửa thông tin A1, chỉ sửa học sinh A2, chỉ lưu trữ A3 và chỉ sửa điểm lớp riêng có đuôi qry. B2 là ví dụ quyền xem cũ đã được xác minh riêng. Quyền legacy trong demo không phải bằng chứng cấp quyền thật.
5. Thử phụ huynh bằng tên Demo A1 và ngày sinh 02012016 trên phiên chưa đăng nhập. Luồng thử yêu cầu tên chính xác và ngày sinh trước khi trả về một phiếu. Không cung cấp danh sách tên hoặc lớp cho người chưa xác minh.

## Cấp quyền cho quản trị viên

Chỉ người vận hành môi trường có quyền chỉnh cấu hình, không phải một vai trò Admin khác trong V3. Dùng công cụ offline khi đã dừng bản thử. Ví dụ:

    node rights.cjs
    node rights.cjs adminA A1 info points
    node rights.cjs adminA A2 view
    node rights.cjs adminA A3 reset

Mỗi lệnh ghi đè tổ hợp quyền riêng của lớp trong policy.local.json ở lần khởi động tới. view là chỉ xem, info là sửa tên, giáo trình, kỳ đánh giá và ngưỡng Dojo, students là hồ sơ, danh sách, linh vật và điểm danh, points là điểm học tập, đánh giá, nhận xét và điểm Dojo, remove là xóa mềm. reset gỡ quyền riêng, không gỡ quyền xem mặc định của trung tâm. Chỉ cấu hình được lớp mẫu có sẵn. Công cụ không cấp mới quyền ngoài trung tâm. Quyền của giáo viên theo hành động được định trước trong demo.cjs, Admin chỉ thay đổi phân công. Xóa lớp giữ lại bản ghi và học sinh với archived=true.

## Các ranh giới bảo mật

- view.cjs ghép client.js vào bản đọc từ index.html trong bộ nhớ. Loại cấu hình Production, tài khoản mặc định và đăng nhập chung. Kiểm tra theo vị trí ghép nên cần chạy lại test khi thay đổi index.html. Không dùng thư mục repo làm web root khi triển khai. Không phát hành mã máy chủ, fixtures, cấu hình cấp quyền hoặc công cụ thử.
- server.cjs cấp phiên mỗi lần đăng nhập. service.cjs dùng UID tài khoản ổn định cho nhiều phiên. Đây là mô phỏng mật khẩu V3 và Auth bằng rules-unit-testing, không phải xác thực Firebase thật. Chỉ máy chủ giữ quyền v3Gateway. Không bao giờ cấp quyền này cho token trình duyệt. Khi triển khai phải có cơ chế xác thực danh tính tin cậy, token giới hạn thời gian và kiểm soát phiên. Admin SDK bỏ qua Rules, nên nếu dùng SDK này phải thực thi chính sách tương đương ở backend. Không dùng rules-unit-testing trong Production.
- esdUsers/{uid} chứa vai trò, trung tâm và thao tác được phép của giáo viên, không chứa mật khẩu. esdUsers/{uid}/classes/{classId} chứa quyền lớp. Quyền của Admin do người vận hành cấp, không thể tạo hoặc cập nhật từ phiên V3. Giáo viên không tự cấp lớp hiện có. Khi giáo viên được phép tạo lớp, backend giao lớp mới trong cùng giao dịch.
- esdClasses/{classId} tách từng lớp và các nhóm dữ liệu theo trường. Rules kiểm tra trung tâm, tư cách thành viên, nhóm trường thay đổi, phiên bản, trạng thái lưu trữ và danh tính người nhận. Quyền đọc theo tài liệu, không che trường trong lớp đã giao. model.cjs phân tách các trường, kiểm tra hợp lệ và từ chối phiên bản cũ. Không cho ghi trực tiếp từ client, xóa cứng, liệt kê hoặc đọc MAIN, STAFF, Dojo cũ.
- API phụ huynh trong service.cjs dùng quyền đọc giả lập phía máy chủ. Tên và ngày sinh không phải bí mật mạnh. Cần xác minh liên kết phụ huynh với học sinh và chống dò trước khi dùng thật. Không tuyên bố ngăn mọi cách truy cập trong môi trường Emulator, vì người kiểm soát máy có thể giả lập token.
- plan.cjs chỉ dựng kế hoạch trong bộ nhớ, không ghi Firestore và không đọc bản sao thật. Yêu cầu bản đồ trung tâm, tài khoản, phân công và ngoại lệ đã đối soát độc lập. Dừng nếu thiếu một trong hai lớp bảo vệ, sai chủ, mất trường học sinh hoặc có lớp lưu trữ chưa xử lý. Không coi giờ học, tên lớp hoặc tên giáo viên là bằng chứng quyền.

## Những phần chưa được phép đưa vào vận hành

Bản gốc giữ nguyên. Bản thử không nối các chức năng ghi toàn hệ thống, sao lưu, khôi phục, lịch sử, quản lý trung tâm, đăng ký, đổi mật khẩu và dịch vụ AI tới hệ thống cũ. Một số nút sẽ báo chưa hỗ trợ. Chưa có đồng bộ đầy đủ các khóa biên tập, phiên hoạt động lâu dài và phân quyền riêng từng kỹ năng. Chưa thử Auth thật, Zalo, CDN, trình duyệt vật lý hoặc kiểm thử tải. Hiện server quét ID lớp mẫu và kiểm tra quyền từng tài liệu, cần chỉ mục phân quyền phía máy chủ khi mở rộng.

Trước triển khai cần kiểm tra bản Rules thật, xác minh tài khoản cá nhân và trung tâm của từng Admin, ánh xạ hồ sơ V3 và lớp cũ theo ID, rà soát quyền hợp lệ, kiểm tra cả lớp lưu trữ và dữ liệu chưa đồng bộ. Phải làm xong các luồng còn thiếu, thử chuyển đổi và hoàn nguyên trên môi trường cô lập, kiểm tra không mất học sinh, điểm, linh vật hay chủ sở hữu, chuẩn bị bản sao và phương án chuyển đổi đồng bộ frontend, backend và Rules. Không khôi phục wildcard công khai hoặc tự động ghi đè bản sao cũ khi rollback.
