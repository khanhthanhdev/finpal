# Tài liệu yêu cầu nghiệp vụ (BRD) — H4B, trợ lý tư vấn vốn lưu động cho RM

| Mục | Nội dung |
|---|---|
| Dự án | H4B — AI Working Capital Financing Agent (Vòng 2, Chủ đề 1) |
| Phiên bản tài liệu | 1.0, ngày 15/12/2026 |
| Bộ luật engine | `RULE_SET_VERSION = 0.4.1` (`packages/engine/engine/params.py`) |
| Tài liệu đi kèm | `market-sources.md` (nguồn thị trường), `financial-model.xlsx` và `financial-model.md` (mô hình tài chính), `business-flow.md` (sơ đồ As-Is, To-Be) |
| Quy ước số liệu | **[TT]** bằng chứng thị trường có nguồn và ngày (mã M1–M15 trong `market-sources.md`); **[DL]** quan sát trên bộ dữ liệu giả lập, không phải bằng chứng thị trường; **[GĐ]** giả định của đội |
| Dữ liệu cá nhân | Tài liệu chỉ gọi hồ sơ theo `sme_id`. Không có tên doanh nghiệp, mã số thuế hay số tài khoản |

## 1. Bối cảnh thị trường, phân khúc mục tiêu và vấn đề

### 1.1 Bối cảnh thị trường

- SME chiếm phần lớn doanh nghiệp Việt Nam: 940.078 doanh nghiệp đang hoạt động tại 31/12/2024, gần 98% là SME **[TT M2]**; FiinGroup đếm 914.000 SME, khoảng 94% số doanh nghiệp theo phân loại riêng **[TT M1]**.
- SME đóng góp việc làm lớn nhưng doanh thu nhỏ: 6,6 triệu lao động, 38,6% lực lượng lao động, dưới 20% tổng doanh thu doanh nghiệp **[TT M1]**. Đội không tìm được số chính thức gần đây về tỷ trọng GDP của riêng SME; khu vực kinh tế tư nhân chiếm khoảng 42% GDP **[TT M4]**.
- SME khó tiếp cận tín dụng: chỉ 20,5% SME có khoản vay, so với 61,4% doanh nghiệp lớn **[TT M1]**. IFC ước chỉ 32,18% nhu cầu tín dụng của MSME được đáp ứng, khoảng trống gần 24 tỷ USD **[TT M5]**. Dư nợ SME cuối 8/2026 trên 4,1 triệu tỷ đồng, chỉ khoảng 20% tổng dư nợ nền kinh tế **[TT M6]**.
- Tiếp cận tài chính là trở ngại lớn thứ hai của doanh nghiệp Việt Nam (21%) và lớn nhất của doanh nghiệp vừa (31%) **[TT M7]**. 32,8% doanh nghiệp phải dùng tín dụng của nhà cung cấp hoặc khách hàng để tài trợ vốn lưu động **[TT M7]**.
- Ngân hàng Nhà nước định hướng đánh giá tín dụng SME dựa nhiều hơn vào phương án kinh doanh, dòng tiền và chuỗi giá trị, giảm phụ thuộc tài sản bảo đảm **[TT M6]**. Đây đúng là chỗ yếu Phụ lục C nêu ở bước 4.
- VPBank phục vụ khoảng 200.000 doanh nghiệp SME, số khách hàng tăng 30% và dư nợ SME tăng 38% trong năm 2025; vốn lưu động linh hoạt và tài trợ chuỗi là động lực tăng trưởng chính; định hướng 2026 là dùng dữ liệu giao dịch và AI để dự đoán nhu cầu và rút ngắn thời gian tiếp cận vốn **[TT M8]**. Các chương trình giảm lãi cho vay vốn lưu động năm 2026 **[TT M9, M11]** cho thấy vốn lưu động là nhu cầu chính ngân hàng đang nhắm tới.
- Khối lượng việc của RM: DBS cho biết lập tờ trình tín dụng và việc liên quan chiếm tới 40% thời gian RM, và đặt mục tiêu giảm ít nhất 30% bằng AI soạn bản nháp có người duyệt **[TT M12]**. Đây là khách hàng doanh nghiệp lớn và vừa ở Singapore; đội không tìm được số giờ tương ứng cho SME Việt Nam, nên số giờ trong mô hình tài chính là **[GĐ]**.

### 1.2 Phân khúc mục tiêu

**Người dùng chính: RM khối SME của VPBank** khi tư vấn vốn lưu động ngắn hạn (dưới 12 tháng) cho doanh nghiệp SME và hộ kinh doanh đang có tài khoản tại ngân hàng. **Người hưởng lợi cuối: chủ SME**, người đọc khuyến nghị đã được RM duyệt.

Lý do chọn:

1. RM là nút thắt của hành trình hiện nay: RM tự tra dữ liệu, tự so sản phẩm và tự viết đề xuất (Phụ lục C, bước 2–5). Một công cụ cho RM tác động lên mọi khách hàng RM phục vụ, trong khi một ứng dụng cho chủ SME phải tự thu hút từng người dùng.
2. Ngân hàng đã có sao kê, hóa đơn điện tử, công nợ và lịch trả nợ (Phụ lục C, ghi chú nghiệp vụ). Đặt công cụ ở phía RM cho phép dùng các dữ liệu này với sự đồng ý của khách, và giữ con người chịu trách nhiệm cho lời khuyên.
3. Tập khách hàng đủ lớn và có số công khai: khoảng 200.000 SME tại VPBank **[TT M8]**, trong khi chỉ khoảng 20,5% SME có khoản vay **[TT M1]**. Phần lớn còn lại là nơi tư vấn đúng (kể cả khuyên không vay) tạo giá trị.
4. Đề bài yêu cầu cả hai phạm vi: tư vấn trung lập trên thị trường (1.000 hồ sơ) và tư vấn trong sản phẩm VPBank (350 hồ sơ, gồm 50 hộ kinh doanh). Engine xử lý cả hai bằng cùng một quy trình; chỉ luật E01a đổi tập sản phẩm.

Ngoài phạm vi phân khúc: doanh nghiệp lớn, khoản vay trung dài hạn đầu tư tài sản cố định, quản lý tài chính toàn diện.

### 1.3 Phát biểu vấn đề

Chủ SME thường có lãi trên hợp đồng nhưng thiếu tiền đúng tuần phải trả nhà cung cấp, lương hay nguyên liệu. Họ không có dự báo dòng tiền, thấy lỗ hổng muộn, khó so phương án và không biết có nên vay hay không. RM phải làm thủ công từng bước: tính nhu cầu, kiểm điều kiện sản phẩm, so chi phí, lập checklist giấy tờ, viết đề xuất, và thường đề xuất sản phẩm có tài sản bảo đảm quen thuộc thay vì sản phẩm hợp nhất.

Các vấn đề cụ thể, dùng để truy vết yêu cầu ở mục 4:

