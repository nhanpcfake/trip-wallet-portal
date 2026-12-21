# Trip Wallet Web — Đặc tả cho Agent code

> Tài liệu độc lập để viết mới Trip Wallet trên web. Thay thế đặc tả bản mobile (Expo). Khi có mâu thuẫn với mã nguồn mobile, **làm theo tài liệu này**.
> Giao diện và nội dung: tiếng Việt. Tiền tệ: VNĐ, luôn là số nguyên.

## 0. Quy tắc cho Agent

- Làm theo thứ tự milestone ở mục 12. Xong mỗi milestone phải chạy được `typecheck`, `test`, `build`.
- Logic tiền nằm trong `src/domain/` dưới dạng hàm thuần, không phụ thuộc React hay Supabase, có unit test.
- Không thêm đăng nhập, không thêm quyền sửa qua link.
- Không đưa `service_role` key vào frontend hoặc repo.
- Gặp điểm chưa quy định: chọn cách đơn giản nhất và ghi vào `DECISIONS.md`.

## 1. Sản phẩm

Quản lý quỹ nhóm cho từng chuyến đi.

- **Chủ xị (host):** một thành viên giữ quỹ, là người duy nhất nhập và sửa dữ liệu, trên thiết bị của mình.
- **Thành viên khác:** xem qua link chia sẻ, không cần đăng nhập.
- **Offline-first:** mọi thao tác nhập liệu chạy được khi mất mạng.
- **Mobile-first:** thiết kế cho điện thoại; desktop hiển thị cột giữa, rộng tối đa khoảng 480–720px.

## 2. Công nghệ

| Phần | Chọn |
|---|---|
| Web | React, Vite, TypeScript (`strict`) |
| Điều hướng | React Router |
| State | Zustand + `persist`, adapter IndexedDB (`idb-keyval`) |
| UI | Tailwind CSS + CSS variables + https://animate-ui.com/ npx @animate-ui/cli@latest animate all |
| Màu | màu của năm 2026 Cloud Dancer (mã PANTONE 11-4201) |
| Font | Plus Jakarta Sans 400/500/600/700, tự host, có tiếng Việt |
| Biểu đồ | Recharts |
| PWA | `vite-plugin-pwa` |
| Backend | Supabase (Postgres, Storage, Edge Functions) |
| Test | Vitest, Testing Library; Playwright cho luồng chính |
| Hosting | Host tĩnh có SPA fallback (mặc định Vercel) |

## 3. Quy tắc nghiệp vụ (quan trọng nhất)

1. Khi tạo chuyến, nhập **mức đóng mỗi người** (`contributionPerPerson`). Mức này cố định cho chuyến. Hệ thống tạo cho mỗi người một khoản `deposit` bằng mức đó.
2. **Quỹ** chỉ là tổng tiền mọi người đã đóng, dùng để biết số tổng.
3. Người vào sau **đóng thêm** (mặc định bằng `contributionPerPerson`, sửa được, cho phép 0 nếu chưa đóng). Quỹ tăng tương ứng.
4. Mỗi hóa đơn ghi rõ **những ai có mặt** (`splitBetween`). Tiền chỉ trừ vào số dư của những người đó.
5. Thêm thành viên **không làm thay đổi** hóa đơn cũ.
6. **Đóng thêm:** tăng quỹ và số dư người đó.
7. **Sài riêng:** lấy tiền quỹ chi cho một người; trừ vào quỹ và số dư người đó.
8. Số dư âm: sau chuyến, người đó **trả lại cho chủ xị**. Số dư dương: chủ xị **hoàn lại** cho người đó.
9. Quỹ được phép âm (chủ xị ứng trước). Hiển thị cảnh báo, không chặn nhập.

## 4. Mô hình dữ liệu

```ts
interface Member { id: string; name: string; active: boolean }

interface Category { id: string; name: string; icon: string; color: string; builtIn: boolean }

interface Expense {
  id: string;
  amount: number;          // số nguyên > 0
  categoryId: string;
  description: string;     // trống thì lấy tên hạng mục
  date: number;            // ms
  splitBetween: string[];  // memberId, >= 1, không trùng
}

interface FundEntry {
  id: string;
  memberId: string;
  type: 'deposit' | 'personal';
  amount: number;          // số nguyên > 0, dấu do type quyết định
  description: string;
  date: number;
}

interface Trip {
  id: string;
  name: string;
  startDate: number | null;
  coverLocalId: string | null;  // ảnh trong IndexedDB
  coverUrl: string | null;      // ảnh trên Supabase Storage
  hostId: string;
  contributionPerPerson: number;
  members: Member[];
  expenses: Expense[];
  fundEntries: FundEntry[];
  createdAt: number;
  archivedAt: number | null;
}

interface AppData {
  schemaVersion: 1;
  activeTripId: string | null;
  trips: Record<string, Trip>;
  categories: Category[];
}
```

