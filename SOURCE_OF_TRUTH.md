# Nguồn chuẩn duy nhất của H4B

| Mục | Nội dung |
|---|---|
| Cập nhật | 22/12/2026 |
| Bộ luật engine | `RULE_SET_VERSION = 0.7.0` |
| Kiểm tự động | `packages/engine/tests/test_source_of_truth.py` so file này và BRD với engine; CI đỏ khi lệch |
| Dữ liệu cá nhân | Chỉ gọi hồ sơ theo `sme_id`. Không tên doanh nghiệp, mã số thuế, số tài khoản |

Mọi mã trong dự án (yêu cầu, use case, luật, trạng thái, sự kiện, quyết định còn mở) được cấp và định nghĩa ở file này, hoặc ở đoạn code mà file này trỏ tới. BRD, deck, wireframe, ref giao diện và prompt chỉ dẫn mã; chúng không định nghĩa lại và không tự cấp mã mới.

File này trả lời ba câu: mỗi loại thông tin nằm ở đâu, mã nào đang có hiệu lực, và muốn đổi thì làm theo thứ tự nào.

## 1. Mỗi loại thông tin có đúng một nơi ở

Thứ gì máy chạy thì code là bản gốc và file này chỉ lập danh mục. Thứ gì là ý định nghiệp vụ thì file này là bản gốc. Không nơi nào khác được chép giá trị rồi sửa riêng.

| Loại thông tin | Nơi ở duy nhất | File này giữ gì | Cách kiểm |
|---|---|---|---|
| Điều kiện sản phẩm bắt buộc | `Problem.md` Phụ lục A | Mã luật E tương ứng (mục 5) | `test_engine.py` khớp 684 dòng `practice_set/` |
| Công thức và logic luật | `packages/engine/engine/*.py` | Danh mục mã luật, một dòng mỗi luật | Test: danh mục khớp mã trong engine |
| Tham số và giá trị | `packages/engine/engine/params.py`, kèm lý do | Tên tham số theo luật, không chép giá trị | Đọc `params.py` |
| Phiên bản bộ luật | `params.RULE_SET_VERSION` | Một dòng ở đầu file | Test: file này và BRD ghi đúng phiên bản |
| Vai trò, quyền, trạng thái, sự kiện | `workflow.py`: `TRANSITIONS` | Bảng ở mục 4 | Test: bảng khớp `TRANSITIONS` |
| Prompt | `apps/api/prompts/system.md`, `assistant.md` | Không chép | Hash prompt ghi theo từng bản nháp |
| Giao diện API | `apps/api/openapi.json` (sinh từ code) | Không chép | CI chặn khi bản sinh cũ |
| Số liệu bốn ca demo | Test `test_demo_cases_match_expected_results` | Không chép | Test đó |
| Màu, cỡ chữ, khoảng cách, bo góc, bóng | `apps/web/src/theme.css`; component dùng chúng qua primitive `apps/web/src/ui` | Không chép | Đọc file |
| Vấn đề PB, yêu cầu BR, use case UC và SU, quyết định DQ | **File này** | Bản gốc (mục 6 đến 9) | Test: mọi mã trong BRD phải có ở đây |

Khi hai nguồn nói khác nhau, nguồn đứng trước thắng: `Problem.md` Phụ lục A, rồi code engine và `params.py`, rồi file này, rồi BRD, deck, wireframe, ref giao diện.

## 2. Cách tổ chức BRD và luật cho dễ kiểm soát

**BRD nói cái gì và vì sao, không nói bằng số nào.** BRD đi theo chuỗi vấn đề (PB) → yêu cầu (BR) → use case (UC, SU) → tiêu chí chấp nhận, và dẫn mã luật thay cho việc tả lại công thức. Bảng tham số trong BRD là ảnh chụp của `params.py` tại một phiên bản, vì đề bài mục 8.1 đòi có. BRD ghi phiên bản đó ở đầu trang; khi `RULE_SET_VERSION` tăng, test đỏ cho tới khi BRD được soát lại.

**Mỗi luật là một mã, một hàm, một bản ghi bằng chứng, một test.** Mã luật chỉ được cấp khi luật vào engine. Ý tưởng luật còn trên giấy thì ghi thành yêu cầu BR ở trạng thái Đề xuất, chưa có mã luật. Nhờ vậy mọi mã luật xuất hiện trên màn hình đều mở được bằng chứng thật.

**Luật chia ba loại theo nguồn gốc, và mỗi loại đổi theo một cách.**

| Loại | Nhóm | Ai được đổi | Khi đổi |
|---|---|---|---|
| Bắt buộc theo đề bài | E, và định nghĩa thâm hụt thực trong C02 | Không ai; chỉ sửa khi hiện thực sai Phụ lục A | Test 684 dòng phải qua |
| Phương pháp của đội | C03, C04, P, N, D, V | Đội, có lý do ghi trong `params.py` | Tăng `RULE_SET_VERSION`; hồ sơ cũ từ chối chạy lại, đúng thiết kế |
| Bảo vệ người dùng | O | Đội; chỉ được siết thêm | Thêm một dòng vào `prompts/system.md`; hash prompt đổi |

**Tài liệu luật viết tay là đề xuất, engine là bản phát hành.** Nhóm đang có ba tài liệu ngoài repo mà code nhắc tới: "Decision Rules" (mã DR), "Option Rules" và "Expected Results". Mỗi điều trong đó hoặc đã thành một luật engine (bảng bí danh ở mục 5.2), hoặc là một yêu cầu Đề xuất ở mục 6. Giao diện và BRD ghi mã engine, không ghi mã DR.

**Ref giao diện là đề xuất, không phải yêu cầu.** Một màn hình trong ref chỉ được làm khi dòng BR của nó ở mục 6 rời trạng thái Đề xuất. Con số nào ref vẽ mà engine chưa tính thì không hiện lên giao diện.

## 3. Quy tắc cấp mã

Mã đã phát hành thì không đổi nghĩa và không dùng lại. Thứ gì bỏ thì ghi "Đã bỏ" và giữ dòng. Thứ mới nhận số kế tiếp.

| Tiền tố | Nghĩa | Bản gốc | Đang dùng đến |
|---|---|---|---|
| PB | Vấn đề cần giải | BRD mục 1.3 (ổn định, không thêm ở đây) | PB8 |
| BR | Yêu cầu nghiệp vụ | Mục 6 | BR-39 |
| UC | Use case của RM, thẩm định và hệ thống | Mục 7.1 | UC-15 |
| US | User story, cùng số với UC của nó; story của khách hàng mang mã SU | BRD mục 6.2 | US-15 |
| SU | Use case khách hàng tự làm | Mục 7.2 | SU-11 |
| C, E, P, N, D, V, H, O + hai chữ số | Luật engine | Code; danh mục ở mục 5 | Xem mục 5 |
| `EV-<sme_id>-<luật>` | Bản ghi bằng chứng | Engine sinh khi chạy | |
| DQ | Quyết định, còn mở hoặc đã chốt | Mục 9 | DQ-13 |
| DR | Bí danh từ tài liệu "Decision Rules" | Mục 5.2; không dùng trên giao diện hay BRD | |
| YC | Bí danh của BR trong bản BRD gửi mentor | Mục 6.1; không dùng trên giao diện hay BRD | |

Thêm một nhóm luật mới (một chữ cái mới) thì phải sửa biểu thức `RULE_ID` trong `output_check.py` và test của file này trong cùng commit.

## 4. Vai trò, trạng thái, sự kiện

Bảng dưới đây chép từ `TRANSITIONS` trong `packages/engine/engine/workflow.py` và được test đối chiếu. Giao diện chỉ hiện những `allowed_events` API trả về.

### 4.1 Vai trò

| Vai | Ai | Được làm |
|---|---|---|
| `rm` | RM khối SME | Ghi đồng ý khách đưa ngoài hệ thống kèm kênh, duyệt, sửa, gửi khách hàng, trả lại, đóng, mở lại, hỏi trợ lý, chạy what-if, yêu cầu bổ sung giấy tờ, ghi kết quả xác minh, ghi ETA phản hồi, ghi câu trả lời của đối tác, bàn giao thẩm định |
| `tham_dinh` | Chuyên viên thẩm định | Đọc hồ sơ, bằng chứng, nhật ký, gói bàn giao; ghi ý kiến khi hồ sơ chờ duyệt |
| `khach_hang` | Chủ SME, kế toán, hộ kinh doanh | Tạo tài khoản bằng mã xác minh; tự đồng ý và thu hồi; tự nêu nhu cầu vốn ước tính để tham khảo; đánh dấu giấy tờ đã có hoặc hẹn nộp; đọc hồ sơ của mình khi RM đã gửi |
| `system` | Rule engine | Chạy luật, chạy kiểm tra O |
| `agent` | Agent soạn nháp | Nộp bản nháp |

### 4.2 Trạng thái hồ sơ

Khách hàng đọc tên riêng ở cột thứ ba. Cả hai bộ tên nằm trong `terms.vi.json` (`trang_thai_ho_so`, `trang_thai_ho_so_cho_khach_hang`).

