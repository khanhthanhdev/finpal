# DESIGN.md — Hệ thống Thiết kế UI (Tư vấn Vốn Lưu Động)

Tài liệu này định nghĩa nguyên tắc thẩm mỹ, **Design Tokens**, bố cục và chuẩn component cho `apps/web`, giúp toàn bộ MVP đạt độ rõ ràng, tin cậy và nhất quán cao.

---

## 1. Triết lý thiết kế & Sản phẩm tham chiếu

Giao diện được xây dựng theo 5 nguyên tắc rút ra từ các sản phẩm fintech/treasury hàng đầu:

| Nguyên tắc                | Học từ          | Áp dụng vào MVP này                                                                                                                                                |
| :------------------------ | :-------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Editorial Calm**        | Mercury         | Nền trung tính sáng (`slate-50` / `white`), đường viền `1px` sắc nét thay cho bóng đổ nặng, khoảng trắng thoáng, typography rõ phân cấp.                           |
| **Exception-First Queue** | Ramp / Brex     | Ưu tiên thông tin giúp ra quyết định ngay: Verdict Bar trên cùng, thanh hành động RM luôn trong tầm mắt, cảnh báo điều kiện chặn (E-rules) và hồ sơ thiếu nổi bật. |
| **Liquidity Clarity**     | Agicap / Float  | Tách bạch tuyệt đối **Thâm hụt thực tế (< 0)** và **Mức đệm an toàn (buffer)** trên cả KPI card lẫn biểu đồ 26 tuần.                                               |
| **State-Only Color**      | Stripe          | Màu sắc bão hòa chỉ dùng để biểu đạt **trạng thái tài chính / ngữ nghĩa**, không dùng để trang trí.                                                                |
| **Traceable AI**          | Midday / Tremor | Mọi con số trong bản nháp AI là một **citation chip** bấm được (`↗`), mở thẳng **Evidence Inspector Drawer** đối chiếu luật và dữ liệu gốc.                        |

---

## 2. Hệ thống màu sắc (Color Tokens)