- Mọi `id` sinh bằng `crypto.randomUUID()`.
- Tham chiếu thành viên bằng `id`, không bằng tên.
- Tên thành viên: trim, không rỗng, không trùng trong chuyến (không phân biệt hoa/thường). Cho phép đổi tên.
- Chỉ được xóa thành viên chưa có trong hóa đơn hay `fundEntries` nào và không phải chủ xị. Khoản đóng ban đầu cũng tính là tham chiếu; muốn xóa thì xóa khoản đó trước.
- Tại một thời điểm chỉ có tối đa một chuyến đang chạy.

Hạng mục mặc định (không xóa được):

| Tên | Icon (Material) | Màu |
|---|---|---|
| Ăn uống | restaurant | #FF5252 |
| Di chuyển | directions_bus | #2196F3 |
| Chỗ ở | bed | #4CAF50 |
| Vui chơi | local_activity | #FF9800 |
| Mua sắm | shopping_bag | #9C27B0 |
| Khác | more_horiz | primary |

Hạng mục tự thêm: icon `label`, màu của "Khác". Xóa hạng mục đang được dùng thì chuyển các hóa đơn đó sang "Khác".

## 5. Công thức

```
deposited(m) = Σ fundEntries deposit của m
personal(m)  = Σ fundEntries personal của m
shared(m)    = Σ phần của m trong các hóa đơn
balance(m)   = deposited(m) − shared(m) − personal(m)

collected    = Σ deposited
totalExpense = Σ expense.amount
totalPersonal= Σ personal
remaining    = collected − totalExpense − totalPersonal
progress     = collected > 0 ? min((totalExpense + totalPersonal) / collected, 1) : 0
```

**Bất biến bắt buộc:** `Σ balance(m) = remaining`.

### 5.1. Làm tròn

- `base = floor(amount / n)`, `rest = amount − base × n`.
- Duyệt hóa đơn theo `date`, rồi `id`. Giữ biến `turn`, bắt đầu từ 0.
- Sắp người tham gia theo thứ tự trong `members`. Người ở vị trí `i` nhận thêm 1đ nếu `(i − turn mod n + n) mod n < rest`.
- Sau mỗi hóa đơn: `turn += rest`.
- Tổng các phần luôn bằng `amount`.

### 5.2. Quyết toán qua chủ xị

Với mỗi `m` khác chủ xị:

- `balance < 0`: `m` trả chủ xị `|balance|`.
- `balance > 0`: chủ xị hoàn `m` `balance`.
- `balance = 0`: đã cân.

Chủ xị không có giao dịch với chính mình. Số tiền chủ xị còn giữ sau quyết toán bằng số dư của chính chủ xị.

### 5.3. Test bắt buộc

| Diễn biến | Quỹ còn | A | B | C | D |
|---|---|---|---|---|---|
| A, B, C đóng 1.000.000 | 3.000.000 | 1.000.000 | 1.000.000 | 1.000.000 | – |
| Chi 900.000 (A, B, C) | 2.100.000 | 700.000 | 700.000 | 700.000 | – |
| D vào, đóng 1.000.000 | 3.100.000 | 700.000 | 700.000 | 700.000 | 1.000.000 |
| Chi 400.000 (A, B, C, D) | 2.700.000 | 600.000 | 600.000 | 600.000 | 900.000 |

- A (chủ xị), B, C đóng 500.000; chi 900.000 chỉ B: B trả A 400.000; A hoàn C 500.000.
- Ba hóa đơn 100.000 chia 3 người: mỗi người chịu đúng 100.000.
- Từ chối: `amount <= 0`, số lẻ, `splitBetween` rỗng, trùng hoặc chứa id lạ.

## 6. Màn hình