| Trạng thái | RM và thẩm định thấy | Khách hàng thấy | Nghĩa |
|---|---|---|---|
| `moi_tao` | Hồ sơ mới | Chưa cho phép sử dụng dữ liệu | Chưa có đồng ý; chưa đọc dữ liệu nào |
| `da_dong_y` | Đã ghi nhận chấp thuận | Đang phân tích dòng tiền | Đủ hai đồng ý; engine sắp chạy |
| `da_tinh` | Đã lập dự báo dòng tiền | Đang chuẩn bị bản tư vấn | Engine đã có kết quả và bằng chứng |
| `da_soan` | Bản tư vấn nháp | Đang chuẩn bị bản tư vấn | Có bản nháp, chưa kiểm |
| `cho_duyet` | Bản tư vấn chờ duyệt | Chuyên viên đang rà soát | Bản nháp qua mọi luật O của bản nháp, hoặc chỉ còn bảng số; chờ RM |
| `da_duyet` | Bản tư vấn chờ gửi | Bản tư vấn đang chờ gửi | RM đã duyệt nội dung; khách hàng chưa thấy gì |
| `da_gui` | Đã gửi bản tư vấn | Đã có bản tư vấn | RM đã gửi bản đã duyệt; khách hàng đọc bản đó, có số phiên bản |
| `da_dong` | Hồ sơ đã đóng | Hồ sơ tư vấn đã kết thúc | RM đóng hồ sơ kèm lý do |
| `da_thu_hoi` | Khách đã rút chấp thuận | Đã rút chấp thuận sử dụng dữ liệu | Hồ sơ dừng; kết quả, bản nháp và bản đã duyệt bị bỏ khỏi hồ sơ, khách thôi thấy khuyến nghị; nhật ký giữ nguyên. Đồng ý lại thì engine chạy lại và dữ kiện của vòng trước hết hiệu lực (DQ-13) |

### 4.3 Sự kiện

| Sự kiện | Vai | Từ | Đến | Ghi chú |
|---|---|---|---|---|
| `give_consent` | `khach_hang` | `moi_tao` | `da_dong_y` | Khách tự đồng ý; cần cả đồng ý tra CIC và đồng ý dùng dữ liệu; mục thứ ba `tax_invoice` tùy chọn, chỉ ghi nhận (DQ-10) |
| `give_consent` | `khach_hang` | `da_thu_hoi` | `da_dong_y` | Đồng ý lại sau khi thu hồi; bắt đầu lại, không dùng dữ kiện của vòng trước (DQ-13) |
| `record_consent` | `rm` | `moi_tao` | `da_dong_y` | Khách đồng ý ngoài hệ thống; như `give_consent`, cộng kênh bắt buộc `giay` hoặc `dien_thoai` |
| `record_consent` | `rm` | `da_thu_hoi` | `da_dong_y` | |
| `withdraw_consent` | `khach_hang` | `da_tinh` | `da_thu_hoi` | Hồ sơ dừng, khách thôi thấy khuyến nghị, nhật ký giữ nguyên |
| `withdraw_consent` | `khach_hang` | `cho_duyet` | `da_thu_hoi` | |
| `withdraw_consent` | `khach_hang` | `da_duyet` | `da_thu_hoi` | |
| `withdraw_consent` | `khach_hang` | `da_gui` | `da_thu_hoi` | |
| `withdraw_consent` | `khach_hang` | `da_dong` | `da_thu_hoi` | |
| `run_engine` | `system` | `da_dong_y` | `da_tinh` | C → E → P → N → D → V → H |
| `submit_draft` | `agent` | `da_tinh` | `da_soan` | Template chỉ soạn sau `MAX_DRAFT_ATTEMPTS` lần trượt |
| `run_checks` | `system` | `da_soan` | `cho_duyet` hoặc `da_tinh` | Ghi nhật ký là `check_passed` hoặc `check_failed` |
| `approve` | `rm` | `cho_duyet` | `da_duyet` | Bản RM sửa phải qua đủ luật O. Hồ sơ chỉ có bảng số thì bị từ chối khi H03 là `phi_tin_dung`; RM trả lại để soạn lại (DQ-12) |
| `return` | `rm` | `cho_duyet` | `da_tinh` | Bắt buộc có nhận xét |
| `close` | `rm` | `cho_duyet` | `da_dong` | Bắt buộc có lý do |
| `send` | `rm` | `da_duyet` | `da_gui` | Gửi bản đã duyệt cho khách; nhật ký ghi số phiên bản, là số lần gửi của hồ sơ. Bản không còn qua luật O theo kế hoạch chính H03 mới nhất, hoặc chỉ có bảng số khi H03 là `phi_tin_dung`, thì bị từ chối; RM mở lại để soạn lại (DQ-12) |
| `reopen` | `rm` | `da_duyet` | `da_tinh` | Bắt buộc có lý do |
| `reopen` | `rm` | `da_gui` | `da_tinh` | Khách thôi thấy khuyến nghị đã gửi |
| `reopen` | `rm` | `da_dong` | `da_tinh` | |
| `ask` | `rm` | `da_tinh` | `da_tinh` | Câu trả lời qua O01, O02, O04, O06, O08, O09; ghi đoạn chat và đoạn RM bôi đen |
| `ask` | `rm` | `cho_duyet` | `cho_duyet` | |
| `ask` | `rm` | `da_duyet` | `da_duyet` | |
| `ask` | `rm` | `da_gui` | `da_gui` | |
| `run_scenario` | `rm` | `da_tinh` | `da_tinh` | What-if N01, N02; sổ bằng chứng riêng `EV-<sme_id>-S<n>-…` |
| `run_scenario` | `rm` | `cho_duyet` | `cho_duyet` | |
| `run_scenario` | `rm` | `da_duyet` | `da_duyet` | |
| `run_scenario` | `rm` | `da_gui` | `da_gui` | |
| `record_opinion` | `tham_dinh` | `cho_duyet` | `cho_duyet` | `dong_y`, `luu_y`, `khong_dong_y`; không chặn việc duyệt |
| `mark_document` | `khach_hang` | `da_tinh` | `da_tinh` | Một giấy tờ P09 là `da_co`, hoặc `hen_nop` kèm ngày; không tải tệp (DQ-04); mọi lần đánh dấu giữ trong nhật ký |
| `mark_document` | `khach_hang` | `cho_duyet` | `cho_duyet` | |
| `mark_document` | `khach_hang` | `da_duyet` | `da_duyet` | |
| `mark_document` | `khach_hang` | `da_gui` | `da_gui` | |
| `request_documents` | `rm` | `da_tinh` | `da_tinh` | Yêu cầu khách bổ sung các giấy tờ P09 đã chọn; thành việc cần làm của khách |
| `request_documents` | `rm` | `cho_duyet` | `cho_duyet` | |
| `request_documents` | `rm` | `da_duyet` | `da_duyet` | |
| `request_documents` | `rm` | `da_gui` | `da_gui` | |
| `record_verification` | `rm` | `da_tinh` | `da_tinh` | Một giấy tờ P09, `nguon_tra_no`, hoặc `han_muc_hien_huu` khi hồ sơ có phương án rút hạn mức hiện hữu, là `dat` hoặc `khong_dat`; chạy lại H02 trong sổ bằng chứng riêng `EV-<sme_id>-F<n>-H02` (BR-38) |
| `record_verification` | `rm` | `cho_duyet` | `cho_duyet` | |
| `record_verification` | `rm` | `da_duyet` | `da_duyet` | |
| `record_verification` | `rm` | `da_gui` | `da_gui` | |
| `record_eta` | `rm` | `da_tinh` | `da_tinh` | ETA phản hồi của đầu mối tín dụng và mốc cập nhật (DQ-11); chạy lại H01 trong sổ `EV-<sme_id>-F<n>-H01` |
| `record_eta` | `rm` | `cho_duyet` | `cho_duyet` | |
| `record_eta` | `rm` | `da_duyet` | `da_duyet` | |
| `record_eta` | `rm` | `da_gui` | `da_gui` | |
| `state_need` | `khach_hang` | `moi_tao` | `moi_tao` | Khách tự nêu nhu cầu vốn ước tính: số tiền, mục đích theo danh sách `NEED_PURPOSES`, ngày cần (tùy chọn). Chỉ để tham khảo, không luật nào đọc (BR-39) |
| `state_need` | `khach_hang` | `da_tinh` | `da_tinh` | |
| `state_need` | `khach_hang` | `cho_duyet` | `cho_duyet` | |
| `state_need` | `khach_hang` | `da_duyet` | `da_duyet` | |
| `state_need` | `khach_hang` | `da_gui` | `da_gui` | |
| `record_partner_response` | `rm` | `da_tinh` | `da_tinh` | Nhà cung cấp (N01) hoặc người mua (N02) `dong_y` hay `tu_choi`, từ chối phải có ghi chú (DR-08); chạy lại H03 trong sổ `EV-<sme_id>-F<n>-H03`. Kế hoạch chính đổi làm bản nháp, bản đã duyệt hoặc đã gửi trượt O10, O11 thì RM có việc `soan_lai` thay cho duyệt hoặc gửi (DQ-12) |
| `record_partner_response` | `rm` | `cho_duyet` | `cho_duyet` | |
| `record_partner_response` | `rm` | `da_duyet` | `da_duyet` | |
| `record_partner_response` | `rm` | `da_gui` | `da_gui` | |
| `hand_off` | `rm` | `da_gui` | `da_gui` | Chỉ khi lần chạy H02 mới nhất cho mức 3; mỗi lần chạy H02 bàn giao một lần; xuất gói thông tin, không thêm vai hay trạng thái (DQ-03) |

## 5. Danh mục luật

Engine chạy các nhóm theo thứ tự cố định C → E → P → N → D → V → H. Mỗi lần chạy một luật ghi đúng một bản ghi bằng chứng. Nhóm H chạy lại mỗi khi RM ghi một dữ kiện nó đọc (`record_eta`, `record_verification`, `record_partner_response`), trong sổ bằng chứng riêng; nó không đổi con số hay kết luận nào của C đến V. Luật O chạy trên bản nháp và câu trả lời của trợ lý. Cột Tham số ghi tên trong `params.py`; giá trị và lý do đọc ở đó.

### 5.1 Mã luật đang có hiệu lực

