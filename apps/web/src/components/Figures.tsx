import type { Segment } from '@h4b/api-client';
import type { ReactNode } from 'react';
import { useUi } from '../store';

// Amounts, percentages, dates and counts of days or weeks as the engine's text writes them, such as
// "4.959.512.000 đồng", "11,6%", "28/04/2027", "136 ngày" and "tuần 4", or in English "4,959,512,000 VND", "11.6%",
// "136 days" and "week 4". Codes such as SME0009 or AP-SME0009-0037 are left alone: a figure may not follow a letter,
// a dot or a hyphen.
const FIGURE =
  /((?<![\p{L}\d.-])(?:-?\d{1,3}(?:\.\d{3})+(?:,\d+)?(?:\s?(?:₫|đồng))?|-?\d{1,3}(?:,\d{3})+(?:\.\d+)?(?:\s?(?:₫|VND))?|\d+(?:[.,]\d+)?\s?%|\d{2}\/\d{2}\/\d{4}|\d+\s(?:ngày|tuần|tháng|days?|weeks?|months?)|(?:tuần|week)\s\d+)(?![\p{L}\d]))/u;

/** Text whose figures have no evidence to open, such as the customer's approved advice, with each figure
 * marked so it stands out. Given `emphasis`, only the figures that start with one of those strings are marked,
 * such as the advice's own amount and date, and the rest read as plain text. It only finds the figures already
 * in the text; it never computes one. */
export function Figures({ text, emphasis }: { text: string; emphasis?: string[] }) {
  const marked = (part: string) => !emphasis || emphasis.some((e) => e && part.startsWith(e));
  return text.split(FIGURE).map((part, i) =>
    // split with one capturing group puts every match at an odd index.
    i % 2 && marked(part) ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: the parts of a fixed text never reorder
      <span key={i} className="fig">
        {part}
      </span>
    ) : (
      part
    ),
  );
}

// A section heading of a draft (O10): "## <heading>" on a line of its own.
const HEADING = /^##[ \t]+(.+?)[ \t]*$/m;

/** A draft cut at its "## " headings into titled sections; text before the first heading has no title. The
 * segments of a figure never hold a heading, so only the text runs are cut. */
export function sections(segments: Segment[]): { title: string | null; segments: Segment[] }[] {
  let current: { title: string | null; segments: Segment[] } = { title: null, segments: [] };
  const out = [current];
  for (const s of segments) {
    if (s.evidence_id) {
      current.segments.push(s);
      continue;
    }
    // split with one capturing group alternates text and headings: text, heading, text, heading, text…
    s.text.split(new RegExp(HEADING.source, 'gm')).forEach((part, i) => {
      if (i % 2) {
        current = { title: part, segments: [] };
        out.push(current);
      } else if (part.trim()) {
        current.segments.push({ ...s, text: (i ? part.replace(/^\n+/, '') : part).replace(/\n+$/, '') });
      }
    });
  }
  return out.filter((b) => b.title !== null || b.segments.length > 0);
}

/** A draft or advice laid out in its sections, each body drawn by `body`. */
export function Sectioned({ segments, body }: { segments: Segment[]; body: (segments: Segment[]) => ReactNode }) {
  return (
    <div className="space-y-5">
      {sections(segments).map((b, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a text's sections are fixed and never reorder
        <section key={i}>
          {b.title && <h4 className="text-title text-ink">{b.title}</h4>}
          <p className="mt-1.5 whitespace-pre-line text-body text-ink-soft">{body(b.segments)}</p>
        </section>
      ))}
    </div>
  );
}

// Punctuation that belongs to the word before it, and must not start a line.
const TRAILING = /^[,.;:!?)\]…%]+/;

/** Text with its figures as evidence links. A figure is a button, which never breaks inside, so the punctuation
 * right after it joins it in one unbreakable group; otherwise a line could start with ", và…". */
export function Segments({ segments }: { segments: Segment[] }) {
  const open = useUi((s) => s.openEvidence);
  const out: ReactNode[] = [];
  let carried = ''; // punctuation already shown with the figure before it
  segments.forEach((s, i) => {
    const text = s.text.slice(carried.length);
    carried = '';
    const id = s.evidence_id;
    if (!id) {
      out.push(text);
      return;
    }
    const next = segments[i + 1];
    if (next && !next.evidence_id) carried = TRAILING.exec(next.text)?.[0] ?? '';
    out.push(
      // biome-ignore lint/suspicious/noArrayIndexKey: a text's segments are fixed and never reorder
      <span key={i} className="whitespace-nowrap">
        <button type="button" title={id} onClick={() => open(id)} className="ev">
          {text}
        </button>
        {carried}
      </span>,
    );
  });
  return out;
}
