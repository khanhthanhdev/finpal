import { tr } from '../lang';
import type { SemanticTone } from '../tokens';
import { Badge } from '../ui/Badge';
import { cardClass } from '../ui/Card';
import { cx } from '../ui/cx';
import { useScrollStep } from '../useScrollStep';

// A drawing for the public page, not a forecast: it belongs to no business, so it shows shapes and no amounts.
// The units below only place the line on the drawing.

const WEEKS = 26;
const TOP = 100;
const HEIGHT = 135;
const BUFFER = 15;

// The balance from day-to-day trading; the events of a scenario move it up or down from their week on.
const TRADING = [
  60, 64, 58, 61, 53, 57, 50, 54, 48, 51, 46, 50, 45, 49, 44, 48, 43, 47, 43, 48, 44, 50, 46, 51, 47, 52, 49,
];

type EventId = 'fund' | 'pay' | 'collect' | 'repay';
/** The week an event happens, and the side of its marker its label sits on. */
type Mark = { week: number; side: 'left' | 'right' };

const EVENTS: { id: EventId; label: string; row: 0 | 1 }[] = [
  { id: 'fund', label: tr('Nhận vốn', 'Funds arrive'), row: 0 },
  { id: 'repay', label: tr('Trả nợ', 'Repayment'), row: 0 },
  { id: 'pay', label: tr('Khoản chi lớn', 'Large payment'), row: 1 },
  { id: 'collect', label: tr('Khách trả tiền', 'Customer pays'), row: 1 },
];

type Scenario = {
  tab: string;
  /** What the choice comes to, for a reader who takes in nothing else. */
  result: [tone: SemanticTone, label: string];
  title: string;
  text: string;
  moves: [week: number, amount: number][];
  marks: Partial<Record<EventId, Mark>>;
};

const RECEIPTS: Scenario['moves'] = [
  [15, 40],
  [16, 35],
];

const AS_IS: Scenario = {
  tab: tr('Để nguyên', 'As it is'),
  result: ['danger', tr('Thiếu tiền', 'Runs out of cash')],
  title: tr('Khoản chi đến hạn trước khi khách trả tiền', 'A payment falls due before your customer pays'),
  text: tr(
    'Số dư xuống dưới 0 cho tới khi tiền về. Dự báo 26 tuần giúp bạn thấy giai đoạn này từ sớm.',
    'The balance stays below zero until the money comes in. A 26-week forecast shows you this early.',
  ),
  moves: [[9, -70], ...RECEIPTS],
  marks: { pay: { week: 9, side: 'left' }, collect: { week: 15, side: 'right' } },
};

const PAY_LATER: Scenario = {
  tab: tr('Lùi hạn chi', 'Pay later'),
  result: ['ok', tr('Đủ tiền, không cần vay', 'Enough cash, no loan')],
  title: tr('Nhà cung cấp đồng ý lùi hạn, bạn chi sau khi tiền về', 'Your supplier agrees to wait until you are paid'),
  text: tr(
    'Trong ví dụ này, doanh nghiệp không cần vay để qua giai đoạn thiếu tiền.',
    'In this example, the business gets through without borrowing.',
  ),
  moves: [[16, -70], ...RECEIPTS],
  marks: { pay: { week: 16, side: 'right' }, collect: { week: 15, side: 'left' } },
};

const FUNDED: Scenario = {
  tab: tr('Bổ sung vốn', 'Add funding'),
  result: ['warn', tr('Đủ tiền, có chi phí vay', 'Enough cash, at a borrowing cost')],
  title: tr('Có vốn trước hạn chi, trả nợ khi tiền về', 'Borrow before the payment, repay from receipts'),
  text: tr(
    'Vay vốn có chi phí và cần ngân hàng thẩm định, nên cần so với các cách không phải vay.',
    'Borrowing has a cost and needs bank appraisal, so compare it with the options that need no loan.',
  ),
  moves: [[8, 45], [9, -70], ...RECEIPTS, [17, -47]],
  marks: {
    fund: { week: 8, side: 'left' },
    pay: { week: 9, side: 'left' },
    collect: { week: 15, side: 'right' },
    repay: { week: 17, side: 'right' },
  },
};

const SCENARIOS = [AS_IS, PAY_LATER, FUNDED];

const levels = ({ moves }: Scenario) =>
  TRADING.map((level, week) => moves.reduce((sum, [from, amount]) => (week >= from ? sum + amount : sum), level));

const left = (week: number) => `${(week / WEEKS) * 100}%`;
const top = (level: number) => `${((TOP - level) / HEIGHT) * 100}%`;

const MOVE = 'transition-all duration-700 ease-soft motion-reduce:transition-none';

/** The cash line of an imaginary business under three choices. The drawing stays in place while the page scrolls
 * through them, and the line moves from one to the next; a button goes straight to its choice. On a window too low
 * to hold the drawing nothing is pinned, and the buttons alone change it. */