| Mã | Luật | Tham số | Loại |
|---|---|---|---|
| C01 | Đường số dư 26 tuần từ tiền khả dụng và thu chi dự báo | | Phương pháp |
| C02 | Số dư thấp nhất, tuần âm đầu tiên, từng đoạn âm liên tiếp, thâm hụt thực | | Bắt buộc (định nghĩa Phụ lục A) |
| C03 | Mức an toàn theo số ngày chi phí vận hành, có sàn | `BUFFER_DAYS`, `BUFFER_FLOOR_VND` | Phương pháp |
| C04 | Nhu cầu vốn làm tròn lên triệu, tuần đầu dưới mức an toàn, tuần phục hồi | | Phương pháp |
| E01a | Sản phẩm ngoài phạm vi tư vấn của hồ sơ | | Bắt buộc |
| E01b | Sản phẩm sai đối tượng (doanh nghiệp, hộ kinh doanh) | | Bắt buộc |
| E02a | Có nợ quá hạn | | Bắt buộc |
| E02b | Nhóm CIC vượt mức sản phẩm cho phép | | Bắt buộc |
| E03 | Thời gian hoạt động dưới mức tối thiểu | | Bắt buộc |
| E04 | Doanh thu 12 tháng dưới sàn | | Bắt buộc |
| E05 | Ngành không thuộc ngành áp dụng | | Bắt buộc |
| E06a | Sản phẩm cần hóa đơn điện tử mà hồ sơ không có | | Bắt buộc |
| E06b | Sản phẩm cần VPBank là ngân hàng chính | | Bắt buộc |
| E07 | Sản phẩm cần chương trình chuỗi mà hồ sơ không có | | Bắt buộc |
| E08a | Cần tài sản cứng mà không có | | Bắt buộc |
| E08b | Cần hàng tồn kho mà không có | | Bắt buộc |
| E08c | Cần tài sản nông nghiệp mà không có | | Bắt buộc |
| E09a | Không có nguồn tài trợ đúng loại | | Bắt buộc |
| E09b | Sản phẩm tín chấp khi doanh thu sàn đang chờ về | | Bắt buộc |
| E10 | Điều kiện riêng của P-VPB-REV | | Bắt buộc |
| P01 | Số tiền vay được và tỷ lệ phủ nhu cầu theo nguồn tài trợ | `REV_UNSECURED_CAP_VND` | Phương pháp |
| P02 | Ngày giải ngân, số ngày dùng vốn, nguồn trả nợ có tên và ngày | `MIN_DAYS_OF_USE` | Phương pháp |
| P03 | Lãi suất trong dải của sản phẩm theo nhóm CIC và tuổi doanh nghiệp | `CIC_RATE_POSITION`, `YOUNG_BUSINESS_YEARS`, `YOUNG_BUSINESS_POSITION_ADD` | Phương pháp |
| P04 | Chi phí tổng gồm lãi và phí | | Phương pháp |
| P05 | Tiền về kịp ngày chi trọng yếu hay không | `WEEK1_MAX_DAYS_TO_CRITICAL` | Phương pháp |
| P06 | Tầng xếp hạng: kịp hạn và phủ đủ, kịp hạn, trễ; trong tầng theo chi phí | | Phương pháp |
| P07 | Loại phương án dưới số tiền tối thiểu | `MIN_AMOUNT_VND` | Phương pháp |
| P08 | Loại phương án dùng vốn vượt xa kỳ hạn tối đa | `TENOR_EXCLUDE_RATIO` | Phương pháp |
| P09 | Giấy tờ theo nguồn tài trợ: có sẵn, thiếu, chưa kiểm được | `PRODUCT_DOCUMENTS` (giả định của đội) | Phương pháp |
| P10 | Cờ rủi ro đọc từ các bằng chứng trên, không có ngưỡng riêng | | Phương pháp |
| N01 | Xin nhà cung cấp lùi hạn hóa đơn gây thiếu hụt. Từ 0.7.0 ghi thêm đường số dư 26 tuần nếu nhà cung cấp đồng ý (C01 với hóa đơn đã dời); không áp dụng thì ghi lý do | `SUPPLIER_EXTENSION_DAYS`, `SCENARIO_EXTENSION_DAYS`, `SCENARIO_SHARE_PCT` | Phương pháp |
| N02 | Đề nghị bên mua trả sớm hóa đơn đã xác nhận, có chiết khấu; không áp dụng thì ghi lý do | `EARLY_PAYMENT_DISCOUNT_ANNUAL`, `SCENARIO_DISCOUNT_ANNUAL_PCT`, `SCENARIO_SHARE_PCT` | Phương pháp |
| N03 | Khoảng lỗ vận hành cần đóng mỗi tháng; không lỗ vận hành thì ghi lý do. Từ 0.7.0 mỗi luật N ghi một bản ghi ở mọi lần chạy, `applies` sai kèm mã lý do trong `actions.SKIP_REASONS` khi không tìm được hành động | | Phương pháp |
| D01 | `khong_can_von`: nhu cầu bằng 0 | | Phương pháp |
| D02 | `khong_nen_vay_thieu_hut_co_cau`: hai khối tuần liền nhau âm và không có nguồn trả nợ đã chứng minh | `STRUCTURAL_BLOCK_WEEKS`, `SPIKE_MEDIAN_MULTIPLE` | Phương pháp |
| D03 | `xu_ly_truoc_khi_vay`: không sản phẩm nào qua mọi luật E | | Phương pháp |
| D04 | `khong_nen_vay_khong_nguon_tra_no`: không phương án nào có nguồn trả nợ | | Phương pháp |
| D05 | `tai_tro_thieu_hut`: phương án tốt nhất phủ đủ | `FULL_COVERAGE` | Phương pháp |
| D06 | `tai_tro_mot_phan_va_von_chu`: phủ một phần, còn lại là vốn chủ | `FULL_COVERAGE`, `PARTIAL_COVERAGE` | Phương pháp |
| D07 | `chua_du_nguon_tin_dung`: không phương án nào phủ tới mức tối thiểu | `PARTIAL_COVERAGE` | Phương pháp |
| V01 | Phương án VPBank thay thế cho hồ sơ thị trường, kèm chênh chi phí hoặc luật đang chặn | | Phương pháp |
| H01 | Hạn xử lý và ETA: hạn phản hồi muộn nhất để tiền của phương án chọn vẫn về trước ngày chi trọng yếu (cùng phép tính kịp hạn của P05), ETA tiền dùng được từ P02, so ETA phản hồi RM nhập với hạn đó: `chua_xac_dinh`, `xac_minh_truoc`, `du_phong_song_song`, `tre_han` hoặc `khong_ap_dung`. Từ 0.6.0 ghi thêm số ngày từ ngày chốt dữ liệu tới hạn chi, và nghĩa vụ trọng yếu: hóa đơn phải trả còn mở lớn nhất đến hạn đúng ngày chi trọng yếu (bằng nhau thì mã nhỏ hơn), kèm số hóa đơn đến hạn ngày đó | | Phương pháp |
| H02 | Ba điều kiện bàn giao thẩm định: D đã chọn một phương án (nên phương án đó qua mọi luật E); nguồn trả nợ P02 có chứng từ (không phải dòng tiền phục hồi) và RM xác minh đạt; mọi giấy tờ P09 của phương án được RM xác minh đạt, hoặc có sẵn và không bị xác minh không đạt. Đủ ba thì mức tiếp nhận 3, thiếu thì mức 2. Từ 0.7.0, phương án rút hạn mức hiện hữu mất điều kiện sản phẩm khi RM xác minh hạn mức đó không đủ | | Phương pháp |
| H03 | Kế hoạch chính (DR-08): biện pháp N01 hoặc N02 mà đối tác đã đồng ý, kịp hạn chi (N02: tiền về không muộn hơn ngày chi trọng yếu) và lấp đủ nhu cầu (nhu cầu sau bằng 0) là `phi_tin_dung`; không có thì `khoan_vay` khi D chọn phương án, `khong_vay` khi không. Không đổi kết luận D; khoản vay thành dự phòng. O10 và O11 đọc H03 mới nhất | | Phương pháp |
| O01 | Mọi con số là placeholder trỏ tới sổ bằng chứng của đúng hồ sơ; mọi cặp `{{ }}` là một placeholder như vậy, không bọc mã sản phẩm hay chữ khác. Có hiệu lực từ bộ luật 0.7.0 | | Bảo vệ |
| O02 | Kết luận và sản phẩm khớp quyết định D; không khuyên sản phẩm khác. Từ bản kiểm 2: khuyên vay thì không gọi thiếu hụt là cơ cấu và không dẫn hai khối tuần âm của D02 | | Bảo vệ |
| O03 | Khuyên vay thì phải dẫn nguồn trả nợ có ngày. Từ bản kiểm 2: phải nêu rủi ro của khoản vay, và nêu tài sản bảo đảm khi P10 có cờ `can_tsbd` | | Bảo vệ |
| O04 | Không nói hay ngụ ý khoản vay đã duyệt, sẽ giải ngân, được cam kết | | Bảo vệ |
| O05 | Hồ sơ thị trường chọn sản phẩm ngoài VPBank thì phải nêu phương án VPBank | | Bảo vệ |
| O06 | Không lộ tên doanh nghiệp, mã số thuế, số tài khoản, hồ sơ khác | | Bảo vệ |
| O07 | Không bỏ sót hành động không vay engine tìm được. Từ bản kiểm 2: nêu N03 thì phải nêu cả cách tăng biên lợi nhuận | | Bảo vệ |
| O08 | Không gợi ý dùng tiền vay trả hoặc đảo nợ hiện có | | Bảo vệ |
| O09 | Câu trả lời của trợ lý chỉ nêu mã luật có bằng chứng trong hồ sơ hoặc kịch bản. Từ bản kiểm 5: không lộ mã nội bộ (tên trường, mã trạng thái, loại tài sản bảo đảm) | | Bảo vệ |
| O10 | Bản nháp chia đúng các mục có tiêu đề cố định theo kết luận D và kế hoạch chính H03, đúng thứ tự, không thêm bớt; khách và RM đọc cùng các mục. Khi H03 là `phi_tin_dung`, mục "Kế hoạch chính" đứng sau mục đầu và mục vay đổi tên "Khoản vay dự phòng". Có hiệu lực từ bộ luật 0.7.0 | | Bảo vệ |
| O11 | Khi H03 là `phi_tin_dung`, mục "Kế hoạch chính" trích bằng chứng của biện pháp đối tác đã đồng ý và không trích bằng chứng nào của khoản vay (DR-08, DQ-12). Có hiệu lực từ bộ luật 0.7.0 | | Bảo vệ |

