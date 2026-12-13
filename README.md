# Dữ liệu hackathon — AI Working Capital Financing Agent

## Chạy MVP

Cần [Bun](https://bun.sh) ≥ 1.4 và [uv](https://docs.astral.sh/uv/) ≥ 0.8. uv tự cài Python 3.11+ nếu máy chưa có.

```bash
bun install          # package JS cho mọi workspace
uv sync --all-packages   # môi trường Python chung tại .venv
bun run dev          # API tại :8000, web tại http://localhost:5173 (Vite chuyển /api sang API)
```

| Lệnh | Việc |
|-|-|
| `bun run gen` | Xuất OpenAPI từ FastAPI rồi sinh client TypeScript, schema valibot và hook TanStack Query |
| `bun run typecheck` | Kiểm tra kiểu toàn bộ TypeScript, sau khi sinh lại client |
| `bun run test` | Test engine rồi test API (pytest) |
| `bun run build` | Build web vào `apps/web/dist` |

Turborepo chạy các lệnh trên theo đúng thứ tự phụ thuộc và bỏ qua phần không đổi.

| Thư mục | Nội dung |
|-|-|
| `packages/engine` | Rule engine: dòng tiền, điều kiện sản phẩm, chi phí, quyết định, sổ bằng chứng, state machine hồ sơ |
| `apps/api` | FastAPI bọc engine; đăng nhập giả lập bằng session cookie có ký |
| `packages/api-client` | Code sinh từ `apps/api/openapi.json`, không sửa tay |
| `apps/web` | React + Vite + TanStack Router/Query, Zustand cho trạng thái giao diện, Tailwind, Recharts |

Đăng nhập là giả lập: chọn một người dùng demo, server ghi vai vào session và mọi route đọc vai từ đó.

Cấu hình nằm trong biến môi trường hoặc file `.env` ở gốc repo; `.env.example` liệt kê mọi biến, và `apps/api/api/settings.py` kiểm tra kiểu của chúng khi khởi động. Với `H4B_ENV=prod`, API từ chối chạy nếu chưa đặt `H4B_SESSION_SECRET`, và chỉ gửi cookie qua HTTPS.

Nhật ký kiểm toán là trạng thái duy nhất được lưu, trong SQLite tại `H4B_APP_DB` (mặc định `var/app.sqlite`). Trigger chặn mọi lệnh UPDATE và DELETE. Khi API khởi động lại, mỗi hồ sơ được dựng lại bằng cách chạy lại các sự kiện trong nhật ký. Nếu nhật ký được ghi với một `RULE_SET_VERSION` khác phiên bản hiện tại, API từ chối mở hồ sơ thay vì âm thầm tính lại bằng luật mới.

### Chạy như production

```bash
bun run build
H4B_ENV=prod H4B_SESSION_SECRET=... uv run --package h4b-api uvicorn api.main:app --port 8000
```

API phục vụ luôn bản build của web tại cùng cổng, kèm `/api/health`.

### Truy vết agent bằng Phoenix

```bash
uvx --from arize-phoenix phoenix serve     # giao diện tại http://localhost:6006
H4B_OTLP_ENDPOINT=http://localhost:6006/v1/traces bun run dev
```

Mỗi lần soạn nháp tạo một trace `write_draft` gồm lượt chạy agent, lời gọi model và lời gọi tool. `trace_id` được ghi vào bản ghi `submit_draft` trong nhật ký kiểm toán. Nội dung trong span chỉ là những gì model thấy: bản tóm tắt đã che dữ liệu cá nhân và văn bản dạng placeholder.

### Deploy lên Amp Box

`.amp/box.yaml` mô tả bản deploy: `scripts/box-build.sh` build web, gom API, engine, dữ liệu và một bản uv cố định vào `release/`; `scripts/box-start.sh` cài Python cùng các package đã khoá vào `HOME` của deployment ở lần chạy đầu, rồi khởi động API trên `$PORT`. CSDL hồ sơ nằm dưới `AMP_DEPLOYMENT_DATA_DIRECTORY`, nên dữ liệu không mất khi deploy lại. `amp boxes deploy` chỉ chạy được trên Linux x64, tức là phải chạy từ một Amp orb, trên code đã push. Đặt `H4B_SESSION_SECRET` (và `LLM_API_KEY` nếu dùng model thật) làm secret của deployment.

### Agent soạn nháp

Khi RM ghi nhận đồng ý, engine tính hồ sơ rồi agent (PydanticAI) soạn bản nháp từ kết quả đó. Agent chỉ viết lời: kết luận và sản phẩm do engine quyết định, mọi con số là placeholder trỏ vào sổ bằng chứng, và bảy luật O chặn bản nháp trước khi RM thấy. Agent được tự sửa một lần trong mỗi lượt chạy; hai lượt vẫn không qua thì RM nhận bảng số liệu của engine, không kèm lời của model. System prompt nằm ở `apps/api/prompts/system.md`, và mã hash của nó được ghi vào audit log ở mỗi bản nháp.

| Biến môi trường | Mặc định | Ý nghĩa |
|-|-|-|
| `H4B_LLM` | `mock` | `mock`: model giả lập tất định, không cần key; `openai`: mọi endpoint tương thích OpenAI |
| `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL` | | Endpoint, key và tên model khi `H4B_LLM=openai` |
| `LLM_OUTPUT_MODE` | `tool` | `tool`, `native` (JSON schema) hoặc `prompted` cho endpoint không hỗ trợ tool calling |
| `LLM_TEMPERATURE` | `0.2` | |

Bộ dữ liệu giả lập cho bài toán vốn lưu động của doanh nghiệp vừa và nhỏ tại Việt Nam. Ngày chốt số liệu là **03/12/2026**. Đơn vị tiền là **VND**, trừ một số tài khoản và hóa đơn xuất khẩu ghi bằng USD rồi quy đổi theo tỷ giá cố định của bộ dữ liệu.

Đây không phải dữ liệu khách hàng và không phải sao kê thật. Lãi suất chỉ là số công khai khi `financing_products.co_so_lai_suat` ghi `cong_khai`. Các mức còn lại là minh họa, không phải biểu phí.

## Vì sao bài toán được thu hẹp

Đề bài ban đầu gộp nhiều nghiệp vụ dòng tiền: chi tiêu và ngân sách, công nợ phải thu/phải trả, và thanh khoản. Góp ý chuyên gia là SME không nên ôm cả cụm nghiệp vụ đó. Việc hữu ích hơn là đi trọn một quyết định.

Bộ dữ liệu đi theo đề xuất đó: **AI Working Capital Financing Agent**.

Một SME có hợp đồng hoặc kỳ thanh toán sắp tới. Agent phải làm bốn việc, trên cùng một hồ sơ:

1. Xác định có thiếu vốn lưu động trong kỳ dự báo hay không, và thiếu bao nhiêu.
2. So sánh các kênh tài trợ mà doanh nghiệp thực sự đủ điều kiện.
3. Đề xuất phương án rẻ, kịp ngày chi, và phủ được lỗ hổng. Đôi khi phương án đúng là không vay.
4. Chỉ ra hồ sơ còn thiếu nếu muốn trình khoản tài trợ, rồi nêu lợi ích ròng bằng tiền.

Chi tiêu định kỳ, hóa đơn và công nợ vẫn có trong dữ liệu vì chúng là đầu vào của dự báo tiền. Chúng không phải sản phẩm riêng để thi.

## Quy mô

1.350 hồ sơ. 1.000 hồ sơ đầu là SME đa ngân hàng. 300 hồ sơ tiếp theo là doanh nghiệp chỉ được đối chiếu sản phẩm VPBank. 50 hồ sơ cuối là hộ kinh doanh, cũng nằm trong tập VPBank.

Mỗi hồ sơ có khách hàng, nhà cung cấp, tài khoản, sao kê 12 tháng, công nợ, chi phí định kỳ và dự báo 26 tuần. Số dòng từng file nằm trong `data/manifest.json`.

Đội thi nhận `data/`, `docs/`, `samples/` và `practice_set/`. Đáp án và tình huống thiết kế do ban tổ chức giữ, không phát cho đội.

|File đội thi|Vai trò|
|-|-|
|`data/working_capital_cases.csv`|Một dòng một hồ sơ. Không có tình huống thiết kế, nhu cầu vốn đã tính, nhãn hay đoạn giải thích.|
|`data/weekly_cashflow_forecast.csv`|26 tuần số dư, thu và chi. Không có cột mức thiếu.|
|`data/financing_products.csv`|Điều kiện sản phẩm. Cột `co_so_lai_suat` nói số nào lấy từ website, số nào là minh họa.|
|`data/bank_transactions.csv`|Sao kê từ 01/12/2025 đến trước 03/12/2026.|
|`data/working_capital.sqlite`|Các bảng đội thi được phép đọc.|

Các bảng còn lại trong `data/`: hồ sơ rút gọn, khách hàng, nhà cung cấp, tài khoản, phải thu, phải trả, chi phí định kỳ, đơn hàng, lãi lỗ 12 tháng, checklist hồ sơ và khó khăn vận hành. Checklist phát cho đội không có cột nhóm sản phẩm mà ban tổ chức đã chọn.

Đề bài, điều kiện sản phẩm bắt buộc và tiêu chí chấm nằm trong **đề bài Vòng 2, Chủ đề 1 (bản Light)**. Khi tài liệu trong gói này khác đề bài, đề bài được ưu tiên. Tập luyện tập 50 hồ sơ (`practice_set/`) cho số dư tham chiếu và kết quả đủ điều kiện để đội tự kiểm tra.

## Cách mở

SQLite phù hợp hơn Excel với file sao kê (khoảng 208.000 dòng).

```bash
sqlite3 data/working_capital.sqlite
```

```sql
SELECT case_id, ten_doanh_nghiep, loai_hinh, nganh, pham_vi_tu_van, tien_kha_dung_vnd
FROM working_capital_cases
WHERE sme_id = 'SME0001';
```

Một số truy vấn mẫu nằm trong `docs/queries.sql`. Đáp án không nằm trong SQLite phát cho đội.

CSV dùng UTF-8 có BOM để Excel hiển thị tiếng Việt. Khóa nối là `sme_id`. Hóa đơn và giao dịch có khóa riêng.

## Luồng nghiệp vụ

```text
Hồ sơ SME
  → dự báo tuần (tiền đầu kỳ, thu, chi, mức an toàn)
  → nhu cầu vốn = số tiền cần bơm để số dư không xuống dưới mức an toàn
  → với mỗi sản phẩm: đủ điều kiện không, vay được bao nhiêu, hết bao nhiêu tiền, có kịp ngày chi không
  → chọn phương án tham chiếu hoặc từ chối
  → checklist giấy tờ còn thiếu
  → lợi nhuận gộp giữ được trừ chi phí vốn
```

`docs/recommendation-logic.md` mô tả một luật tham chiếu minh bạch. Đội thi được phép ra phương án khác nếu giải thích được bằng chi phí, thời gian và rủi ro.

1.000 hồ sơ thị trường được phân tầng theo nhiều tình huống kinh doanh, không theo tần suất thị trường. 350 hồ sơ `pham_vi_tu_van = chi_vpbank` chỉ được tư vấn trên sản phẩm VPBank. Agent đạt yêu cầu khi đi từ số dư, công nợ, ngày chi và chính sách sản phẩm ra kết luận.

Nhu cầu vốn không được ghi sẵn. Đội tự tính từ số dư cuối tuần và quy tắc mức an toàn trong `docs/recommendation-logic.md`.

## Những gì cố ý không mô phỏng

* Thuế GTGT, thuế thu nhập doanh nghiệp, thưởng Tết.
* Thị phần ngân hàng thật. Tên ngân hàng trong 1.000 hồ sơ thị trường chỉ để sản phẩm có chủ thể quen thuộc.
* Lãi suất tuyệt đối cho những nhóm VPBank mà website chỉ nêu mức giảm so với lãi suất cơ sở. Xem `docs/vpbank-public-snapshot.md`.
* `NhanhVon` và `VonLinhHoat` là tổ chức cho vay giả lập.
* Tỷ giá USD/VND cố định **25.400**, chỉ để quy đổi trong bộ dữ liệu.
* Số dư USD không được tự động cộng vào dự báo VND.
* Dự báo tuần là mô hình doanh thu chạy đều cộng khoản đột biến. Không cộng thêm một lần nữa các hóa đơn mở, vì phần thu của vòng vốn đã nằm trong dự báo.
* Sao kê quá khứ khớp số dư đầu kỳ và số dư ngày 03/12/2026. Sao kê không phải là dự báo.

## Gợi ý đầu bài cho đội thi

* Với một hồ sơ trong `data/`, chỉ ra tuần tiền xuống dưới mức an toàn và số tiền thiếu. Mức an toàn không nằm sẵn trong file.
* Loại các sản phẩm không đủ CIC, năm hoạt động, doanh thu, tài sản hoặc ngành.
* Chọn kênh phủ ít nhất 70% lỗ hổng, chi phí tiền thấp và kịp ngày `ngay_chi_trong_yeu`.
* Viết một đoạn giải thích cho chủ doanh nghiệp, không chỉ in mã sản phẩm.
* Liệt kê giấy tờ `thieu` trong `credit_file_items`.
* Tính lợi ích ròng từ biên gộp của doanh thu sẽ mất nếu thiếu tiền, trừ chi phí vốn của phương án được chọn. Cột lợi ích không có trong file đội thi.
* Chỉ ra các hồ sơ không nên vay dù ngân hàng có thể duyệt, và các hồ sơ không đủ điều kiện tín dụng.

