# Wireframe / UI Mockup: các màn hình chính của hành trình tư vấn

Sản phẩm số 5 (Problem.md §8). Mọi ảnh dưới đây chụp ngày 23/12/2026 từ bản Finpal đang chạy, không phải bản vẽ. Bản chạy là commit `e41e437`, bộ luật 0.7.0, trình duyệt Edge rộng 1440 điểm ảnh. Agent soạn thảo và trợ lý chạy chế độ giả lập (`H4B_LLM=mock`) để chụp lại vẫn ra cùng nội dung; bản chính thức dùng DeepSeek V4.1 Flash. Tên doanh nghiệp được ẩn bằng `H4B_HIDE_NAMES=true`, nên màn hình ghi "Doanh nghiệp SME0009" thay cho tên giả lập. Bản PDF gộp tất cả ảnh kèm chú thích là [wireframes.pdf](wireframes.pdf).

Màn 03 đến 12 và 16 đến 18 theo một ca làm việc với hồ sơ SME0009: ghi nhận đồng ý, xem kết quả của engine, đọc và sửa bản nháp, hỏi trợ lý, duyệt, gửi, rồi khách hàng đọc khuyến nghị. Ba hồ sơ đối chứng là SME0007 (D02, chưa nên vay), SME1091 (chỉ tư vấn sản phẩm VPBank) và SME0071 (khách hàng tự đồng ý trên cổng của mình).

**Ba bên chia việc như sau:**

- **Engine luật** (Python, tất định) tính mọi con số, ngưỡng và kết luận. Mỗi kết quả là một mục bằng chứng `EV-…` ghi luật, phiên bản bộ luật và đầu vào.
- **AI** (agent soạn thảo và trợ lý hỏi đáp) chỉ diễn giải kết quả của engine bằng lời. AI viết chỗ giữ chỗ `{{EV-….field}}`, phần mềm thay bằng số của engine. Mọi bản nháp phải qua 10 luật kiểm tra: O01 đến O08, O10 và O11.
- **Con người** quyết định. Khách hàng đồng ý cho dùng dữ liệu, hoặc RM ghi nhận đồng ý đã ký ngoài hệ thống. RM sửa, trả lại, duyệt rồi gửi. Khách hàng chỉ thấy bản RM đã gửi. Duyệt ở đây là duyệt nội dung tư vấn, không phải quyết định cấp tín dụng.

---

## 01. Đăng nhập với mã truy cập

![Đăng nhập](01-dang-nhap.png)

- **Người dùng:** RM, chuyên viên thẩm định, khách hàng (bản demo).
- **Người dùng làm gì:** nhập mã truy cập chung của bản demo, rồi chọn một người dùng giả lập. Doanh nghiệp chưa có tài khoản thì tạo bằng mã số thuế.
- **AI và con người:** không có AI. Vai trò do API trả về, giao diện không tự quyết quyền; mọi bước sau được ghi vào nhật ký theo đúng người và vai trò.

## 02. Danh sách hồ sơ của RM

![Danh sách hồ sơ](02-danh-sach-ho-so.png)

- **Người dùng:** RM.
- **Người dùng làm gì:** xem bao nhiêu hồ sơ cần xử lý gấp, bao nhiêu hồ sơ chưa đề xuất vay, và số việc đang chờ theo loại (bản tư vấn chờ duyệt, chờ người mua, chờ ngày phản hồi tín dụng, chờ nhà cung cấp). Bảng ghi kết luận, trạng thái, việc tiếp theo và hạn xử lý của từng hồ sơ; RM tìm kiếm, lọc và sắp xếp được. RM cũng mở hồ sơ mới bằng mã SME. Ảnh chụp cuối phiên nên đã có 14 hồ sơ, gồm 10 hồ sơ mẫu. Nhiều hạn ghi "Quá hạn" vì ngày chốt dữ liệu là 03/12/2026, còn mức độ gấp tính theo ngày thật lúc chụp.
- **AI và con người:** không có AI. Việc tiếp theo ghép theo mẫu cố định từ kết quả của engine; RM chọn hồ sơ cần xử lý.

## 03. RM ghi nhận đồng ý khách đã ký ngoài hệ thống

![Bước ghi nhận đồng ý](03-sme0009-dong-y.png)

- **Người dùng:** RM.
- **Người dùng làm gì:** đánh dấu hai mục bắt buộc (tra cứu CIC; dùng dữ liệu tài khoản, công nợ, hoá đơn), một mục tùy chọn (tờ khai thuế và hóa đơn điện tử), rồi chọn kênh khách đã đồng ý: văn bản giấy hoặc điện thoại. Khách có tài khoản thì tự đồng ý ở màn 19.
- **AI và con người:** con người quyết định. Chưa có đồng ý thì engine không chạy và AI không nhận dữ liệu.

