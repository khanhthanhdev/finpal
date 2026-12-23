# Business Flow Diagram — As-Is và To-Be

Sản phẩm: Finpal, trợ lý tư vấn vốn lưu động cho RM. Đây là Deliverable 3, được nhúng vào BRD (mục 3). Cập nhật: 23/12/2026. Bộ luật: `RULE_SET_VERSION 0.7.0`.

Mỗi bước ghi rõ làn (ai làm) ở dòng đầu và được tô màu theo làn: Khách hàng, RM, AI agent, Rule engine, Thẩm định. Màu cho biết chỗ AI làm việc và chỗ con người xem xét.

| Màu | Làn | Ý nghĩa |
|---|---|---|
| Trắng | Khách hàng | Chủ SME, kế toán |
| Cam, viền đậm | RM, Thẩm định | Con người xem xét hoặc quyết định |
| Tím | AI agent | Model ngôn ngữ soạn lời; chỉ thấy dữ liệu đã che |
| Xanh dương | Rule engine | Luật tất định, tính mọi con số, ghi sổ bằng chứng |
| Đỏ nhạt | (As-Is) | Điểm nghẽn theo Phụ lục C |
| Xám, nét đứt | | Ngoài MVP, thuộc lộ trình |

Ảnh đã render: [business-flow-as-is.png](business-flow-as-is.png), [business-flow-to-be.png](business-flow-to-be.png), kèm bản `.svg` cùng tên. Render lại bằng `bunx @mermaid-js/mermaid-cli -i <file>.mmd -o <file>.png -s 2 -b white` (trên Windows thêm `-p` với cấu hình puppeteer trỏ tới Edge).

## 1. As-Is: hành trình hiện nay (theo Phụ lục C của đề bài)

Không có AI và không có rule engine. RM tự tra dữ liệu mà ngân hàng đã có.

```mermaid
---
config:
  flowchart:
    wrappingWidth: 360
---
flowchart TB
    classDef pain fill:#fde8e8,stroke:#c0392b,stroke-width:2px,color:#000
    classDef human fill:#fff4e0,stroke:#e67e22,stroke-width:3px,color:#000
    classDef cust fill:#ffffff,stroke:#555,stroke-width:1px,color:#000
    classDef sys fill:#eeeeee,stroke:#777,color:#000

    A1["<b>Khách hàng</b><br/>1. Sự kiện kích hoạt: thắng đơn hàng,<br/>NCC đòi đặt cọc, vào mùa cao điểm"]:::cust
    A2["<b>Khách hàng</b><br/>2. Tự ước lượng số tiền thiếu bằng tay<br/>⚠ không có dự báo dòng tiền, thấy lỗ hổng muộn"]:::pain
    A3["<b>Khách hàng</b><br/>3. Tự tìm phương án: chi nhánh, website,<br/>người quen, vay ngoài, nợ nhà cung cấp<br/>⚠ khó so chi phí, tốc độ, điều kiện"]:::pain
    R4["<b>RM</b><br/>4. Đề xuất sản phẩm có sẵn<br/>⚠ nghiêng về vay có tài sản bảo đảm"]:::pain
    SYS["<b>Hệ thống hiện có</b><br/>sao kê, hóa đơn điện tử, CIC<br/>RM tự tra cứu từng nguồn"]:::sys
    A5["<b>Khách hàng + RM</b><br/>5. Gom giấy tờ, lập tờ trình bằng tay<br/>⚠ yêu cầu khác nhau theo sản phẩm, hồ sơ đi lại"]:::pain
    T6{"<b>Thẩm định</b><br/>6. Thẩm định, tra CIC,<br/>khảo sát, phê duyệt<br/>⚠ chờ lâu, không thấy tiến độ"}:::human
    A7["<b>Khách hàng + Thẩm định</b><br/>7. Ký hợp đồng, nộp chứng từ, giải ngân<br/>⚠ tiền có thể về sau ngày chi trọng yếu"]:::pain
    R8["<b>RM</b><br/>8. Theo dõi, nhắc nợ thủ công"]:::pain
    R9["<b>RM</b><br/>9. Rà soát hạn mức hằng năm<br/>⚠ làm lại gần như từ đầu"]:::pain

    A1 --> A2 --> A3 --> R4 --> A5 --> T6
    SYS -. "tra cứu thủ công" .-> A5
    T6 -- "thiếu giấy tờ: quay lại" --> A5
    T6 -- "duyệt" --> A7 --> R8 --> R9
    R9 -. "năm sau" .-> A2
```

