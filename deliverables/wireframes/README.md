# Wireframe / UI Mockup: các màn hình chính của hành trình tư vấn

Sản phẩm số 5 (Problem.md §8). Mọi ảnh dưới đây là ảnh chụp từ bản MVP đang chạy thật, không phải bản vẽ: bản build production của `apps/web` do API FastAPI phục vụ, cơ sở dữ liệu hồ sơ mới tinh, `H4B_LLM=mock` (agent soạn thảo chạy chế độ giả lập, kết quả lặp lại được), trình duyệt Edge 1440×1000. Bản PDF gộp tất cả ảnh kèm chú thích nằm ở [wireframes.pdf](wireframes.pdf).

Hành trình chụp theo đúng thứ tự một ca làm việc: RM đăng nhập, mở hồ sơ SME0009, ghi nhận đồng ý, xem kết quả của engine, đọc và sửa bản nháp, hỏi trợ lý, duyệt, rồi khách hàng xem khuyến nghị. Sau đó là ba ca đối chứng: SME0007 (D02, không nên vay), SME1091 (chỉ tư vấn trong phạm vi VPBank) và SME0071 (khách hàng xem sau khi được duyệt).

**Nguyên tắc phân vai xuyên suốt:**

- **Engine luật** (Python, tất định) tính mọi con số, mọi ngưỡng và mọi kết luận. Mỗi kết quả là một mục bằng chứng `EV-…` ghi lại luật, phiên bản và đầu vào.
- **AI (agent soạn thảo, trợ lý hỏi đáp)** chỉ diễn giải kết quả của engine bằng lời. Con số trong văn bản AI là chỗ giữ chỗ `{{EV-….field}}`, được thay bằng số của engine. Mọi bản nháp phải qua 8 luật kiểm tra O01–O08.
- **Con người (RM)** quyết định: ghi nhận đồng ý, sửa câu chữ, duyệt hoặc trả lại, đóng hoặc mở lại hồ sơ. Khách hàng chỉ thấy nội dung RM đã duyệt. Duyệt ở đây là duyệt nội dung tư vấn, không phải quyết định cấp tín dụng.

---

## 01. Đăng nhập với mã truy cập

![Đăng nhập](01-dang-nhap.png)

- **Người dùng:** RM, chuyên viên thẩm định, khách hàng (bản demo).
- **Người dùng làm gì:** nhập mã truy cập chung của bản demo, rồi chọn một người dùng giả lập. Vai trò (RM, thẩm định, khách hàng) do API trả về, giao diện không tự quyết quyền.
- **AI và con người:** không có AI. Màn hình chỉ xác định ai đang thao tác, để mọi bước sau được ghi vào nhật ký kiểm toán đúng tên và vai trò.

## 02. Danh sách hồ sơ của RM

![Danh sách hồ sơ](02-danh-sach-ho-so.png)

- **Người dùng:** RM.
- **Người dùng làm gì:** tìm hồ sơ theo mã hoặc tên doanh nghiệp, xem ngành, phạm vi tư vấn (Thị trường hay Chỉ VPBank) và ngày chi trọng yếu sắp tới, rồi mở một hồ sơ.
- **AI và con người:** không có AI. Danh sách lấy thẳng từ dữ liệu; RM tự chọn hồ sơ cần xử lý.

## 03. SME0009 trước khi có đồng ý của khách hàng

![Bước ghi nhận đồng ý](03-sme0009-dong-y.png)

- **Người dùng:** RM.
- **Người dùng làm gì:** đánh dấu hai ô đồng ý (tra cứu CIC; sử dụng dữ liệu tài khoản, công nợ, hoá đơn). Nút "Ghi nhận đồng ý và chạy phân tích" chỉ bật khi cả hai ô được chọn. Trước bước này, hồ sơ ở trạng thái "Mới tạo" và chưa có phân tích nào.
- **AI và con người:** con người quyết định. Không có đồng ý thì engine không chạy và AI không nhận dữ liệu. Sự kiện `record_consent` được ghi vào nhật ký.

## 04. SME0009 sau khi đồng ý: thanh kết luận và dòng tiền 26 tuần

![Kết luận và dòng tiền 26 tuần](04-sme0009-dong-tien.png)