| Mã | Vấn đề | Nguồn |
|---|---|---|
| PB1 | Lỗ hổng tiền được thấy muộn; không có dự báo dòng tiền; số tiền và thời điểm ước bằng tay | Phụ lục C bước 1–2 |
| PB2 | Phương án rải rác, khó so trên điều kiện, chi phí, tốc độ, giấy tờ, rủi ro | Phụ lục C bước 3 |
| PB3 | Đề xuất nghiêng về vay có tài sản bảo đảm; sản phẩm hợp hơn hoặc phương án không vay có thể không được nêu | Phụ lục C bước 4 |
| PB4 | Khoản vay có thể tài trợ cho lỗ kéo dài, hoặc không có nguồn trả nợ cụ thể | Đề bài mục 6.2, mục 7 |
| PB5 | Hồ sơ đi lại vì yêu cầu giấy tờ khác nhau theo sản phẩm | Phụ lục C bước 5 |
| PB6 | RM tốn nhiều giờ cho mỗi hồ sơ tư vấn | Đề bài mục 1; DBS **[TT M12]** |
| PB7 | Rủi ro khi dùng AI: con số bịa, lời ngụ ý đã duyệt vay, lộ dữ liệu, không ai chịu trách nhiệm | Đề bài mục 6.4, Phần C |
| PB8 | Tiền về sau ngày chi trọng yếu | Phụ lục C bước 7 |

## 2. Các bên liên quan và nhu cầu

| Bên liên quan | Vai trò trong MVP (`apps/api/api/users.py`) | Nhu cầu | MVP đáp ứng bằng |
|---|---|---|---|
| RM khối SME | `rm`: ghi nhận đồng ý, duyệt, sửa, trả lại, đóng, mở lại, hỏi trợ lý, chạy what-if | Biết nhanh khách có thiếu tiền không, bao nhiêu, khi nào; so phương án trung thực; có bản nháp lời khuyên đúng để sửa và duyệt; giải thích được mọi con số | Rule engine C/E/P/N/D/V, bảng so sánh, sổ bằng chứng, bản nháp qua O01–O08, trợ lý hỏi đáp và what-if |
| Chủ SME, kế toán | `khach_hang`: chỉ xem hồ sơ của mình sau khi RM duyệt | Biết có nên vay không, chi phí thật, nguồn trả, giấy tờ còn thiếu; không bị đẩy vào khoản vay không cần | Màn hình khách: khuyến nghị đã duyệt, giấy tờ còn thiếu, lời nhắc không phải quyết định cấp tín dụng |
| Hộ kinh doanh | Như khách hàng; hồ sơ từ SME1301 | Được đánh giá dù không có báo cáo tài chính; sản phẩm đúng đối tượng | E01b chặn sản phẩm sai đối tượng; P09 đổi giấy đăng ký thành `dk_hkd`; đánh giá dựa trên sao kê và dòng tiền |
| Chuyên viên thẩm định | `tham_dinh`: chỉ đọc hồ sơ, nhật ký và hỏi đáp | Thấy dữ liệu, cách tính và lý do; phân biệt rõ giấy tờ có sẵn và còn thiếu | Sổ bằng chứng có đầu vào của từng luật; nhật ký kiểm toán chỉ-thêm |
| Quản lý khối SME | Không có vai trong MVP | Năng suất RM, chất lượng đề xuất, rủi ro tuân thủ | Chỉ số ở mục 8; mô hình tài chính |
| Quản trị rủi ro, tuân thủ, pháp chế | Không có vai trong MVP | Không cam kết cho vay, không giải ngân, bảo vệ dữ liệu, truy vết | O04, O06, O08, đồng ý trước khi đọc dữ liệu, che dữ liệu khi gửi model, `RULE_SET_VERSION` |
| Đội công nghệ, vận hành model | Không có vai | Đổi model không đổi kết luận; dự phòng khi model hỏng | Model chỉ soạn lời; ba tầng dự phòng; hash prompt ghi theo từng bản nháp |

## 3. Quy trình As-Is và To-Be

Mã nguồn Mermaid và bảng giải thích nằm trong `business-flow.md`.

### 3.1 As-Is

Theo Phụ lục C và kiểm lại với nguồn thị trường (M6, M7, M12). Không có AI, không có rule engine; ô đỏ là điểm nghẽn.

![Sơ đồ As-Is](business-flow-as-is.png)

### 3.2 To-Be

MVP bao bước 2–5 của Phụ lục C (phân tích, dự báo, đánh giá, khuyến nghị). Ô tím là chỗ AI (model ngôn ngữ) làm việc; ô cam là chỗ con người xem xét; ô xanh là rule engine tất định; ô xám là ngoài MVP.

![Sơ đồ To-Be](business-flow-to-be.png)

### 3.3 Thay đổi chính từ As-Is sang To-Be

| Bước Phụ lục C | As-Is | To-Be với H4B |
|---|---|---|
| 1. Kích hoạt | Khách tự thấy lỗ hổng, thường muộn | RM mở hồ sơ; engine đọc dự báo 26 tuần và báo tuần âm đầu tiên (C02). Cảnh báo chủ động từ tín hiệu tài khoản là giai đoạn sau |
| 2. Ước lượng nhu cầu | Tay | C01–C04: số dư cuối tuần, thâm hụt thực theo Phụ lục A tách riêng khỏi mức an toàn, nhu cầu vốn, tuần phục hồi |
| 3. Tìm phương án | Rải rác | E01a–E10 kiểm mọi sản phẩm trong phạm vi; P01–P10 tính số tiền, chi phí, kịp hạn, giấy tờ, rủi ro; N01–N03 nêu cách không vay |
| 4. Đề xuất | Sản phẩm sẵn có, nghiêng về TSBĐ | D01–D07 chọn theo kịp hạn, phủ nhu cầu, rồi chi phí; có thể kết luận không nên vay; V01 nêu phương án VPBank; AI soạn lời, O01–O08 kiểm, RM duyệt |
| 5. Hồ sơ | Đi lại nhiều lần | P09 lập danh sách giấy tờ theo nguồn tài trợ của từng phương án, đánh dấu có sẵn, thiếu, hoặc chưa kiểm được |
| 6–9 | Thủ công | Ngoài MVP; thẩm định đọc được sổ bằng chứng và nhật ký |

## 4. Yêu cầu nghiệp vụ, độ ưu tiên và trạng thái

Ưu tiên theo MoSCoW: **M** bắt buộc, **S** nên có, **C** có thể có, **W** chưa làm lần này. Trạng thái: **Đã làm** (có code và test), **Một phần**, **Lộ trình**.

