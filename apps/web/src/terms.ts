// The shared wording in the reader's language, and the same for the sentences the server sends. The engine and
// the API always write terms.vi.json (their sentences are logged and replayed), so English is looked up here.
import en from '../../../packages/engine/engine/terms.en.json';
import vi from '../../../packages/engine/engine/terms.vi.json';
import { LANG, tr } from './lang';

// Typed as the Vietnamese file, so a key missing from the English one fails the typecheck.
export const terms: typeof vi = tr<typeof vi>(vi, en);

const exact = new Map<string, string>();
const templates: { pattern: RegExp; english: string; literal: number }[] = [];
const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Pairs each Vietnamese sentence with its English one; a sentence with {blanks} becomes a pattern.
function pair(from: unknown, to: unknown) {
  if (typeof from === 'string' && typeof to === 'string') {
    if (!/\{\w+\}/.test(from)) exact.set(from, to);
    else {
      const parts = from.split(/\{(\w+)\}/);
      const source = parts.map((p, i) => (i % 2 ? `(?<${p}>.+?)` : escaped(p))).join('');
      const literal = parts.filter((_, i) => i % 2 === 0).join('').length;
      templates.push({ pattern: new RegExp(`^${source}$`, 's'), english: to, literal });
    }
  } else if (from && typeof from === 'object') {
    for (const [key, value] of Object.entries(from)) pair(value, (to as Record<string, unknown>)[key]);
  }
}
pair(vi, en);

// Sentences the API and the engine write in their code rather than in terms.vi.json. One that changes there shows
// in Vietnamese until it is changed here too.
const SERVER_LITERALS: [string, string][] = [
  // cases.py: what still rests on a check, and a task's deadline.
  ['{name}: khách đã báo có, chờ xác minh', '{name}: the customer says they have it, awaiting verification'],
  ['{name}: khách hẹn nộp ngày {date}', '{name}: the customer will submit it on {date}'],
  ['{who} hóa đơn {document}', '{who}, invoice {document}'],
  ['Chưa đủ điều kiện bàn giao thẩm định: {label}', 'Not yet ready for appraisal handoff: {label}'],
  ['Hạn {date}', 'Due {date}'],
  // users.py: the demo users.
  ['RM Chi nhánh 01', 'RM, Branch 01'],
  ['Chuyên viên thẩm định 01', 'Appraiser 01'],
  ['Khách hàng {sme}', 'Customer {sme}'],
  // assistant.py and cases.py: what the assistant is doing.
  ['Đang đọc hồ sơ', 'Reading the case'],
  ['Đang phân tích câu hỏi', 'Analysing the question'],
  ['Đang viết câu trả lời', 'Writing the answer'],
  ['Đang kiểm tra câu trả lời', 'Checking the answer'],
  ['Đang tính kịch bản tham khảo', 'Working out a what-if scenario'],
  ['Đang đọc căn cứ {id}', 'Reading evidence {id}'],
  ['Đang tìm căn cứ {about}', 'Looking for evidence on {about}'],
  ['Đang tìm căn cứ', 'Looking for evidence'],
  ['Đang tra cứu hồ sơ', 'Looking up the case'],
  // workflow.py: the field a refusal names.
  ['Lý do', 'Reason'],
  ['Ghi chú', 'Note'],
  ['Câu hỏi', 'The question'],
  ['Đoạn được chọn', 'The selected passage'],
  ['Ngày hẹn nộp', 'Submission date'],
  ['Ngày phản hồi dự kiến', 'Expected response date'],
  ['Ngày cập nhật tiếp theo', 'Next update date'],
  ['Ngày cần vốn', 'Date the funds are needed'],
  // The data package: a document it names differently, industries and legal forms. Product
  // and business names stay as the bank writes them.
  ['Báo cáo tài chính năm gần nhất và số liệu tạm', 'Latest annual financial statements and interim figures'],
  ['Chế biến thực phẩm', 'Food processing'],
  ['Phân phối dược phẩm', 'Pharmaceutical distribution'],
  ['Logistics và vận tải', 'Logistics and transport'],
  ['Phân phối hàng tiêu dùng', 'Consumer goods distribution'],
  ['Bao bì và nhựa', 'Packaging and plastics'],
  ['Ẩm thực và đồ uống', 'Food and beverage'],
  ['Nông sản và chế biến', 'Agriculture and processing'],
  ['Xây dựng và MEP', 'Construction and MEP'],
  ['Cơ khí chế tạo', 'Mechanical manufacturing'],
  ['Gỗ và nội thất', 'Wood and furniture'],
  ['Bán lẻ trên sàn thương mại điện tử', 'E-commerce marketplace retail'],
  ['Dịch vụ B2B', 'B2B services'],
  ['Dệt may gia công', 'Garment contract manufacturing'],
  ['Hộ kinh doanh', 'Household business'],
  ['TNHH', 'Limited company'],
  ['TNHH MTV', 'Single-member limited company'],
  ['CP', 'Joint-stock company'],
  ['DNTN', 'Private enterprise'],
];
for (const [from, to] of SERVER_LITERALS) pair(from, to);
// The most specific pattern first.
templates.sort((a, b) => b.literal - a.literal);

function translate(text: string): string {
  const hit = exact.get(text);
  if (hit !== undefined) return hit;
  // A task's sentence ends with its deadline, which the patterns below would swallow.
  const due = text.lastIndexOf(' · Hạn ');
  if (due > 0) return `${translate(text.slice(0, due))} · ${translate(text.slice(due + 3))}`;
  for (const { pattern, english } of templates) {
    const found = pattern.exec(text)?.groups;
    if (found) return english.replace(/\{(\w+)\}/g, (_, name: string) => translate(found[name] ?? ''));
  }
  // A blank filled with several terms, "tên doanh nghiệp, mã số thuế".
  const items = text.split(', ');
  if (items.length > 1 && items.every((i) => exact.has(i))) return items.map((i) => exact.get(i)).join(', ');
  return text;
}

/** A sentence or name the server sent, in the reader's language; unknown text is returned as it is. */
export const localize = (text: string): string => (LANG === 'en' ? translate(text) : text);