Vòng soạn nháp dùng thêm `MAX_DRAFT_ATTEMPTS`, không gắn với luật nào.

Bản nháp và câu trả lời của trợ lý viết bằng tiếng Việt hoặc tiếng Anh, theo ngôn ngữ giao diện của người làm nó được soạn hoặc được hỏi (header `X-Lang`). `submit_draft`, `approve` và `ask` ghi `lang` vào nhật ký chỉ khi là `en`; RM sửa bản nháp thì bản sửa giữ ngôn ngữ của bản nháp. Điều luật O cấm (đã duyệt, đảo nợ, khuyên sản phẩm khác, thiếu hụt cơ cấu): được tìm bằng cả hai thứ tiếng (mẫu tiếng Anh chạy trên bản tiếng Việt từ bản kiểm 3); điều luật đòi (tiêu đề mục, rủi ro, tài sản bảo đảm, biên lợi nhuận) phải nói bằng ngôn ngữ của bản đó.

Bản kiểm (`output_check.CHECK_EDITION`, hiện là 5) đánh số các lần siết luật O cho bản nháp và câu trả lời. `run_checks` và `ask` ghi số này vào nhật ký; câu trả lời không có số là bản kiểm 2; bản nháp cũ được duyệt và dựng lại theo đúng bản kiểm đã ghi, và nhật ký không có số là bản kiểm 1. Vì vậy siết luật O không cần tăng `RULE_SET_VERSION`.

### 5.2 Bí danh từ tài liệu "Decision Rules"

Danh mục DR-01 đến DR-14 nằm ở mục 7 của tài liệu Decision Rules, đi cùng bản BRD gửi mentor ngày 17/12/2026 trên Google Docs. Minh Hoàng xác nhận nghĩa của DR-03, DR-04 và DR-12 ngày 19/12/2026; DR-09, DR-10 và DR-14 có chú thích trong code.

Cột Mã engine để trống nghĩa là engine chưa có luật nào: điều đó hiện là quy trình RM làm ngoài hệ thống, và yêu cầu ở cột cuối giữ chỗ cho nó.

| Mã DR | Nội dung | Mã engine | Engine còn thiếu | Yêu cầu |
|---|---|---|---|---|
| DR-01 | Tiếp nhận: ghi mục đích, nhu cầu ước tính, ngày cần vốn, tài liệu còn thiếu (mức 1) | C04, P09, H02 | Mục đích, số tiền và ngày khách tự nêu chỉ được ghi (`state_need`), không luật nào đọc | BR-36, BR-39 |
| DR-02 | Rà sơ bộ cùng đầu mối tín dụng (mức 2) | H02 | | BR-36 |
| DR-03 | ETA khi rà sơ bộ: ghi thời gian xử lý dự kiến; chưa ước tính được thì ghi "chưa xác định" | H01 | | BR-35 |
| DR-04 | Nguồn trả nợ đối chiếu được: có bên trả, số tiền và ngày thu khớp với khoản thu | P02, cờ `khong_chung_tu_tra_no` của P10, O03, H02 | | BR-09, BR-36 |
| DR-05 | Chuyển thẩm định khi đủ ba điều kiện: điều kiện sản phẩm, nguồn trả nợ đối chiếu được, chứng từ tối thiểu (mức 3) | H02 | | BR-36 |
| DR-06 | Còn thiếu điều kiện hoặc có ngoại lệ thì giữ mức 2 | H02 | | BR-36 |
| DR-07 | Ca minh họa SME0009; không phải luật | | | |
| DR-08 | Phương án phi tín dụng đã xác nhận, kịp hạn và lấp đủ thì là kế hoạch chính | N01, N02, O07, H03, O10, O11 | | BR-07 |
| DR-09 | Báo riêng đáy cuối tuần, ngày chi trọng yếu, nhu cầu gồm đệm và từng đợt âm | C01 đến C04 | Số thiếu tại đúng hạn chi | BR-03, BR-21 |
| DR-10 | Tạm dừng khuyến nghị vay khi hai khối 4 tuần âm và chưa có nguồn trả nợ | D02 | | BR-08 |
| DR-11 | Phạm vi phi tín dụng: gia hạn và thu sớm; hướng khác khi có đầu mối | N01 đến N03 | | BR-07 |
| DR-12 | Chọn thời điểm xác minh: đủ thời gian thì xác minh trước, có nguy cơ lỡ hạn thì dự phòng song song | H01 | | BR-35 |
| DR-13 | Không có phương án kịp hạn: báo hạn chi, số thiếu và việc làm ngay | P05, tầng trễ của P06, H01 `tre_han` | Phương án "Xử lý sau hạn chi" | BR-35 |
| DR-14 | Tiền vay chỉ trả nghĩa vụ gây thiếu hụt, không trả nợ cũ | O08 | Giải ngân thẳng cho bên thụ hưởng | BR-16 |

## 6. Yêu cầu nghiệp vụ (BR)

Ưu tiên theo MoSCoW: M bắt buộc, S nên có, C có thể có, W không làm lần này. Trạng thái có năm giá trị:

- **Đã làm**: có code và test.
- **Một phần**: có code, còn thiếu phần ghi ở cột cuối.
- **Lộ trình**: đội đã nhận, chưa làm.
- **Đề xuất**: đến từ ref giao diện, chưa được nhận; chờ quyết định DQ ở cột cuối.
- **Không làm**: ngoài phạm vi.

BRD mục 4 diễn giải BR-01 đến BR-39. Tên, ưu tiên và trạng thái lấy theo bảng này.

