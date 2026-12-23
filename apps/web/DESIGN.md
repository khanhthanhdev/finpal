# DESIGN.md — Hệ thống Thiết kế UI (Tư vấn Vốn Lưu Động)

Tài liệu này định nghĩa nguyên tắc thẩm mỹ, **design token**, bốn **primitive** React, bố cục và quy tắc cho `apps/web`. Giá trị gốc nằm trong code; tài liệu này nói khi nào dùng cái gì.

---

## 1. Triết lý thiết kế & Sản phẩm tham chiếu

Giao diện mô phỏng design system **Loam của Clay** (clay.com; mã màu đọc từ stylesheet của Clay) và giữ 4 nguyên tắc nghiệp vụ:

| Nguyên tắc                | Học từ          | Áp dụng vào MVP này                                                                                                                                                |
| :------------------------ | :-------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Warm Tiles**            | Clay            | Tile trắng không viền nổi trên nền oat ấm, góc bo mềm, tiêu đề cỡ lớn tracking âm, nhãn nhỏ chữ thường, nút chính màu đen, lime cho lời kêu gọi.                   |
| **Exception-First Queue** | Ramp / Brex     | Ưu tiên thông tin giúp ra quyết định ngay: Verdict Bar trên cùng, thanh hành động RM luôn trong tầm mắt, cảnh báo điều kiện chặn (E-rules) và hồ sơ thiếu nổi bật. |
| **Liquidity Clarity**     | Agicap / Float  | Tách bạch tuyệt đối **Thâm hụt thực tế (< 0)** và **Mức đệm an toàn (buffer)** trên cả KPI card lẫn biểu đồ 26 tuần.                                               |
| **State-Only Color**      | Stripe          | Màu "trái cây" của Clay chỉ dùng cho **trạng thái / ngữ nghĩa**, ở dạng chữ, chấm hoặc chip nhỏ; không tô cả khối.                                                 |
| **Traceable AI**          | Midday / Tremor | Mọi con số trong bản nháp AI là một link màu blueberry (`.ev`) bấm được, mở thẳng **Evidence Inspector Drawer** đối chiếu luật và dữ liệu gốc.                     |

---

## 2. Design token

Mọi token nằm ở **một chỗ**: [theme.css](src/theme.css), khối `@theme` của Tailwind v4. Mỗi token vừa là utility (`bg-paper`, `text-display-lg`, `p-tile`, `rounded-control`, `shadow-tile`) vừa là biến CSS (`var(--color-ink)`). [tokens.ts](src/tokens.ts) chép lại các màu Recharts cần, nên đổi màu thì đổi cả hai.

`theme.css` có hai tầng. **Palette** (`oat-*`, `blueberry-*`, `matcha-*`, `lemon-*`, `pomegranate-*`, `ube-*`, `tangerine-*`, `slushie-*`, `lime-*`) là swatch gốc của Clay. **Vai trò** (`paper`, `ink`, `brand`, `mint`…) trỏ vào palette. Component chỉ dùng vai trò; cần màu mới thì thêm một vai trò trong `theme.css`, không dùng thẳng `bg-oat-300`.

### 2.1. Màu

| Vai trò                                | Giá trị                       | Dùng cho                                                   |
| :------------------------------------- | :---------------------------- | :--------------------------------------------------------- |
| `paper`, `paper-raised`                | `#ffffff`                     | Tile, panel, drawer                                        |
| `paper-sunken`                         | oat-200 `#f3f2ed`             | Nền trang (canvas), tile oat lồng trong tile trắng         |
| `sand` / `sand-strong`                 | oat-300 / oat-400             | Nút phụ, chip trung tính, tab đang chọn, hover             |
| `line` / `line-strong`                 | `#e8e4dc` / oat-400           | Đường kẻ trong tile                                        |
| `ink`                                  | oat-900 `#1b1a18`             | Chữ chính, nút chính                                       |
| `ink-soft` / `ink-muted` / `ink-faint` | oat-800 / `#6e6a63` / oat-600 | Chữ phụ / nhãn, eyebrow (đạt 4,5:1) / placeholder          |
| `brand` (+`-hover`)                    | blueberry-700 `#0053b5`       | Link, viền focus, con số có bằng chứng, đường số dư        |
| `accent` (+`-strong`, `-soft`)         | lime `#cbd810`                | Logo; trên `/welcome`: nút tạo tài khoản, tiến độ, ý chính |

Sản phẩm dùng trong ngân hàng nên màu được siết: mỗi màn chỉ một chỗ có màu nhấn, là thứ RM phải nhìn trước. Mọi thứ còn lại là trắng, xám ấm và đen; trạng thái bình thường không có màu. Màu trạng thái là nền nhạt cộng chữ đậm cùng họ, dùng qua `Badge` hoặc `BADGE_TONES` (`tokens.ts`):

