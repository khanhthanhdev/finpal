# DESIGN.md — Hệ thống Thiết kế UI (Tư vấn Vốn Lưu Động)

Tài liệu này định nghĩa nguyên tắc thẩm mỹ, **design token**, bốn **primitive** React, bố cục và quy tắc cho `apps/web`. Giá trị gốc nằm trong code; tài liệu này nói khi nào dùng cái gì.

---

## 1. Triết lý thiết kế & Sản phẩm tham chiếu

Giao diện mô phỏng design system **Loam của Clay** (clay.com; mã màu đọc từ stylesheet của Clay) và giữ 4 nguyên tắc nghiệp vụ:

| Nguyên tắc                | Học từ          | Áp dụng vào MVP này                                                                                                                                                |
| :------------------------ | :-------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Warm Tiles**            | Clay            | Tile trắng không viền nổi trên nền oat ấm, góc bo mềm, tiêu đề cỡ lớn tracking âm, eyebrow mono in hoa, nút chính màu đen, lime cho lời kêu gọi.                   |
| **Exception-First Queue** | Ramp / Brex     | Ưu tiên thông tin giúp ra quyết định ngay: Verdict Bar trên cùng, thanh hành động RM luôn trong tầm mắt, cảnh báo điều kiện chặn (E-rules) và hồ sơ thiếu nổi bật. |
| **Liquidity Clarity**     | Agicap / Float  | Tách bạch tuyệt đối **Thâm hụt thực tế (< 0)** và **Mức đệm an toàn (buffer)** trên cả KPI card lẫn biểu đồ 26 tuần.                                               |
| **State-Only Color**      | Stripe          | Màu "trái cây" của Clay chỉ dùng cho **trạng thái / ngữ nghĩa**, ở dạng chữ, chấm hoặc chip nhỏ; không tô cả khối.                                                 |
| **Traceable AI**          | Midday / Tremor | Mọi con số trong bản nháp AI là một link màu blueberry (`.ev`) bấm được, mở thẳng **Evidence Inspector Drawer** đối chiếu luật và dữ liệu gốc.                     |

---

## 2. Design token

Mọi token nằm ở **một chỗ**: [theme.css](src/theme.css), khối `@theme` của Tailwind v4. Mỗi token vừa là utility (`bg-paper`, `text-display-lg`, `p-tile`, `rounded-control`, `shadow-tile`) vừa là biến CSS (`var(--color-ink)`). [tokens.ts](src/tokens.ts) chép lại các màu Recharts cần, nên đổi màu thì đổi cả hai.

`theme.css` có hai tầng. **Palette** (`oat-*`, `blueberry-*`, `matcha-*`, `lemon-*`, `pomegranate-*`, `ube-*`, `tangerine-*`, `slushie-*`, `lime-*`) là swatch gốc của Clay. **Vai trò** (`paper`, `ink`, `brand`, `mint`…) trỏ vào palette. Component chỉ dùng vai trò; cần màu mới thì thêm một vai trò trong `theme.css`, không dùng thẳng `bg-oat-300`.

### 2.1. Màu

| Vai trò                                | Giá trị                       | Dùng cho                                            |
| :------------------------------------- | :---------------------------- | :-------------------------------------------------- |
| `paper`, `paper-raised`                | `#ffffff`                     | Tile, panel, drawer                                 |
| `paper-sunken`                         | oat-200 `#f3f2ed`             | Nền trang (canvas), tile oat lồng trong tile trắng  |
| `sand` / `sand-strong`                 | oat-300 / oat-400             | Nút phụ, chip trung tính, tab đang chọn, hover      |
| `line` / `line-strong`                 | `#e8e4dc` / oat-400           | Đường kẻ trong tile                                 |
| `ink`                                  | oat-900 `#1b1a18`             | Chữ chính, nút chính                                |
| `ink-soft` / `ink-muted` / `ink-faint` | oat-800 / `#6e6a63` / oat-600 | Chữ phụ / nhãn, eyebrow (đạt 4,5:1) / placeholder   |
| `brand` (+`-hover`)                    | blueberry-700 `#0053b5`       | Link, viền focus, con số có bằng chứng, đường số dư |
| `accent` (+`-strong`, `-soft`)         | lime `#cbd810`                | Chỉ logo                                            |