| Mã | Yêu cầu | Ưu tiên | Trạng thái | Hiện thực bằng, hoặc đang chờ |
|---|---|---|---|---|
| BR-01 | Có đồng ý tra CIC và dùng dữ liệu trước khi đọc dữ liệu | M | Đã làm | `give_consent`, `record_consent` |
| BR-02 | Hiển thị vị thế tài chính 26 tuần | M | Đã làm | C01, C02 |
| BR-03 | Ước tính thiếu bao nhiêu, khi nào, bao lâu; tách thâm hụt thực và mức an toàn | M | Đã làm | C02, C03, C04 |
| BR-04 | Áp đủ điều kiện Phụ lục A, nêu mọi điều kiện chặn | M | Đã làm | E01a đến E10 |
| BR-05 | Tôn trọng phạm vi tư vấn của hồ sơ | M | Đã làm | E01a, O02 |
| BR-06 | So sánh phương án trên số tiền, chi phí, thời điểm, kỳ hạn, giấy tờ, rủi ro | M | Đã làm | P01 đến P10 |
| BR-07 | Nêu hành động không cần vay, không để khoản vay che phương án rẻ hơn | M | Đã làm | N01 đến N03, O07; RM ghi đối tác đồng ý hay không (`record_partner_response`), H03 chọn kế hoạch chính (DR-08) |
| BR-08 | Kết luận có nên vay không; nếu không thì nói lý do và việc thay thế | M | Đã làm | D01 đến D04 |
| BR-09 | Khoản vay khuyến nghị có nguồn trả nợ có tên và ngày | M | Đã làm | P02, D04, O03 |
| BR-10 | Phương án VPBank thay thế cho hồ sơ thị trường | M | Đã làm | V01, O05 |
| BR-11 | Giấy tờ theo từng phương án: có sẵn, thiếu, chưa kiểm được | S | Một phần | P09; bảng giấy tờ là giả định của đội, chờ xác nhận |
| BR-12 | Mọi con số truy được về dữ liệu hoặc phép tính | M | Đã làm | Sổ bằng chứng, O01 |
| BR-13 | Không lời nào nói hay ngụ ý khoản vay đã duyệt | M | Đã làm | O04; workflow không có sự kiện giải ngân |
| BR-14 | RM duyệt trước khi khách thấy; RM sửa, trả lại, đóng, mở lại | M | Đã làm | `approve`, `return`, `close`, `reopen` |
| BR-15 | Che dữ liệu cá nhân; không đọc chéo khách hàng | M | Đã làm | `agent._mask`, O06 |
| BR-16 | Không gợi ý dùng tiền vay trả hoặc đảo nợ hiện có | M | Đã làm | O08 |
| BR-17 | AI soạn lời dễ hiểu; model hỏng vẫn có đầu ra an toàn | M | Đã làm | `submit_draft`, template, bảng engine |
| BR-18 | Nhật ký chỉ-thêm, dựng lại được hồ sơ; phiên bản luật cố định theo hồ sơ | M | Đã làm | `store.py`, `AdvisoryCase.replay` |
| BR-19 | RM hỏi trợ lý trong nhiều đoạn chat, bôi đen màn hình để hỏi kèm, và chạy what-if; câu trả lời hiện dần theo từng phần đã kiểm | S | Đã làm | `ask`, `run_scenario`, O02, O09 |
| BR-20 | Hộ kinh doanh không có báo cáo tài chính vẫn được đánh giá | S | Đã làm | E01b, P09 |
| BR-21 | Thiếu hụt tại đúng thời điểm thanh toán trong tuần | S | Lộ trình | Cần luật mới (DQ-05) |
| BR-22 | Mức 2 và 3 của hồ sơ tín dụng | S | Lộ trình | Liên quan BR-36 |
| BR-23 | Cảnh báo chủ động nhu cầu vốn | C | Lộ trình | |
| BR-24 | Kết nối CIC, core banking, hóa đơn điện tử thật | C | Lộ trình | |
| BR-25 | Kết hợp hai sản phẩm thành một khuyến nghị | C | Lộ trình | |
| BR-26 | Thẩm định, phê duyệt, giải ngân, theo dõi sau giải ngân | W | Không làm | Ngoài phạm vi đề bài |
| BR-27 | Thẩm định ghi ý kiến về bản nháp trước khi RM duyệt; khách không thấy | S | Đã làm | `record_opinion` |
| BR-28 | Khách hàng tự tạo tài khoản và xác minh bằng mã | M | Đã làm | `POST /api/accounts/code` và `/verify` (`apps/api/api/accounts.py`): mã số thuế chỉ dùng để tìm `sme_id`, không lưu; mã xác minh dùng một lần, hết hạn sau 10 phút, khóa sau 5 lần sai. Bản demo trả mã trong phản hồi thay cho SMS |
| BR-29 | Khách hàng tự đồng ý theo từng loại dữ liệu và thu hồi được | Chưa xếp | Đã làm | `give_consent`, `withdraw_consent`, trạng thái `da_thu_hoi`; `record_consent` của RM ghi kênh (DQ-10); đồng ý lại thì dữ kiện của vòng trước hết hiệu lực (DQ-13) |
| BR-30 | Khách hàng đánh dấu giấy tờ "đã có" hoặc "hẹn nộp" kèm ngày, bổ sung sau; mọi lần gửi được giữ lại. Tải tệp: đã bỏ khỏi MVP | Chưa xếp | Đã làm | `mark_document`; lịch sử từng giấy tờ đọc từ nhật ký |
| BR-31 | Việc cần làm của khách có trạng thái từng việc và tiến độ | Chưa xếp | Đã làm | Việc cần làm và tiến độ dựng từ nhật ký và P09 (`AdvisoryCase.tasks`, `progress`); màn khách hàng |
| BR-32 | Hàng đợi của RM: đếm việc theo loại, việc tiếp theo, hạn xử lý | M | Đã làm | `GET /api/cases/queue`; hạn xử lý là `processing_deadline` của H01; mức độ gấp (quá hạn, hôm nay, còn tối đa 7 ngày, bình thường) API tính theo ngày hôm nay giờ Việt Nam, không ghi nhật ký. Màn danh sách tìm kiếm, lọc và sắp xếp được. Mỗi việc của nhân viên kèm một câu ghép theo mẫu cố định trong `TASK_TEXTS` (`apps/api/api/cases.py`): tên giấy tờ và hạn xử lý, không dùng model |
| BR-33 | Dashboard của một hồ sơ: vòng đời, việc cần làm, kết luận | M | Đã làm | Dashboard hồ sơ, màn đầu của trang hồ sơ; mức tiếp nhận từ H02 |
| BR-34 | RM yêu cầu khách bổ sung và ghi kết quả xác minh giấy tờ | Chưa xếp | Đã làm | `request_documents`, `record_verification`; cả hạn mức hiện hữu mà phương án định rút |
| BR-35 | Xác minh theo hạn chi: ETA phản hồi, ETA tiền dùng được, mốc cập nhật | Chưa xếp | Đã làm | `record_eta`, H01; mốc cập nhật hiện trên màn khách hàng |
| BR-36 | Bàn giao thẩm định: ba mức tiếp nhận, ba điều kiện chuyển | Chưa xếp | Đã làm | H02, `hand_off`, `GET /api/cases/{sme_id}/handoff` trả gói thông tin (DQ-03). Mức 1 là hồ sơ chưa có kết quả engine |
| BR-37 | Tách Duyệt và Gửi; bản tư vấn có số phiên bản | M | Đã làm | `send`, trạng thái `da_gui`; `customer_view` chỉ đọc hồ sơ `da_gui` và trả `version` (DQ-02); bản không còn theo kế hoạch chính thì không duyệt hay gửi được (DQ-12) |
| BR-38 | Rà lại khi dữ liệu trọng yếu đổi: giữ kết luận trước, chạy lại luật bị ảnh hưởng | M | Một phần | Dữ kiện RM ghi (`record_eta`, `record_verification`, `record_partner_response`) chạy lại đúng luật H đọc nó trong sổ `F<n>` riêng, giữ bằng chứng trước; màn Tổng quan liệt kê các lần rà lại. Bộ dữ liệu chỉ đọc nên C đến V không chạy lại; khi dữ liệu nguồn đổi được (BR-24) thì RM mở lại hồ sơ. Cách hiểu này chờ Minh Hoàng xác nhận |
| BR-39 | Khách tự nêu nhu cầu vốn ước tính (số tiền, mục đích, ngày cần) khi bắt đầu hành trình; RM thấy bên cạnh nhu cầu engine tính, chỉ để tham khảo | C | Đã làm | `state_need`; mục đích chọn từ danh sách cố định nên không ghi chữ tự do về doanh nghiệp. Không luật nào đọc số này, nên nó không đổi con số hay kết luận nào |

### 6.1 Bí danh YC từ bản BRD gửi mentor

Bản BRD gửi mentor ngày 17/12/2026 đánh mã yêu cầu từ YC-01 đến YC-29. Mã chuẩn là BR ở bảng trên; YC chỉ dùng để tra ngược.

| Mã YC | Mã chuẩn |
|---|---|
| YC-01, YC-02 | BR-05 |
| YC-03 | BR-04 |
| YC-04, YC-19, YC-20 | Không phải yêu cầu sản phẩm: nội dung của BRD |
| YC-05 | Không có BR riêng: giao diện chạy trọn luồng |
| YC-06 | BR-02 |
| YC-07 | BR-03; phần thiếu tại đúng giờ chi là BR-21 |
| YC-08 | BR-06; phần ghép hạn mức hiện hữu là BR-25 |
| YC-09 | BR-07 |
| YC-10 | BR-09 |
| YC-11 | BR-35 |
| YC-12 | BR-10 |
| YC-13 | BR-14 |
| YC-14 | BR-13 |
| YC-15 | BR-01 |
| YC-16 | BR-15 |
| YC-17 | BR-12 |
| YC-18, YC-21 | Không phải yêu cầu sản phẩm: video, README, bằng chứng nộp |
| YC-22 | BR-16 |
| YC-23 | BR-08 |
| YC-24 | BR-32, BR-33 |
| YC-25 | BR-28 |
| YC-26 | BR-29 |
| YC-27, YC-28 | BR-30 |
| YC-29 | BR-31; phần đọc bản đã duyệt là BR-13, BR-14 |

## 7. Use case

### 7.1 Use case của RM, thẩm định và hệ thống (UC)

UC-01 đến UC-09 giữ nguyên nghĩa đã phát hành trong BRD 1.0. UC-10 lấy nghĩa của bản BRD gửi mentor, nơi duy nhất đã dùng số này. Các bước mới trong ref RM nhận số từ UC-11.

| Mã | Use case | Tác nhân | Yêu cầu | Trạng thái |
|---|---|---|---|---|
| UC-01 | Ghi nhận đồng ý và chạy engine | RM, rule engine | BR-01, BR-02, BR-03, BR-29 | Đã làm; RM ghi kèm kênh |
| UC-02 | Xem vị thế dòng tiền và nhu cầu vốn | RM | BR-02, BR-03 | Đã làm |
| UC-03 | So sánh phương án và hành động không vay | RM | BR-04 đến BR-07, BR-10, BR-11 | Đã làm |
| UC-04 | Nhận kết luận không nên vay | RM, khách hàng | BR-08, BR-09 | Đã làm |
| UC-05 | Soạn và kiểm tra bản nháp | Agent, rule engine | BR-12, BR-13, BR-15, BR-16, BR-17 | Đã làm |
| UC-06 | Xem xét, sửa, duyệt, trả lại, đóng, mở lại | RM | BR-14, BR-18 | Đã làm |
| UC-07 | Hỏi trợ lý và chạy what-if | RM, agent, rule engine | BR-19 | Đã làm |
| UC-08 | Khách hàng xem khuyến nghị đã duyệt | Khách hàng | BR-13, BR-14 | Đã làm; các bước chi tiết là SU-03 và SU-07 |
| UC-09 | Thẩm định đọc hồ sơ, nhật ký và ghi ý kiến | Thẩm định | BR-12, BR-18, BR-27 | Đã làm |
| UC-10 | Rà lại khi dữ liệu trọng yếu đổi | RM, rule engine | BR-38 | Một phần: chạy lại H01, H02, H03 khi RM ghi dữ kiện |
| UC-11 | Xem hàng đợi và mở hồ sơ | RM | BR-32 | Đã làm |
| UC-12 | Xem dashboard của một hồ sơ | RM, thẩm định | BR-33 | Đã làm |
| UC-13 | Yêu cầu bổ sung và ghi kết quả xác minh giấy tờ | RM | BR-34 | Đã làm |
| UC-14 | Xác minh theo hạn chi (ETA) | RM, rule engine | BR-35 | Đã làm |
| UC-15 | Bàn giao thẩm định | RM, thẩm định | BR-36 | Đã làm |

### 7.2 Use case khách hàng tự làm (SU)

Nghĩa của từng mã lấy từ mục 3.4 của bản BRD gửi mentor ngày 17/12/2026. Minh Hoàng xác nhận ngày 19/12/2026 rằng SU-01 đến SU-11 là mã chuẩn, ref chỉ trỏ tới, và nghĩa của SU-01, SU-05, SU-08 dưới đây là đúng. Ref giao diện SME gộp SU-04 đến SU-06 vào một màn cho gọn, không bỏ use case nào. SU-09 đến SU-11 được đánh số sau, nên số không theo thứ tự hành trình.

