# Trip Wallet

## Nguyên tắc trải nghiệm

Thiết kế theo tinh thần Apple. Giúp người dùng hoàn thành việc cần làm với ít thao tác và ít quyết định nhất có thể, đồng thời giữ đúng luồng nghiệp vụ trong [đặc tả](TRIP_WALLET_SPEC.md).

- Đặt hành động chính ngay trong tầm tay. Chỉ hiện tùy chọn nâng cao khi cần.
- Tận dụng dữ liệu đã có và chọn mặc định hợp lý. Cho người dùng thấy và sửa được lựa chọn tự động.
- Bỏ bước nhập lại và xác nhận dư thừa. Giữ các bước cần thiết để tính tiền chính xác, tôn trọng quyền riêng tư và tránh mất dữ liệu.
- Tính năng phụ không được chặn việc chính. Ví dụ, khi đã có quyền vị trí, người dùng chỉ cần nhập tiền và lưu hóa đơn. App tự gắn vị trí nếu lấy được GPS. Hóa đơn vẫn lưu khi mất mạng hoặc từ chối định vị.
- Khi thay đổi một luồng, kiểm tra trên điện thoại xem có thể bỏ thêm lần chạm, lần nhập hoặc thời gian chờ nào mà vẫn giữ đúng kết quả. Kiểm tra cả khi người dùng muốn sửa lựa chọn mặc định.