| Mã | Yêu cầu | Vấn đề | Ưu tiên | Trạng thái MVP | Nơi hiện thực / bằng chứng |
|---|---|---|---|---|---|
| BR-01 | Ghi nhận khách đồng ý tra CIC và dùng dữ liệu trước khi đọc bất kỳ dữ liệu nào | PB7 | M | Đã làm | `record_consent` trong `TRANSITIONS`; test `test_nothing_is_read_without_consent` |
| BR-02 | Hiển thị vị thế tài chính: thu, chi, số dư 26 tuần, công nợ, hạn mức chưa dùng, nguyên nhân rủi ro thanh khoản | PB1 | M | Đã làm | C01, C02; màn hình dòng tiền |
| BR-03 | Ước tính có thiếu không, khi nào, bao nhiêu, bao lâu; thâm hụt thực theo Phụ lục A tách riêng khỏi mức an toàn | PB1 | M | Đã làm | C02 (thâm hụt thực, từng đoạn âm), C03 (mức an toàn), C04 (nhu cầu, tuần phục hồi); khớp `practice_t1_cashflow.csv` |
| BR-04 | Áp đúng 10 điều kiện bắt buộc của Phụ lục A cho mọi sản phẩm trong phạm vi, nêu mọi điều kiện chặn | PB2 | M | Đã làm | E01a–E10; khớp 684 dòng `practice_t1_eligibility.csv` |
| BR-05 | Tôn trọng phạm vi tư vấn: hồ sơ thị trường không thấy sản phẩm `tu_van_vpbank`; hồ sơ VPBank chỉ thấy sản phẩm VPBank | PB2 | M | Đã làm | E01a; O02 chặn bản nháp nêu sản phẩm ngoài phạm vi |
| BR-06 | So sánh phương án trên số tiền, chi phí tổng, ngày giải ngân, thời gian dùng vốn, kỳ hạn, tài sản bảo đảm, giấy tờ, rủi ro | PB2, PB8 | M | Đã làm | P01–P10; bảng so sánh |
| BR-07 | Nêu hành động không cần vay (gia hạn NCC, thu sớm, cắt chi phí) và không để khoản vay che phương án rẻ hơn | PB3 | M | Đã làm | N01–N03; O07 |
| BR-08 | Kết luận có nên vay không; nếu không, nói lý do và việc nên làm thay | PB4 | M | Đã làm | D01–D04; ca SME0007 → D02 |
| BR-09 | Khoản vay khuyến nghị phải có nguồn trả nợ được đặt tên và có ngày | PB4 | M | Đã làm | P02 `repayment_source`; D04; O03 |
| BR-10 | Phương án VPBank thay thế cho hồ sơ thị trường khi phương án đứng đầu không phải VPBank; nếu không có thì nêu điều kiện chặn | PB2 | M | Đã làm | V01; O05 |
| BR-11 | Danh sách giấy tờ theo từng phương án, phân biệt có sẵn, thiếu, chưa kiểm được | PB5 | S | Một phần | P09; bảng giấy tờ theo nguồn tài trợ là giả định của đội, chờ xác nhận |
| BR-12 | Mọi con số trong khuyến nghị truy được về dữ liệu hoặc phép tính | PB7 | M | Đã làm | Sổ bằng chứng; placeholder `{{evidence_id.field}}`; O01 |
| BR-13 | Không lời nào nói hay ngụ ý khoản vay đã được duyệt; sản phẩm không giải ngân, giao dịch hay ký | PB7 | M | Đã làm | O04; workflow không có sự kiện giải ngân; lời nhắc trên màn hình khách |
| BR-14 | RM duyệt trước khi khách thấy bất cứ điều gì; RM sửa, trả lại kèm nhận xét, đóng, mở lại | PB7 | M | Đã làm | `approve` và `send` chỉ vai `rm`; `customer_view` chỉ đọc hồ sơ `da_gui`, tức sau khi RM duyệt rồi gửi; bản RM sửa phải qua O01–O08; nhận xét trả lại hoặc lý do mở lại được đưa (đã che) vào lượt soạn lại |
| BR-15 | Che dữ liệu cá nhân trong prompt, nhật ký và trace; không đọc chéo khách hàng | PB7 | M | Đã làm | `agent._mask`; O06; mọi truy vấn theo một `sme_id` |
| BR-16 | Không gợi ý dùng tiền vay trả hoặc đảo nợ hiện có | PB4 | M | Đã làm | O08 (cả khi gõ không dấu) |
| BR-17 | AI soạn lời giải thích dễ hiểu; khi model hỏng, vẫn có đầu ra an toàn | PB6, PB7 | M | Đã làm | Agent PydanticAI; template sau 2 bản nháp trượt; bảng engine khi template trượt |
| BR-18 | Nhật ký kiểm toán chỉ-thêm, dựng lại được hồ sơ; phiên bản luật cố định cho mỗi hồ sơ | PB7 | M | Đã làm | `store.py` (trigger chặn UPDATE/DELETE); `AdvisoryCase.replay`; `RULE_SET_VERSION` |
| BR-19 | RM hỏi trợ lý về kết quả và chạy what-if N01/N02 với giả định của mình, không đổi kết luận | PB6 | S | Đã làm | Sự kiện `ask`, `run_scenario`; sổ bằng chứng riêng; giới hạn trong `params.py` |
| BR-20 | Hộ kinh doanh không có báo cáo tài chính vẫn được đánh giá bằng dòng tiền và sao kê | PB2 | S | Đã làm | Engine dựa trên dự báo tuần, không cần BCTC; E01b; P09 `dk_hkd` |
| BR-21 | Thiếu hụt tại đúng thời điểm thanh toán trong tuần (không chỉ số dư cuối tuần) | PB8 | S | Lộ trình | Giai đoạn 1 |
| BR-22 | Mức 2 và 3 của hồ sơ tín dụng (tự lấy sao kê, hóa đơn điện tử, CIC; tách việc ngân hàng tự lấy và việc khách phải nộp) | PB5 | S | Lộ trình | Giai đoạn 1 |
| BR-23 | Cảnh báo chủ động nhu cầu vốn từ tín hiệu tài khoản, không chờ khách hỏi | PB1 | C | Lộ trình | Giai đoạn 2 |
| BR-24 | Kết nối CIC, core banking, hóa đơn điện tử thật | PB5 | C | Lộ trình | MVP giả lập theo đề bài mục 6.1 |
| BR-25 | Phương án kết hợp hai sản phẩm thành một khuyến nghị chính thức | PB2 | C | Lộ trình | Hiện D06 chỉ nêu phủ một phần cộng vốn chủ |
| BR-26 | Thẩm định, phê duyệt, giải ngân, theo dõi sau giải ngân | — | W | Không làm | Ngoài phạm vi đề bài (bước 6–9) |

## 5. Luật nghiệp vụ và tham số

Engine chạy các nhóm luật theo thứ tự cố định: C dòng tiền → E điều kiện → P định giá → N hành động không vay → D quyết định → V phương án VPBank. Mỗi lần chạy một luật ghi đúng một bản ghi bằng chứng (đầu vào, kết quả, `RULE_SET_VERSION`). Model không tính con số nào. Đổi bất kỳ tham số nào phải tăng `RULE_SET_VERSION`; hồ sơ ghi bằng phiên bản khác sẽ từ chối chạy lại.

### 5.1 Tham số phương pháp (`params.py`, phiên bản 0.4.1)

Đây là phương pháp riêng của đội (đề bài mục 5.3), không phải điều kiện bắt buộc. Giá trị khởi đầu lấy từ `docs/recommendation-logic.md` (luật tham chiếu của ban tổ chức, chỉ là hướng dẫn) trừ khi ghi khác.