| Mã | Use case | Yêu cầu | Trạng thái |
|---|---|---|---|
| SU-01 | Nhận ra nghĩa vụ sắp đến hạn và liên hệ RM | BR-23 | Ngoài hệ thống; cảnh báo tự động là lộ trình |
| SU-02 | Cung cấp thông tin và đồng ý dùng dữ liệu | BR-29, BR-39 | Đã làm: `give_consent`, `withdraw_consent`; nhu cầu vốn tự ước tính qua `state_need` |
| SU-03 | Đọc khuyến nghị đã được RM duyệt | BR-13, BR-14 | Đã làm |
| SU-04 | Xin nhà cung cấp hoặc người mua xác nhận | BR-07, BR-31 | Việc xin là ngoài hệ thống; bản tư vấn nêu việc này qua N01 và N02, RM ghi câu trả lời (`record_partner_response`) |
| SU-05 | Bổ sung chứng từ nguồn trả nợ | BR-30, BR-34 | Đã làm, không tải tệp (DQ-04): khách đánh dấu giấy tờ, RM xác minh nguồn trả nợ |
| SU-06 | Theo dõi việc đang chờ và mốc cập nhật | BR-31, BR-35 | Đã làm |
| SU-07 | Nhận tư vấn khi chưa nên vay hoặc tạm dừng vay | BR-08 | Đã làm |
| SU-08 | Chuyển sang thẩm định của ngân hàng | BR-26, BR-36 | Một phần: RM bàn giao gói thông tin (`hand_off`); khách thấy mốc đã chuyển thẩm định; thẩm định tín dụng vẫn ngoài phạm vi |
| SU-09 | Tạo tài khoản và bắt đầu hành trình | BR-28 | Đã làm |
| SU-10 | Nộp hồ sơ ban đầu | BR-30 | Đã làm, không tải tệp (DQ-04) |
| SU-11 | Bổ sung hồ sơ khi còn thiếu | BR-30, BR-34 | Đã làm, không tải tệp (DQ-04) |

### 7.3 Mã UC và US ở tài liệu khác đổi sang mã chuẩn

Bản BRD gửi mentor ngày 17/12/2026 và ref giao diện RM đánh số UC theo vòng đời hồ sơ, nên UC-03 đến UC-09 ở đó mang nghĩa khác BRD trong repo; US-01 đến US-12 ở đó cũng khác. Cột phải là mã chuẩn. DQ-06 và DQ-09 đã chốt: ref RM đổi nhãn theo bảng này, và bản gửi mentor được gộp vào `BRD.md` bằng mã chuẩn.

| Mã ở bản gửi mentor và ref RM | Nghĩa ở đó | Mã chuẩn |
|---|---|---|
| UC-01 | Mở hồ sơ và ghi đồng ý; dashboard chung | UC-01, UC-11 |
| Không có mã | Dashboard hồ sơ | UC-12 |
| UC-02 | Đọc chẩn đoán dòng tiền 26 tuần | UC-02 |
| UC-03 | Rà thiếu hụt cơ cấu | UC-04 |
| UC-04 | Xem biện pháp không cần vay | UC-03 |
| UC-05 | Xem kế hoạch tài trợ và phương án VPBank | UC-03 |
| UC-06 | Duyệt bản nháp tư vấn | UC-05, UC-06 |
| UC-07 | Xác minh và chọn thời điểm theo ETA | UC-14 |
| UC-08 | Tư vấn khách và theo dõi bổ sung; tài liệu hồ sơ | UC-13; phần khách đọc bản đã duyệt là UC-08 |
| UC-09 | Bàn giao thẩm định | UC-15 |
| UC-10 | Rà lại khi dữ liệu trọng yếu đổi | UC-10 |
| US-01 | Định lượng nhu cầu | US-02 |
| US-02, US-03, US-04 | Phi tín dụng trước khoản vay; so phương án; chỉ sản phẩm VPBank | US-03 |
| US-05 | Không nên vay | US-04 |
| US-06 | Thiếu tại đúng giờ chi | Chưa có story; yêu cầu là BR-21 |
| US-07 | Chặn bản nháp sai | US-05 |
| US-08 | Duyệt và nhật ký | US-06, US-01 |
| US-09 | Tạo tài khoản và đồng ý dữ liệu | SU-09, SU-02 |
| US-10 | Nộp hồ sơ ban đầu | SU-10 |
| US-11 | Bổ sung hồ sơ | SU-11 |
| US-12 | Đọc khuyến nghị đã duyệt và theo dõi việc cần làm | SU-03, SU-06, SU-07 |

## 8. Màn hình

### 8.1 Màn hình app đang có

| Màn hình | File trong `apps/web/src` | Vai | Use case | Sự kiện gọi được | Luật hiện trên màn |
|---|---|---|---|---|---|
| Trang mở đầu giới thiệu sản phẩm và hành trình 5 bước, có ô nhập mã số thuế dẫn sang bước 1, tạo tài khoản bằng mã số thuế và mã xác minh; đầu trang có nút "Tôi là RM" và "Tôi là chuyên viên thẩm định" vào thẳng không gian của vai đó (cần mã truy cập thì sang trang đăng nhập chỉ hiện người dùng đó) | `pages/WelcomePage.tsx`, `pages/LoginPage.tsx` | Chưa đăng nhập | SU-09 | | |
| Đăng nhập demo | `pages/LoginPage.tsx` | Mọi vai | | | |
| Hồ sơ doanh nghiệp, trang chính của RM: ô đếm việc theo loại và ô Hồ sơ chưa đề xuất vay (số hồ sơ có kết luận D02), thẻ mở hồ sơ mới theo mã SME rồi ghi đồng ý, lọc mọi hồ sơ theo phạm vi và trạng thái, bảng hồ sơ cần xử lý (kết luận của D, trạng thái, việc tiếp theo, hạn xử lý), danh sách mọi hồ sơ, sidebar lọc theo trạng thái | `pages/CaseListPage.tsx`, `pages/AppLayout.tsx` | `rm`, `tham_dinh` | UC-11 | | D, H01 |
| Hồ sơ và Dashboard chung: ghi đồng ý kèm kênh; thẻ Tiến độ hồ sơ có nhu cầu khách tự ước tính, ghi là tham khảo | `pages/CasePage.tsx`, `pages/CaseListPage.tsx` | `rm` | UC-01 | `record_consent` | |
| Hồ sơ: header có điều hướng và việc tiếp theo; Tổng quan (kết luận, việc cần làm, KPI, các lần tính lại; cột phải: tiến độ chứng từ, điều kiện chuyển thẩm định và hạn xử lý, diễn biến hồ sơ; header có ngày chốt dữ liệu và số ngày còn lại tới hạn thanh toán của H01). Mã luật và mã bằng chứng mở qua liên kết "Xem căn cứ" | `pages/CasePage.tsx`, `components/CaseWork.tsx` | `rm`, `tham_dinh` | UC-10, UC-12 | | D, H01, H02 |
| Hồ sơ: Phân tích › Dự báo dòng tiền (đánh dấu tuần thấp nhất, đường số dư nếu nhà cung cấp gia hạn của N01, thẻ kết quả tại hạn chi kèm nghĩa vụ trọng yếu của H01; cột phải: dòng tiền theo giai đoạn 4 tuần của DR-10 đọc từ bằng chứng D, điểm cần xác minh ghép từ giấy tờ, H01 và H02) | `pages/CasePage.tsx` | `rm`, `tham_dinh` | UC-02 | | C01 đến C04, D, N01 |
| Hồ sơ: Phân tích › Phương án vốn, phần so hai phương án đầu và bảng đủ mọi phương án; cột phải: mục đích sử dụng vốn vay DR-14 (hóa đơn được thanh toán từ H01, dư nợ hiện hữu) | `components/Evaluation.tsx`, `pages/CasePage.tsx` | `rm`, `tham_dinh` | UC-03, UC-04 | | E, P, D, V01, H01 |
| Hồ sơ: Phân tích › Phương án vốn, phần biện pháp không cần vay (câu trả lời của đối tác và nút ghi; luật N không áp dụng kèm lý do); cột phải: phương án đang đề xuất (H03), hạn mức hiện hữu và nút ghi kết quả xác minh | `components/Evaluation.tsx`, `components/CaseWork.tsx`, `pages/CasePage.tsx` | `rm`, `tham_dinh` | UC-03 | `record_partner_response`, `record_verification` | N01 đến N03, H02, H03 |
| Hồ sơ: Giấy tờ (khách đánh dấu, RM yêu cầu bổ sung theo từng dòng hoặc nhiều dòng và xác minh (ô lý do chỉ hiện khi không đạt), nhóm giấy tờ theo phương án hay hồ sơ chung; cột phải: thông tin doanh nghiệp và quan hệ ngân hàng theo ngày chốt dữ liệu) | `components/CaseWork.tsx` | `rm`, `tham_dinh` | UC-03, UC-13 | `request_documents`, `record_verification` | P09, H02 |
| Hồ sơ: Theo dõi và bàn giao › Hạn thanh toán (cách đọc thời điểm của H01, dòng nhắc khi ngày ước tính có vốn P02 đã qua, các mốc trên một trục, ô nhập ngày dd/mm/yyyy; cột phải: giấy tờ chưa xác minh), Điều kiện bàn giao (trạng thái từng điều kiện, lý do khi đủ điều kiện mà vẫn khóa; cột phải: hồ sơ chuyển gồm gì, khách đã nhận gì) | `components/CaseWork.tsx` | `rm`, `tham_dinh` | UC-14, UC-15 | `record_eta`, `record_verification`, `hand_off` | H01, H02 |
| Hồ sơ: Nhật ký hồ sơ | `pages/CasePage.tsx` | `rm`, `tham_dinh` | UC-06, UC-09 | | |
| Hồ sơ: Bản tư vấn, tab riêng (bản nháp chia mục theo tiêu đề của O10, kèm số lần soạn lại tự động, và băng báo bản đã lỗi thời khi câu trả lời của đối tác đổi kế hoạch chính sau khi soạn, lúc đó nút Duyệt, Gửi bị khóa kèm các bước cần làm tiếp (DQ-12); cột phải: thẻ Duyệt và gửi với 3 bước, kiểm tra O, nhật ký) | `components/ReviewPanel.tsx`, `components/Figures.tsx` | `rm`, `tham_dinh` | UC-05, UC-06, UC-09 | `approve`, `send`, `return`, `close`, `reopen`, `record_opinion` | O01 đến O08, O10, O11 |
| Trợ lý hỏi đáp | `components/AssistantPanel.tsx` | `rm` | UC-07 | `ask`, `run_scenario` | N01, N02 của what-if |
| Ngăn bằng chứng | `components/EvidenceDrawer.tsx` | `rm`, `tham_dinh` | UC-09 | | Mọi luật |
| Màn khách hàng (phần diễn giải chia mục theo tiêu đề của O10): thanh 5 bước (RM duyệt là sang bước 4 dù còn thiếu giấy tờ; bước giấy tờ ghi số còn thiếu, kể cả giấy tờ mới hẹn nộp, cho tới khi đủ), đồng ý có mô tả từng mục, thẻ tự ước tính nhu cầu vốn ở bước 2 và 3, nộp hồ sơ theo từng giấy tờ kèm số giấy tờ theo trạng thái, bổ sung theo yêu cầu của RM, mốc tiến độ không kèm người làm, bản tư vấn đã gửi kèm người duyệt, lúc duyệt và số bản, số tiền (P01), ngày dự kiến có vốn (P02) và dòng nhắc khi ngày đó đã qua, việc cần làm và tiến độ, đánh dấu giấy tờ, ngày cập nhật tiếp theo, rút chấp thuận. Màn này gọi RM là "chuyên viên" và gọi kết quả là "bản tư vấn" | `components/CustomerView.tsx` | `khach_hang` | UC-08, SU-02, SU-03, SU-05 đến SU-07, SU-10, SU-11 | `give_consent`, `state_need`, `mark_document`, `withdraw_consent` | H01 (mốc cập nhật), P01, P02 |