- **Người dùng:** RM.
- **Người dùng làm gì:** đọc thanh kết luận của engine (D05: nên tài trợ phần thiếu hụt, phương án P-MB-WC, nguồn trả nợ), bốn thẻ chỉ số (thâm hụt thực tế, mức đệm an toàn, nhu cầu vốn, tuần bắt đầu âm), biểu đồ số dư cuối tuần với vùng đỏ là giai đoạn âm (tuần 4 đến tuần 20), đường mức 0 và đường mức đệm. Bấm vào thẻ hoặc mã `EV-…` để mở bằng chứng.
- **AI và con người:** toàn bộ số liệu, biểu đồ và kết luận do engine tính (luật C01–C04, D05). AI không tham gia vào phần bên trái. Bản nháp của agent ở cột phải là phần AI, xem màn 08.

## 05. So sánh phương án tài trợ

![So sánh phương án](05-so-sanh-phuong-an.png)

Bảng nằm gọn trong khung, không phải cuộn ngang: mỗi phương án có một dòng chính và một dòng phụ ngay dưới ghi rủi ro và giấy tờ. Ảnh dưới là phần đầu bảng phóng to, với danh sách giấy tờ của phương án đề xuất đã mở ra:

![Rủi ro và giấy tờ](05b-rui-ro-giay-to.png)

- **Người dùng:** RM.
- **Người dùng làm gì:** so sánh các sản phẩm đủ điều kiện, đã được engine xếp hạng. Dòng chính có các cột: hạng và lớp, sản phẩm, số tiền và tỷ lệ phủ nhu cầu, tổng chi phí (lãi, phí), tiền về (ngày, số ngày, kịp hạn chi hay không), thời gian dùng vốn, và một cột gộp "Bảo đảm · Nguồn trả nợ". Dòng phụ dưới mỗi phương án có cờ rủi ro (P10: không chứng từ trả nợ, cần tài sản bảo đảm, chỉ phủ một phần nhu cầu, lãi suất minh họa) và danh sách giấy tờ thu gọn được (P09: ✓ có sẵn, ✗ còn thiếu, ? dữ liệu không theo dõi). Cuối tab là khung "Phương án VPBank gần nhất" (V01) và danh sách sản phẩm chưa đủ điều kiện.
- **AI và con người:** engine lọc điều kiện (luật E theo Phụ lục A), tính chi phí và xếp hạng (luật P), chọn phương án VPBank thay thế (V01). AI không chọn sản phẩm. RM dùng bảng này để kiểm tra lại đề xuất trước khi duyệt.

## 06. Hành động phi tín dụng

![Phi tín dụng](06-phi-tin-dung-vpbank.png)

- **Người dùng:** RM.
- **Người dùng làm gì:** xem các hành động không cần vay mà engine tìm được. Với SME0009 là N01: xin nhà cung cấp gia hạn hóa đơn AP-SME0009-0037, nhu cầu vốn sau hành động giảm còn 4.806.000.000 đ. Màn hình ghi rõ hành động chỉ có hiệu lực khi đối tác đồng ý, và kết luận của engine vẫn tính trên dự báo gốc. Phương án VPBank thay thế nằm ở cuối tab So sánh (màn 05) và trong bản nháp.
- **AI và con người:** engine tính tác động của từng hành động (luật N). Việc có thương lượng với đối tác hay không là quyết định của RM và khách hàng.

## 07. Hồ sơ giấy tờ

![Hồ sơ](07-ho-so-giay-to.png)

- **Người dùng:** RM.
- **Người dùng làm gì:** xem năm giấy tờ chung của hồ sơ, cái nào có sẵn, cái nào còn thiếu (với SME0009: tờ khai thuế 12 tháng và sao kê tài khoản 12 tháng). Đây là danh sách RM sẽ yêu cầu khách hàng bổ sung.
- **AI và con người:** dữ liệu lấy thẳng từ bộ dữ liệu; không có AI. RM quyết định yêu cầu bổ sung gì.

## 08. Bản nháp của agent, mã bằng chứng và kiểm tra O

![Bản nháp và kiểm tra O](08-ban-nhap-kiem-tra-O.png)

