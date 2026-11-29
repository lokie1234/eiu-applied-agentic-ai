# Dark Elegant — tối giản, sang trọng

Áp dụng cho giao diện web app đã có. Ưu tiên thân thiện, dễ đọc và ít chi tiết.

## Quy tắc

- Màu: nền #10151D, thẻ #19222E, chữ #F0F3F7, chữ phụ #B6C1CF; điểm nhấn champagne #D6BC8B. Màu trạng thái dùng tiết chế và luôn kèm nhãn.
- Layout: khoảng cách theo nhịp 8 px; ưu tiên vùng trắng và nhóm nội dung có chủ đích. Desktop tối đa 2–3 cột, mobile một cột; không cuộn ngang toàn trang.
- Thẻ bo góc 14–18 px, viền sáng mảnh, bóng nhẹ. Phân biệt cấp độ bằng sắc nền; không dùng gradient cầu kỳ, phát sáng hay texture nặng.
- Font hệ thống hoặc font sẵn có; body 16 px, line-height 1.5. Chỉ dùng 2–3 cấp tiêu đề và 2 độ đậm chính; tránh chữ quá nhỏ, mảnh hoặc viết hoa dài.
- Một CTA chính trong mỗi nhóm. Button có nền tương phản, hover sáng nhẹ; nhấn hạ 1 px. Transition 160–200 ms, có focus ring rõ.
- Điều hướng ngắn, tên mục dễ hiểu; nhóm thao tác thường dùng gần nội dung. Thao tác nguy hiểm cần xác nhận.
- Form có label cố định, gợi ý ngắn, thông báo lỗi gần trường. Đủ trạng thái loading, trống, thành công và thất bại.
- Dashboard giảm nhiễu: chỉ số chính ở trên, bộ lọc nhất quán, bảng có header rõ. Không dùng màu làm dấu hiệu duy nhất.
- Vùng bấm tối thiểu 44 px, thao tác được bằng bàn phím. Kiểm tra 360, 768 và 1280 px; tôn trọng prefers-reduced-motion.
- Dùng HTML/CSS/JS sẵn có, không thêm dependency nặng. Giữ nguyên nghiệp vụ, đăng nhập, phân quyền, dữ liệu và API.

## Prompt tiếp tục

Dựa trên file dark-elegant.md đính kèm, chỉnh tiếp giao diện app hiện có theo các quy tắc trong file. Chỉ sửa UI/responsive và phản hồi tương tác; giữ nguyên chức năng, dữ liệu, đăng nhập, phiên, phân quyền và API. Không tạo lại app.
Đọc cả code.gs và Index.html gốc trước khi sửa; thiếu file thì yêu cầu bổ sung, không đoán backend. Giữ nguyên tên hàm public, tham số, response và luồng phiên; mọi google.script.run phải gọi đúng hàm có thật trong code.gs. Không gọi hàm private hậu tố _, không tự thêm/đổi API hoặc dùng [fnName] động. Mặc định chỉ đổi Index.html; nếu cần sửa backend thì trả cả code.gs tương thích. Giữ tên Index.html, không Index-v2. Trả toàn bộ mã cần thay ngay trong chat, mỗi file một khối code có tên; không lược bỏ mã. Dùng khung mã sẵn có nút Copy toàn bộ; nếu hỗ trợ thì giới hạn chiều cao và scroll xem phần còn lại. Nếu không hỗ trợ khung cuộn, vẫn trả đủ code, không tạo trang viewer. Không yêu cầu tệp tải về, không dừng vì không đính kèm được file. Hoàn thành trong một lượt kèm hướng dẫn cập nhật deploy ngắn.