| Tone      | Vai trò                | Swatch      | Dùng cho                                                                             |
| :-------- | :--------------------- | :---------- | :----------------------------------------------------------------------------------- |
| `ok`      | `mint`, `mint-ink`     | matcha      | Hoàn tất: kiểm tra Đạt, giấy tờ đã xác minh, `Đã gửi bản tư vấn`                     |
| `warn`    | `butter`, `butter-ink` | lemon       | Chờ RM xử lý: `Bản tư vấn chờ duyệt`, giấy tờ cần bổ sung, hạn thanh toán có thể trễ |
| `danger`  | `rose`, `rose-ink`     | pomegranate | Rủi ro hoặc chặn: thiếu hụt âm, không kịp hạn, **chưa đề xuất vay**                  |
| `info`    | `sky`, `sky-ink`       | blueberry   | Nút **Việc cần làm** ở header dùng `brand` (xanh ngân hàng), không dùng tone này     |
| `neutral` | `sand`, `ink-soft`     | oat         | Mọi thứ còn lại, kể cả kết luận nên tài trợ và các bước đã qua                       |

Mỗi trạng thái workflow có một màu (`STATE_TONES` trong `tokens.ts`): vàng là chờ RM duyệt, xanh lam là đã duyệt chờ gửi, xanh lá là đã gửi khách, tím (`draft`, vai trò `plum`) là đang chuẩn bị, hồng là khách thu hồi, xám là mới tạo hoặc đã đóng. Sidebar ghi tên trạng thái bằng chip màu ở từng dòng và ô lọc dùng cùng màu; bảng hàng đợi và thanh header hồ sơ cũng dùng chip màu này. Hạn xử lý có chip mức độ gấp (`URGENCY_TONES`): hồng khi quá hạn hoặc đến hạn hôm nay, vàng khi còn tối đa 7 ngày, xám khi còn xa.

Mã luật và mã bằng chứng (H01, DR-10, EV-…) không nằm trên màn làm việc: mỗi thẻ có liên kết "Xem căn cứ" (mã ở chú thích khi rê chuột) mở Evidence Drawer; mã đầy đủ ở drawer và màn Nhật ký hồ sơ.

Câu chữ dùng chung lấy từ `terms.vi.json`. Từ dùng thống nhất: bản tư vấn, phương án đề xuất, thiếu hụt dự kiến, mức dự phòng tiền mặt, nhu cầu vốn dự kiến, hạn thanh toán, giấy tờ, chấp thuận sử dụng dữ liệu, bàn giao thẩm định, tiến độ tiếp nhận, trợ lý AI. Nút nói đúng việc sẽ xảy ra ("Gửi yêu cầu bổ sung", "Xác nhận giấy tờ hợp lệ"). Thông báo lỗi nói điều gì chưa xong và cách làm tiếp. Màn khách hàng gọi khách là "bạn", gọi RM là "chuyên viên", không dùng "khuyến nghị", "engine" hay mã luật.

### 2.2. Chữ

Clay dùng Roobert, font trả phí và không có dấu tiếng Việt; app dùng **Be Vietnam Pro** (400/500/600) và **JetBrains Mono** thay Roobert Mono. Mỗi cỡ chữ mang sẵn line-height, tracking và weight, nên chỉ cần một class:

| Token              | Cỡ / dòng / tracking                          | Dùng cho                                  |
| :----------------- | :-------------------------------------------- | :---------------------------------------- |
| `text-display-2xl` | 36 đến 72px theo bề rộng / 1.1 / −0.05em, 500 | Tiêu đề trang giới thiệu `/welcome`       |
| `text-display-xl`  | 48px / 1 / −0.045em, 500                      | Tiêu đề trang đăng nhập                   |
| `text-display-lg`  | 32px / 1.05 / −0.04em, 500                    | Tiêu đề trang, kết luận engine            |
| `text-display-md`  | 24px / 1.15 / −0.035em, 500                   | Con số KPI, tiêu đề phụ lớn               |
| `text-display-sm`  | 20px / 1.25 / −0.03em, 500                    | Tên hồ sơ trên thanh header, tiêu đề tile |
| `text-title`       | 17px / 1.35 / −0.02em, 500                    | Tiêu đề panel                             |
| `text-body`        | 15px / 1.7                                    | Bản nháp AI, đoạn văn đọc                 |
| `text-label`       | 14px / 1.4                                    | Nút cỡ `md`, input, bảng, điều hướng      |
| `text-caption`     | 13px / 1.45                                   | Ghi chú, nút cỡ `sm`, badge               |
| `.eyebrow`         | 13px chữ thường, màu `ink-muted`              | Nhãn nhóm, tiêu đề cột, nhãn KPI          |

