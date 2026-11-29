# Toàn bộ chart — 3D nổi khối, màu trẻ

Áp dụng đồng bộ cho tất cả biểu đồ hiện có trên mọi màn hình của web app. Đây là bộ quy tắc phong cách, không phải yêu cầu đổi sang một loại chart cụ thể.

## Màu sắc

- Palette trẻ, tươi sáng: xanh #5B6CFF, mint #2BCBA7, cam #FFB454, hồng #F47DB1, tím #9A7FF0. Nền vùng chart #F5F7FF; thẻ #FFFFFF; chữ #20304A, chữ phụ #61708A.
- Một màu chính cho mỗi dãy, cùng nhóm phải giữ cùng màu ở tất cả chart. Các màu phụ phân biệt nhóm, không rải màu ngẫu nhiên theo từng điểm.
- Mặt trước dùng màu chính; cạnh/bóng dùng bản đậm hơn, mặt trên sáng nhẹ. Không dùng gradient nhiều dải hoặc neon chói. Kiểm tra tương phản nhãn trên cả nền sáng và tối hiện có.

## Hình thức và tương tác

- Giữ loại chart phù hợp với dữ liệu hiện tại: cột, thanh, đường, vùng, tròn, donut hoặc các chart khác đều nhận cùng palette và ngôn ngữ chiều sâu.
- Tạo cảm giác nổi bằng bóng mềm 3–5 px, cạnh sáng và lớp nền. Không dùng phối cảnh nghiêng, đùn khối che dữ liệu, xoay 3D hay thay đổi hình học khiến tỷ lệ khó đọc. Đường và vùng dùng nét/lớp bóng nhẹ thay vì biến thành khối.
- Thẻ bo góc 16–20 px, padding 16–24 px. Tiêu đề, đơn vị, trục, chú giải và tooltip dùng cùng hệ chữ và khoảng cách trên toàn app.
- Nhãn số rõ, lưới mảnh, không cắt trục để phóng đại. Phân biệt nhóm bằng cả tên/nét/ký hiệu khi cần; không chỉ dựa vào màu.
- Hover/focus nâng nhẹ lớp nhấn hoặc tăng sáng dãy được chọn; click giữ phản hồi nhẹ, không làm lệch chart hay thay đổi dữ liệu. Transition 160–220 ms, tắt chuyển động khi prefers-reduced-motion.
- Responsive: giữ chữ đọc được, chú giải xuống dưới khi hẹp. Có bảng/tóm tắt thay thế; tooltip dùng được bằng bàn phím và cảm ứng.
- Dùng SVG/CSS hoặc thư viện chart đang có; không thêm WebGL, mô hình 3D, asset hay dependency nặng.
- Giữ nguyên dữ liệu, cách tính, bộ lọc, API, quyền và chức năng app. Không tạo dữ liệu giả, không đổi dữ liệu thiếu thành 0. Giữ loading/lỗi/trống.

## Prompt tiếp tục

Dựa trên file charts-3d.md đính kèm, áp dụng đồng bộ phong cách và palette cho toàn bộ chart hiện có trên mọi màn hình. Giữ các loại chart phù hợp đang dùng, dữ liệu, cách tính, bộ lọc, phiên, API, phân quyền và theme ngoài vùng chart. Chỉ sửa thiết kế/tương tác biểu đồ; không tạo dữ liệu giả. Không tạo lại app.
Đọc cả code.gs và Index.html gốc trước khi sửa; thiếu file thì yêu cầu bổ sung, không đoán backend. Giữ nguyên tên hàm public, tham số, response và luồng phiên; mọi google.script.run phải gọi đúng hàm có thật trong code.gs. Không gọi hàm private hậu tố _, không tự thêm/đổi API hoặc dùng [fnName] động. Mặc định chỉ đổi Index.html; nếu cần sửa backend thì trả cả code.gs tương thích. Giữ tên Index.html, không Index-v2. Trả toàn bộ mã cần thay ngay trong chat, mỗi file một khối code có tên; không lược bỏ mã. Dùng khung mã sẵn có nút Copy toàn bộ; nếu hỗ trợ thì giới hạn chiều cao và scroll xem phần còn lại. Nếu không hỗ trợ khung cuộn, vẫn trả đủ code, không tạo trang viewer. Không yêu cầu tệp tải về, không dừng vì không đính kèm được file. Hoàn thành trong một lượt kèm hướng dẫn cập nhật deploy ngắn.