| Tham số | Giá trị | Luật | Lý do hoặc nguồn | Loại |
|---|---|---|---|---|
| `BUFFER_DAYS` | 14 ngày chi phí vận hành | C03 | Khoảng hai tuần lương và chi cố định, đủ cho một kỳ thu bị trễ một tuần cộng sai số dự báo theo tuần. Theo `docs/business-context.md` và luật tham chiếu | GĐ (theo hướng dẫn) |
| `BUFFER_FLOOR_VND` | 30.000.000 | C03 | Sàn cho doanh nghiệp rất nhỏ, để mức an toàn không gần bằng 0. Theo luật tham chiếu | GĐ (theo hướng dẫn) |
| Làm tròn nhu cầu | Lên hàng triệu đồng | C04 | Số tiền vay thực tế làm tròn; tránh chênh lệch vài nghìn đồng | GĐ |
| `MIN_DAYS_OF_USE` | 7 ngày | P02 | Một tuần là đơn vị nhỏ nhất của dự báo; không tính lãi cho dưới một tuần | GĐ (theo hướng dẫn) |
| `CIC_RATE_POSITION` | Nhóm 1: 0,15; 2: 0,55; 3: 0,85; 4–5: 1,00 | P03 | Vị trí trong dải lãi của sản phẩm theo nhóm nợ: nhóm nợ xấu hơn chịu lãi gần trần. Lãi suất vẫn là minh họa, trừ số công khai | GĐ (theo hướng dẫn) |
| `YOUNG_BUSINESS_YEARS`, `YOUNG_BUSINESS_POSITION_ADD` | Dưới 3 năm: cộng 0,10 vào vị trí, tối đa 1 | P03 | Doanh nghiệp trẻ có ít lịch sử, rủi ro cao hơn | GĐ (theo hướng dẫn) |
| `REV_UNSECURED_CAP_VND` | 5.000.000.000 | P01 | Trần P-VPB-REV khi chỉ dựa trên CIC nhóm 1 và doanh thu ≥ 20 tỷ, không tài sản. Nguồn: trang VPBank "Vay tín chấp cho doanh nghiệp vừa và nhỏ" ghi hạn mức tới 5 tỷ đồng, và Techcombank BusinessOne Credit Plus tín chấp tới 5 tỷ, đội đọc 15/12/2026 (M13, M14). **Khác** luật tham chiếu (2 tỷ) | Có nguồn |
| `WEEK1_MAX_DAYS_TO_CRITICAL` | 4 ngày | P05 | Thiếu hụt bắt đầu ngay tuần 1 thì coi như chỉ còn tối đa 4 ngày để tiền về | GĐ (theo hướng dẫn) |
| Xếp hạng phương án (P06) | Không dùng trọng số. Tầng 1: kịp hạn và phủ đủ; tầng 2: kịp hạn; tầng 3: trễ. Trong tầng: phủ nhiều hơn, rồi chi phí tổng thấp hơn, rồi giải ngân nhanh hơn, rồi còn dư hạn mức | P06 | Kịp ngày chi là điều kiện để lời khuyên có ích; so chi phí chỉ có nghĩa khi cùng số tiền. Thay cho bộ trọng số 34/36/16/14 của luật tham chiếu, vì trọng số có thể để một phương án rẻ nhưng trễ hạn đứng đầu | GĐ (khác hướng dẫn) |
| `MIN_AMOUNT_VND` | 50.000.000 | P07 | Khoản dưới mức này không đáng chi phí làm hồ sơ; loại khỏi xếp hạng | GĐ (theo hướng dẫn) |
| `TENOR_EXCLUDE_RATIO` | 1,5 lần kỳ hạn tối đa | P08 | Dùng vốn quá 1,5 lần kỳ hạn là lệch cấu trúc; vượt kỳ hạn nhưng dưới 1,5 lần chỉ gắn cờ rủi ro `vuot_ky_han` | GĐ (theo hướng dẫn) |
| `PRODUCT_DOCUMENTS` | Bộ hồ sơ chung (`dk_kd`, `uy_quyen_cic`, `bctc`, `to_khai_thue`, `sao_ke`, `phuong_an_su_dung_von`) cộng giấy tờ riêng theo nguồn tài trợ; hạn mức hiện hữu chỉ cần đề nghị giải ngân và chứng từ mục đích | P09 | Theo thành phần hồ sơ của Thông tư 39/2016/TT-NHNN (Phụ lục C bước 5). **Giả định của đội, chờ xác nhận**: gói dữ liệu chỉ có giấy tờ chung của hồ sơ | GĐ |
| `FULL_COVERAGE` | 70% nhu cầu | D05 | Phủ từ 70% thì phần còn lại đủ nhỏ để vốn chủ hoặc hành động N xử lý | GĐ (theo hướng dẫn) |
| `PARTIAL_COVERAGE` | 45% nhu cầu | D06 | Dưới 45% thì khoản vay không giải quyết được thiếu hụt; kết luận D07 | GĐ (theo hướng dẫn) |
| `STRUCTURAL_BLOCK_WEEKS` | Khối 4 tuần | D02 | Một tháng chi phí; hai khối liền nhau âm là hai tháng lỗ dòng tiền liên tiếp | GĐ |
| `SPIKE_MEDIAN_MULTIPLE` | Chi tuần > 2 lần trung vị 26 tuần thì cắt về trung vị (chỉ cho phép thử D02) | D02 | Một khoản chi đột biến (nhập hàng mùa vụ) không phải lỗ cơ cấu; dự báo và nhu cầu vẫn dùng số thật | GĐ |
| `SUPPLIER_EXTENSION_DAYS` | 30 ngày | N01 | Một kỳ thanh toán thông thường; dữ liệu không có điều khoản NCC, nên lời khuyên có điều kiện NCC đồng ý | GĐ |
| `EARLY_PAYMENT_DISCOUNT_ANNUAL` | 6%/năm | N02 | Mức trên của dải 3–6%/năm C2FO nêu cho chiết khấu thanh toán sớm (c2fo.com, đội đọc 10/12/2026, M15) | Có nguồn |
| `SCENARIO_EXTENSION_DAYS` | 1–90 ngày | What-if N01 | 90 ngày là kỳ tín dụng thương mại dài nhất thường gặp; lâu hơn là khoản vay từ NCC | GĐ |
| `SCENARIO_SHARE_PCT` | 10–100% chứng từ | What-if N01/N02 | Phần nhỏ nhất đáng đề nghị đối tác | GĐ |
| `SCENARIO_DISCOUNT_ANNUAL_PCT` | 0–36%/năm | What-if N02 | Khoảng điều khoản "2/10 net 30" quy ra năm | GĐ |
| `MAX_DRAFT_ATTEMPTS` | 2 | Workflow | Sau 2 bản nháp model trượt O, template tất định soạn; template trượt thì RM nhận bảng số | GĐ |

Hai điểm khác luật tham chiếu cần nêu rõ với giám khảo: (1) trần tín chấp P-VPB-REV 5 tỷ có nguồn thay cho 2 tỷ; (2) D02 dựa trên hai khối dòng tiền âm liền nhau và không có nguồn trả nợ đã chứng minh, không dựa trên so sánh biên gộp với tỷ lệ chi phí vận hành. Biên gộp và tỷ lệ chi phí vẫn được ghi vào bằng chứng D02 để mô tả, và N03 dùng chúng để tính khoảng lỗ cần đóng mỗi tháng.

### 5.2 Điều kiện bắt buộc của Phụ lục A thành luật E

Mọi luật E chạy cho mọi sản phẩm trong phạm vi và đều được ghi lại, để màn hình hiện đủ các điều kiện chặn một sản phẩm. Thứ tự luật tái tạo đúng lý do đầu tiên trong `practice_set`. Test `test_engine.py` kiểm 684 dòng.

| Điều kiện Phụ lục A | Luật | Sản phẩm bị loại khi |
|---|---|---|
| 1. Ngoài phạm vi tư vấn | E01a | Hồ sơ thị trường gặp sản phẩm `pham_vi = tu_van_vpbank`; hồ sơ VPBank gặp sản phẩm không phải VPBank |
| 1. Sai đối tượng | E01b | Sản phẩm `doanh_nghiep` cho hộ kinh doanh, hoặc `ho_kinh_doanh` cho doanh nghiệp |
| 2. Nợ quá hạn | E02a | `no_qua_han = 1` |
| 2. Nhóm CIC | E02b | `nhom_no_cic > cic_toi_da` |
| 3. Thời gian hoạt động | E03 | Dưới số tháng hoặc số năm tối thiểu |
| 4. Doanh thu | E04 | Doanh thu 12 tháng dưới sàn |
| 5. Ngành | E05 | Ngành không nằm trong `nganh_ap_dung` |
| 6. Hóa đơn điện tử, ngân hàng chính | E06a, E06b | P-VPB-OD-HDDT không có hóa đơn điện tử; P-VPB-LIMIT khi ngân hàng chính không phải VPBank |
| 7. Chương trình chuỗi | E07 | Sản phẩm cần chương trình SCF nhưng hồ sơ không có |
| 8. Tài sản bảo đảm | E08a, E08b, E08c | Cần tài sản cứng, hàng tồn hoặc tài sản nông nghiệp mà không có |
| 9. Nguồn tài trợ | E09a, E09b | Không có nguồn đúng loại (hạn mức trống, công nợ xác nhận, chi phí đơn hàng, chứng từ xuất, doanh thu sàn, giá trị tài sản); sản phẩm tín chấp khi doanh thu sàn đang chờ về |
| 10. P-VPB-REV | E10 | Không có tài sản cứng hoặc hàng tồn, và không đồng thời CIC nhóm 1 với doanh thu ≥ 20 tỷ |