Sản phẩm dùng trong ngân hàng nên màu được siết: mỗi màn chỉ một chỗ có màu nhấn, là thứ RM phải nhìn trước. Mọi thứ còn lại là trắng, xám ấm và đen; trạng thái bình thường không có màu. Màu trạng thái là nền nhạt cộng chữ đậm cùng họ, dùng qua `Badge` hoặc `BADGE_TONES` (`tokens.ts`):

| Tone      | Vai trò                | Swatch      | Dùng cho                                                                   |
| :-------- | :--------------------- | :---------- | :------------------------------------------------------------------------- |
| `ok`      | `mint`, `mint-ink`     | matcha      | Hoàn tất: kiểm tra Đạt, giấy tờ đã xác minh, `Đã gửi khách hàng`           |
| `warn`    | `butter`, `butter-ink` | lemon       | Chờ RM xử lý: `Chờ RM duyệt`, giấy tờ còn thiếu, hạn thanh toán có thể trễ |
| `danger`  | `rose`, `rose-ink`     | pomegranate | Rủi ro hoặc chặn: thiếu hụt âm, không kịp hạn, **chưa đề xuất cho vay**    |
| `info`    | `sky`, `sky-ink`       | blueberry   | Chỉ ô **Việc tiếp theo** (hành động)                                       |
| `neutral` | `sand`, `ink-soft`     | oat         | Mọi thứ còn lại, kể cả kết luận nên tài trợ và các bước đã qua             |

Chấm trạng thái workflow chỉ nói có cần chú ý không: hổ phách khi chờ RM (`cho_duyet`, `da_duyet`), xanh lá khi đã gửi, hồng khi khách thu hồi, xám cho mọi trạng thái khác.

Mã luật và mã bằng chứng (H01, DR-10, EV-…) không nằm trên màn làm việc: mỗi thẻ có liên kết "Căn cứ ↗" (mã ở chú thích khi rê chuột) mở Evidence Drawer; mã đầy đủ ở drawer và màn Nhật ký. Câu chữ theo bảng thuật ngữ trong tài liệu rà soát: hạn thanh toán, thiếu hụt vốn, mức dự phòng, hệ thống, trợ lý AI, chuyển thẩm định, bước tiếp nhận.

### 2.2. Chữ

Clay dùng Roobert, font trả phí và không có dấu tiếng Việt; app dùng **Be Vietnam Pro** (400/500/600) và **JetBrains Mono** thay Roobert Mono. Mỗi cỡ chữ mang sẵn line-height, tracking và weight, nên chỉ cần một class:

| Token             | Cỡ / dòng / tracking              | Dùng cho                                  |
| :---------------- | :-------------------------------- | :---------------------------------------- |
| `text-display-xl` | 48px / 1 / −0.045em, 500          | Tiêu đề trang đăng nhập                   |
| `text-display-lg` | 32px / 1.05 / −0.04em, 500        | Tiêu đề trang, kết luận engine            |
| `text-display-md` | 24px / 1.15 / −0.035em, 500       | Con số KPI, tiêu đề phụ lớn               |
| `text-display-sm` | 20px / 1.25 / −0.03em, 500        | Tên hồ sơ trên thanh header, tiêu đề tile |
| `text-title`      | 17px / 1.35 / −0.02em, 500        | Tiêu đề panel                             |
| `text-body`       | 15px / 1.7                        | Bản nháp AI, đoạn văn đọc                 |
| `text-label`      | 14px / 1.4                        | Nút cỡ `md`, input, bảng, điều hướng      |
| `text-caption`    | 13px / 1.45                       | Ghi chú, nút cỡ `sm`, badge               |
| `.eyebrow`        | 11px mono in hoa, tracking 0.06em | Nhãn nhóm, tiêu đề cột, nhãn KPI          |

Mọi con số tiền dùng `formatVnd`/`shortVnd` và `tabular-nums` (hoặc `.amount`); cột số tiền căn phải.