| Route | Nội dung |
|---|---|
| `/setup` | Ảnh bìa (tùy chọn, 16:9), tên chuyến*, thành viên* (phân cách dấu phẩy), chọn chủ xị* (mặc định người đầu), ngày bắt đầu, mức đóng mỗi người* (> 0), hiện tổng quỹ dự kiến. Nút **BẮT ĐẦU NGAY**, lối sang lịch sử, lối khôi phục dữ liệu |
| `/` | Header ảnh bìa, chip thành viên, thẻ **CÒN LẠI TRONG QUỸ** + progress, 2 hạng mục chi nhiều nhất, giao dịch gần đây, trạng thái đồng bộ |
| `/expenses` | Mọi hóa đơn nhóm theo ngày; chạm để xem ai có mặt, mỗi người chịu bao nhiêu; sửa, xóa (có xác nhận) |
| `/report` | Donut khi ≤ 5 hạng mục có chi, bar khi > 5; tổng đã đóng, quỹ còn lại; thẻ từng thành viên; danh sách quyết toán; **KẾT THÚC & LƯU** (có xác nhận) |
| `/history` | Chuyến đã kết thúc, tìm không dấu, xóa (có xác nhận) |
| `/history/:id` | Tổng quan, quyết toán, timeline chi tiêu, xuất văn bản/CSV, xóa |
| `/settings` | Theme Sáng/Tối/Auto, thành viên, chia sẻ, sao lưu và khôi phục, phiên bản |
| `/edit-trip` | Tên, ảnh bìa, ngày bắt đầu, chủ xị. Mức đóng chỉ hiển thị |
| `/members` | Thêm (kèm số tiền đóng), đổi tên, bật/tắt **THAM GIA / RÚT LUI** (có xác nhận), thêm/sửa/xóa khoản **Đóng thêm** và **Sài riêng** |
| `/share` | Tạo, sao chép, thu hồi link xem |
| `/s` | Trang người xem, chỉ đọc; token trong fragment `#t=` |
| `/restore` | Khôi phục; khóa trong fragment `#k=` |

Điều hướng:

- Chưa có chuyến đang chạy: các route cần chuyến chuyển về `/setup`. `/history`, `/settings`, `/s`, `/restore` luôn truy cập được.
- Có chuyến mà vào `/setup`: chuyển về `/`.
- `/s` không đọc hay ghi dữ liệu cục bộ của chủ xị.
- Bottom nav: Home, Báo cáo, nút **+** ở giữa, Lịch sử, Cài đặt. Ẩn khi cuộn xuống, hiện khi cuộn lên.

## 7. Nhập liệu và hiển thị

**Sheet nhập chi tiêu** (mở từ nút +, dùng cả khi sửa):

- NumPad 12 phím `1–9, 000, 0, DEL`; hỗ trợ bàn phím vật lý (`0–9`, `Backspace`, `Enter`, `Escape`).
- Tối đa 12 chữ số; `000` chỉ bấm được khi giá trị khác 0 và dài < 10.
- Ghi chú tối đa 50 ký tự; ngày mặc định hiện tại, sửa được.
- Chip hạng mục cuộn ngang, thêm mới, giữ lâu hoặc nút xóa với mục tự thêm.
- Chip thành viên: mặc định chọn mọi người `active`; không bỏ chọn được người cuối cùng.
- Nút lưu chỉ bật khi `amount > 0`.

**Thẻ thành viên:** ĐÃ ĐÓNG, TIÊU CHUNG, SÀI RIÊNG, số dư; nhãn `HOÀN LẠI` (> 0), `CẦN TRẢ CHỦ XỊ` (< 0), `ĐÃ CÂN` (= 0).

**Rút lui:** không xóa dữ liệu, không đổi số dư; chỉ không được chọn mặc định cho hóa đơn mới.

**Định dạng:**

- Tiền: `Intl.NumberFormat('vi-VN', {style:'currency', currency:'VND', maximumFractionDigits:0})`, thay `₫` bằng `đ`.
- Rút gọn: `1.5m`, `500k`; bỏ `.0`; giữ dấu âm.
- Ngày `DD/MM/YYYY`, tự chèn `/`, từ chối ngày không tồn tại (31/02).
- Số ngày chuyến: tính theo ngày lịch địa phương, ngày bắt đầu là `NGÀY 1`; trước đó hiện `SẮP KHỞI HÀNH`; không có ngày bắt đầu thì `NGÀY 1`.
- Tìm không dấu: chuẩn hóa NFD, bỏ `̀-ͯ`, `đ→d`, không phân biệt hoa/thường.

