# Bản TEST nâng giới hạn đề lên 3 MB

- Đã sửa đồng bộ giới hạn tại giao diện `index.html` và API `api/ai-review.js`.
- Giữ nguyên các chức năng và tài nguyên của bản TEST tổng hợp trước.
- Vì tệp được gửi dạng Base64 trong JSON, 3 MiB tệp gốc chiếm xấp xỉ 4 MiB request. Mức 10–20 MB đòi hỏi đổi sang upload trực tiếp qua object storage rồi xử lý bằng API; không tăng giới hạn bằng cách sửa một con số.
- Đưa hai tệp `index.html` và `api/ai-review.js` lên GitHub nhánh `test`, đúng đường dẫn. Vercel phải triển khai lại.
- Chưa xác thực chức năng trên Firebase hay OpenAI API thực tế.