Con số làm hai kiểu nổi bật. Con số có bằng chứng là link .ev màu blueberry, bấm để mở drawer. Con số không có bằng chứng để mở, như khuyến nghị đã duyệt gửi khách hàng, ghi chú thẩm định hay giả định kịch bản, được in đậm bằng .fig; <Figures text> ([Figures.tsx](src/components/Figures.tsx)) tìm số tiền, %, ngày, N ngày/tuần/tháng và uần N có sẵn trong văn bản để tô, không tự tính số nào.

Trong một thẻ, các con số xếp thành hàng chỉ số ngăn bằng đường kẻ mảnh (`Stat` trong [Evaluation.tsx](src/components/Evaluation.tsx)), không đặt từng số vào ô bo tròn riêng lồng trong thẻ. Nhãn viết chữ thường, đơn vị đặt trong nhãn (`Số tiền (đ)`), dòng phụ ngắn ở dưới. Thứ tự theo cách RM đọc: số tiền, chi phí, tiền về, thời gian dùng vốn.

Dữ liệu thô không bao giờ hiện thẳng dạng JSON. [Values.tsx](src/components/Values.tsx) hiển thị bản ghi thành hàng nhãn và giá trị: số được định dạng, ngày ISO thành dd/mm/yyyy, mảng bản ghi thành bảng, khoá EV-….field thành link mở bằng chứng. JSON gốc nằm gập trong Dữ liệu gốc (JSON). Nhật ký kiểm toán ([AuditLog.tsx](src/components/AuditLog.tsx)) là dòng thời gian: tên sự kiện tiếng Việt, người làm và vai trò, trạng thái trước và sau dạng badge, tóm tắt riêng cho từng loại sự kiện, bộ lọc Người dùng / Hệ thống và AI / Bị từ chối.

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

| Token           | Dùng cho                                                              |
| :-------------- | :-------------------------------------------------------------------- |
| `shadow-tile`   | Tile và input: vòng hairline 1px cùng bóng rất nhẹ, thay cho `border` |
| `shadow-raised` | Hover của tile/nút bấm được                                           |
| `shadow-float`  | Khung đăng nhập, drawer, tooltip biểu đồ                              |
| `shadow-focus`  | Vòng focus blueberry của input                                        |

---

## 3. Primitive

Bốn primitive ở [src/ui](src/ui). Mỗi file xuất component và một hàm class cùng kiểu (`buttonClass`, `cardClass`, `badgeClass`), để một `Link` hay một nút đặc biệt mang đúng giao diện mà không bọc thêm. Không truyền `className` ghi đè thuộc tính mà primitive đã đặt (nền, bo góc, cỡ chữ); cần biến thể mới thì thêm vào primitive.

| Primitive           | Prop                                                                                                                           | Ghi chú                                                                                                                                    |
| :------------------ | :----------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------- |
| `Button`            | `variant`: `primary` (đen), `secondary` (oat, mặc định), `accent` (lime), `outline`, `ghost`; `size`: `sm`, `md`, `lg`, `icon` | `type` mặc định `button`. Mỗi vùng hành động có một `primary`.                                                                             |
| `Input`, `Textarea` | `size`: `sm`, `md`; `icon` cho icon bên trái                                                                                   | Giếng trắng `shadow-tile`, focus đổi sang `shadow-focus`. Bọc trong `<label>`.                                                             |
| `Card`              | `tone`: `paper`, `oat`; `padding`: `none`, `sm`, `md`, `lg`; `radius`: `tile`, `panel`; `interactive`; `as`                    | Tile oat dùng để lồng trong tile trắng. Nút có dáng tile dùng `cardClass`.                                                                 |
| `Badge`             | `tone`: `ok`, `warn`, `danger`, `info`, `neutral`; `size`: `sm`, `md`; `mono`; `dot`                                           | `dot` là `true` (chấm theo tone) hoặc class chấm khác, như chấm trạng thái workflow. Badge xuống dòng khi ô hẹp; `mono` (mã) giữ một dòng. |

Các mẫu chữ không phải component (`.eyebrow`, `.section-title`, `.dot`, tab `.tabs-bar`/`.tab-item`, `.segmented`/`.segment`, `.amount`, `.ev`) ở [base.css](src/base.css) và chỉ đọc biến từ `theme.css`.

