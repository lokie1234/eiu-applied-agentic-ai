# Bright 3D — tươi sáng, có chiều sâu

Áp dụng cho giao diện web app đã có. Ưu tiên nhẹ, rõ và dễ thao tác.

## Quy tắc

- Màu: nền #F5F8FF, thẻ #FFFFFF, chữ #17324A; xanh #4669E8 làm màu chính, cam #FFB454 và xanh mint #67D6B3 làm điểm nhấn. Mỗi màn hình chỉ dùng một màu hành động chính.
- Layout: khoảng cách theo nhịp 8 px; nội dung có chiều rộng tối đa; desktop dùng 2–3 cột, mobile về một cột. Không cuộn ngang toàn trang.
- Thẻ bo góc 18–24 px; tạo chiều sâu bằng bóng mềm và một lớp bóng đáy 4 px. Không dùng mô hình 3D, canvas hoặc thư viện hiệu ứng.
- Button bo góc 12–16 px, chữ rõ. Hover nâng tối đa 2 px; khi nhấn hạ 2 px và giảm bóng đáy. Chuyển động 160–220 ms, không làm thay đổi bố cục.
- Icon SVG nét đồng nhất. Hiệu ứng chỉ dành cho thành phần tương tác; không biến nhãn hay thẻ thông tin thành nút giả.
- Body 16 px, line-height 1.5; tiêu đề có thứ bậc. Giữ chữ tương phản, không dùng chữ nhạt trên nền sáng.
- Form có label, lỗi tại trường, trạng thái đang gửi và kết quả rõ ràng. Vùng bấm tối thiểu 44 px, có focus bàn phím.
- Dashboard ưu tiên chỉ số chính và bảng dễ đọc. Dùng màu trạng thái kèm chữ hoặc icon.
- Responsive ở 360, 768 và 1280 px; tôn trọng prefers-reduced-motion, tắt chuyển động khi người dùng yêu cầu.
- Dùng HTML/CSS/JS sẵn có, không thêm dependency hoặc asset nặng. Giữ nguyên nghiệp vụ, đăng nhập, phân quyền, dữ liệu và API.

## Prompt tiếp tục

Dựa trên file bright-3d.md đính kèm, chỉnh tiếp giao diện app hiện có theo các quy tắc trong file. Chỉ sửa UI/responsive và phản hồi tương tác; giữ nguyên chức năng, dữ liệu, đăng nhập, phiên, phân quyền và API. Không tạo lại app.
Đọc cả code.gs và Index.html gốc trước khi sửa; thiếu file thì yêu cầu bổ sung, không đoán backend. Giữ nguyên tên hàm public, tham số, response và luồng phiên; mọi google.script.run phải gọi đúng hàm có thật trong code.gs. Không gọi hàm private hậu tố _, không tự thêm/đổi API hoặc dùng [fnName] động. Mặc định chỉ đổi Index.html; nếu cần sửa backend thì trả cả code.gs tương thích. Giữ tên Index.html, không Index-v2. Trả toàn bộ mã cần thay ngay trong chat, mỗi file một khối code có tên; không lược bỏ mã. Dùng khung mã sẵn có nút Copy toàn bộ; nếu hỗ trợ thì giới hạn chiều cao và scroll xem phần còn lại. Nếu không hỗ trợ khung cuộn, vẫn trả đủ code, không tạo trang viewer. Không yêu cầu tệp tải về, không dừng vì không đính kèm được file. Hoàn thành trong một lượt kèm hướng dẫn cập nhật deploy ngắn.