Tất cả token được định nghĩa tập trung tại [tokens.css](file:///C:/Users/Administrator/code/h4b/apps/web/src/tokens.css) (Tailwind v4 `@theme`) và [tokens.ts](file:///C:/Users/Administrator/code/h4b/apps/web/src/tokens.ts) (cho Recharts).

### 2.1. Bề mặt & Chữ (Neutral Surfaces & Ink)

- **Canvas nền trang:** `--color-surface-canvas` (`#f8fafc` / `slate-50`)
- **Bề mặt thẻ (Card / Drawer):** `--color-surface-card` (`#ffffff`)
- **Bề mặt phụ (Table header / Sub-panel):** `--color-surface-subtle` (`#f1f5f9` / `slate-100`)
- **Viền mặc định:** `--color-border-subtle` (`#e2e8f0` / `slate-200`)
- **Viền tương tác / Focus:** `--color-border-strong` (`#cbd5e1` / `slate-300`) & `--color-brand-primary`
- **Chữ chính:** `--color-ink-primary` (`#0f172a` / `slate-900`)
- **Chữ phụ / Mô tả:** `--color-ink-secondary` (`#475569` / `slate-600`)
- **Chữ mờ / Nhãn KPI:** `--color-ink-muted` (`#64748b` / `slate-500`)

### 2.2. Thương hiệu (Brand — VPBank Emerald)

- **Primary:** `--color-brand-primary` (`#047857` / `emerald-700`) — nút hành động chính (`Duyệt gửi khách hàng`, `Ghi nhận đồng ý`), logo, link mã SME.
- **Primary Hover:** `--color-brand-primary-hover` (`#065f46` / `emerald-800`).
- **Soft Tint:** `--color-brand-soft` (`#ecfdf5` / `emerald-50`) — nền citation chip, hàng Top 1 sản phẩm, thẻ VPBank Alternative.

### 2.3. Màu ngữ nghĩa (State-Only Semantic Colors)

- **Positive / Eligible / Approved (`emerald`):** `#047857` trên nền `#ecfdf5`, viền `#a7f3d0`.
  - Dùng cho: Đủ điều kiện (`E-pass`), O-rules đạt, trạng thái `RM đã duyệt`, tác động dòng tiền dương (`+320 tr ₫`).
- **Warning / Buffer / Pending / Legal Notice (`amber`):** `#b45309` trên nền `#fffbeb`, viền `#fde68a`.
  - Dùng cho: Đường mức đệm an toàn, trạng thái `Chờ RM duyệt`, chứng từ còn thiếu, **Banner miễn trừ trách nhiệm pháp lý**.
- **Danger / Deficit / Blocked (`red`):** `#b91c1c` trên nền `#fef2f2`, viền `#fecaca`.
  - Dùng cho: Thâm hụt âm (`< 0`), sản phẩm bị chặn (`E-fail`), `O-fail`, khuyến nghị **Không nên vay**.
- **Neutral / Info (`slate`):** `#334155` trên nền `#f1f5f9`.
  - Dùng cho: Phạm vi `Thị trường`, trạng thái `Mới tạo` / `Đã đóng`.

---

## 3. Typography & Số liệu tài chính

- **Font chính (`--font-sans`):** `Inter`, `-apple-system`, `BlinkMacSystemFont`, `Segoe UI`, `sans-serif`.
- **Font kỹ thuật (`--font-mono`):** `JetBrains Mono`, `ui-monospace`, `SFMono-Regular`, `monospace` — dùng cho mã hồ sơ (`SME0009`), mã bằng chứng (`C02`, `E04`, `V01`), và nhật ký kiểm toán.
- **Quy tắc bắt buộc cho mọi con số tài chính:**
  - Luôn gắn class `.num` hoặc `tabular-nums` (`font-variant-numeric: tabular-nums`) cho mọi giá trị VND, tỷ lệ %, số tuần và cột số trong bảng.
  - Căn phải (`text-right`) mọi cột số tiền trong bảng so sánh.
  - Đơn vị tiền tệ: dùng `formatVnd` (`1.250.000.000 ₫`) trong KPI/bảng chi tiết và `shortVnd` (`1,3 tỷ`, `950 tr`) trên trục biểu đồ.

| Cấp độ                     | Class chuẩn                                                         | Dùng cho                                       |
| :------------------------- | :------------------------------------------------------------------ | :--------------------------------------------- |
| Page Title                 | `text-xl font-semibold tracking-tight text-ink-primary`             | Tên doanh nghiệp, tiêu đề trang                |
| Section / Verdict Headline | `text-base font-semibold text-ink-primary`                          | Kết luận chính của Engine, tiêu đề panel       |
| KPI Figure                 | `text-lg font-bold tabular-nums`                                    | 4 chỉ số dòng tiền cốt lõi                     |
| Body / AI Draft            | `text-sm leading-7 text-ink-secondary`                              | Nội dung bản nháp tư vấn (dễ đọc, thoáng dòng) |
| Table / UI Control         | `text-xs` hoặc `text-sm`                                            | Bảng so sánh, tabs, nút hành động              |
| Eyebrow / Label            | `text-[11px] font-semibold uppercase tracking-wider text-ink-muted` | Nhãn nhóm, tiêu đề cột                         |

---

## 4. Không gian, Bo góc & Độ sâu (Spacing, Radius, Elevation)

- **Lưới căn chỉnh:** Bội số `4px` (`gap-3` = 12px cho KPI grid, `gap-5` = 20px giữa các section/cột, `p-5` = 20px cho card chính).
- **Container:** `max-w-7xl mx-auto px-4 sm:px-6` cho Staff Workspace; `max-w-3xl mx-auto` cho Customer Advisory View.
- **Bo góc (Radius):**
  - Card / Panel lớn: `rounded-xl` (`12px`)
  - Button / Input / Sub-card: `rounded-lg` (`8px`)
  - Citation chip / Tag nhỏ: `rounded` (`4px`) hoặc `rounded-md` (`6px`)
  - Status badge / Pill: `rounded-full`
- **Độ sâu (Elevation):**
  - Card mặc định: `border border-slate-200 bg-white` (**không** dùng `shadow-md/lg`).
  - Sticky RM Review Panel: `shadow-sm` nhẹ để tách khỏi cột phân tích.
  - Evidence Inspector Drawer: `shadow-2xl` + backdrop `bg-slate-900/25 backdrop-blur-[1px]`.

---

## 5. Bố cục màn hình chuẩn (Layout Architecture)

### 5.1. RM Advisory Workspace (`/cases/:smeId` — Staff)

1. **Header + Workflow Stepper:** Mã SME, tên doanh nghiệp, badge phạm vi (`Thị trường` / `Chỉ VPBank`), badge trạng thái, và thanh tiến trình 5 bước.
2. **Consent Gate (chỉ khi `moi_tao`):** Card màu `amber-50` yêu cầu tick đồng ý CIC & dữ liệu khách hàng.
3. **Tầng 1 — Verdict Bar:** Kết luận từ D-rules (màu theo outcome), nguồn trả nợ định danh, và lưới 4 KPI cards (mỗi card bấm được để mở Evidence Drawer).
4. **Tầng 2 & 3 — 2 cột 65/35 (`lg:grid-cols-12`):**
   - **Cột trái (`lg:col-span-8`):** Card chứa 5 tabs (`Dòng tiền 26 tuần`, `So sánh phương án`, `Phi tín dụng`, `Hồ sơ`, `Nhật ký`).
   - **Cột phải (`lg:col-span-4 lg:sticky lg:top-20`):** RM Review Panel gồm Bản nháp AI (với inline citation chips), danh sách O01–O07, thanh hành động render **chỉ từ `allowed_events`**, và lưu ý miễn trừ trách nhiệm.

### 5.2. Customer Advisory View (`/cases/:smeId` — Role `khach_hang`)

- Bố cục 1 cột tối giản (`max-w-3xl`), **luôn đặt Banner lưu ý pháp lý ở trên cùng**.
- Không hiển thị thuật ngữ nội bộ (`O01–O07`, `E04`, tên model, audit log).
- Chỉ hiển thị nội dung `approved_draft` khi `state === 'da_duyet'`.

---

## 6. Chuẩn trực quan hóa dữ liệu (Recharts)

Sử dụng màu từ `CHART_COLORS` trong [tokens.ts](file:///C:/Users/Administrator/code/h4b/apps/web/src/tokens.ts):

- **Đường số dư cuối tuần:** `CHART_COLORS.balance` (`#059669`), `strokeWidth={2.25}`, `isAnimationActive={false}` (tránh lag khi chuyển hồ sơ).
- **Đường mức 0:** `ReferenceLine y={0}` màu `CHART_COLORS.zero` (`#dc2626`).
- **Đường mức đệm an toàn:** `ReferenceLine y={cash.buffer}` màu `CHART_COLORS.buffer` (`#d97706`), `strokeDasharray="6 4"`.
- **Vùng thâm hụt (< 0):** Tô mờ `CHART_COLORS.deficitFill` (`rgba(254, 202, 202, 0.45)`) để nổi bật độ sâu & thời lượng thiếu vốn.
- **Trục & Tooltip:** Trục Y dùng `shortVnd`, trục X dùng `T1..T26`, Tooltip hiển thị đầy đủ `formatVnd` với `tabular-nums`.

---

## 7. Quy tắc bắt buộc (Do / Don't)

- **DO:** Mọi con số hiển thị phải lấy nguyên từ API (`CaseDetail`) và gắn link tới `evidence_id` tương ứng khi có.
- **DO:** Quyết định hiển thị nút hành động (`record_consent`, `approve`, `return`, `close`) **duy nhất** dựa trên mảng `allowed_events` từ API.
- **DO:** Hiển thị `EvidenceDrawer` dạng key-value dễ đọc + `fix_hint` nổi bật, đặt JSON gốc trong `<details>` thu gọn.
- **DON'T:** Không tự tính toán lại `need`, `deficit`, lãi suất, hay xếp hạng sản phẩm ở client.
- **DON'T:** Không dùng từ ngữ ngụ ý khoản vay đã được phê duyệt hay giải ngân ở bất kỳ nút, badge hay tiêu đề nào.
- **DON'T:** Không hardcode mã màu hex rải rác trong component; luôn dùng token từ `tokens.css` hoặc `tokens.ts`.