---

## 4. Bố cục chung

- **Canvas:** cả app nằm trên nền `paper-sunken`. Sidebar không có nền hay viền riêng; mục đang chọn là tile trắng `shadow-tile`, người dùng đăng nhập là tile trắng ở chân sidebar. Dưới `lg`, sidebar thu thành thanh logo kèm nút menu; mở ra thì phủ cả màn hình, đóng bằng Esc, nút menu hoặc khi chọn màn khác.
- **Chữ không tràn hộp:** ở mọi bề rộng từ 360px, chữ xuống dòng trong hộp của nó và trang không cuộn ngang. Bảng rộng hơn màn hình đặt bề rộng tối thiểu và cuộn ngang trong khung của bảng; mã (SME, NCC, EV) không bị ngắt giữa chừng.
- **Hồ sơ cần xử lý (trang chính của RM):** eyebrow, tiêu đề `display-lg`, mô tả `body`, ô tìm kiếm cùng hàng. Hàng đầu: ô đếm việc theo loại cùng ô Chưa đề xuất cho vay (API đếm theo kết luận), cột phải là thẻ mở hồ sơ mới (nhập mã SME, rồi ghi đồng ý ngay trong thẻ). Dưới, rộng hết trang: bảng hồ sơ cần xử lý (một dòng mỗi hồ sơ: kết luận kèm vạch màu bên trái, trạng thái một dòng, việc tiếp theo, hạn xử lý) và bảng mọi hồ sơ lọc theo phạm vi và trạng thái ở API, mỗi bảng trong một `Card padding="none"`.
- **Khoảng cách:** tile cách nhau `gutter`; đệm trong tile `tile`, tile văn bản dùng `padding="lg"`.

---

## 5. Bố cục màn hình chuẩn (Layout Architecture)

### 5.1. RM Advisory Workspace (`/cases/:smeId` — Staff)

Bố cục theo ref giao diện RM: mỗi bước công việc là một màn riêng, gồm cột chính và một cột phải rộng 20rem (từ `xl`; hẹp hơn thì cột phải xuống dưới). Nội dung rộng tối đa `7xl`.