Mọi con số tiền dùng `formatVnd`/`shortVnd` và `tabular-nums` (hoặc `.amount`); cột số tiền căn phải.

Con số làm hai kiểu nổi bật. Con số có bằng chứng là link .ev màu blueberry, bấm để mở drawer. Con số không có bằng chứng để mở, như khuyến nghị đã duyệt gửi khách hàng, ghi chú thẩm định hay giả định kịch bản, được in đậm bằng .fig; <Figures text> ([Figures.tsx](src/components/Figures.tsx)) tìm số tiền, %, ngày, N ngày/tuần/tháng và uần N có sẵn trong văn bản để tô, không tự tính số nào.

Trong một thẻ, các con số xếp thành hàng chỉ số ngăn bằng đường kẻ mảnh (`Stat` trong [Evaluation.tsx](src/components/Evaluation.tsx)), không đặt từng số vào ô bo tròn riêng lồng trong thẻ. Nhãn viết chữ thường, đơn vị đặt trong nhãn (`Số tiền (đ)`), dòng phụ ngắn ở dưới. Thứ tự theo cách RM đọc: số tiền, chi phí, tiền về, thời gian dùng vốn.

Dữ liệu thô không bao giờ hiện thẳng dạng JSON. [Values.tsx](src/components/Values.tsx) hiển thị bản ghi thành hàng nhãn và giá trị: số được định dạng, ngày ISO thành dd/mm/yyyy, mảng bản ghi thành bảng, khoá EV-….field thành link mở bằng chứng. Tên trường của engine hiện bằng tiếng Việt (`truong_du_lieu` trong `terms.vi.json`), tên gốc ở chú thích. JSON gốc nằm gập trong Chi tiết kỹ thuật (JSON). Ở Nhật ký, JSON gốc và nội dung bản nháp mở trong hộp thoại giữa màn hình thay vì xổ ra trong dòng thời gian; bản nháp trình bày theo mục, số liệu là link bằng chứng, như tab Bản tư vấn. Nhật ký kiểm toán ([AuditLog.tsx](src/components/AuditLog.tsx)) là dòng thời gian: tên sự kiện tiếng Việt, người làm và vai trò, trạng thái trước và sau dạng badge, tóm tắt riêng cho từng loại sự kiện, bộ lọc Thao tác người dùng / Cập nhật tự động / Bị từ chối. Màu ở đây nói kết quả: biểu tượng xanh cho đạt, duyệt, gửi; hồng cho không đạt, bị từ chối, rút đồng ý; vàng cho trả lại soạn; lam cho trợ lý AI. Danh sách kiểm tra O cũng vậy: "✓ Đạt" xanh, "✗ Không đạt" hồng.

### 2.3. Khoảng cách

Bước cơ sở là 4px của Tailwind (`p-4` = 16px). Các khoảng bố cục lặp lại có tên:

| Token                                   | Giá trị        | Dùng cho                                              |
| :-------------------------------------- | :------------- | :---------------------------------------------------- |
| `gutter`                                | 16px           | Khoảng giữa các tile (`gap-gutter`, `space-y-gutter`) |
| `tile`                                  | 20px           | Đệm trong tile (`p-tile`)                             |
| `tile-lg`                               | 24px           | Đệm trong tile chứa văn bản đọc                       |
| `page`                                  | 24px           | Lề trang từ `lg`                                      |
| `control-sm` / `control` / `control-lg` | 32 / 40 / 48px | Chiều cao nút, input, mục điều hướng                  |
| `header`                                | 56px           | Thanh header hồ sơ và hàng logo sidebar               |

### 2.4. Bo góc và bóng

| Token             | Giá trị | Dùng cho                                          |
| :---------------- | :------ | :------------------------------------------------ |
| `rounded-chip`    | 8px     | Badge, icon KPI                                   |
| `rounded-control` | 10px    | Nút, input, tab, tile oat nhỏ                     |
| `rounded-tile`    | 20px    | Tile                                              |
| `rounded-panel`   | 28px    | Panel đứng riêng: khung đăng nhập, cột AI, drawer |

Nút là hình vuông bo góc, không bao giờ là viên thuốc; chỉ chấm trạng thái và avatar tròn.

Mỗi màn chỉ có một nút đen, dành cho hành động làm đổi hồ sơ (Duyệt bản tư vấn, Lưu cập nhật, Bàn giao hồ sơ thẩm định). Chuyển sang màn khác là liên kết xanh nhỏ "Tên màn →" ở cuối cột hoặc cuối thẻ, không phải nút. Mỗi thông tin chỉ tô màu ở một chỗ: thiếu hụt đỏ ở KPI và biểu đồ, bảng giai đoạn chỉ đỏ chữ; trạng thái đã có ở header thì thẻ bên dưới không nhắc lại bằng chip.