**Giao diện:** bo góc 24–32px cho card/dialog, chip và nút dạng pill. Hỗ trợ light/dark/system. Có trạng thái trống, đang tải, lỗi. Bỏ splash Lottie và hiệu ứng cảm biến chuyển động.

## 8. Lưu trữ cục bộ và sao lưu

- Nguồn dữ liệu gốc: `AppData` trong IndexedDB trên máy chủ xị.
- Gọi `navigator.storage.persist()`; gợi ý "Thêm vào màn hình chính" trên iOS. Không coi đây là bảo đảm an toàn dữ liệu.
- **Khôi phục bằng SĐT và PIN 4 số** là tùy chọn cho cả ví. Khi chủ ví thiết lập bằng khóa gốc, server lưu số đã che ba chữ số giữa, HMAC của số, hash bcrypt của thông tin xác thực có pepper và bản mã khóa khôi phục trong schema riêng. Không lưu PIN trong AppData.
- **Mã khôi phục** gồm 32 byte ngẫu nhiên mã hóa base64url. Chỉ hiển thị và sao chép mã. Vẫn nhận link cũ dạng `/restore#k=<recoveryKey>`. Sau khi tạo chuyến đầu tiên, chỉ mời thiết lập SĐT và PIN. Mã dự phòng có trong Cài đặt → Tùy chọn nâng cao → Mã khôi phục. Ai có mã này đọc và ghi được toàn bộ dữ liệu.
- **Đồng bộ:** sau mỗi thay đổi, debounce khoảng 3 giây rồi đẩy `AppData`. Lỗi hoặc offline thì giữ cờ `dirty`, thử lại khi có mạng hoặc mở app.
- **Xung đột:** gửi kèm `revision`. Máy chủ từ chối nếu lệch; app hỏi người dùng giữ bản trên máy hay bản trên cloud. Không tự ghi đè.
- Hiển thị `Đã sao lưu lúc …`, `Chưa đồng bộ` hoặc `Không kết nối được máy chủ`.
- **File JSON:** xuất/nhập toàn bộ `AppData`; khi nhập phải kiểm tra schema và hỏi xác nhận trước khi ghi đè. Ảnh bìa cục bộ được nhúng base64 trong file.
- Lớp đồng bộ đặt sau interface `SyncAdapter` để đổi dịch vụ được.

## 9. Supabase

### 9.1. Schema

```sql
create table vaults (
  id uuid primary key default gen_random_uuid(),
  key_hash bytea not null unique,
  data jsonb not null,
  revision int not null default 1,
  updated_at timestamptz not null default now()
);

create table share_links (
  id uuid primary key default gen_random_uuid(),
  vault_id uuid not null references vaults(id) on delete cascade,
  trip_id text not null,
  token_hash bytea not null unique,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

alter table vaults enable row level security;
alter table share_links enable row level security;
-- Không tạo policy: client không truy cập trực tiếp bảng.
```

### 9.2. RPC

Viết dạng `security definer`, `set search_path = public`; hash bằng `sha256(convert_to(key, 'UTF8'))`.

| Hàm | Việc |
|---|---|
| `push_vault(key, data, expected_revision)` | Tạo (revision kỳ vọng = 0) hoặc cập nhật; trả revision mới; báo lỗi xung đột |
| `pull_vault(key)` | Trả `data`, `revision`, `updated_at` |
| `create_share(key, trip_id, token, ttl)` | `ttl` chỉ nhận 24 giờ, 7 ngày, 30 ngày |
| `list_shares(key)` | Danh sách link, không trả token hay hash |
| `revoke_share(key, share_id)` | Thu hồi link thuộc đúng vault |
| `view_share(token)` | Nếu còn hạn và chưa thu hồi: trả **chỉ chuyến được chia sẻ**, kèm hạng mục và `updated_at` |

- Token: 32 byte ngẫu nhiên sinh ở client; máy chủ chỉ lưu hash. Client giữ token trong IndexedDB riêng (ngoài `AppData`) để sao chép lại; sau khi khôi phục chỉ thu hồi và tạo link mới.
- Giới hạn `data` tối đa 1 MB. Từ chối khóa hoặc token ngắn hơn 43 ký tự.
- `view_share` không bao giờ trả `key_hash`, chuyến khác hay link khác. Token sai, hết hạn, đã thu hồi trả cùng một thông báo.

### 9.3. Ảnh bìa