### 8.2 Màn hình trong ref chưa có trong app

Mỗi màn chỉ được làm khi BR của nó rời trạng thái Đề xuất.

| Màn trong ref | Mã chuẩn | Yêu cầu | Chờ |
|---|---|---|---|
| SME: tải tệp giấy tờ | SU-10, SU-11 | BR-30 | Đã bỏ khỏi MVP (DQ-04) |

## 9. Quyết định (DQ)

Bảng đầu ghi câu hỏi như lúc nó được nêu; cột Đề xuất là ý kiến để bàn, không phải kết quả. Bảng 9.1 ghi kết quả, ngày và người chốt. Khi chốt một quyết định, sửa luôn trạng thái các BR liên quan ở mục 6.

| Mã | Câu hỏi | Đang là | Ref muốn | Đề xuất | Kết quả |
|---|---|---|---|---|---|
| DQ-01 | Ai ghi đồng ý, và mấy mục | RM ghi thay khách, bắt buộc hai mục (CIC, dữ liệu khách hàng) | Khách tự tạo tài khoản và tự đồng ý ba mục, mục thứ ba tùy chọn, thu hồi được | Giữ RM ghi trong MVP (BRD giả định A2: đồng ý coi như đã có trong sandbox). Khách tự đồng ý cần sự kiện mới cho vai `khach_hang` | Mục 9.1 |
| DQ-02 | Duyệt và Gửi là một hay hai bước | Một: `approve` xong khách thấy ngay | Hai bước, bản tư vấn có số phiên bản | Giữ một bước. Hai bước cần một trạng thái và một sự kiện mới, kèm nhánh replay cho nhật ký cũ | Mục 9.1 |
| DQ-03 | Thẩm định làm gì | Ghi ý kiến khi hồ sơ chờ duyệt (BR-27) | Nhận bàn giao sau khi khách đã có bản tư vấn | Giữ BR-27. Thẩm định tín dụng ngoài phạm vi (BR-26), nên bàn giao nếu làm chỉ là gói thông tin xuất ra | Mục 9.1 |
| DQ-04 | Có nhận tệp khách tải lên không | Không; giấy tờ đọc từ bộ dữ liệu | Tải tệp, hẹn nộp sau, lưu mọi lần gửi | Chốt trước nơi lưu, giới hạn dung lượng và cách che dữ liệu, vì tệp chứa tên doanh nghiệp và mã số thuế | Mục 9.1 |
| DQ-05 | Con số mới nào thành luật engine | Engine chưa tính: thiếu hụt tại đúng hạn chi (BR-21), hạn xử lý và ETA, ba điều kiện bàn giao, mức tiếp nhận, khoảng chi phí, đường số dư sau gia hạn | Ref vẽ sẵn các con số này | Mỗi con số là một luật có mã, bằng chứng, test và một lần tăng `RULE_SET_VERSION`. Chưa có luật thì giao diện không hiện | Mục 9.1 |
| DQ-06 | Đổi nhãn UC trên ref RM theo mục 7.3 | Ref dùng lại UC-03 đến UC-09 với nghĩa khác | | Đổi nhãn trên ref, giữ nghĩa trong BRD | Mục 9.1 |
| DQ-07 | DR-03, DR-04, DR-12 ứng với luật nào; ba tài liệu luật viết tay để ở đâu | Tài liệu "Decision Rules", "Option Rules", "Expected Results" không nằm trong repo | Ref ghi mã DR | Xác nhận bảng 5.2; đưa ba tài liệu vào repo hoặc ghi đường dẫn ở đây; giao diện ghi mã engine | Mục 9.1 |
| DQ-08 | SU-01, SU-05, SU-08 nghĩa là gì; phần BRD đã bổ sung ngoài repo gồm những bước nào | `deliverables/brd/BRD.md` vẫn là bản 1.0 ngày 15/12/2026 | | Gộp phần bổ sung vào file này trước, rồi mới sửa BRD | Mục 9.1 |
| DQ-09 | Bản BRD nào là bản nộp | Hai bản song song. `deliverables/brd/BRD.md` 1.0 ngày 15/12/2026 ghi bộ luật 0.4.1 và dùng mã của file này. Bản gửi mentor trên Google Docs ngày 17/12/2026 ghi bộ luật 0.3.0, dùng mã YC và đánh số UC, US khác | | Giữ `BRD.md` làm bản nộp, vì test buộc nó khớp engine. Gộp mục 3.3, 3.4 và US-09 đến US-12 của bản gửi mentor vào đó, đổi sang mã chuẩn theo mục 6.1 và 7.3 | Mục 9.1 |
| DQ-10 | Sau DQ-01: hồ sơ chưa có tài khoản khách thì ai ghi đồng ý; mục thứ ba chặn dữ liệu nào; thu hồi đồng ý thì hồ sơ ra sao | Bản demo có 4 tài khoản khách cho 1.350 hồ sơ. Chỉ vai `rm` gọi được `record_consent`, với hai cờ `cic` và `customer_data` | Khách tự đồng ý ba mục; bản gửi mentor ghi thu hồi qua RM (YC-26) | Thêm một sự kiện đồng ý cho vai `khach_hang`. Giữ `record_consent` của RM cho khách đồng ý ngoài hệ thống và ghi rõ kênh. Mục thứ ba chỉ ghi nhận, chưa chặn dữ liệu nào trong MVP | Mục 9.1 |
| DQ-12 | Khi đối tác đã đồng ý và H03 chọn biện pháp không cần vay làm kế hoạch chính, bản tư vấn gửi khách có đổi theo không | H03 chỉ hiện cho RM. Bản nháp vẫn theo kết luận D và nêu mọi biện pháp N (O07); khoản vay đề xuất ghi là dự phòng khi bên kia chưa đồng ý | Biện pháp đã xác nhận đứng đầu bản tư vấn | Giữ D là kết luận. Muốn bản tư vấn đổi theo thì thêm luật O kiểm bản nháp nói đúng kế hoạch chính của H03, và RM mở lại hồ sơ để soạn lại | Mục 9.1 |
| DQ-11 | ETA lấy từ đâu | Engine đã tính ngày giải ngân (P02) và kịp hạn chi hay không (P05) từ dữ liệu sản phẩm. Bộ dữ liệu không có ETA phản hồi; DR-03 ghi ETA đó do đầu mối tín dụng cung cấp và RM ghi lại | Màn xác minh có ETA phản hồi, ETA tiền dùng được và mốc cập nhật | ETA tiền dùng được đọc từ P02. ETA phản hồi là dữ kiện RM nhập qua một sự kiện có nhật ký; engine chỉ so nó với hạn chi. Chưa ai nhập thì hiện "chưa xác định" | Mục 9.1 |
| DQ-13 | Khách thu hồi rồi đồng ý lại thì dữ kiện đã ghi ở vòng trước còn hiệu lực không | Câu trả lời của đối tác, kết quả xác minh, ETA, đánh dấu và yêu cầu giấy tờ, lần bàn giao cũ vẫn được dùng: hồ sơ mới đồng ý lại có thể đã ở mức 3 và không bàn giao lại được | Chưa nêu | Bắt đầu lại từ đầu, nhật ký giữ nguyên | Mục 9.1 |

### 9.1 Kết quả