| Token           | Dùng cho                                                              |
| :-------------- | :-------------------------------------------------------------------- |
| `shadow-tile`   | Tile và input: vòng hairline 1px cùng bóng rất nhẹ, thay cho `border` |
| `shadow-raised` | Hover của tile/nút bấm được                                           |
| `shadow-float`  | Khung đăng nhập, drawer, tooltip biểu đồ                              |
| `shadow-focus`  | Vòng focus blueberry của input                                        |

---

## 3. Primitive

Bốn primitive ở [src/ui](src/ui). Mỗi file xuất component và một hàm class cùng kiểu (`buttonClass`, `cardClass`, `badgeClass`), để một `Link` hay một nút đặc biệt mang đúng giao diện mà không bọc thêm. Không truyền `className` ghi đè thuộc tính mà primitive đã đặt (nền, bo góc, cỡ chữ); cần biến thể mới thì thêm vào primitive.

| Primitive           | Prop                                                                                                                                                       | Ghi chú                                                                                                                                                              |
| :------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Button`            | `variant`: `primary` (đen), `secondary` (oat, mặc định), `accent` (lime), `outline`, `ghost`, `inverse` (trên nền `ink`); `size`: `sm`, `md`, `lg`, `icon` | `type` mặc định `button`. Mỗi vùng hành động có một `primary`.                                                                                                       |
| `Input`, `Textarea` | `size`: `sm`, `md`, `lg`; `icon` cho icon bên trái                                                                                                         | Giếng trắng `shadow-tile`, focus đổi sang `shadow-focus`. Bọc trong `<label>`.                                                                                       |
| `DateInput`         | `value` và `onChange` dùng ngày ISO; `size` như `Input`                                                                                                    | Ô nhập ngày duy nhất của ứng dụng: gõ dd/mm/yyyy bất kể ngôn ngữ trình duyệt, hoặc chọn từ lịch. Ngày không có thật thì `onChange` nhận `null` và form khóa nút lưu. |
| `Card`              | `tone`: `paper`, `oat`; `padding`: `none`, `sm`, `md`, `lg`; `radius`: `tile`, `panel`; `interactive`; `as`                                                | Tile oat dùng để lồng trong tile trắng. Nút có dáng tile dùng `cardClass`.                                                                                           |
| `Badge`             | `tone`: `ok`, `warn`, `danger`, `info`, `neutral`; `size`: `sm`, `md`; `mono`; `dot`                                                                       | `dot` là `true` (chấm theo tone) hoặc class chấm khác, như chấm trạng thái workflow. Badge xuống dòng khi ô hẹp; `mono` (mã) giữ một dòng.                           |
| `StatusText`        | `tone` hoặc `dot`                                                                                                                                          | Trạng thái là chữ xám kèm chấm, không nền. Dùng ở header, câu trả lời của đối tác, trạng thái bản nháp; Badge giữ cho chỗ cần RM xử lý.                              |

Các mẫu chữ không phải component (`.eyebrow`, `.section-title`, `.dot`, tab `.tabs-bar`/`.tab-item`, `.segmented`/`.segment`, `.amount`, `.ev`) ở [base.css](src/base.css) và chỉ đọc biến từ `theme.css`.

---

## 4. Bố cục chung

- **Canvas:** cả app nằm trên nền `paper-sunken`. Sidebar không có nền hay viền riêng; mục đang chọn là tile trắng `shadow-tile`, người dùng đăng nhập là tile trắng ở chân sidebar. Ô lọc trạng thái là chip viền, ô đang chọn viền `ink`; mỗi dòng hồ sơ có chip trạng thái màu. Dưới `lg`, sidebar thu thành thanh logo kèm nút menu; mở ra thì phủ cả màn hình, đóng bằng Esc, nút menu hoặc khi chọn màn khác.
- **Chữ không tràn hộp:** ở mọi bề rộng từ 360px, chữ xuống dòng trong hộp của nó và trang không cuộn ngang. Bảng rộng hơn màn hình đặt bề rộng tối thiểu và cuộn ngang trong khung của bảng; mã (SME, NCC, EV) không bị ngắt giữa chừng.
- **Hồ sơ doanh nghiệp (trang chính của RM):** eyebrow, tiêu đề `display-lg`, mô tả `body`. Hàng đầu: một thẻ chia ô; hai ô đầu là Cần xử lý gấp và Hồ sơ chưa đề xuất vay (nền hồng khi có hồ sơ), ô Bản tư vấn chờ duyệt nền vàng, các ô đếm việc còn lại nền trắng; cột phải là thẻ mở hồ sơ mới (nhập mã SME, rồi ghi đồng ý ngay trong thẻ). Dưới, rộng hết trang: bảng hồ sơ cần xử lý (một dòng mỗi hồ sơ: kết luận bằng chữ, hồng đậm chỉ khi chưa đề xuất vay, trạng thái là chip màu, việc cần làm, hạn xử lý kèm chip mức độ gấp API tính theo ngày hôm nay; tìm kiếm, lọc theo trạng thái và mức độ gấp, sắp xếp theo doanh nghiệp, mã, trạng thái, hạn) và bảng mọi hồ sơ (ngành chữ xám, không chip) tìm kiếm, lọc theo phạm vi và trạng thái, sắp xếp theo mã, doanh nghiệp, ngày chi trọng yếu, đều ở API, mỗi bảng trong một `Card padding="none"`.
- **Khoảng cách:** tile cách nhau `gutter`; đệm trong tile `tile`, tile văn bản dùng `padding="lg"`.

---

## 5. Bố cục màn hình chuẩn (Layout Architecture)

### 5.1. RM Advisory Workspace (`/cases/:smeId` — Staff)

Bố cục theo ref giao diện RM: mỗi bước công việc là một màn riêng, gồm cột chính và một cột phải rộng 20rem (từ `xl`; hẹp hơn thì cột phải xuống dưới). Nội dung rộng tối đa `7xl`.

1. **Thanh header nổi:** tile trắng dính ở đầu trang, cách mép trên 12px như thanh điều hướng của Clay. Header chỉ dính từ `lg`. Dòng trên chứa đường dẫn, tên doanh nghiệp (`display-sm`), mã SME, dòng chữ xám (loại hình, ngành, phạm vi tư vấn, bước tiếp nhận, ngày chốt dữ liệu) và một dòng chữ: chấm và tên trạng thái, rồi hạn thanh toán (chữ hồng đậm chỉ khi H01 đọc là trễ hạn; khoảng cách từ ngày chốt dữ liệu tới hạn ở chú thích, vì nó không phải số ngày còn lại tính từ hôm nay), cùng hàng với tên khi đủ chỗ. Dòng dưới, ngăn bằng viền `line`, là điều hướng của hồ sơ, nút **Việc cần làm** và liên kết "Hỏi về hồ sơ". Nút Việc cần làm là nút duy nhất có màu của header: nền `brand`, chữ `paper`, hiện câu `text` API ghép cho việc đầu tiên trong `tasks` và mở màn của việc đó (tab giữ đủ bề ngang, nút tự cắt chữ, rộng tối đa `md`). Nút này chỉ đưa RM tới chỗ làm việc, nên khác màu đen của các nút đổi trạng thái hồ sơ. Danh sách việc cần làm và bảng hàng đợi dùng cùng câu việc tiếp theo.
2. **Điều hướng:** Tổng quan · Phân tích ▾ (Dự báo dòng tiền, Phương án vốn) · Bản tư vấn · Giấy tờ · Theo dõi và bàn giao ▾ (Hạn thanh toán, Điều kiện bàn giao) · Nhật ký hồ sơ. Bản tư vấn là tab riêng vì duyệt nó là việc chính của RM. Mục đang mở dùng `.tab-item[aria-current="page"]`: chữ đậm và gạch chân 2px màu `ink`, không nền; nhóm có menu chỉ ghi tên nhóm, tên màn đang mở là tiêu đề trong trang. Cuối cột phải mỗi màn phân tích có liên kết sang bước kế tiếp.
3. **Consent Gate (chỉ khi `moi_tao`):** tile `padding="lg"`; hai lựa chọn đồng ý là tile oat, chuyển trắng khi được tick; nút `primary` cỡ `lg`. Chưa tính xong thì chưa có điều hướng, chỉ có Consent Gate và nhật ký.
4. **Tổng quan:** cột chính gồm Verdict Bar, việc cần làm (mỗi việc một khối oat đánh số, cách nhau bằng khoảng trống thay vì đường kẻ, kèm liên kết tới màn của nó; giai đoạn thiếu tiền và khoản phải trả lớn nhất ở màn Dòng tiền cũng là khối oat, lưới số liệu hạn thanh toán không kẻ dòng), một thẻ 4 ô KPI (2 cột, 4 cột khi cột chính rộng từ 60rem; không icon, không dòng "Căn cứ": bấm cả ô để mở bằng chứng, mã ở chú thích; chỉ con số xấu có màu) và các lần tính lại khi đã có. Cột phải: tiến độ (chứng từ, điều kiện chuyển thẩm định, hạn xử lý, nhu cầu khách tự ước tính ghi là tham khảo) và diễn biến hồ sơ. Kết luận và bước tiếp nhận đã có ở Verdict Bar và header nên không lặp lại trong thẻ riêng.
5. **Verdict Bar:** thẻ trắng như mọi thẻ khác, không có viền màu ở mép. Kết luận là chữ đen; chỉ khi chưa đề xuất vay (`OUTCOME_TONES` là `danger`) chữ chuyển hồng đậm. Không thẻ nào trong app dùng viền màu bên trái. Dòng đầu gồm kết luận của D-rules ở `display-sm`, phương án đề xuất (tên và mã) và liên kết "Xem căn cứ" ở mép phải. Dòng sau, trên nền trắng: dải số liệu "nhãn · số · ghi chú" (số tiền, chi phí ước tính, trả nợ dự kiến), mỗi số mở Evidence Drawer.
6. **Bản tư vấn:** tile "Bản tư vấn · Chờ duyệt" (tên theo trạng thái) ở cột chính chứa ý kiến thẩm định và văn bản nháp đầy đủ, không cắt bớt. Tile không có viền màu: trạng thái chờ duyệt đã ở header và thẻ bên cạnh, số liệu trong văn bản giữ màu `brand` vì mỗi số mở bằng chứng. Khi đã gửi, tile thu gọn còn một dòng. Cột phải mở đầu bằng thẻ "Duyệt và gửi bản tư vấn": 3 bước Soạn, Duyệt, Gửi là vòng tròn đánh số nối bằng đường kẻ, người nhận và phiên bản, hành động chính full width rồi hành động phụ dạng outline; "Đóng hồ sơ" là liên kết chữ nhỏ tách riêng bên dưới, vì khó quay lại. Tất cả render **chỉ từ `allowed_events`**. Khi API trả việc `soan_lai`, nút Duyệt và Gửi bị khóa, thẻ liệt kê các bước tiếp theo và nút đen chuyển sang Trả bản nháp hoặc Mở lại hồ sơ. Sau đó là kiểm tra O: đạt hết thì một dòng "Đạt n/n tiêu chí kiểm tra nội dung", danh sách gập bên dưới; có mục không đạt thì danh sách mở, mục đó chữ hồng. Rồi đến nhật ký.
7. **Dòng tiền, Phương án vốn, Tài liệu, ETA, Bàn giao:** biểu đồ đánh dấu tuần thấp nhất, có đường nét đứt màu matcha cho số dư nếu nhà cung cấp gia hạn (N01), kèm thẻ kết quả tại hạn thanh toán có dòng khoản phải trả lớn nhất (H01); cột phải màn Phương án vốn có thẻ Phương án đang đề xuất (H03), thẻ Hạn mức hiện hữu kèm nút ghi xác minh khi phương án rút hạn mức đó, và thẻ Mục đích sử dụng vốn vay (DR-14); mỗi biện pháp không cần vay có trạng thái câu trả lời của đối tác (chữ kèm chấm) và nút ghi đồng ý hay từ chối, dưới danh sách là các luật N không áp dụng kèm lý do; cột phải có thẻ Dòng tiền theo giai đoạn 4 tuần (DR-10): net từng giai đoạn, giai đoạn thiếu tiền chữ hồng (không tô nền), tuần chi đột biến và một câu nói cặp đó có dẫn tới D02 hay không, rồi thẻ Điểm cần xác minh. Tài liệu ghi nhóm của từng giấy tờ; cột phải có quan hệ ngân hàng và ngày chốt dữ liệu. Phương án vốn so hai phương án đầu theo từng dòng (phương án đề xuất với phương án VPBank gần nhất, hoặc phương án xếp thứ hai); cột đề xuất nằm trên nền `paper-sunken` thay cho chip, số chỉ gạch chân chấm khi rê chuột, và dòng giống nhau ở hai cột là chữ thường. Bảng đủ mọi phương án nằm trong khối mở rộng. Chỉ trạng thái cần RM xử lý (còn thiếu, chờ xác minh, cần bổ sung) là badge; các trạng thái khác là chữ xám. Trên màn có chuột, nút yêu cầu bổ sung và nút xác minh nằm chung một hàng dưới tên giấy tờ (nút yêu cầu là nút đen) và chỉ hiện khi rê chuột hoặc khi bàn phím focus vào dòng (`focus-visible`; giữ mở theo focus của chuột làm danh sách co lại giữa lúc nhấn và mất cú bấm kế tiếp); trên màn cảm ứng luôn hiện. Ô lý do chỉ hiện khi RM ghi nhận không đạt. Hạn thanh toán có một badge cùng hàng tiêu đề (cạnh "Xem căn cứ") là cách H01 đọc thời điểm, một dòng chữ nhắc khi ngày ước tính có vốn đã qua, dưới đó các mốc đã biết (hôm nay, ngày phản hồi dự kiến, phản hồi muộn nhất, hạn thanh toán) xếp theo ngày trên một trục, cách đều nhau, hạn thanh toán là vòng hồng; mốc chưa có ghi một dòng bên dưới; ô nhập ngày nhận dd/mm/yyyy bất kể ngôn ngữ trình duyệt; cột phải liệt kê mọi giấy tờ chưa xác minh, khớp màn Tài liệu. Điều kiện bàn giao liệt kê từng điều kiện với dấu ✓ hoặc –, chữ Đã đáp ứng/Chưa đáp ứng và link sang màn sửa được; không có chip bước lặp lại hàng bước ở trên, và chỉ có dòng lý do khi đủ điều kiện mà nút vẫn khóa; cột phải là hồ sơ chuyển thẩm định gồm gì và khách đã nhận gì.
8. **Trợ lý AI nổi:** liên kết "Hỏi về hồ sơ" ở cuối hàng tab, chỉ mở hỏi đáp; không còn nút tròn nổi che nội dung. Bấm vào mở một cửa sổ nổi trên trang (mặc định 352×560px ở góc dưới bên phải): kéo thanh tiêu đề để di chuyển, kéo cạnh hoặc góc để đổi kích thước (tối thiểu 300×320px), bấm đúp thanh tiêu đề để về chỗ cũ. Cửa sổ luôn nằm trong màn hình, giữ vị trí và kích thước khi chuyển hồ sơ, và nằm dưới drawer bằng chứng.

### 5.2. Customer Advisory View (`/cases/:smeId` — Role `khach_hang`)

- Khách chưa đăng nhập vào `/welcome`: trang giới thiệu theo bố cục trang chủ của các startup fintech (Mercury, Ramp, Brex, Agicap). Từ trên xuống: thanh `ink` mảnh có hai nút `inverse` "Tôi là RM", "Tôi là chuyên viên thẩm định" (dưới `sm` ghi "Tôi là thẩm định"); header trắng dính với liên kết tới các phần của trang (từ `lg`), đổi ngôn ngữ, Đăng nhập và Tạo tài khoản (từ `sm`); khối đầu trang nền `brand`, tiêu đề `display-2xl` và ô nhập mã số thuế; hình dòng tiền đè lên mép dưới khối đó; câu nêu vấn đề; quy trình 5 bước trên nền `ink` ([Workflow.tsx](src/components/Workflow.tsx)); cách không cần vay và bảng so sánh; nguồn tiền trả nợ theo từng loại kinh doanh; ba kết luận có thể nhận, kể cả chưa đề xuất vay; ai tính, ai viết, ai duyệt và cách bảo vệ dữ liệu; câu hỏi thường gặp; khối `brand` lặp lại ô mã số thuế; chân trang `ink` có liên kết và lưu ý pháp lý. Đây là trang duy nhất tô `brand` hoặc `ink` cả khối, dùng lime ngoài logo (nút tạo tài khoản, tiến độ quy trình, ý chính của section) và có hiệu ứng khi cuộn. Mỗi section làm nổi ý chính bằng `Key` ([Key.tsx](src/components/Key.tsx)): `marker` (vệt lime dưới chữ) trên nền sáng, `lime` (chữ lime) trên nền `brand` hoặc `ink`, `strong` và `light` (chữ đậm) cho cụm từ chính trong đoạn văn. Kết quả từng kịch bản và ba kết luận dùng màu trạng thái như trong ứng dụng. Hai đoạn ghim theo vị trí cuộn (`useScrollStep`): hình dòng tiền lần lượt qua ba kịch bản, chỉ khi cửa sổ đủ cao để chứa hình (biến thể `tall`); và quy trình 5 bước, từ `lg` khung bên phải đứng yên và đổi màn hình theo bước, dưới `lg` mỗi bước kèm màn hình của nó. Các hiệu ứng còn lại (`rise`, `stand-up`, `light-words`, `marker`, `drift`, `fill-down` trong `base.css`) là CSS theo vị trí cuộn; trình duyệt chưa hỗ trợ hoặc người dùng giảm chuyển động thấy ngay trang hoàn chỉnh. Mã số thuế sang `/signup` (bước 1) qua bộ nhớ của trang, không đưa vào URL hay lưu trong trình duyệt. Hình dòng tiền ([CashFlowSketch.tsx](src/components/CashFlowSketch.tsx)) cho khách chọn Để nguyên, Lùi hạn chi hoặc Bổ sung vốn để xem đường số dư đổi theo. Mọi hình trên trang là minh họa nên không ghi số tiền; không đưa logo khách hàng, lời chứng thực hay số liệu tăng trưởng khi chưa có thật. Hai nút của nhân viên: nút đăng nhập bằng người dùng demo của vai đó, hoặc mở `/login?as=<id>` khi bản demo cần mã truy cập.
- Thanh 5 bước ở đầu trang (Tạo tài khoản, Cho phép sử dụng dữ liệu, Cập nhật giấy tờ, Chuyên viên rà soát, Nhận bản tư vấn): bước đã qua nền mint có dấu ✓, bước hiện tại nền ink. Bước đọc từ dữ liệu API: còn quyền `give_consent` là bước 2, đã có `customer_advice` là bước 5, còn giấy tờ "Cần làm" và RM chưa duyệt là bước 3, còn lại là bước 4. Khi khách đã qua bước 3 mà vẫn còn giấy tờ "Cần làm" hoặc "Đã hẹn nộp", bước 3 không có dấu ✓: số 3 trên nền butter kèm "Còn n giấy tờ".
- Cột chính và cột phải 20rem, nội dung rộng tối đa `6xl`. Bước 2 liệt kê từng loại dữ liệu kèm mô tả; cột phải bước 2 và 3 có thẻ tự ước tính nhu cầu vốn (số tiền, mục đích, ngày cần), ghi rõ chỉ để chuyên viên tham khảo. Bước 3 có một thẻ cho mỗi giấy tờ, cột phải có số giấy tờ theo trạng thái; cột phải các màn việc cần làm có thẻ Tiến độ hồ sơ (mốc và thời điểm, không có người làm). Phần diễn giải của khuyến nghị, và bản nháp RM đọc, chia theo các tiêu đề mục của O10, mỗi tiêu đề `text-title`. Khuyến nghị là thẻ trắng không viền màu, tiêu đề kết luận hồng đậm chỉ khi chưa đề xuất vay, ghi người duyệt và lúc duyệt, và ba ô chữ thường: phương án vốn đề xuất, số tiền đề xuất, ngày dự kiến có vốn; ngày đó đã qua thì có một dòng chữ nhắc phía dưới. Trong phần diễn giải, chỉ số tiền gợi ý và ngày tiền dùng được in đậm, các số khác đọc như chữ thường; giấy tờ RM yêu cầu bổ sung có badge "Chuyên viên yêu cầu" và băng thông báo ở đầu, lịch sử gửi gộp ở cột phải. Khi đã có khuyến nghị, cột chính là khuyến nghị, cột phải là "Việc cần làm tiếp theo" với nút "Xem việc cần làm"; màn việc cần làm có nút quay lại khuyến nghị. Lưu ý pháp lý luôn có ở cột phải.
- Không hiển thị thuật ngữ nội bộ (`O01–O07`, `E04`, tên model, audit log).
- Chỉ hiển thị `customer_advice`, có khi `state === 'da_gui'` (RM đã duyệt rồi gửi), kèm số phiên bản API trả về.

---

## 6. Chuẩn trực quan hóa dữ liệu (Recharts)

Sử dụng màu từ `CHART_COLORS` trong [tokens.ts](src/tokens.ts):

- **Đường số dư cuối tuần:** `CHART_COLORS.balance` (`#0053b5`, blueberry-700), `strokeWidth={2.25}`, `isAnimationActive={false}` (tránh lag khi chuyển hồ sơ).
- **Nhãn tuần thấp nhất:** trục tung chừa 24px phía dưới để nhãn không đè lên tên tuần.
- **Đường mức 0:** `ReferenceLine y={0}` màu `CHART_COLORS.zero` (`#b21a3f`).
- **Đường mức đệm an toàn:** `ReferenceLine y={cash.buffer}` màu `CHART_COLORS.buffer` (`#9f9b93`), `strokeDasharray="6 4"`.
- **Vùng thâm hụt (< 0):** Tô mờ `CHART_COLORS.deficitFill` (`rgba(178, 26, 63, 0.06)`) để nổi bật độ sâu & thời lượng thiếu vốn.
- **Trục & Tooltip:** Trục Y dùng `shortVnd`, trục X dùng `T1..T26`, Tooltip hiển thị đầy đủ `formatVnd` với `tabular-nums`.

---

## 7. Quy tắc bắt buộc (Do / Don't)

- **DO:** Mọi con số hiển thị phải lấy nguyên từ API (`CaseDetail`) và gắn link tới `evidence_id` tương ứng khi có.
- **DO:** Quyết định hiển thị nút hành động (`record_consent`, `approve`, `return`, `close`) **duy nhất** dựa trên mảng `allowed_events` từ API.
- **DO:** Hiển thị `EvidenceDrawer` dạng key-value dễ đọc + `fix_hint` nổi bật, đặt JSON gốc trong `<details>` thu gọn.
- **DON'T:** Không tự tính toán lại `need`, `deficit`, lãi suất, hay xếp hạng sản phẩm ở client.
- **DON'T:** Không dùng từ ngữ ngụ ý khoản vay đã được phê duyệt hay giải ngân ở bất kỳ nút, badge hay tiêu đề nào.
- **DON'T:** Không hardcode mã màu hex, cỡ chữ hay khoảng cách rải rác trong component; dùng token từ `theme.css` (hoặc `tokens.ts` cho biểu đồ).
- **DON'T:** Không dựng lại nút, input, tile hay chip bằng class rời; dùng primitive trong `src/ui`.