- Nén ở client: JPEG 16:9, cạnh dài tối đa 1280px, mục tiêu ≤ 200 KB.
- Bucket public, đường dẫn ngẫu nhiên. Client không có quyền upload trực tiếp.
- Edge Function `cover-upload` kiểm tra recovery key rồi cấp signed upload URL; giới hạn loại `image/jpeg` và dung lượng.
- Xóa chuyến thì xóa ảnh tương ứng.

### 9.4. Tạm dừng gói free

- Project free có thể bị tạm dừng khi ít hoạt động. App phải dùng bình thường khi máy chủ không phản hồi.
- Thêm GitHub Actions chạy định kỳ 2–3 ngày gọi một RPC `ping()` đọc nhẹ từ database. Đây chỉ là giảm nguy cơ, không bảo đảm.
- README ghi cách khôi phục project từ Supabase dashboard.

## 10. Chia sẻ qua link (chỉ xem)

- Link dạng `/s#t=<token>`.
- Người xem thấy: quỹ còn lại, hóa đơn và người có mặt, số dư từng người, quyết toán, thời điểm cập nhật cuối.
- Không có nút thêm, sửa, xóa; không có sao lưu hay cài đặt dữ liệu.
- Tải lại mỗi 30 giây khi tab đang hiển thị, kèm nút làm mới.
- Trước khi tạo link phải đồng bộ thành công.
- Chuyến đã kết thúc vẫn xem được đến khi link hết hạn. Xóa chuyến thì link mất hiệu lực.
- Thời hạn link không ảnh hưởng đến dữ liệu sao lưu.

## 11. Xuất dữ liệu

**Văn bản:** dùng `navigator.share`, không có thì sao chép clipboard kèm toast.

```
🧳 {tên chuyến} — {ngày bắt đầu}
💰 Đã đóng: {collected}
🧾 Đã chi: {totalExpense + totalPersonal}
💵 Quỹ còn: {remaining}
👑 Chủ xị: {tên}

QUYẾT TOÁN
🔴 {tên} trả chủ xị {số tiền}
🟢 Chủ xị hoàn {tên} {số tiền}
⚪ {tên} đã cân
```

**CSV:** UTF-8 có BOM, escape đúng chuẩn, chặn công thức (ô chữ bắt đầu bằng `= + - @` thì thêm `'`). Tên file `TripWallet_{ten-khong-dau}_{YYYYMMDD}.csv`. Ba phần:

1. Tổng quan: tên, ngày bắt đầu, chủ xị, tổng đã đóng, tổng hóa đơn, tổng sài riêng, quỹ còn.
2. Quyết toán: thành viên, đã đóng, tiêu chung, sài riêng, số dư (dương: nhận lại; âm: trả chủ xị).
3. Chi tiết: ngày, loại (hóa đơn/đóng/sài riêng), hạng mục, ghi chú, số tiền, người liên quan.

## 12. Milestone và tiêu chí hoàn thành

| # | Nội dung | Xong khi |
|---|---|---|
| 1 | Khung dự án, `src/domain`, test | Mọi test mục 5.3 và bất biến mục 5 đạt |
| 2 | Store, `/setup`, `/`, sheet chi tiêu, `/expenses` | Tạo chuyến, thêm/sửa/xóa hóa đơn, tải lại trang không mất dữ liệu |
| 3 | `/members`, `/report`, `/edit-trip` | Chạy đúng kịch bản 4 người trên giao diện |
| 4 | `/history`, xuất văn bản/CSV, JSON, `/settings`, PWA | Dùng được khi offline; xuất rồi nhập JSON ra dữ liệu y hệt |
| 5 | Supabase: migration, RPC, đồng bộ, khôi phục | Khôi phục được trên trình duyệt trống; xung đột không ghi đè âm thầm |
| 6 | Chia sẻ, ảnh bìa, keep-alive, README, deploy | Link hết hạn/thu hồi không xem được; không truy cập trực tiếp được bảng bằng anon key |

## 13. Cấu hình

```
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

Thiếu biến môi trường thì app vẫn chạy ở chế độ chỉ lưu cục bộ, ẩn chức năng chia sẻ và đồng bộ.

## 14. Ngoài phạm vi bản đầu

Đăng nhập; link có quyền sửa; nhiều người cùng nhập; nhiều chủ xị; thành viên tự ứng tiền trả hóa đơn; chia không đều; ngoại tệ; chuyển dữ liệu từ app mobile.