| Bước | Khó khăn hôm nay (Phụ lục C) |
|---|---|
| 1. Kích hoạt | Lỗ hổng tiền thường được thấy muộn, sát ngày chi. |
| 2. Ước lượng nhu cầu | Không có dự báo dòng tiền; số tiền và thời điểm ước bằng tay. |
| 3. Tìm phương án | Phương án rải rác, khó so chi phí, tốc độ, điều kiện. |
| 4. Đề xuất | RM đề xuất sản phẩm có sẵn, nghiêng về vay có tài sản bảo đảm; sản phẩm hợp hơn có thể không được nêu. |
| 5. Hồ sơ | Yêu cầu khác nhau theo sản phẩm; hồ sơ đi lại vì thiếu giấy tờ; nhiều lần lên chi nhánh. |
| 6. Thẩm định | Chờ lâu, khách không thấy tiến độ. |
| 7. Giải ngân | Tiền có thể về sau ngày chi trọng yếu. |
| 8–9. Theo dõi, gia hạn | Theo dõi thủ công; rà soát hạn mức làm lại từ đầu. |

## 2. To-Be: hành trình với Finpal (MVP bao bước 2–5)

```mermaid
---
config:
  flowchart:
    wrappingWidth: 360
---
flowchart TB
    classDef ai fill:#efe3fb,stroke:#7d3c98,stroke-width:2px,color:#000
    classDef human fill:#fff4e0,stroke:#e67e22,stroke-width:3px,color:#000
    classDef engine fill:#e3f1fb,stroke:#2471a3,stroke-width:2px,color:#000
    classDef out fill:#f4f4f4,stroke:#999,stroke-dasharray:5 5,color:#555
    classDef cust fill:#ffffff,stroke:#555,stroke-width:1px,color:#000

    K1["<b>Khách hàng</b><br/>Sự kiện kích hoạt: đơn hàng, đặt cọc NCC, mùa vụ"]:::cust
    R1["<b>Khách hàng hoặc RM</b><br/>Khách tự đồng ý tra CIC và dùng dữ liệu (give_consent),<br/>hoặc RM ghi đồng ý khách đưa ngoài hệ thống (record_consent)"]:::human
    E1["<b>Rule engine</b><br/>C01–C04: số dư 26 tuần, thâm hụt thực,<br/>mức an toàn, nhu cầu vốn"]:::engine
    E2["<b>Rule engine</b><br/>E01a–E10: 10 điều kiện Phụ lục A<br/>P01–P10: số tiền, chi phí, kịp hạn, giấy tờ, rủi ro"]:::engine
    E3["<b>Rule engine</b><br/>N01–N03: hành động không cần vay<br/>D01–D07: kết luận · V01: phương án VPBank<br/>H01–H03: hạn xử lý, bàn giao, kế hoạch chính<br/>mỗi luật ghi một bản ghi bằng chứng"]:::engine
    G1["<b>AI agent — soạn nháp</b><br/>giải thích kết quả engine;<br/>mọi con số là placeholder {{evidence_id.field}}"]:::ai
    O1{"<b>Rule engine</b><br/>O01–O08, O10, O11 kiểm tra bản nháp"}:::engine
    G2["<b>Rule engine — template</b><br/>soạn tất định sau 2 bản nháp trượt;<br/>template trượt thì RM nhận bảng số"]:::engine
    R2["<b>RM — người xem xét</b><br/>Đọc bản nháp cạnh bảng số và sổ bằng chứng"]:::human
    QA["<b>AI agent — trợ lý hỏi đáp</b><br/>giải thích; gọi engine chạy what-if N01/N02<br/>chỉ RM và thẩm định thấy, không đổi kết luận"]:::ai
    R3{"<b>RM quyết định</b>"}:::human
    T0["<b>Thẩm định</b><br/>Ghi ý kiến về bản nháp (record_opinion);<br/>không chặn việc duyệt, khách không thấy"]:::human
    R4["<b>RM</b><br/>Gửi bản đã duyệt (send), có số phiên bản"]:::human
    K2["<b>Khách hàng</b><br/>Đọc bản RM đã gửi, đánh dấu giấy tờ,<br/>lời nhắc: không phải quyết định cấp tín dụng"]:::cust
    R5["<b>RM</b><br/>Xác minh giấy tờ, ghi ETA phản hồi và câu trả lời của đối tác;<br/>H01, H02, H03 chạy lại trong sổ bằng chứng riêng<br/>(làm được từ khi engine đã tính)"]:::human
    T1["<b>RM → Thẩm định</b><br/>Đủ ba điều kiện H02: xuất gói bàn giao (hand_off)"]:::human
    T2["<b>Thẩm định — ngoài MVP</b><br/>Thẩm định, CIC thật, phê duyệt, giải ngân"]:::out

    K1 --> R1
    R1 -- "đủ hai đồng ý" --> E1 --> E2 --> E3 --> G1 --> O1
    O1 -- "trượt lần 1: soạn lại" --> G1
    O1 -- "trượt lần 2" --> G2
    G2 --> R2
    O1 -- "qua đủ mười luật" --> R2
    R2 <--> QA
    R2 --> R3
    T0 -. "ý kiến" .-> R3
    R3 -- "duyệt (bản RM sửa cũng phải qua luật O)" --> R4 --> K2
    R3 -- "trả lại kèm nhận xét" --> G1
    R3 -- "đóng hồ sơ, có lý do" --> X(("Đóng"))
    K2 --> R5 --> T1 -.-> T2
    R5 -- "kế hoạch chính đổi: RM trả lại hoặc mở lại để soạn lại" --> G1
```

