# Color Glass — kính trong, đa sắc

Áp dụng cho giao diện web app đã có. Dùng lớp kính có kiểm soát, ưu tiên nhẹ và dễ đọc.

## Quy tắc

- Màu: nền #11182A; gradient nền dùng tím #9478EF, xanh #50BFD5 và hồng #E88BAC. Chữ chính #F7FAFF, chữ phụ #D3DEEF. Chỉ một màu CTA chính mỗi màn hình.
- Layout: nhịp khoảng cách 8 px; thẻ có vùng đệm rõ; desktop 2–3 cột, mobile một cột. Không xếp nhiều lớp kính chồng lên chữ.
- Thẻ kính: nền rgba(255,255,255,.10–.16), viền trắng alpha .20–.30, bo góc 18–24 px, bóng mềm. Blur chỉ 8–12 px trên ít vùng lớn; không blur lồng nhau hoặc trên mọi ô dữ liệu.
- Có nền đặc dự phòng khi backdrop-filter không hỗ trợ. Với bảng, form dài và vùng chữ dày, dùng mặt nền đậm hơn để giữ tương phản.
- Gradient đứng yên, tối đa ba mảng màu nền; không video nền, hạt chuyển động, thư viện hiệu ứng hoặc asset nặng.
- Body 16 px, line-height 1.5. Không dùng chữ trong suốt hoặc gradient cho đoạn dài; giữ chữ rõ khi nằm trên cả vùng nền sáng và tối.
- Button chính có nền đặc; hover sáng nhẹ hoặc nâng 1 px, nhấn hạ 1 px, transition 160–220 ms. Có focus ring và vùng bấm tối thiểu 44 px.
- Form có label, lỗi gần trường và trạng thái loading/thành công/thất bại. Trạng thái luôn có nhãn hoặc icon đi cùng màu.
- Kiểm tra 360, 768 và 1280 px; tránh cuộn ngang. Giảm blur trên mobile nếu cần; tôn trọng prefers-reduced-motion.
- Dùng HTML/CSS/JS sẵn có. Giữ nguyên nghiệp vụ, đăng nhập, phân quyền, dữ liệu và API.

## Prompt tiếp tục

Dựa trên file color-glass.md đính kèm, chỉnh tiếp giao diện app hiện có theo các quy tắc trong file. Chỉ sửa UI/responsive và phản hồi tương tác; giữ nguyên chức năng, dữ liệu, đăng nhập, phiên, phân quyền và API. Không tạo lại app.
Đọc cả code.gs và Index.html gốc trước khi sửa; thiếu file thì yêu cầu bổ sung, không đoán backend. Giữ nguyên tên hàm public, tham số, response và luồng phiên; mọi google.script.run phải gọi đúng hàm có thật trong code.gs. Không gọi hàm private hậu tố _, không tự thêm/đổi API hoặc dùng [fnName] động. Mặc định chỉ đổi Index.html; nếu cần sửa backend thì trả cả code.gs tương thích. Giữ tên Index.html, không Index-v2. Trả toàn bộ mã cần thay ngay trong chat, mỗi file một khối code có tên; không lược bỏ mã. Dùng khung mã sẵn có nút Copy toàn bộ; nếu hỗ trợ thì giới hạn chiều cao và scroll xem phần còn lại. Nếu không hỗ trợ khung cuộn, vẫn trả đủ code, không tạo trang viewer. Không yêu cầu tệp tải về, không dừng vì không đính kèm được file. Hoàn thành trong một lượt kèm hướng dẫn cập nhật deploy ngắn.