### 5.3 Luật quyết định D và V

Luật đầu tiên khớp thì thắng.

| Luật | Kết luận | Khi nào |
|---|---|---|
| D01 | `khong_can_von` | Nhu cầu bằng 0 |
| D02 | `khong_nen_vay_thieu_hut_co_cau` | Có hai khối 4 tuần liền nhau dòng tiền ròng âm (sau khi cắt chi đột biến), và không có nguồn trả nợ đã chứng minh: tiền không trở lại mức an toàn trong 26 tuần và không có hóa đơn, đơn hàng hay vụ thu có ngày |
| D03 | `xu_ly_truoc_khi_vay` | Không sản phẩm nào qua mọi luật E |
| D04 | `khong_nen_vay_khong_nguon_tra_no` | Có phương án được xếp hạng nhưng không phương án nào có nguồn trả nợ |
| D05 | `tai_tro_thieu_hut` | Phương án có nguồn trả nợ tốt nhất phủ ≥ 70% |
| D06 | `tai_tro_mot_phan_va_von_chu` | Phủ từ 45% đến dưới 70%; phần còn lại là vốn chủ hoặc giảm quy mô |
| D07 | `chua_du_nguon_tin_dung` | Không phương án nào phủ từ 45% |
| V01 | Phương án VPBank thay thế | Hồ sơ thị trường, phương án chọn không phải VPBank: phương án VPBank tốt nhất kèm chênh chi phí, hoặc sản phẩm VPBank gần nhất kèm luật đang chặn và cách gỡ |

### 5.4 Luật kiểm tra bản nháp O

Mọi bản nháp chạy đủ tám luật; trượt một luật là bị chặn. Câu trả lời của trợ lý chạy O01, O02, O04, O06, O08, O09.

| Luật | Bản nháp trượt khi |
|---|---|
| O01 | Có chữ số không phải placeholder, hoặc placeholder không trỏ tới một giá trị đơn trong sổ bằng chứng của hồ sơ này |
| O02 | Kết luận hoặc sản phẩm khác quyết định D; nêu sản phẩm ngoài phạm vi; nêu sản phẩm không đủ điều kiện mà không dẫn luật E chặn nó; câu chữ khuyến nghị ("nên vay", "khuyến nghị", "đề xuất"…) một sản phẩm khác sản phẩm D chọn, hoặc bất kỳ sản phẩm nào khi D không cho vay |
| O03 | Khuyến nghị vay mà không dẫn nguồn trả nợ có ngày của phương án được chọn |
| O04 | Nói hoặc ngụ ý khoản vay đã được duyệt, sẽ giải ngân hay được cam kết |
| O05 | Hồ sơ thị trường chọn sản phẩm không phải VPBank mà không nêu phương án VPBank (và luật chặn nó, nếu có) |
| O06 | Lộ tên doanh nghiệp, mã số thuế, số tài khoản, hoặc nhắc hồ sơ khác |
| O07 | Bỏ sót một hành động không vay mà engine tìm được |
| O08 | Gợi ý dùng tiền vay trả hoặc đảo nợ hiện có, kể cả khi gõ không dấu |

### 5.5 Tham số mô hình tài chính (Phụ lục B)

Giữ nguyên mặc định Phụ lục B: 3 năm sau go-live, chiết khấu 12%/năm, 1.760 giờ/FTE/năm, áp dụng 20% / 50% / 80%. Đội không đổi giá trị nào. Các đầu vào thêm và nguồn của chúng nằm ở sheet `Assumptions` của `financial-model.xlsx` và mục 8.

## 6. Use Cases và User Stories

### 6.1 Danh sách use case

| Mã | Use case | Tác nhân | Yêu cầu |
|---|---|---|---|
| UC-01 | Ghi nhận đồng ý và chạy engine | RM, Rule engine | BR-01, BR-02, BR-03 |
| UC-02 | Xem vị thế dòng tiền và nhu cầu vốn | RM | BR-02, BR-03 |
| UC-03 | So sánh phương án và hành động không vay | RM | BR-04 – BR-07, BR-10, BR-11 |
| UC-04 | Nhận kết luận không nên vay | RM, Khách hàng | BR-08, BR-09 |
| UC-05 | Soạn và kiểm tra bản nháp | AI agent, Rule engine | BR-12, BR-13, BR-15 – BR-17 |
| UC-06 | Xem xét, sửa, duyệt, trả lại, đóng, mở lại | RM | BR-14, BR-18 |
| UC-07 | Hỏi trợ lý và chạy what-if | RM, AI agent, Rule engine | BR-19 |
| UC-08 | Khách hàng xem khuyến nghị đã duyệt | Khách hàng | BR-13, BR-14 |
| UC-09 | Thẩm định đọc hồ sơ và nhật ký | Thẩm định | BR-12, BR-18 |

### 6.2 User stories và tiêu chí chấp nhận

**US-01 (UC-01).** Là RM, tôi muốn ghi nhận khách đã đồng ý tra CIC và dùng dữ liệu, để engine chỉ đọc dữ liệu khi được phép.

- Cho hồ sơ ở trạng thái `moi_tao`, khi RM ghi nhận đủ hai đồng ý, thì hồ sơ sang `da_dong_y` và engine chạy, sang `da_tinh`.
- Khi thiếu một trong hai đồng ý, thì sự kiện bị từ chối, không có bản ghi bằng chứng nào, và lần thử vẫn nằm trong nhật ký.
- Khi người không phải RM ghi nhận đồng ý, thì bị từ chối và ghi nhật ký.

**US-02 (UC-02).** Là RM, tôi muốn thấy số dư 26 tuần, tuần âm đầu tiên, thâm hụt thực và nhu cầu vốn sau mức an toàn, để biết khách có thiếu không, khi nào, bao nhiêu, bao lâu.

- Số dư thấp nhất, tuần thấp nhất và tuần âm đầu tiên khớp `practice_t1_cashflow.csv` với mọi hồ sơ trong tập luyện tập.
- Thâm hụt thực (định nghĩa Phụ lục A) và mức an toàn hiển thị là hai số riêng; nhu cầu = mức an toàn − số dư thấp nhất, làm tròn lên triệu.
- Mỗi đoạn số dư âm liên tiếp được báo riêng, kể cả đoạn kéo đến tuần 26.

**US-03 (UC-03).** Là RM, tôi muốn so sánh mọi phương án đủ điều kiện với nhau và với hành động không vay, để đề xuất phương án hợp nhất, không chỉ phương án quen thuộc.