### Ai làm gì trong To-Be

| Bước | Làn | Việc | Kiểm soát |
|---|---|---|---|
| Đồng ý | Khách hàng hoặc RM (con người) | Khách tự đồng ý tra CIC và dùng dữ liệu, hoặc RM ghi đồng ý khách đưa ngoài hệ thống kèm kênh | Thiếu đồng ý thì engine và agent không chạy; lần thử bị từ chối vẫn ghi nhật ký |
| Tính | Rule engine | C → E → P → N → D → V → H; mỗi luật ghi một bản ghi bằng chứng | Cùng dữ liệu và cùng phiên bản luật cho cùng kết quả; đổi tham số phải tăng `RULE_SET_VERSION` |
| Soạn | AI agent | Viết lời giải thích; kết luận và sản phẩm do engine quyết định | Chỉ thấy dữ liệu đã che; mọi con số là placeholder |
| Kiểm tra | Rule engine | O01–O08, O10 và O11 chạy trên mọi bản nháp | Trượt thì soạn lại; 2 lần trượt thì template; template trượt thì RM nhận bảng số của engine |
| Xem xét | RM (con người) | Duyệt, sửa, trả lại kèm nhận xét, hoặc đóng; duyệt xong thì gửi khách ở một bước riêng | Chỉ vai RM duyệt và gửi được; bản RM sửa cũng phải qua đủ mười luật; mỗi lần gửi có số phiên bản |
| Hỏi đáp, what-if | RM, AI agent, Rule engine | RM hỏi; engine chạy lại N01/N02 với giả định của RM trong sổ riêng | Câu trả lời qua O01, O02, O04, O06, O08, O09; không đổi quyết định, bản nháp hay màn hình khách |
| Khách xem | Khách hàng | Chỉ thấy hồ sơ của mình, sau khi RM duyệt rồi gửi | Lời nhắc: tư vấn, không phải quyết định cấp tín dụng |
| Theo dõi, bàn giao | RM (con người), Rule engine | RM xác minh giấy tờ, ghi ETA và câu trả lời của đối tác; xuất gói bàn giao | H01, H02, H03 chạy lại trong sổ riêng; bàn giao chỉ khi H02 đủ ba điều kiện |
| Thẩm định | Thẩm định | MVP: đọc hồ sơ, nhật ký và gói bàn giao; ghi ý kiến trước khi RM duyệt. Thẩm định thật ở giai đoạn sau | Đầu ra của agent không phải kết luận thẩm định |