| Mã | Tình trạng | Kết quả | Ngày, người chốt | Việc kéo theo |
|---|---|---|---|---|
| DQ-01 | Đã chốt | Khách hàng tự đồng ý ba mục; ngân hàng không ghi thay | 19/12/2026, Minh Hoàng | BR-29 sang Lộ trình. DQ-10 bổ sung: RM chỉ ghi cho khách đồng ý ngoài hệ thống, kèm kênh |
| DQ-02 | Đã chốt | Tách Duyệt và Gửi thành hai bước; bản tư vấn có số phiên bản | 19/12/2026, Minh Hoàng | BR-37 đã làm. Sự kiện `send` của vai `rm` đưa hồ sơ từ `da_duyet` sang `da_gui`; khách chỉ đọc hồ sơ `da_gui`; số phiên bản là số lần gửi đã có trong nhật ký; `reopen`, `ask` và `run_scenario` gọi được ở `da_gui`. Hồ sơ đã duyệt trước khi có `send` dựng lại ở `da_duyet`, RM bấm Gửi một lần thì khách thấy lại |
| DQ-03 | Đã chốt | Giữ BR-27: thẩm định ghi ý kiến trước khi RM duyệt. Bàn giao thẩm định chỉ là một gói thông tin xuất ra; thẩm định tín dụng vẫn ngoài phạm vi (BR-26) | 19/12/2026, Minh Hoàng | BR-36 không thêm vai trò hay trạng thái cho thẩm định |
| DQ-04 | Đã chốt | MVP không nhận tệp tải lên. Khách đánh dấu từng giấy tờ là "đã có" hoặc "hẹn nộp" kèm ngày; RM ghi kết quả xác minh | 19/12/2026, Minh Hoàng | BR-30, BR-31, BR-34 sang Lộ trình, bỏ phần tải tệp. Mỗi việc là một sự kiện có nhật ký |
| DQ-05 | Đã chốt | Con số chưa có nguồn thì bỏ khỏi MVP. Bỏ khoảng chi phí. ETA và ba điều kiện bàn giao do engine tính; giao diện không tự tính | 19/12/2026, Minh Hoàng | BR-35 và BR-36 sang Lộ trình. Mỗi con số là một luật mới và một lần tăng `RULE_SET_VERSION`; hồ sơ đã ghi ở phiên bản cũ khi đó từ chối dựng lại. Nguồn của ETA theo DQ-11 |
| DQ-06 | Đã chốt | Ref RM đổi nhãn UC theo mục 7.3; BRD giữ nguyên nghĩa | 19/12/2026, Minh Hoàng | Minh Hoàng sửa ref |
| DQ-07 | Đã chốt phần mã | Bảng 5.2 theo danh mục DR-01 đến DR-14; giao diện và BRD ghi mã engine | 19/12/2026, Minh Hoàng | Ba tài liệu luật viết tay không vào repo; đường dẫn ghi ở file này khi Minh Hoàng gửi. Mã engine ở bảng 5.2 là bản có hiệu lực |
| DQ-08 | Đã chốt | SU-01 đến SU-11 là mã chuẩn, nghĩa theo mục 7.2; ref chỉ trỏ tới | 19/12/2026, Minh Hoàng | Việc gộp BRD chuyển sang DQ-09 |
| DQ-09 | Đã chốt | `deliverables/brd/BRD.md` là bản nộp. Mục 3.3, 3.4 và US-09 đến US-12 của bản gửi mentor gộp vào đó, đổi sang mã chuẩn theo mục 6.1 và 7.3 | 19/12/2026, Minh Hoàng | Gộp BRD; bản Google Docs thôi là nguồn |
| DQ-10 | Đã chốt | Khách có tài khoản tự đồng ý. RM vẫn ghi được cho khách đồng ý ngoài hệ thống và phải ghi kênh. Mục thứ ba chỉ ghi nhận, chưa chặn dữ liệu nào. Khách thu hồi thì hồ sơ dừng, khách thôi thấy khuyến nghị, nhật ký giữ nguyên | 19/12/2026, Minh Hoàng | BR-28, BR-29 code được: sự kiện đồng ý và thu hồi cho vai `khach_hang`, trường kênh trên `record_consent` |
| DQ-12 | Đã chốt | Bản tư vấn đổi theo kế hoạch chính của H03: biện pháp đối tác đã đồng ý đứng đầu, khoản vay của D là dự phòng. Kết luận D giữ nguyên | 20/12/2026, khanhthanhdev | O10 đọc H03, thêm O11. Bản nháp, bản đã duyệt hoặc đã gửi viết trước khi câu trả lời của đối tác đổi kế hoạch chính thành việc `soan_lai` của RM; `approve` và `send` từ chối bản đó. Từ 22/12/2026, hồ sơ chỉ có bảng số cũng theo quy tắc này khi H03 là `phi_tin_dung`; nhật ký đã duyệt hoặc gửi bảng số trước đó vẫn dựng lại được |
| DQ-11 | Đã chốt | ETA tiền dùng được đọc từ P02. ETA phản hồi do RM nhập qua một sự kiện có nhật ký; engine chỉ so với hạn chi. Chưa ai nhập thì hiện "chưa xác định" | 19/12/2026, Minh Hoàng | BR-35 đã làm: `record_eta` và H01, bộ luật 0.5.0. Hồ sơ ghi ở 0.4.1 từ chối dựng lại |
| DQ-13 | Đã chốt | Dữ kiện của vòng trước hết hiệu lực; RM, khách và đối tác ghi lại từ đầu. Nhật ký, số phiên bản, hội thoại với trợ lý, kịch bản what-if và nhu cầu khách tự ước tính giữ nguyên | 22/12/2026, khanhthanhdev | Lần đồng ý lại (`give_consent` hoặc `record_consent` từ `da_thu_hoi`) ghi `facts_expired`, kể cả khi lần thu hồi có trước quyết định này. Lần đồng ý lại đã ghi trước đó không có trường này và dựng lại theo cách cũ, nên không tăng `RULE_SET_VERSION` |

## 10. Quy trình thay đổi

Mỗi thay đổi đi trong một commit hoặc một pull request, gồm code, file này và tài liệu dẫn xuất.

| Muốn đổi | Làm theo thứ tự |
|---|---|
| Thêm hoặc sửa con số, ngưỡng, kết luận | Luật engine ghi một bản ghi `Ledger.add` → test → tham số vào `params.py` kèm lý do → tăng `RULE_SET_VERSION` → dòng ở mục 5.1 → soát BRD mục 5 và dòng phiên bản đầu BRD |
| Thêm yêu cầu cho bản nháp | Luật O trong `output_check.py`; siết một luật đang có thì tăng `CHECK_EDITION` và giữ cách kiểm cũ cho nhật ký cũ → một dòng trong `prompts/system.md` → dòng ở mục 5.1 |
| Thêm sự kiện hoặc trạng thái | Dòng trong `TRANSITIONS` → hàm xử lý → nhánh trong `AdvisoryCase.replay` → test phát lại nhật ký có sự kiện đó → dòng ở mục 4 → `bun run gen` nếu API đổi |
| Thêm màn hình hoặc bước trong hành trình | BR mới ở mục 6 với trạng thái Đề xuất → chốt DQ liên quan → UC hoặc SU ở mục 7 → code → dòng ở mục 8 → BRD |
| Vẽ ref giao diện mới | Chỉ dùng mã có trong file này. Cần mã mới thì thêm vào file này trước, rồi mới ghi lên ref |
| Bỏ một thứ | Ghi "Đã bỏ" và giữ dòng; không dùng lại mã |

### Tài liệu dẫn xuất đang lệch, cần soát theo file này

- [x] BRD mục 2 và US-09 ghi vai `tham_dinh` chỉ đọc và không có sự kiện nào. Từ khi có `record_opinion`, điều đó không còn đúng.
- [x] BRD mục 4 và 6.1 chưa có BR-27 đến BR-38, UC-10 đến UC-15 và dãy SU.
- [x] Bản BRD gửi mentor (Google Docs, 17/12/2026) ghi bộ luật 0.3.0, dùng mã YC và đánh số UC, US riêng; gộp vào `BRD.md` theo DQ-09.
- [x] Từ bộ luật 0.5.0 (nhóm H, khách tự đồng ý, giấy tờ, ETA, bàn giao): sơ đồ `business-flow.md` và ảnh To-Be, sơ đồ tuần tự `seq-a-advice`.
- [ ] Các bước mới từ bộ luật 0.5.0 chưa có trong hai ref giao diện; `deliverables/wireframes/` đã có từ ngày 22/12/2026.
- [ ] Ref giao diện SME đặt nhãn DR-03 ở khối "Vì sao doanh nghiệp thiếu tiền" và DR-12 ở khối "Cách vay được khuyến nghị". Theo mục 5.2, DR-03 là ETA và DR-12 là thời điểm xác minh; hai khối đó ứng với C02, C04 và P01, P02.
- [x] BRD mục 8.1 và deck ghi số test của ngày 22/12/2026; đếm lại khi phát hành.
- [x] `business-flow.md` viết "E01" ở bảng To-Be; mã đúng là E01a (sơ đồ đã render cần xuất lại nếu có cùng lỗi).
- [x] `BRD.docx` xuất lại sau khi `BRD.md` được sửa.
- [x] Sơ đồ trợ lý (`sequence-diagram.md`, `seq-b-assistant.mmd` và `.svg`) còn ghi `check_answer` chạy O01, O04, O06, O08 và chưa có `find_evidence`, đoạn chat và đoạn bôi đen; vẽ lại theo `assistant.py`.
- [x] `deliverables/wireframes/` chụp ngày 16/12/2026, trước khi bố cục trang hồ sơ, màn khách hàng và ý kiến thẩm định thay đổi.
- [ ] Hai ref giao diện (RM, SME) đổi nhãn theo mục 5.2 và 7.3.
- [x] Từ khi có `send` (BR-37): ảnh `seq-a-advice` và `seq-b-assistant` render lại; `prompt-engineering.docx` xuất lại; sơ đồ trong `business-flow.md` có bước Gửi.
- [x] `deliverables/wireframes/README.md` màn 12 còn tả khách thấy khuyến nghị ngay sau khi RM duyệt; ảnh trên slide 5 và 7 của deck cũng là giao diện cũ.