1. **Thanh header nổi:** tile trắng dính ở đầu trang, cách mép trên 12px như thanh điều hướng của Clay. Header chỉ dính từ `lg`. Dòng trên chứa đường dẫn, tên doanh nghiệp (`display-sm`), mã SME, dòng chữ xám (loại hình, ngành, phạm vi tư vấn, bước tiếp nhận, ngày chốt dữ liệu) và hai badge: hạn thanh toán (màu theo cách H01 đọc thời điểm, trung tính khi kịp) và trạng thái; dưới `2xl` các badge xuống dòng dưới tên. Dòng dưới, ngăn bằng viền `line`, là điều hướng của hồ sơ và ô **Việc tiếp theo** (nền `sky`) hiện câu `text` API ghép cho việc đầu tiên trong `tasks` và mở màn của việc đó. Danh sách việc cần làm và bảng hàng đợi dùng cùng câu này.
2. **Điều hướng:** Tổng quan · Phân tích ▾ (Dòng tiền, Phương án vốn) · Bản tư vấn · Tài liệu hồ sơ · Xử lý và chuyển thẩm định ▾ (Hạn thanh toán, Chuyển thẩm định) · Nhật ký. Bản tư vấn là tab riêng vì duyệt nó là việc chính của RM. Mục đang mở dùng `.tab-item[aria-current="page"]`; nhóm có menu ghi kèm tên màn đang mở. Mỗi màn có nút ở cột phải dẫn sang bước kế tiếp.
3. **Consent Gate (chỉ khi `moi_tao`):** tile `padding="lg"`; hai lựa chọn đồng ý là tile oat, chuyển trắng khi được tick; nút `primary` cỡ `lg`. Chưa tính xong thì chưa có điều hướng, chỉ có Consent Gate và nhật ký.
4. **Tổng quan:** cột chính gồm Verdict Bar, việc cần làm (mỗi việc một nút mở màn của nó), lưới 4 KPI tile (2 cột, 4 cột khi cột chính rộng từ 60rem; icon xám, chỉ con số xấu có màu), thanh vòng đời (các trạng thái đã qua nền `sand`, trạng thái hiện tại nền ink) và các lần tính lại. Cột phải: tình trạng hồ sơ (kết luận, bước tiếp nhận, hạn xử lý, mỗi mục kèm "Căn cứ"), tiến độ và diễn biến hồ sơ. Chỉ Tổng quan có thẻ tình trạng; các màn phân tích mở đầu cột phải bằng nút sang bước kế tiếp.
5. **Verdict Bar:** thẻ trắng có vạch 4px bên trái theo màu của kết luận (`OUTCOME_TONES`: đen khi nên tài trợ hoặc chưa cần vốn, hổ phách khi có điều kiện hoặc chỉ tài trợ một phần, hồng khi chưa đề xuất cho vay). Dòng đầu gồm kết luận của D-rules ở `display-sm`, phương án đề xuất (tên và mã) và liên kết "Căn cứ" ở mép phải. Dòng sau, trên nền trắng: dải số liệu "nhãn · số · ghi chú" (số tiền, chi phí ước tính, trả nợ dự kiến), mỗi số mở Evidence Drawer.
6. **Bản tư vấn:** tile "Bản nháp gửi khách hàng" ở cột chính chứa ý kiến thẩm định và văn bản nháp đầy đủ, không cắt bớt. Khi RM hoặc thẩm định phải xử lý, tile có viền `butter-ink`; khi đã gửi, tile thu gọn còn một dòng. Cột phải mở đầu bằng thẻ "Duyệt và gửi": 3 bước Nháp, Duyệt, Gửi, người nhận và phiên bản, hành động chính full width rồi hành động phụ dạng outline; "Đóng hồ sơ" là liên kết chữ nhỏ tách riêng bên dưới, vì khó quay lại. Tất cả render **chỉ từ `allowed_events`**. Sau đó là từng kiểm tra O kèm badge Đạt hoặc Không đạt, rồi nhật ký.
7. **Dòng tiền, Phương án vốn, Tài liệu, ETA, Bàn giao:** biểu đồ đánh dấu tuần thấp nhất, có đường nét đứt màu matcha cho số dư nếu nhà cung cấp gia hạn (N01), kèm thẻ kết quả tại hạn thanh toán có dòng khoản phải trả lớn nhất (H01); badge Hạn thanh toán trên header ghi số ngày còn lại; cột phải màn Phương án vốn có thẻ Phương án đang đề xuất (H03), thẻ Hạn mức hiện hữu kèm nút ghi xác minh khi phương án rút hạn mức đó, và thẻ Mục đích sử dụng vốn vay (DR-14); mỗi biện pháp không cần vay có badge câu trả lời của đối tác và nút ghi đồng ý hay từ chối, dưới danh sách là các luật N không áp dụng kèm lý do; cột phải có thẻ Dòng tiền theo giai đoạn 4 tuần (DR-10): net từng giai đoạn, cặp giai đoạn thiếu tiền liền nhau nền hồng, tuần chi đột biến và một câu nói cặp đó có dẫn tới D02 hay không, rồi thẻ Điểm cần xác minh. Tài liệu ghi nhóm của từng giấy tờ; cột phải có quan hệ ngân hàng và ngày chốt dữ liệu. Phương án vốn so hai phương án đầu theo từng dòng (phương án đề xuất với phương án VPBank gần nhất, hoặc phương án xếp thứ hai), bảng đủ mọi phương án nằm trong khối mở rộng. Mỗi giấy tờ còn thiếu hoặc chưa xác minh có nút "Yêu cầu" riêng; ô lý do chỉ hiện khi RM bấm "Không đạt…". Hạn thanh toán có 4 mốc (hôm nay, ngày phản hồi dự kiến, phản hồi muộn nhất, hạn thanh toán) và 3 cách đọc thời điểm, cách engine chọn được tô màu; ô nhập ngày nhận dd/mm/yyyy bất kể ngôn ngữ trình duyệt; cột phải liệt kê mọi giấy tờ chưa xác minh, khớp màn Tài liệu. Chuyển thẩm định ghi badge cho từng điều kiện, link sang màn sửa được, một dòng lý do khi nút bị khóa; cột phải là hồ sơ chuyển thẩm định gồm gì và khách đã nhận gì.
8. **Trợ lý AI nổi:** nút tròn ở góc dưới bên phải, chỉ mở hỏi đáp. Bấm vào mở một cửa sổ nổi trên trang (mặc định 352×560px ở góc dưới bên phải): kéo thanh tiêu đề để di chuyển, kéo cạnh hoặc góc để đổi kích thước (tối thiểu 300×320px), bấm đúp thanh tiêu đề để về chỗ cũ. Cửa sổ luôn nằm trong màn hình, giữ vị trí và kích thước khi chuyển hồ sơ, và nằm dưới drawer bằng chứng. Nội dung trang chừa một cột 96px bên phải cho nút tròn, nên nút không bao giờ che chữ hay nút bấm.