## 04. SME0009: tổng quan và dòng tiền 26 tuần

Màn Tổng quan, mở đầu tiên khi RM vào hồ sơ:

![Tổng quan hồ sơ](04-sme0009-tong-quan.png)

Tab Phân tích, mục Dự báo dòng tiền:

![Dòng tiền 26 tuần](04b-sme0009-dong-tien.png)

- **Người dùng:** RM.
- **Người dùng làm gì:** đọc kết luận (đề xuất phương án bổ sung vốn P-MB-WC, 5.306.000.000 đ), ba việc cần làm có hạn, và bốn chỉ số: thiếu hụt dự kiến lớn nhất, mức dự phòng tiền mặt, nhu cầu vốn dự kiến, tuần bắt đầu thiếu tiền. Biểu đồ cho thấy số dư âm từ tuần 4 đến tuần 20; đường nét đứt là số dư nếu nhà cung cấp gia hạn. "Xem căn cứ" mở bằng chứng của con số.
- **AI và con người:** engine tính toàn bộ số liệu, biểu đồ và kết luận. AI không tham gia hai màn này.

## 05. So sánh tất cả phương án tài trợ

![So sánh phương án](05-so-sanh-phuong-an.png)

- **Người dùng:** RM.
- **Người dùng làm gì:** mở "Xem tất cả phương án" ở cuối màn 06 để so năm sản phẩm đủ điều kiện. Mỗi thẻ có số tiền và tỷ lệ phủ nhu cầu, chi phí, ngày giải ngân ước tính và có kịp hạn thanh toán không, thời gian dùng vốn, tài sản bảo đảm, nguồn trả nợ, cờ rủi ro và danh sách giấy tờ (✓ đã có trong hồ sơ, ✗ cần bổ sung, ? chưa có thông tin). Cuối danh sách là phương án VPBank gần nhất, đắt hơn phương án đề xuất 38.499.755 đ, và chín sản phẩm chưa đủ điều kiện.
- **AI và con người:** engine lọc điều kiện theo Phụ lục A (luật E), tính chi phí và xếp hạng (luật P), chọn phương án VPBank (V01). AI không chọn sản phẩm.

## 06. Biện pháp không cần vay và hai phương án đầu

![Biện pháp không cần vay](06-phi-tin-dung-vpbank.png)

- **Người dùng:** RM.
- **Người dùng làm gì:** xem biện pháp giảm nhu cầu vốn trước khi vay. Với SME0009, nếu nhà cung cấp gia hạn hóa đơn AP-SME0009-0037 đến 24/01/2027 thì nhu cầu vốn còn 4.806.000.000 đ. RM liên hệ đối tác rồi ghi nhận đồng ý hoặc từ chối. Bên dưới là bảng so phương án đề xuất với phương án VPBank gần nhất; cột phải ghi khoản chi mà tiền vay được dùng để trả.
- **AI và con người:** engine tính tác động của từng biện pháp (luật N). Biện pháp chỉ được tính khi đối tác đã đồng ý, và người ghi nhận việc đó là RM.

## 07. Giấy tờ hồ sơ

![Giấy tờ hồ sơ](07-ho-so-giay-to.png)

- **Người dùng:** RM.
- **Người dùng làm gì:** xem bảy giấy tờ của phương án đề xuất: ba đã có trong hồ sơ, hai cần bổ sung (tờ khai thuế và sao kê tài khoản 12 tháng), hai chưa xác minh. RM yêu cầu bổ sung giấy tờ và ghi từng giấy tờ có hợp lệ không. Bản thử nghiệm chưa nhận tệp tải lên.
- **AI và con người:** không có AI. Trạng thái lấy từ dữ liệu và nhật ký; RM quyết định yêu cầu gì.

## 08. Bản nháp của agent và 10 luật kiểm tra

![Bản nháp và kiểm tra O](08-ban-nhap-kiem-tra-O.png)

- **Người dùng:** RM.
- **Người dùng làm gì:** đọc bản nháp gồm bốn mục: vì sao thiếu tiền, cách vay, chi phí và nguồn trả nợ, việc nên làm. Con số có màu mở bằng chứng. Cột phải có ba bước Soạn, Duyệt, Gửi và các nút duyệt, chỉnh sửa, trả bản nháp, đóng hồ sơ. Khung "Kiểm tra nội dung" liệt kê từng luật và kết quả.
- **AI và con người:** agent soạn câu chữ. Phần mềm, không phải AI, chạy các luật O; bản nháp không qua thì agent soạn lại; sau hai bản không qua, hệ thống dùng văn bản mẫu, và chỉ hiện bảng số nếu văn bản mẫu cũng không qua. RM quyết định duyệt, sửa hay trả lại.

