// Amounts, percentages, dates and counts of days or weeks as the engine's text writes them, such as
// "4.959.512.000 đồng", "11,6%", "28/04/2027", "136 ngày" and "tuần 4". Codes such as SME0009 or AP-SME0009-0037
// are left alone: a figure may not follow a letter, a dot or a hyphen.
const FIGURE =
  /((?<![\p{L}\d.-])(?:-?\d{1,3}(?:\.\d{3})+(?:,\d+)?(?:\s?(?:₫|đồng))?|\d+(?:,\d+)?\s?%|\d{2}\/\d{2}\/\d{4}|\d+\s(?:ngày|tuần|tháng)|tuần\s\d+)(?![\p{L}\d]))/u;

/** Text whose figures have no evidence to open, such as the customer's approved advice, with each figure
 * marked so it stands out. It only finds the figures already in the text; it never computes one. */
export function Figures({ text }: { text: string }) {
  return text.split(FIGURE).map((part, i) =>
    // split with one capturing group puts every match at an odd index.
    i % 2 ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: the parts of a fixed text never reorder
      <span key={i} className="fig">
        {part}
      </span>
    ) : (
      part
    ),
  );
}
