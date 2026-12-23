# Trip Wallet Web

Ứng dụng web quản lý quỹ nhóm cho từng chuyến đi — **offline-first**, **mobile-first**, chia sẻ chỉ xem qua link và sao lưu đồng bộ qua Supabase.

## Tính năng chính

- **Quản lý quỹ tập trung qua Chủ xị (Host):** Ghi nhận mức đóng ban đầu, người tham gia sau đóng thêm, khoản đóng thêm, sài riêng, hóa đơn chi tiêu chọn người có mặt, tự động xoay vòng làm tròn 1đ công bằng (`src/domain/`).
- **Offline-first & PWA:** Dữ liệu lưu gốc trên máy bằng IndexedDB (`idb-keyval` + Zustand `persist`). Cài đặt được lên màn hình chính và dùng bình thường khi mất mạng.
- **Báo cáo & Xuất dữ liệu:** Biểu đồ Recharts (Donut khi `≤ 5` hạng mục, Bar khi `> 5`), quyết toán qua chủ xị, xuất văn bản (`navigator.share` / clipboard), xuất CSV chuẩn RFC-4180 có UTF-8 BOM & chống formula injection.
- **Đồng bộ & Khôi phục (`/restore`):** Khôi phục bằng số điện thoại đã lưu. Nếu có dữ liệu trên máy, ứng dụng hỏi trước khi ghi đè.
- **Chia sẻ chỉ xem (`/s#t=...`):** Thành viên xem số dư, hóa đơn, quyết toán mà không cần đăng nhập; tự làm mới mỗi 30 giây khi tab đang mở; trang `/s` không đọc hay ghi dữ liệu cục bộ của chủ xị.

## Cài đặt & chạy cục bộ

```bash
npm install
npm run dev
```

Chạy kiểm tra:

```bash
npm run typecheck
npm run test
npm run build
```

## Cấu hình Supabase (tùy chọn)

Ứng dụng vẫn chạy hoàn toàn bình thường ở chế độ **chỉ lưu cục bộ** khi không có biến môi trường (tự động ẩn các tính năng đồng bộ đám mây và chia sẻ qua link).

Để bật đồng bộ, khôi phục và chia sẻ link, tạo `.env` từ `.env.example`:

```env
VITE_SUPABASE_URL=https://<your-project>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

(App vẫn hỗ trợ fallback `VITE_SUPABASE_ANON_KEY` nếu dùng dự án Supabase khóa JWT cũ.)

> **Bảo mật:** Không bao giờ đưa `SUPABASE_SERVICE_ROLE_KEY` hay `sb_secret_...` vào mã nguồn frontend hoặc repo. Toàn bộ bảng `vaults` và `share_links` đều bật RLS và thu hồi quyền truy cập trực tiếp từ `anon`/`authenticated`; mọi thao tác đi qua hàm `SECURITY DEFINER` RPC hoặc Edge Function `cover-upload`.

### Triển khai Database & Edge Function trên Supabase

1. Chạy các file migration theo thứ tự trong Supabase SQL Editor hoặc CLI:
   - `supabase/migrations/0001_initial.sql` (tạo bảng `vaults`, `share_links`, khóa quyền bảng và tạo các RPC `push_vault`, `pull_vault`, `create_share`, `list_shares`, `revoke_share`, `view_share`, `ping`).
   - `supabase/migrations/0002_storage_covers.sql` (tạo bucket công khai `trip-covers`, chỉ cho phép đọc công khai).
   - `supabase/migrations/0003_phone_recovery.sql` (cần `pgcrypto` trong schema `extensions`). Chạy trước khi phát hành giao diện khôi phục bằng SĐT.
   - `supabase/migrations/0004_recovery_phone_hint.sql` bổ sung trạng thái SĐT.
   - `supabase/migrations/0005_private_bill_locations.sql` loại bỏ địa điểm và tọa độ khỏi mọi link chỉ xem, kể cả link cũ. Chạy trước khi phát hành tính năng định vị. Kiểm tra bằng `supabase/tests/private_bill_locations.sql` trên database thử nghiệm.
   - `supabase/migrations/0006_phone_only_recovery.sql` chuyển sang khôi phục bằng số điện thoại. Chạy sau 0005 và phát hành cùng giao diện mới. Kiểm tra bằng `supabase/tests/phone_recovery.sql` trên database thử nghiệm.
2. Cấu hình ImageKit secrets và triển khai Edge Function `cover-upload`:
   ```bash
   supabase secrets set \
     IMAGEKIT_PUBLIC_KEY=public_xxx \
     IMAGEKIT_PRIVATE_KEY=private_xxx \
     IMAGEKIT_URL_ENDPOINT=https://ik.imagekit.io/wrjdkmwt0f

   supabase functions deploy cover-upload --no-verify-jwt
   ```
   (Edge Function tự kiểm tra `key` 43+ ký tự bằng SHA-256 đối chiếu bảng `vaults` trước khi cấp chữ ký upload ImageKit ngắn hạn cho ảnh `image/jpeg`. Không đưa `IMAGEKIT_PRIVATE_KEY` vào frontend hay repo. Ảnh cũ trên Supabase Storage vẫn được dọn dẹp khi thay thế hoặc xóa.)

### Giữ kết nối gói Supabase Free & Khôi phục khi project bị tạm dừng

- Repo kèm sẵn workflow `.github/workflows/supabase-keepalive.yml` chạy định kỳ mỗi 2 ngày gọi RPC `ping()`. Hãy cấu hình GitHub Repository Secrets: `SUPABASE_URL` và `SUPABASE_PUBLISHABLE_KEY` (hoặc `SUPABASE_ANON_KEY`).
- Workflow chỉ giúp giảm nguy cơ bị tạm dừng khi ít truy cập, không đảm bảo 100%.
- **Cách khôi phục project nếu Supabase free tier bị tạm dừng (Paused):**
  1. Đăng nhập vào [Supabase Dashboard](https://supabase.com/dashboard).
  2. Chọn project Trip Wallet đang ở trạng thái **Paused**.
  3. Nhấn **Restore project** (hoặc **Resume project**) và chờ vài phút để database khởi động lại.
  4. Toàn bộ dữ liệu `vaults`, `share_links` và Storage `trip-covers` được giữ nguyên sau khi project hoạt động lại. Trong lúc chờ, ứng dụng trên thiết bị chủ xị vẫn nhập liệu bình thường nhờ bộ nhớ cục bộ IndexedDB và tự đồng bộ lại khi máy chủ sẵn sàng.

## Triển khai Hosting tĩnh (Vercel)

File `vercel.json` và `.vercelignore` đã cấu hình sẵn cho Vite + PWA:

- **Framework Preset:** `Vite` (`buildCommand: npm run build`, `outputDirectory: dist`)
- **SPA Routing:** Rewrite mọi route (`/setup`, `/expenses`, `/report`, `/history`, `/settings`, `/share`, `/s`, `/restore`) về `/index.html` (loại trừ `/assets/*`).
- **PWA & Cache Headers:** Cache dài hạn (`immutable`) cho `/assets/*`, `must-revalidate` cho `/sw.js`, `/registerSW.js`, `/manifest.webmanifest` và `/index.html`, kèm các header bảo mật cơ bản (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`).
- **Biến môi trường (tùy chọn, cài trong Vercel Project Settings -> Environment Variables):**
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_PUBLISHABLE_KEY`

Deploy bằng Git integration trên Vercel Dashboard hoặc chạy qua CLI:

```bash
npx vercel --prod
```

### Khôi phục bằng số điện thoại

Sau khi tạo chuyến đi hoặc trong **Cài đặt → Khôi phục bằng số điện thoại**, chọn **Lưu số điện thoại** để bật cho cả ví. Mỗi số di động Việt Nam gắn với một ví. Đổi số sẽ thay thế số cũ. Thiết bị đã có khóa ví vẫn truy cập được.

**Quyền riêng tư**. Không có PIN hay xác minh SMS. Bất kỳ ai biết hoặc đoán đúng số đã bật đều có thể đọc, sửa và xóa dữ liệu của ví, bao gồm vị trí hóa đơn. Số chưa liên kết có thể bị người khác đăng ký trước.

**Ví cũ**. Bản cập nhật không tự bật tính năng cho các ví từng dùng PIN. Trước khi chuyển máy, hãy mở ví trên thiết bị cũ và lưu lại số. Nếu chỉ còn PIN, mã, link hoặc tệp JSON, hãy khôi phục trên bản cũ trước khi nâng cấp. Bản mới không có các phương thức này.

Giữ `wallet_private` ngoài các schema công khai của API. Sao lưu cả schema này cùng database và hạn chế quyền đọc bản sao lưu vì bí mật máy chủ nằm trong cùng database. Không ghi nội dung request hoặc response khôi phục vào log.
