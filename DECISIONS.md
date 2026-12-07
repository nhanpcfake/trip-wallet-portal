# Quyết định kỹ thuật (DECISIONS.md)

Tài liệu này ghi nhận các lựa chọn đơn giản nhất cho những điểm chưa được quy định chi tiết trong `TRIP_WALLET_SPEC.md`.

1. **ID hạng mục mặc định:**
   - 6 hạng mục mặc định dùng ID ngữ nghĩa ổn định (`food`, `transport`, `lodging`, `entertainment`, `shopping`, `other`) thay vì UUID ngẫu nhiên để đồng bộ nhất quán giữa các thiết bị và chuyến chia sẻ. Hạng mục tự thêm dùng `crypto.randomUUID()`.
2. **Màu hạng mục "Khác" và hạng mục tự thêm:**
   - Trường `color` của hạng mục "Khác" và hạng mục tự thêm lưu giá trị `'primary'` theo đặc tả; UI ánh xạ `'primary'` sang biến màu `--primary` của giao diện (và màu fallback cho biểu đồ Recharts).
3. **Thành viên mới đóng 0đ:**
   - `FundEntry.amount` bắt buộc là số nguyên `> 0`. Khi thêm thành viên mới với mức đóng ban đầu bằng `0`, hệ thống tạo thành viên mà không tạo `FundEntry`; khi mức đóng `> 0`, hệ thống tạo một `FundEntry` loại `deposit`.
4. **Định dạng rút gọn tiền tệ (`formatCompactVnd`):**
   - Số `>= 1.000.000` (hoặc làm tròn lên 1000k) hiển thị đơn vị `m`; số `>= 1.000` hiển thị đơn vị `k`, làm tròn tối đa 1 chữ số thập phân và bỏ `.0`, giữ nguyên dấu âm ở đầu.
5. **Tỷ lệ khung hình và kích thước màn hình desktop:**
   - Cột chính giữa rộng tối đa `560px` (`max-w-[560px]`) nằm trong khoảng `480–720px` để tối ưu cảm giác thẻ ví di động trên desktop.
6. **Xác nhận "Sài riêng" và "Đóng thêm" trên màn hình thành viên:**
   - Dùng modal/sheet nhập liệu gọn nhẹ (NumPad hoặc bàn phím số) kèm mô tả tùy chọn và ngày, tái sử dụng kiểm tra số nguyên dương của `src/domain`.
7. **Token chia sẻ và khôi phục:**
   - Recovery key (`#k=`) và share token (`#t=`) đều sinh 32 byte ngẫu nhiên qua `crypto.getRandomValues` rồi mã hóa base64url (43 ký tự không padding).
8. **Ảnh bìa nhúng trong JSON sao lưu:**
   - File JSON xuất toàn bộ `AppData` kèm trường tùy chọn `coverDataUrls: Record<string, string>` (base64 data URL cho `coverLocalId`) để khi nhập lại khôi phục cả ảnh bìa cục bộ vào IndexedDB mà không phá vỡ `schemaVersion: 1`.
9. **Biểu tượng giao diện (`lucide-react`):**
   - Dùng `lucide-react` cho toàn bộ icon giao diện để tree-shake gọn nhẹ (tránh tải font `material-symbols` ~4.75 MB khi offline). Trường `Category.icon` vẫn giữ nguyên khóa định danh dữ liệu (`restaurant`, `directions_bus`, `bed`, `local_activity`, `shopping_bag`, `more_horiz`, `label`) và ánh xạ sang icon `lucide-react` qua `CategoryIcon`.