### 5.2. Customer Advisory View (`/cases/:smeId` — Role `khach_hang`)

- Khách chưa đăng nhập vào `/welcome`: giới thiệu hành trình 5 bước, nút tạo tài khoản dẫn sang `/signup` (bước 1, mã số thuế và mã xác minh). Từ `lg`, góc phải header có hai nút ghost "Tôi là RM", "Tôi là chuyên viên thẩm định" cạnh "Đã có tài khoản?"; dưới `lg`, logo và "Đăng nhập" ở dòng đầu, hai nút nền sand chia đôi dòng dưới (trên điện thoại ghi "Tôi là thẩm định"); nút đăng nhập bằng người dùng demo của vai đó, hoặc mở `/login?as=<id>` khi bản demo cần mã truy cập.
- Thanh 5 bước ở đầu trang (Tạo tài khoản, Đồng ý dữ liệu, Nộp hồ sơ, RM xem và duyệt, Nhận khuyến nghị): bước đã qua nền mint có dấu ✓, bước hiện tại nền ink. Bước đọc từ dữ liệu API: còn quyền `give_consent` là bước 2, đã có `customer_advice` là bước 5, còn giấy tờ "Cần làm" là bước 3, còn lại là bước 4.
- Cột chính và cột phải 20rem, nội dung rộng tối đa `6xl`. Bước 2 liệt kê từng loại dữ liệu kèm mô tả; cột phải bước 2 và 3 có thẻ tự ước tính nhu cầu vốn (số tiền, mục đích, ngày cần), ghi rõ chỉ để RM tham khảo. Bước 3 có một thẻ cho mỗi giấy tờ, cột phải có số giấy tờ theo trạng thái; cột phải các màn việc cần làm có thẻ Tiến độ (mốc và thời điểm, không có người làm). Phần diễn giải của khuyến nghị, và bản nháp RM đọc, chia theo các tiêu đề mục của O10, mỗi tiêu đề `text-title`. Khuyến nghị ghi RM duyệt lúc nào và ba ô sản phẩm, số tiền gợi ý, ngày tiền dùng được; giấy tờ RM yêu cầu bổ sung có badge "RM yêu cầu" và băng thông báo ở đầu, lịch sử gửi gộp ở cột phải. Khi đã có khuyến nghị, cột chính là khuyến nghị, cột phải là "Bước tiếp theo" với nút "Xem việc cần làm"; màn việc cần làm có nút quay lại khuyến nghị. Lưu ý pháp lý luôn có ở cột phải.
- Không hiển thị thuật ngữ nội bộ (`O01–O07`, `E04`, tên model, audit log).
- Chỉ hiển thị `customer_advice`, có khi `state === 'da_gui'` (RM đã duyệt rồi gửi), kèm số phiên bản API trả về.

---

## 6. Chuẩn trực quan hóa dữ liệu (Recharts)

Sử dụng màu từ `CHART_COLORS` trong [tokens.ts](file:///C:/Users/Administrator/code/h4b/apps/web/src/tokens.ts):

- **Đường số dư cuối tuần:** `CHART_COLORS.balance` (`#0053b5`, blueberry-700), `strokeWidth={2.25}`, `isAnimationActive={false}` (tránh lag khi chuyển hồ sơ).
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