## 09. Bằng chứng của một con số

![Bằng chứng](09-bang-chung.png)

- **Người dùng:** RM.
- **Người dùng làm gì:** bấm một con số trong bản nháp để mở mục `EV-SME0009-C02`: kết quả của luật C02 (số dư thấp nhất, tuần thấp nhất, giai đoạn âm, thâm hụt thực tế), đầu vào lấy từ C01, bộ luật 0.7.0 và ngày dữ liệu 03/12/2026.
- **AI và con người:** engine ghi bằng chứng. Nhờ đó RM truy được từng con số AI nhắc tới về luật và dữ liệu sinh ra nó.

## 10. RM sửa bản nháp

![RM sửa bản nháp](10-rm-sua-ban-nhap.png)

- **Người dùng:** RM.
- **Người dùng làm gì:** bấm "Chỉnh sửa bản tư vấn" để mở bản nháp ở dạng thô, còn nguyên các mã `{{EV-…}}`, rồi thêm một câu đề nghị khách gửi bảng kê công nợ. RM có thể duyệt bản đã sửa hoặc bỏ phần sửa; trong ca chụp này RM bỏ phần sửa, nên nhật ký ở màn 16 ghi RM duyệt nguyên bản nháp.
- **AI và con người:** con người viết lại câu chữ, và bản sửa vẫn phải qua các luật O như bản của AI. Con số gõ tay không có bằng chứng sẽ bị chặn khi duyệt.

## 11. Hỏi trợ lý, kèm kịch bản giả định

![Hỏi trợ lý](11-hoi-tro-ly-what-if.png)

- **Người dùng:** RM. Khách hàng không có trợ lý.
- **Người dùng làm gì:** hỏi "Nếu nhà cung cấp gia hạn 60 ngày thì sao?". Engine chạy lại N01 với 60 ngày: nhu cầu vốn từ 5.306.000.000 đ còn 4.632.000.000 đ. Khung dưới câu trả lời ghi "Kịch bản tham khảo · Kết luận hồ sơ giữ nguyên". RM có thể bôi đen số liệu trên hồ sơ để hỏi kèm.
- **AI và con người:** AI hiểu câu hỏi và viết câu trả lời; engine tính con số của kịch bản. Tên doanh nghiệp, mã số thuế và số tài khoản được che trước khi câu hỏi tới mô hình.

## 12. Duyệt, rồi gửi, rồi khách hàng mới thấy

RM đã duyệt nhưng chưa gửi:

![RM đã duyệt, chưa gửi](12a-sme0009-rm-da-duyet.png)

Cùng lúc đó, khách hàng chưa thấy khuyến nghị:

![Khách hàng trước khi RM gửi](12-khach-truoc-khi-gui.png)

Sau khi RM bấm "Gửi bản tư vấn":

![Khách hàng sau khi RM gửi](12b-khach-hang-sme0009.png)

- **Người dùng:** RM (ảnh đầu), khách hàng SME0009 (hai ảnh sau).
- **Người dùng làm gì:** RM duyệt nội dung, rồi bấm "Gửi bản tư vấn" ở bước riêng, hoặc mở lại hồ sơ. Trước khi RM gửi, khách chỉ thấy tiến độ và việc cần làm: báo giấy tờ đã có, hẹn ngày nộp, tự nêu nhu cầu vốn ước tính. Sau khi RM gửi, khách đọc kết luận, sản phẩm, số tiền, ngày dự kiến có vốn và phần diễn giải. Màn hình cũng ghi rằng ngày dự kiến có vốn, tính từ ngày chốt dữ liệu 03/12/2026, đã qua, và nhắc khách liên hệ RM để có ngày mới.
- **AI và con người:** khách chỉ thấy nội dung RM đã duyệt và gửi, không thấy bằng chứng nội bộ hay trợ lý. Màn hình nhắc rằng đây là bản tư vấn, không phải quyết định cấp tín dụng, và ngân hàng quyết định việc cho vay sau khi thẩm định hồ sơ.

## 13. SME0007: chưa đề xuất cho vay

Màn Tổng quan:

![SME0007 chưa đề xuất cho vay](13-sme0007-khong-vay.png)

Bản tư vấn:

![Bản tư vấn của SME0007](13b-sme0007-ban-tu-van.png)

- **Người dùng:** RM.
- **Người dùng làm gì:** đọc kết luận D02: thiếu hụt kéo dài, chưa xác định được nguồn trả nợ. Bản nháp nêu dòng tiền ròng âm từ tuần 1 đến tuần 8 và khoản chi vượt thu 229.490.000 đ mỗi tháng, rồi gợi ý tăng biên lợi nhuận và giảm chi phí vận hành.
- **AI và con người:** engine quyết định D02. Luật O02 chặn bản nháp có kết luận khác D02, hoặc khuyên vay một sản phẩm nêu bằng mã, ví dụ "Nên vay P-VCB-OD". RM đọc lại trước khi duyệt.