- **Người dùng:** RM.
- **Người dùng làm gì:** đọc bản nháp khuyến nghị. Mỗi con số là một chip màu xanh, bấm vào để mở bằng chứng. Câu về VPBank viết như một lựa chọn của khách hàng: "Nếu doanh nghiệp muốn dùng sản phẩm của VPBank, P-VPB-REV đáp ứng được với số tiền … và chi phí …, chi phí cao hơn phương án đề xuất …". Bên dưới là 8 nhãn kiểm tra O01–O08 (mọi con số có bằng chứng, đúng kết luận và phạm vi, nêu nguồn trả nợ, không ngụ ý đã duyệt vay, nêu phương án VPBank khi cần, đã che dữ liệu cá nhân, nêu hành động không vay, không dùng tiền vay trả nợ cũ). Các nút: Duyệt gửi khách hàng, Sửa nội dung, Trả lại để soạn lại, Đóng hồ sơ. Góc phải ghi tên mô hình và mã băm của prompt đã dùng.
- **AI và con người:** đây là chỗ AI làm việc: agent soạn câu chữ, nhưng chỉ đặt số qua `{{EV-….field}}`. Phần mềm (không phải AI) chạy các luật O; bản nháp không qua thì bị thay bằng văn bản mẫu hoặc chỉ còn bảng số. RM là người quyết định duyệt, sửa hay trả lại.

## 09. Ngăn bằng chứng mở từ một chip

![Bằng chứng](09-bang-chung.png)

- **Người dùng:** RM.
- **Người dùng làm gì:** bấm một con số trong bản nháp (ở đây là thâm hụt thực tế) để mở ngăn bằng chứng `EV-SME0009-C02`: luật C02, phiên bản bộ luật 0.4.1, ngày dữ liệu, đầu vào (tham chiếu số dư 26 tuần từ C01) và kết quả (số dư thấp nhất, tuần thấp nhất, các giai đoạn âm, thâm hụt thực tế).
- **AI và con người:** bằng chứng do engine ghi. Màn hình này cho phép con người truy ngược từng con số AI nhắc tới về đúng luật và dữ liệu đã sinh ra nó.

## 10. RM sửa bản nháp

![RM sửa bản nháp](10-rm-sua-ban-nhap.png)

- **Người dùng:** RM.
- **Người dùng làm gì:** bấm "Sửa nội dung" để chuyển bản nháp sang ô soạn thảo, ở dạng thô có các mã `{{EV-…}}`. RM sửa hoặc thêm câu (ở đây thêm đề nghị khách gửi bảng kê công nợ), rồi bấm "Duyệt bản đã sửa" hoặc "Bỏ phần sửa". Dòng nhắc phía trên cảnh báo: con số gõ tay không có bằng chứng sẽ bị chặn khi duyệt.
- **AI và con người:** con người viết lại câu chữ; bản sửa vẫn phải qua các luật O như bản của AI. Nhật ký ghi lại bản được duyệt là bản RM đã sửa.

## 11. Hỏi trợ lý, kèm kịch bản giả định

![Hỏi trợ lý](11-hoi-tro-ly-what-if.png)

- **Người dùng:** RM (khách hàng không thấy tab này).
- **Người dùng làm gì:** hỏi bằng tiếng Việt tự nhiên. Câu 1 "Vì sao nhu cầu vốn lớn hơn thâm hụt thực tế?" nhận câu trả lời giải thích bằng các chip bằng chứng. Câu 2 "Nếu nhà cung cấp gia hạn 60 ngày thì sao?" kích hoạt kịch bản giả định: engine chạy lại N01 với gia hạn 60 ngày, nhu cầu vốn từ 5.306.000.000 đ xuống 4.632.000.000 đ. Thẻ vàng ghi rõ "Kịch bản giả định, chỉ để RM tham khảo, không đổi kết luận".
- **AI và con người:** AI hiểu câu hỏi và viết câu trả lời; con số của kịch bản do engine tính và có bằng chứng riêng (`EV-SME0009-S1-N01`). Câu hỏi được che tên doanh nghiệp, mã số thuế, số tài khoản trước khi gửi cho mô hình. Kết luận của hồ sơ không đổi; RM tự cân nhắc có đưa kịch bản vào trao đổi với khách hay không.

## 12. SME0009 đã được duyệt; khách hàng xem khuyến nghị

Phía RM sau khi bấm "Duyệt gửi khách hàng":

![RM đã duyệt](12a-sme0009-rm-da-duyet.png)

Phía khách hàng `kh-sme0009`:

![Khách hàng SME0009](12b-khach-hang-sme0009.png)

- **Người dùng:** RM (ảnh trên), khách hàng (ảnh dưới).
- **Người dùng làm gì:** RM thấy trạng thái chuyển sang "RM đã duyệt", thông báo "Khách hàng đang thấy bản dưới đây", và chỉ còn nút "Mở lại hồ sơ". Khách hàng đăng nhập vào thẳng hồ sơ của mình (không xem được hồ sơ khác), thấy thông báo "Đây là khuyến nghị tư vấn, không phải quyết định cấp tín dụng", kết luận, sản phẩm được nêu, nội dung khuyến nghị và danh sách giấy tờ cần bổ sung.
- **AI và con người:** khách hàng chỉ thấy nội dung đã qua RM. Không có biểu đồ, bằng chứng nội bộ hay trợ lý ở phía khách hàng. Quyết định cấp tín dụng vẫn nằm ở quy trình thẩm định riêng.