export function CashFlowSketch() {
  const { ref, step, setStep } = useScrollStep<HTMLDivElement>();
  const scenario = SCENARIOS[step] ?? AS_IS;
  const choose = (i: number) => {
    const stretch = ref.current?.children[i];
    // No height: this window pins nothing, so there is nowhere to scroll to.
    if (!stretch?.clientHeight) setStep(i);
    else {
      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      stretch.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' });
    }
  };
  const line = levels(scenario);
  // Every scenario has the same number of points, so the browser can move one path into the other.
  const path = `M${line.map((level, week) => `${week} ${TOP - level}`).join('L')}`;
  const area = `${path}L${WEEKS} ${TOP}L0 ${TOP}Z`;

  return (
    <div className="relative">
      {/* The stretch of page that belongs to each choice. */}
      <div ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0 hidden grid-rows-3 tall:grid">
        {SCENARIOS.map(({ tab }, i) => (
          // Where a button lands: the first at the pinned place, the others just past the middle of the window.
          <div key={tab} className={i === 0 ? 'scroll-mt-20' : 'scroll-mt-[45vh]'} />
        ))}
      </div>
      <div className="tall:sticky tall:top-20">
        <figure className={cx(cardClass({ padding: 'lg', radius: 'panel' }), 'stand-up')}>
          <div className="flex flex-col-reverse gap-5 lg:flex-row lg:items-start lg:justify-between">
            {/* Room for the longest wording, so the chart below does not jump between choices. */}
            <figcaption aria-live="polite" className="min-h-40 max-w-2xl sm:min-h-24">
              <Badge tone={scenario.result[0]} dot>
                {scenario.result[1]}
              </Badge>
              <p className="mt-2 text-display-sm sm:text-display-md">{scenario.title}</p>
              <p className="mt-1.5 text-label text-ink-muted">{scenario.text}</p>
            </figcaption>
            <fieldset className="segmented shrink-0 self-start">
              <legend className="sr-only">{tr('Chọn cách xử lý', 'Choose what to do')}</legend>
              {SCENARIOS.map((option, i) => (
                <button
                  key={option.tab}
                  type="button"
                  aria-pressed={option === scenario}
                  onClick={() => choose(i)}
                  className="segment px-2 sm:px-3.5"
                >
                  {option.tab}
                </button>
              ))}
            </fieldset>
          </div>

          <div aria-hidden="true" className="reveal-right pb-16">
            <div className="relative h-56 sm:h-64">
              <svg
                aria-hidden="true"
                viewBox={`0 0 ${WEEKS} ${HEIGHT}`}
                preserveAspectRatio="none"
                className="absolute inset-0 size-full"
              >
                <clipPath id="below-zero">
                  <rect y={TOP} width={WEEKS} height={HEIGHT - TOP} />
                </clipPath>
                <path
                  d={area}
                  style={{ d: `path("${area}")` }}
                  clipPath="url(#below-zero)"
                  className={cx('fill-rose', MOVE)}
                />
                <g fill="none">
                  <path
                    d={`M0 ${TOP - BUFFER}H${WEEKS}`}
                    vectorEffect="non-scaling-stroke"
                    strokeDasharray="6 4"
                    className="stroke-ink-faint"
                  />
                  <path d={`M0 ${TOP}H${WEEKS}`} vectorEffect="non-scaling-stroke" className="stroke-rose-ink" />
                  <path
                    d={path}
                    style={{ d: `path("${path}")` }}
                    vectorEffect="non-scaling-stroke"
                    strokeWidth="3"
                    strokeLinejoin="round"
                    className={cx('stroke-brand', MOVE)}
                  />
                </g>
              </svg>

              <span
                className="absolute right-0 -translate-y-full pb-1 text-caption text-ink-muted"
                style={{ top: top(BUFFER) }}
              >
                {tr('Mức dự phòng', 'Cash buffer')}
              </span>
              <span className="absolute right-0 pt-1 text-caption text-rose-ink" style={{ top: top(0) }}>
                {tr('Hết tiền', 'Out of cash')}
              </span>
              {/* Inside the red area; under it on a phone, where the area is narrower than the words. */}
              <span
                className={cx(
                  'absolute -translate-x-1/2 translate-y-6 whitespace-nowrap sm:-translate-y-1/2 text-caption font-medium text-rose-ink',
                  MOVE,
                  scenario !== AS_IS && 'opacity-0',
                )}
                style={{ left: left(12), top: top(-12) }}
              >
                {tr('Thiếu tiền', 'Shortfall')}
              </span>

              {EVENTS.map(({ id, label, row }) => {
                const mark = scenario.marks[id];
                // An event the choice does not have waits, unseen, where the last choice shows it.
                const { week, side } = mark ?? FUNDED.marks[id] ?? { week: 0, side: 'right' };
                return (
                  <div
                    key={id}
                    className={cx('absolute w-px bg-line-strong', MOVE, !mark && 'opacity-0')}
                    style={{ left: left(week), top: top(line[week] ?? 0), bottom: row === 0 ? '-1.75rem' : '-3.5rem' }}
                  >
                    <span className="absolute top-0 left-1/2 size-3 -translate-1/2 rounded-full border-2 border-paper bg-ink" />
                    <span
                      className={cx(
                        'absolute bottom-0 whitespace-nowrap text-caption font-medium text-ink',
                        side === 'left' ? 'right-2' : 'left-2',
                      )}
                    >
                      {label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
          <p className="border-t border-line pt-4 text-caption text-ink-muted">
            {tr(
              'Hình minh họa số dư qua 26 tuần, không phải số liệu của một doanh nghiệp cụ thể.',
              'An illustration of a balance over 26 weeks, not the figures of any real business.',
            )}
          </p>
        </figure>
      </div>
      {/* The scrolling the pinned drawing has: a sticky box stays inside its parent's content, so not padding. */}
      <div className="hidden h-[120vh] tall:block" />
    </div>
  );
}