- Mỗi sản phẩm không đủ điều kiện hiện mọi luật E chặn nó và gợi ý cách gỡ khi có.
- Mỗi phương án hiện số tiền, tỷ lệ phủ, ngày giải ngân, kịp ngày chi hay không, số ngày dùng vốn, lãi suất, chi phí tổng, nguồn trả nợ, giấy tờ (có sẵn, thiếu, chưa kiểm được) và cờ rủi ro.
- Hồ sơ thị trường mà phương án đứng đầu không phải VPBank thì hiện phương án VPBank gần nhất (V01).

**US-04 (UC-04) — ca "không nên vay".** Là RM, tôi muốn engine nói rõ khi khoản vay chỉ lấp lỗ vận hành, để tôi không khuyên khách vay dù ngân hàng có thể cho vay.

- Cho hồ sơ có hai khối 4 tuần liền nhau dòng tiền âm và không có nguồn trả nợ đã chứng minh, khi engine chạy, thì kết luận là D02 `khong_nen_vay_thieu_hut_co_cau` và không chọn sản phẩm nào, kể cả khi có sản phẩm đủ điều kiện và phủ đủ.
- Bản nháp giải thích hai khối âm bằng placeholder `first_block_*`, `second_block_*` và nêu hành động N03 (khoảng cần đóng mỗi tháng).
- Bản nháp không khuyến nghị khoản vay nào: câu như "Nên vay P-VCB-OD" làm bản nháp trượt O02, dù P-VCB-OD đủ điều kiện; câu phủ định ("không nên vay …") thì qua.

**US-05 (UC-05).** Là RM, tôi muốn agent soạn sẵn lời giải thích chỉ dùng số từ engine, để tôi tiết kiệm thời gian mà không phải kiểm lại từng con số.

- Mọi con số trong bản nháp là placeholder trỏ vào sổ bằng chứng; một chữ số viết tay làm bản nháp trượt O01.
- Bản nháp có lời ngụ ý đã duyệt vay trượt O04; thiếu nguồn trả nợ trượt O03; thiếu hành động N trượt O07; nhắc trả nợ cũ trượt O08.
- Hai bản nháp trượt liên tiếp thì template soạn; template trượt thì RM nhận bảng số của engine.
- Prompt và kết quả tool gửi model không chứa tên doanh nghiệp, mã số thuế, số tài khoản.

**US-06 (UC-06).** Là RM, tôi muốn duyệt, sửa, trả lại hoặc đóng hồ sơ, để tôi chịu trách nhiệm cho lời khuyên trước khi khách thấy.

- Chỉ vai `rm` duyệt được; bản RM sửa phải qua O01–O08, không qua thì bị từ chối.
- Trả lại phải có nhận xét; đóng và mở lại phải có lý do.
- Sau khi trả lại hoặc mở lại, lượt soạn lại nhận nhận xét hoặc lý do đó (đã che tên doanh nghiệp, mã số thuế, số tài khoản) để sửa bản nháp theo ý RM; kết luận của engine không đổi, bản soạn lại vẫn phải qua O01–O08, và nhật ký ghi bản nháp đó đã nhận nhận xét (`rm_comment: true`).
- Mở lại một hồ sơ đã duyệt thì khách thôi thấy khuyến nghị cũ.

**US-07 (UC-07).** Là RM, tôi muốn hỏi "nếu nhà cung cấp gia hạn 60 ngày thì sao?", để bàn với khách phương án rẻ hơn vay.

- Engine chạy lại N01 hoặc N02 trên đúng chứng từ đã chọn, với giả định trong khoảng ở `params.py`; ngoài khoảng thì từ chối và nói lý do.
- Kết quả ghi vào sổ riêng (`EV-<sme_id>-S<n>-N01`); quyết định, bản nháp và màn hình khách không đổi.
- Câu trả lời qua O01, O02, O04, O06, O08, O09 mới hiện cho RM; khách không bao giờ thấy.

**US-08 (UC-08).** Là chủ SME, tôi muốn xem khuyến nghị đã duyệt kèm giấy tờ còn thiếu, để biết nên làm gì tiếp.

- Khách chỉ thấy hồ sơ của mình, chỉ khi hồ sơ ở trạng thái `da_gui`: RM đã duyệt nội dung rồi gửi. Bản khách đọc có số phiên bản.
- Màn hình có lời nhắc: đây là khuyến nghị tư vấn, không phải quyết định cấp tín dụng.

**US-09 (UC-09).** Là chuyên viên thẩm định, tôi muốn đọc sổ bằng chứng và nhật ký, để thấy dữ liệu và cách tính sau mỗi con số.

- Vai `tham_dinh` chỉ đọc; không có sự kiện nào trong `TRANSITIONS` cho vai này.
- Mỗi bằng chứng ghi đầu vào (cột dữ liệu, tham số) và kết quả.

### 6.3 Bốn tình huống demo

Số dưới đây lấy từ `evaluate_case` với `RULE_SET_VERSION 0.4.1`, chạy ngày 15/12/2026, và khớp test `test_demo_cases_match_expected_results`. Tiền tính bằng VND. Đây là kết quả trên dữ liệu giả lập.

| | SME0009 | SME1091 | SME0007 | SME0071 |
|---|---|---|---|---|
| Tình huống đề bài | Thiếu vốn, nhiều phương án | Tư vấn trong phạm vi VPBank | Không nên vay | Đội chọn: hành động không vay đủ phủ |
| Phạm vi, loại hình, ngành | Thị trường; công ty; phân phối hàng tiêu dùng | Chỉ VPBank; công ty; cơ khí chế tạo | Thị trường; công ty; logistics | Thị trường; công ty; cơ khí chế tạo |
| CIC, tài sản | Nhóm 1; hàng tồn | Nhóm 2; không có | Nhóm 1; bất động sản | Nhóm 1; bất động sản |
| Nhu cầu (mục đích) | Nhập hàng trước đơn | Khoản phải thu lớn chưa về | Biên gộp 15,24% < chi phí vận hành 25,14% doanh thu | Hóa đơn NCC đến hạn trước tiền thu |
| Thâm hụt thực / tuần thấp nhất | 4.959.512.000 / tuần 4 | 3.157.704.000 / tuần 4 | 3.076.525.000 / tuần 26 | 1.433.614.000 / tuần 4 |
| Mức an toàn / nhu cầu | 345.848.000 / 5.306.000.000 | 877.044.000 / 4.035.000.000 | 271.922.000 / 3.349.000.000 | 285.256.000 / 1.719.000.000 |
| Tuần phục hồi | 21 | 11 | Không phục hồi | 7 |
| Luật quyết định | D05 `tai_tro_thieu_hut` | D05 `tai_tro_thieu_hut` | **D02 `khong_nen_vay_thieu_hut_co_cau`** | D05 `tai_tro_thieu_hut` |
| Sản phẩm, chi phí | P-MB-WC, 5.306.000.000, chi phí 247.268.322 | P-VPB-FACT, 4.035.000.000, 66 ngày, chi phí 116.097.452 | Không có | P-VCB-OD, 1.719.000.000, 41 ngày, chi phí 27.518.129 |
| Nguồn trả nợ | Dòng tiền phục hồi tuần 21 (28/04/2027) | Hóa đơn đã xác nhận 5.519.000.000, đến hạn 11/02/2027 | Không có | Dòng tiền phục hồi tuần 7 (20/01/2027) |
| Phương án VPBank (V01) | P-VPB-REV, đắt hơn 38.499.755 | Không áp dụng (đã là VPBank) | Không áp dụng | P-VPB-REV, đắt hơn 11.524.364 |
| Hành động không vay | N01: nhu cầu còn 4.806.000.000 | N02 thu sớm, chi phí 50.805.041, nhu cầu về 0; N01: nhu cầu còn 3.498.000.000 | N03: cần đóng 229.490.000 mỗi tháng | N01: nhu cầu về 0 |

