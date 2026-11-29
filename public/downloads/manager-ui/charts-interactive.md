# Toàn bộ chart — động tương tác, màu phổ thông

Áp dụng đồng bộ cho tất cả biểu đồ hiện có trên mọi màn hình của web app. Đây là bộ quy tắc phong cách, không phải yêu cầu đổi sang một loại chart cụ thể.

## Màu sắc

- Palette thông dụng, dễ phân biệt: xanh dương #3B82F6, xanh lá #22A06B, cam #F59E0B, tím #8B5CF6, đỏ #DC4B4B. Nền vùng chart #F6F8FB; thẻ #FFFFFF; chữ #253449, chữ phụ #64748B.
- Một màu cố định cho mỗi nhóm/dãy trên toàn app; màu nền/lưới trung tính. Chỉ dùng đỏ cho cảnh báo hoặc nhóm mang ý nghĩa tương ứng, không dùng để trang trí.
- Dãy đang chọn giữ màu đầy đủ, dãy phụ giảm độ đậm vừa phải. Chữ/nhãn vẫn đủ tương phản; không làm dữ liệu biến mất bằng opacity quá thấp.

## Chuyển động và tương tác

- Giữ loại chart phù hợp hiện có; áp dụng cùng quy tắc cho mọi chart, không tự thay toàn bộ thành chart đường hay chart cột.
- Lần hiện đầu có animation 250–400 ms; cập nhật theo bộ lọc chuyển tiếp khoảng 180–250 ms. Không replay khi hover hoặc quay lại trang đã hiển thị; không rung, xoay, tự đổi số hay tự chạy dữ liệu để giả cảm giác hoạt động.
- Hover/focus/chạm làm nổi điểm, dãy hoặc phân đoạn đang đọc; tooltip nhất quán gồm tên, giá trị, đơn vị và thời gian khi có.
- Chú giải có thể bật/tắt dãy nếu chart hiện tại hỗ trợ; trạng thái được chọn thể hiện bằng cả chữ/ký hiệu. Thao tác bàn phím và cảm ứng tương đương chuột.
- Click chỉ dùng hành vi lọc/xem chi tiết đang có. Không tạo nghiệp vụ, API hoặc liên kết giả. Giữ trạng thái bộ lọc và cách tính hiện tại.
- Mặt chart phẳng, bo góc 14–18 px, padding 16–24 px. Tiêu đề, nhãn trục, đơn vị và chú giải đồng nhất; lưới mảnh, số định dạng dễ đọc.
- Khi prefers-reduced-motion, hiện ngay trạng thái cuối; giữ tương tác và phản hồi bằng màu/viền. Dừng hiệu ứng khi chart ẩn; không tạo timer hoặc listener thừa.
- Responsive, tooltip không vượt màn hình; có bảng/tóm tắt để không phụ thuộc animation hoặc hover. Giữ loading/lỗi/trống, không tạo dữ liệu giả.
- Dùng khả năng sẵn có của SVG/CSS hoặc thư viện hiện tại, không thêm dependency nặng. Giữ dữ liệu, API, quyền và chức năng app.

## Prompt tiếp tục

Dựa trên file charts-interactive.md đính kèm, áp dụng đồng bộ phong cách và palette cho toàn bộ chart hiện có trên mọi màn hình. Giữ các loại chart phù hợp đang dùng, dữ liệu, cách tính, bộ lọc, phiên, API, phân quyền và theme ngoài vùng chart. Chỉ sửa thiết kế/tương tác biểu đồ; không tạo dữ liệu giả. Không tạo lại app.
Đọc cả code.gs và Index.html gốc trước khi sửa; thiếu file thì yêu cầu bổ sung, không đoán backend. Giữ nguyên tên hàm public, tham số, response và luồng phiên; mọi google.script.run phải gọi đúng hàm có thật trong code.gs. Không gọi hàm private hậu tố _, không tự thêm/đổi API hoặc dùng [fnName] động. Mặc định chỉ đổi Index.html; nếu cần sửa backend thì trả cả code.gs tương thích. Giữ tên Index.html, không Index-v2. Trả toàn bộ mã cần thay ngay trong chat, mỗi file một khối code có tên; không lược bỏ mã. Dùng khung mã sẵn có nút Copy toàn bộ; nếu hỗ trợ thì giới hạn chiều cao và scroll xem phần còn lại. Nếu không hỗ trợ khung cuộn, vẫn trả đủ code, không tạo trang viewer. Không yêu cầu tệp tải về, không dừng vì không đính kèm được file. Hoàn thành trong một lượt kèm hướng dẫn cập nhật deploy ngắn.