## 13. SME0007: kết luận D02, tạm dừng khuyến nghị vay

![SME0007 không nên vay](13-sme0007-khong-vay.png)

- **Người dùng:** RM.
- **Người dùng làm gì:** thanh kết luận màu đỏ "Tạm dừng khuyến nghị vay: thiếu hụt có tính cơ cấu". Biểu đồ cho thấy số dư âm từ tuần 4 và còn âm đến hết kỳ. Bản nháp giải thích lý do (dòng tiền ròng âm liên tục, chưa chứng minh được nguồn trả nợ) và chỉ ra khoản chi lớn nhất cần rà soát (chi lương và bảo hiểm).
- **AI và con người:** engine quyết định D02; AI không được phép biến kết luận này thành đề xuất vay: luật O02 kiểm tra đúng kết luận và chặn mọi câu khuyến nghị một sản phẩm (ví dụ "Nên vay P-VCB-OD"), dù sản phẩm đó đủ điều kiện. RM duyệt nội dung khuyên khách xử lý vận hành trước.

## 14. SME1091: phạm vi chỉ VPBank

![SME1091 chỉ VPBank](14-sme1091-chi-vpbank.png)

- **Người dùng:** RM.
- **Người dùng làm gì:** nhãn "Chỉ VPBank" ở đầu trang. Bảng so sánh chỉ có sản phẩm VPBank (P-VPB-FACT bao thanh toán nội địa được đề xuất, nguồn trả nợ là khoản phải thu AR-SME1091-0061; sau đó là P-VPB-OD-HDDT, P-VPB-GROW, P-VPB-LIMIT). Bản nháp nêu thêm hai hành động phi tín dụng: nhà cung cấp gia hạn (nhu cầu vốn giảm) và người mua trả sớm. Người mua trả sớm lấp đủ thiếu hụt, nên bản nháp nói doanh nghiệp không cần vay nếu người mua đồng ý, và khoản vay đề xuất chỉ là phương án dự phòng.
- **AI và con người:** engine áp phạm vi tư vấn khi lọc sản phẩm; luật O02 chặn bản nháp nhắc sản phẩm ngoài phạm vi. RM xác nhận đề xuất.

## 15. SME0071: khách hàng xem sau khi được duyệt

![Khách hàng SME0071](15-khach-hang-sme0071.png)

- **Người dùng:** khách hàng `kh-sme0071`.
- **Người dùng làm gì:** đọc khuyến nghị đã được RM duyệt: nên tài trợ phần thiếu hụt bằng P-VCB-OD; nếu doanh nghiệp muốn dùng sản phẩm của VPBank thì P-VPB-REV đáp ứng được, chi phí cao hơn phương án đề xuất; nếu nhà cung cấp đồng ý gia hạn hóa đơn thì doanh nghiệp không cần vay nữa, và khoản vay đề xuất chỉ là phương án dự phòng. Hồ sơ này không còn thiếu giấy tờ nên không có mục "Giấy tờ cần bổ sung".
- **AI và con người:** như màn 12. Văn bản do AI soạn, RM duyệt, khách hàng chỉ đọc.

## 16. Nhật ký kiểm toán

![Nhật ký kiểm toán](16-nhat-ky-kiem-toan.png)

- **Người dùng:** RM (và kiểm soát nội bộ).
- **Người dùng làm gì:** xem chuỗi sự kiện chỉ ghi thêm của hồ sơ SME0009: `record_consent` (rm-01), `run_engine` (rule-engine), `submit_draft` (drafting-agent), `check_passed` (output-check), hai lần `ask` và một `run_scenario`, cuối cùng `approve` (rm-01). Mỗi dòng có thời điểm, người thực hiện, vai trò và chuyển trạng thái. Sự kiện bị từ chối hiện màu đỏ kèm lý do.
- **AI và con người:** nhật ký tách rõ ai làm gì. Hệ thống (system) là engine và bộ kiểm tra, agent là AI, rm là con người. Đây là căn cứ để chứng minh mọi quyết định cuối cùng đều do người ra.
