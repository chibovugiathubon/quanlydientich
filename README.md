# THỦY LỢI AI – Phần mềm Quản lý bản đồ diện tích (bản thử nghiệm 1.0)

## 1. Chạy phần mềm
1. Giải nén ZIP vào một thư mục trên máy tính.
2. Cài Node.js nếu máy chưa có.
3. Mở Terminal/CMD tại thư mục vừa giải nén.
4. Chạy: `npx serve .`
5. Mở địa chỉ localhost được hiển thị (thường là http://localhost:3000).

Có thể dùng VS Code và tiện ích Live Server. Không nên mở trực tiếp `index.html` bằng đường dẫn file:// vì trình duyệt có thể chặn đọc dữ liệu mẫu.

## 2. Chức năng
- Bản đồ tương tác, nền đường phố và vệ tinh.
- Tự nạp dữ liệu mẫu Tờ 14 – Điện Thắng (281 đối tượng).
- Nhập nhiều tệp KMZ, KML, GeoJSON/JSON.
- Thống kê diện tích theo thuộc tính nguồn và diện tích tính từ hình học.
- Tìm kiếm số thửa, chủ sử dụng; lọc theo mục đích sử dụng.
- Bảng danh sách thửa, chọn dòng để định vị trên bản đồ.
- Định vị thửa theo 3 cấp Đơn vị/địa bàn → Tờ bản đồ → Số thửa; tự động zoom và mở thông tin thửa.
- Xem thuộc tính của đối tượng.
- Thống kê động toàn bộ bộ dữ liệu: số đối tượng, Polygon, MultiPolygon, số thửa khác nhau, mã thửa lặp, diện tích nguồn và diện tích hình học.
- Cảnh báo sơ bộ đối tượng thiếu hình học hoặc hình học cần rà soát.
- Xuất GeoJSON và CSV.
- Lưu dữ liệu trong IndexedDB trên trình duyệt; đóng/mở lại vẫn còn trên cùng thiết bị/trình duyệt.
- Có cấu hình PWA cơ bản để có thể cài như ứng dụng khi triển khai qua HTTPS hoặc localhost.

## 3. Dữ liệu mẫu và cảnh báo
Dữ liệu mẫu là Tờ 14 – Điện Thắng, được chuyển đổi từ KMZ người dùng cung cấp. Có 281 đối tượng, gồm 280 Polygon và 1 MultiPolygon; 241 số hiệu thửa khác nhau, 31 số hiệu thửa bị lặp. Phần mềm không tự gộp các thửa trùng số hiệu.

Tổng diện tích thuộc tính nguồn khoảng 17,4415 ha; tổng diện tích hình học khoảng 18,9340 ha (chênh khoảng 8,56%). Hai giá trị được giữ riêng để đối chiếu. Diện tích hình học chỉ là số tính toán từ tọa độ, chưa thay thế số liệu địa chính/hồ sơ được cơ quan có thẩm quyền xác nhận.

## 4. Giới hạn phiên bản
- Đây là bản chạy thử trên một máy/trình duyệt, chưa phải hệ thống nhiều người dùng.
- Chưa có tài khoản, phân quyền, nhật ký chỉnh sửa, phê duyệt dữ liệu hoặc đồng bộ máy chủ.
- Chưa nhập trực tiếp Shapefile ZIP; cần chuyển sang GeoJSON.
- Bản đồ nền cần Internet. Thư viện Leaflet/JSZip/toGeoJSON tải từ CDN.
- Dữ liệu lưu cục bộ trong trình duyệt; hãy xuất GeoJSON sao lưu thường xuyên.

## 5. Định hướng bản chính thức
Với quy mô dữ liệu hàng trăm nghìn đến một triệu thửa, cần triển khai backend FastAPI, PostgreSQL/PostGIS, quy trình nạp GDAL/OGR, phân quyền người dùng và vector tiles (MapLibre/Martin). Không nên tải toàn bộ GeoJSON lớn vào trình duyệt.

- Khi định vị hoặc bấm trực tiếp vào thửa trên bản đồ, Popup thông tin thửa tự mở ngay tại vị trí thửa.