## 14. SME1091: chỉ tư vấn sản phẩm VPBank

![SME1091 chỉ VPBank](14-sme1091-chi-vpbank.png)

- **Người dùng:** RM.
- **Người dùng làm gì:** xem đề xuất bao thanh toán nội địa (P-VPB-FACT, 4.035.000.000 đ), trả nợ từ khoản phải thu AR-SME1091-0061. Hồ sơ có hai biện pháp không cần vay; nếu người mua đồng ý trả sớm thì nhu cầu vốn còn 0 đ. Bảng so sánh chỉ có sản phẩm VPBank.
- **AI và con người:** engine áp phạm vi tư vấn khi lọc sản phẩm; luật O02 chặn bản nháp nhắc mã sản phẩm ngoài phạm vi.

## 15. SME0071: khách hàng đọc khuyến nghị

![Khách hàng SME0071](15-khach-hang-sme0071.png)

- **Người dùng:** khách hàng SME0071.
- **Người dùng làm gì:** đọc khuyến nghị RM đã gửi: thấu chi có tài sản bảo đảm của Vietcombank, 1.719.000.000 đ. Bản tư vấn nói rõ nếu nhà cung cấp đồng ý gia hạn hóa đơn thì doanh nghiệp không cần vay, và khoản vay chỉ là phương án dự phòng.
- **AI và con người:** AI soạn, RM duyệt và gửi, khách hàng đọc. Khách có thể thu hồi đồng ý dùng dữ liệu ngay trên trang này.

## 16. Nhật ký kiểm toán

![Nhật ký kiểm toán](16-nhat-ky-kiem-toan.png)

- **Người dùng:** RM và chuyên viên thẩm định.
- **Người dùng làm gì:** xem chín sự kiện của SME0009 theo thứ tự: ghi nhận đồng ý, engine tính, AI nộp bản nháp, bản nháp đạt kiểm tra, hai lần hỏi trợ lý và một kịch bản giả định, RM duyệt, RM gửi. Mỗi sự kiện có thời điểm, người thực hiện và trạng thái trước, sau. Có thể lọc riêng thao tác của người dùng và cập nhật tự động.
- **AI và con người:** nhật ký chỉ ghi thêm và tách rõ ai làm gì, nên chứng minh được người duyệt và gửi là RM.

## 17. Khả năng kịp hạn thanh toán

![Hạn thanh toán](17-han-thanh-toan.png)

- **Người dùng:** RM.
- **Người dùng làm gì:** xem ngày bộ phận tín dụng phải phản hồi muộn nhất để tiền về kịp hạn 25/12/2026: 15/12/2026, vì sản phẩm cần 10 ngày giải ngân. RM ghi ngày phản hồi dự kiến và ngày theo dõi tiếp theo. Chưa có ngày phản hồi thì màn hình ghi "Chưa xác định được khả năng kịp hạn". Engine tính từ ngày chốt dữ liệu 03/12/2026; riêng mốc "Hôm nay" là ngày thật lúc chụp, và màn hình nhắc rằng ngày dự kiến có vốn đã qua.
- **AI và con người:** engine tính các mốc (H01). RM hỏi bộ phận tín dụng và ghi lại câu trả lời.

## 18. Điều kiện bàn giao thẩm định

![Điều kiện bàn giao](18-chuyen-tham-dinh.png)

- **Người dùng:** RM.
- **Người dùng làm gì:** xem hồ sơ đang ở bước thứ hai trong ba bước tiếp nhận và còn thiếu gì để bàn giao. Với SME0009, đã có phương án phù hợp; nguồn trả nợ chưa có chứng từ và giấy tờ bắt buộc chưa đủ.
- **AI và con người:** engine kiểm ba điều kiện (H02). Bàn giao là gửi gói thông tin; bộ phận riêng của ngân hàng thẩm định và quyết định tín dụng.

## 19. Khách hàng tự đồng ý cho dùng dữ liệu

![Khách hàng tự đồng ý](19-khach-tu-dong-y.png)

- **Người dùng:** khách hàng SME0071.
- **Người dùng làm gì:** chọn từng loại dữ liệu cho ngân hàng dùng: hai mục bắt buộc và một mục tùy chọn. Khách cũng có thể tự nêu nhu cầu vốn ước tính để RM tham khảo; engine không dùng số này.
- **AI và con người:** khách hàng quyết định và thu hồi được bất cứ lúc nào. Mỗi lần đồng ý hoặc thu hồi được ghi vào nhật ký kèm thời điểm.