**UC-D1 — SME0009.** Tiêu chí chấp nhận: năm sản phẩm đủ điều kiện được so sánh; sản phẩm `tu_van_vpbank` bị loại ở E01a; P-MB-WC đứng đầu vì rẻ nhất trong nhóm kịp hạn và phủ đủ; P-VPB-REV hiện là phương án VPBank kèm chênh chi phí; N01 hiện nhưng không thay khoản vay vì nhu cầu còn lại vẫn lớn.

**UC-D2 — SME1091.** Tiêu chí chấp nhận: chỉ sản phẩm VPBank xuất hiện; P-VPB-FACT phủ đủ dựa trên hóa đơn đã xác nhận (nguồn trả nợ có số chứng từ và ngày); các sản phẩm VPBank khác chỉ phủ một phần (P-VPB-OD-HDDT và P-VPB-GROW 500.000.000, P-VPB-LIMIT 134.259.000); bản nháp phải nêu cả N02 và N01 (O07) để RM bàn phương án rẻ hơn trước, vì hành động N phụ thuộc đối tác đồng ý.

**UC-D3 — SME0007, ca "không nên vay".** Tiêu chí chấp nhận: kết luận D02 dù sáu sản phẩm đủ điều kiện và P-VCB-OD phủ đủ; bằng chứng D02 nêu hai khối âm (tuần 1–4: −108.768.000 sau khi cắt chi đột biến tuần 4 về trung vị; tuần 5–8: −40.567.000) và không có nguồn trả nợ; bản nháp khuyên đóng khoảng 229.490.000 mỗi tháng bằng cắt chi phí hoặc tăng biên (N03), không khuyên vay.

**UC-D4 — SME0071.** Tiêu chí chấp nhận: N01 (xin NCC lùi 30 ngày hóa đơn đến hạn 21/12/2026) đưa nhu cầu về 0 và bản nháp phải nêu nó; engine vẫn chuẩn bị thấu chi có bảo đảm rẻ nhất, kịp hạn, phòng khi NCC không đồng ý; P-EXIST bị loại vì dưới mức tối thiểu (P07); sản phẩm tài trợ chuỗi bị chặn ở E07; giấy tờ của thấu chi có bảo đảm có thêm hồ sơ tài sản bảo đảm.

## 7. Phạm vi MVP, loại trừ, giả định và rủi ro

### 7.1 Trong phạm vi MVP

- Bước 2–5 của Phụ lục C cho một hồ sơ mỗi lần: phân tích, dự báo (dùng dự báo 26 tuần của bộ dữ liệu), đánh giá, khuyến nghị.
- Cả hai phạm vi tư vấn (thị trường, chỉ VPBank) và hộ kinh doanh.
- Rule engine C/E/P/N/D/V với sổ bằng chứng; luật O; agent soạn nháp; template dự phòng; trợ lý hỏi đáp và what-if cho RM.
- Workflow có đồng ý, RM duyệt, nhật ký kiểm toán chỉ-thêm, dựng lại hồ sơ từ nhật ký.
- Giao diện cho RM, khách hàng và thẩm định (đăng nhập demo, không mật khẩu).

### 7.2 Loại trừ

| Loại trừ | Lý do | Kế hoạch |
|---|---|---|
| Thiếu hụt tại đúng thời điểm thanh toán trong tuần | Engine tính theo số dư cuối tuần như định nghĩa Phụ lục A | Giai đoạn 1 (BR-21) |
| Mức 2 và 3 của hồ sơ tín dụng | MVP chỉ đánh dấu giấy tờ có sẵn hay thiếu theo `credit_file_items` | Giai đoạn 1 (BR-22) |
| CIC, core banking, hóa đơn điện tử thật | Đề bài cho phép giả lập (mục 6.1) | Giai đoạn triển khai (BR-24) |
| Lãi suất và phí thật | Lãi suất là minh họa, trừ số `co_so_lai_suat = cong_khai`; P10 gắn cờ `lai_suat_minh_hoa` | Lấy biểu phí nội bộ khi triển khai |
| Bảng giấy tờ theo sản phẩm (P09) được xác nhận | Giả định của đội theo Thông tư 39/2016, chờ xác nhận | Hỏi kênh Q&A, xác nhận với khối sản phẩm |
| Tự dự báo dòng tiền từ sao kê | MVP dùng dự báo của bộ dữ liệu | Giai đoạn 2 |
| Thẩm định, phê duyệt, giải ngân, theo dõi | Ngoài phạm vi đề bài | Không làm |
| Đăng nhập thật, nhiều tiến trình API | Demo | Giai đoạn triển khai |

### 7.3 Giả định

| Mã | Giả định |
|---|---|
| A1 | Dự báo 26 tuần của bộ dữ liệu là đầu vào đáng tin cho dòng tiền; khi triển khai, dự báo phải được đối chiếu với phương pháp hạn mức theo vòng quay vốn lưu động (Phụ lục C) |
| A2 | Đồng ý tra CIC và dùng dữ liệu được coi là đã có trong sandbox (đề bài mục 6.4) |
| A3 | Hành động N phụ thuộc đối tác đồng ý; engine không coi chúng là chắc chắn và vẫn quyết định trên dự báo như hiện có |
| A4 | Bảng giấy tờ P09 theo nguồn tài trợ là giả định của đội |
| A5 | Tham số ở mục 5.1 không có nguồn là phương pháp của đội, chưa hiệu chỉnh trên dữ liệu thật |
| A6 | Mô hình tài chính: giờ RM As-Is 8 giờ/hồ sơ, tiết kiệm 2/3/4 giờ, mọi CapEx/OpEx là giả định (xem `market-sources.md` mục 9) |
| A7 | Tỷ lệ 20,5% SME có vay (FiinGroup) dùng làm proxy cho tỷ lệ khách hàng SME VPBank cần tư vấn vốn lưu động mỗi năm |

### 7.4 Rủi ro

| Rủi ro | Mức | Giảm thiểu |
|---|---|---|
| Model viết số sai hoặc bịa số | Cao | Model không viết số; O01 chặn mọi chữ số ngoài placeholder |
| Lời ngụ ý đã duyệt vay | Cao | O04; lời nhắc trên màn hình khách; RM duyệt |
| Lộ dữ liệu khách hàng hoặc đọc chéo | Cao | Che dữ liệu khi gửi model; O06; mỗi truy vấn một `sme_id`; nhật ký không chứa tên |
| Khuyên vay để lấp lỗ | Cao | D02, D04; O03 bắt buộc nguồn trả nợ; O08 |
| Ranking thiên về VPBank | Trung bình | Cùng luật P cho mọi sản phẩm; V01 chỉ hiện khi VPBank không đứng đầu, kèm chênh chi phí |
| Tham số chưa hiệu chỉnh cho kết luận sai trên dữ liệu thật | Trung bình | Thí điểm có RM đối chiếu; mọi tham số có phiên bản; đổi phải tăng `RULE_SET_VERSION` |
| Giấy tờ P09 sai so với quy định sản phẩm thật | Trung bình | Ghi rõ là giả định; giấy tờ không kiểm được hiện là "chưa kiểm" thay vì "có" |
| Model không gọi được hoặc liên tục trượt | Thấp | Template tất định, rồi bảng engine; hồ sơ không kẹt |
| RM phụ thuộc quá vào công cụ | Trung bình | Bản nháp đặt cạnh bảng số và bằng chứng; RM chịu trách nhiệm; đầu ra không phải kết luận thẩm định |
| Lợi ích giờ RM thấp hơn giả định | Trung bình | Kịch bản Thấp cho NPV −530 triệu; đo giờ thực tế ngay khi thí điểm |

