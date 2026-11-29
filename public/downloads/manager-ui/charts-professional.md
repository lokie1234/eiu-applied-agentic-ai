# Toàn bộ chart — tĩnh tối giản, màu chuyên nghiệp

Áp dụng đồng bộ cho tất cả biểu đồ hiện có trên mọi màn hình của web app. Đây là bộ quy tắc phong cách, không phải yêu cầu đổi sang một loại chart cụ thể.

## Màu sắc

- Palette professional, tiết chế: navy #17324D, xanh thép #567590, teal trầm #357F7A, xám xanh #97A6B5; gold trầm #B2945C chỉ dùng cho điểm nhấn có chủ đích.
- Nền vùng chart #F4F6F8, thẻ #FFFFFF, chữ #243447; lưới #E3E8ED, chữ phụ #637384. Ưu tiên navy và một màu bổ trợ, mở rộng palette khi số dãy thực sự cần.
- Giữ màu cho cùng nhóm/dãy trên toàn app. Kết hợp nét đứt, ký hiệu hoặc nhãn để dễ đọc khi in xám; không dùng neon, rainbow hoặc gradient trang trí.

## Trình bày tĩnh

- Giữ loại chart phù hợp đang có; áp dụng một hệ thiết kế thống nhất cho cột, thanh, đường, donut và mọi chart khác trong app.
- Hiện hoàn chỉnh ngay, không animation mở đầu, đếm số, nhấp nháy, dịch chuyển, bóng 3D hay tự động đổi nội dung.
- Thẻ bo góc 10–14 px, viền mảnh hoặc nền trắng, padding 16–24 px. Hạn chế bóng, ưu tiên khoảng trống và căn thẳng hàng.
- Tiêu đề ngắn, nêu rõ chỉ số; đơn vị và phạm vi thời gian tách thành thông tin phụ. Nhãn chữ đồng nhất; không viết hoa dài hoặc thu nhỏ quá mức.
- Lưới ít và nhẹ, trục đúng ý nghĩa, không phối cảnh hay cắt trục gây hiểu sai. Nhãn giá trị/chú giải đủ rõ để đọc mà không cần hover.
- Giữ bộ lọc, tooltip hoặc thao tác chart đang có nhưng phản hồi tức thì, không chuyển động. Có bảng/tóm tắt đi cùng khi nhiều thông tin hoặc cần hỗ trợ tiếp cận.
- Responsive bằng cách reflow chú giải và giảm số mốc trục; không ép mọi thứ thu nhỏ. Bảng rộng chỉ cuộn trong vùng riêng, không làm toàn trang cuộn ngang.
- Cùng dữ liệu, bộ lọc và quy tắc tính trên mọi chart. Không thêm số liệu giả, không đổi thiếu dữ liệu thành 0; giữ trạng thái loading/lỗi/trống rõ ràng.
- Dùng SVG/CSS hoặc thư viện hiện tại; không thêm dependency, API hoặc quyền mới. Giữ nguyên chức năng app.

## Prompt tiếp tục

Dựa trên file charts-professional.md đính kèm, áp dụng đồng bộ phong cách và palette cho toàn bộ chart hiện có trên mọi màn hình. Giữ các loại chart phù hợp đang dùng, dữ liệu, cách tính, bộ lọc, phiên, API, phân quyền và theme ngoài vùng chart. Chỉ sửa thiết kế/tương tác biểu đồ; không tạo dữ liệu giả. Không tạo lại app.
Đọc cả code.gs và Index.html gốc trước khi sửa; thiếu file thì yêu cầu bổ sung, không đoán backend. Giữ nguyên tên hàm public, tham số, response và luồng phiên; mọi google.script.run phải gọi đúng hàm có thật trong code.gs. Không gọi hàm private hậu tố _, không tự thêm/đổi API hoặc dùng [fnName] động. Mặc định chỉ đổi Index.html; nếu cần sửa backend thì trả cả code.gs tương thích. Giữ tên Index.html, không Index-v2. Trả toàn bộ mã cần thay ngay trong chat, mỗi file một khối code có tên; không lược bỏ mã. Dùng khung mã sẵn có nút Copy toàn bộ; nếu hỗ trợ thì giới hạn chiều cao và scroll xem phần còn lại. Nếu không hỗ trợ khung cuộn, vẫn trả đủ code, không tạo trang viewer. Không yêu cầu tệp tải về, không dừng vì không đính kèm được file. Hoàn thành trong một lượt kèm hướng dẫn cập nhật deploy ngắn.