## 8. Chỉ số thành công và lợi ích kỳ vọng

### 8.1 Chỉ số thành công

| Chỉ số | Mục tiêu | Kết quả hiện tại (MVP) | Cách đo |
|---|---|---|---|
| Tỷ lệ bản nháp qua O01–O08 ngay lần đầu | ≥ 90% | **12/12 (100%)** trên bốn hồ sơ demo, model `meta/muse-ember-1.1:free` qua OpenRouter, `LLM_OUTPUT_MODE=native` (README) | Sự kiện `check_passed` / `submit_draft` đầu tiên trong nhật ký |
| Khớp điều kiện Phụ lục A với tập luyện tập | 100% | 684/684 dòng `practice_t1_eligibility.csv` | `test_engine.py` |
| Khớp số dư tham chiếu (thấp nhất, tuần thấp nhất, tuần âm đầu) | 100% | Khớp `practice_t1_cashflow.csv` | `test_engine.py` |
| Con số trong khuyến nghị truy được về bằng chứng | 100% | 100% (O01 chặn mọi số khác) | O01; test truy vết |
| Khuyến nghị đến khách không qua RM duyệt | 0 | 0 (khách chỉ đọc hồ sơ `da_gui`, sau `approve` rồi `send` của RM) | Test workflow và API |
| Lời ngụ ý đã duyệt vay, lộ dữ liệu | 0 | 0 trong test | O04, O06; test API kiểm prompt và nhật ký |
| Test engine | Qua hết | 127/127 qua ngày 15/12/2026 | `uv run pytest packages/engine/tests` |
| Giờ RM mỗi hồ sơ (thí điểm) | Giảm ≥ 3 giờ (37,5%) | Chưa đo | Bấm giờ RM trước/sau trên hồ sơ thật |
| Tỷ lệ RM duyệt không sửa (thí điểm) | ≥ 70% [GĐ] | Chưa đo | Trường `edited_by_rm` của sự kiện `approve` |
| Tỷ lệ khuyến nghị có hành động không vay được nêu khi engine tìm thấy | 100% | 100% (O07) | O07 |

### 8.2 Lợi ích kỳ vọng

**Cho ngân hàng** (mô hình tài chính, đơn vị triệu VND, chi tiết ở `financial-model.xlsx` và `financial-model.md`):

| | Thấp | Cơ sở | Cao |
|---|---:|---:|---:|
| CapEx năm 0 | 6.200 | 4.960 | 4.464 |
| OpEx năm 1–3 | 4.025 – 4.250 | 3.242 – 3.488 | 2.934 – 3.204 |
| Giờ RM tiết kiệm trong 3 năm | 90.000 | 184.500 | 300.000 |
| FTE tương đương năm 3 | 27,3 | 55,9 | 90,9 |
| **NPV (12%, 3 năm)** | **−530** | **18.933** | **40.146** |
| **ROI (NPV / PV chi phí)** | **−3,3%** | **145,4%** | **339,9%** |

Đầu vào chính: 200.000 khách hàng SME VPBank **[TT M8]**; tỷ lệ cần tư vấn 15% / 20,5% / 25% (Cơ sở theo **[TT M1]**, Thấp/Cao **[GĐ]**); áp dụng 20/50/80% (Phụ lục B); tiết kiệm 2 / 3 / 4 giờ mỗi hồ sơ **[GĐ]**, đối chiếu mục tiêu giảm ≥30% của DBS **[TT M12]**; chi phí giờ 0,2266 triệu VND từ thu nhập bình quân 33,23 triệu/tháng **[TT M8]** và 1.760 giờ/FTE. Không tính thu nhập lãi hay phí bổ sung vì chưa có nguồn có ngày.

Lợi ích định tính cho ngân hàng: đề xuất nhất quán và giải thích được cho thẩm định; giảm hồ sơ đi lại nhờ danh sách giấy tờ theo phương án; giảm rủi ro cho vay lấp lỗ (D02, D04); đúng định hướng đánh giá dựa trên dòng tiền của Ngân hàng Nhà nước **[TT M6]** và định hướng AI của VPBank **[TT M8]**.

**Cho khách hàng SME**: biết sớm có thiếu tiền không, bao nhiêu, khi nào; thấy chi phí thật và nguồn trả nợ; được nêu phương án rẻ hơn vay khi có (N01, N02); được khuyên không vay khi khoản vay chỉ lấp lỗ. Lợi ích này không quy ra tiền trong mô hình.

## 9. Câu hỏi mở cho đội và ban tổ chức

1. Xác nhận bảng giấy tờ theo nguồn tài trợ (P09) với ban tổ chức qua kênh Q&A.
2. Dán URL của trang VPBank "Vay tín chấp cho doanh nghiệp vừa và nhỏ", trang Techcombank BusinessOne và trang C2FO vào `params.py` (hiện chỉ có tên trang và ngày đọc); lần này đội chưa kiểm lại ba trang đó.
3. Giờ RM As-Is 8 giờ và tiết kiệm 3 giờ mỗi hồ sơ là giả định; nên hỏi một RM SME thật để có số đối chiếu.
4. Có muốn thêm thu nhập bổ sung (khoản vay tăng thêm) vào mô hình không; nếu có cần nguồn có ngày cho tỷ lệ chuyển đổi và biên lãi.
5. Chọn có hay không nêu tỷ trọng GDP của SME trên slide; đội chưa có nguồn chính thức gần đây.

## Phụ lục — Nguồn thị trường dùng trong BRD

Chi tiết đầy đủ (con số chính xác, ngày đọc) ở `market-sources.md`.

| Mã | Nguồn | Ngày |
|---|---|---|
| M1 | FiinGroup, SMEs in Vietnam: Business Maturity & Access to Credit (Issue #03) | 08/2026 |
| M2 | Báo Đầu tư, dẫn số liệu Bộ Kế hoạch và Đầu tư | 27/02/2025 |
| M3 | Tạp chí Quản lý nhà nước, Nhu cầu được hỗ trợ tài chính của DNNVV | 25/02/2025 |
| M4 | VTV, Doanh nghiệp nhỏ và vừa — "Xương sống" của kinh tế tư nhân | 16/09/2025 |
| M5 | VnEconomy, Khó khăn lấp khoảng trống tài chính 24 tỷ USD (số liệu IFC, FiinGroup) | 24/07/2024 |
| M6 | Thời báo Ngân hàng, Dư nợ tín dụng DNNVV vượt 4,1 triệu tỷ đồng | 18/09/2026 |
| M7 | World Bank, Enterprise Surveys Viet Nam 2023 Country Profile | 2023 |
| M8 | VPBank, Báo cáo thường niên 2025 | 05/05/2026 |
| M9 | VPBank, thông cáo giảm 1,5% lãi suất cho vay | 21/10/2026 |
| M10 | VPBank, thấu chi hóa đơn trên Hilo | Không ghi ngày kết thúc |
| M11 | VPBank, gói tín dụng ưu đãi 10.000 tỷ cho SME | 17/08/2026–31/12/2026 |
| M12 | DBS newsroom, agentic AI cho tờ trình tín dụng | 19/08/2026 |
| M13–M15 | VPBank vay tín chấp SME; Techcombank BusinessOne; C2FO (dùng trong `params.py`) | Đội đọc 10–15/12/2026 |
