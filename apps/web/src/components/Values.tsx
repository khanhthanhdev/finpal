import {
  ACTION_LABELS,
  formatAmount,
  formatDate,
  ITEM_LABELS,
  OUTCOME_LABELS,
  PARTNER_RESPONSE_LABELS,
  PLAN_LABELS,
  SKIP_REASON_LABELS,
  SOURCE_LABELS,
  TIMING_LABELS,
} from '../format';
import { tr } from '../lang';
import { useUi } from '../store';
import { localize, terms } from '../terms';
import { Badge } from '../ui/Badge';

// Engine records and log details as people read them: digits grouped, dates as dd/mm/yyyy, yes or no as a
// badge, a list of records as a table, and the engine's field names and codes in Vietnamese with the original in
// the tooltip. Formatting only: every figure is shown as the engine wrote it.

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
// An input the engine read from another record, keyed "EV-SME0009-C01.balances".
const EVIDENCE_REF = /^(EV-[\w-]+)\.(.+)$/;
// How C02 names the whole balance line it read, "B(1..26)".
const WEEKLY_BALANCES = /^B\((\d+)\.\.(\d+)\)$/;

const FIELD_LABELS: Record<string, string> = terms.truong_du_lieu;

/** A field's name as people read it. An input is named by its table, "customers.la_anchor", and a forecast week by
 * its number, "weekly_cashflow_forecast.tuan_3.chi_ky_vong_vnd"; only the last part says what the value is. */
const fieldLabel = (name: string) => {
  const parts = name.split('.');
  const week = parts.map((p) => /^tuan_(\d+)$/.exec(p)?.[1]).find(Boolean);
  const label = FIELD_LABELS[parts.at(-1) ?? ''];
  if (!label) return name;
  return week ? `${label} · ${tr(`Tuần ${week}`, `Week ${week}`)}` : label;
};

// The codes an engine record holds as a value.
const CODE_LABELS: Record<string, string> = {
  ...ACTION_LABELS,
  ...ITEM_LABELS,
  ...OUTCOME_LABELS,
  ...PARTNER_RESPONSE_LABELS,
  ...PLAN_LABELS,
  ...SKIP_REASON_LABELS,
  ...SOURCE_LABELS,
  ...TIMING_LABELS,
};

// Fields that hold what a person or the model wrote, shown in the language it was written in.
const AUTHORED = new Set(['answer', 'comment', 'note', 'question', 'reason', 'text']);

type Row = Record<string, unknown>;
const isRow = (v: unknown): v is Row => v !== null && typeof v === 'object' && !Array.isArray(v);
const isFlat = (v: unknown) => v === null || typeof v !== 'object';

/** One value: a number, date, flag or text, or a list or table when the value is one. Text that is `authored` is
 * never translated. */
export function Value({ value, authored = false }: { value: unknown; authored?: boolean }) {
  if (value === null || value === undefined || value === '') return <span className="text-ink-faint">—</span>;
  if (typeof value === 'boolean')
    return (
      // Neutral either way: whether yes is good depends on the field (passed vs open_at_end).
      <Badge size="sm" dot={value ? 'bg-ink' : 'bg-ink-faint'}>
        {value ? tr('Có', 'Yes') : tr('Không', 'No')}
      </Badge>
    );
  if (typeof value === 'number')
    return (
      <span className={`font-medium tabular-nums ${value < 0 ? 'text-rose-ink' : 'text-ink'}`}>
        {formatAmount(value)}
      </span>
    );
  const weeks = typeof value === 'string' && WEEKLY_BALANCES.exec(value);
  if (weeks)
    return (
      <span className="text-ink" title={weeks[0]}>
        {tr(
          `Số dư cuối tuần, từ tuần ${weeks[1]} đến tuần ${weeks[2]}`,
          `End-of-week balance, weeks ${weeks[1]} to ${weeks[2]}`,
        )}
      </span>
    );
  if (typeof value === 'string') {
    const shown = CODE_LABELS[value] ?? (authored ? value : localize(value));
    return ISO_DATE.test(value) ? (
      <span className="font-medium tabular-nums text-ink">{formatDate(value)}</span>
    ) : (
      <span className="whitespace-pre-line break-words text-ink" title={shown === value ? undefined : value}>
        {shown}
      </span>
    );
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return <span className="text-ink-faint">{tr('Không có', 'None')}</span>;
    if (value.every(isFlat))
      return (
        <span className="flex flex-wrap gap-1.5">
          {value.map((v, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a logged list never reorders
            <Badge key={i} size="sm" className="font-normal">
              <Value value={v} authored={authored} />
            </Badge>
          ))}
        </span>
      );
    if (value.every((v) => isRow(v) && Object.values(v).every(isFlat))) return <RowTable rows={value as Row[]} />;
  }
  if (isRow(value)) return <Fields value={value} nested />;
  return <RawJson value={value} />;
}

/** A record's fields as label and value rows. Keys that name another record's field open that record. */
export function Fields({ value, nested = false }: { value: unknown; nested?: boolean }) {
  if (!isRow(value)) return <Value value={value} />;
  const entries = Object.entries(value);
  if (entries.length === 0) return <span className="text-ink-faint">{tr('Không có', 'None')}</span>;
  return (
    <dl
      className={nested ? 'rounded-control bg-paper-sunken px-3.5 py-1 text-label' : 'divide-y divide-line text-label'}
    >
      {entries.map(([key, v]) => (
        <div
          key={key}
          className={`grid gap-1 py-2.5 ${nested ? 'border-line border-b last:border-b-0' : ''} ${isFlat(v) ? 'sm:grid-cols-[minmax(0,11rem)_1fr] sm:items-baseline sm:gap-3' : ''}`}
        >
          <dt className="min-w-0 break-words text-caption text-ink-muted" title={key}>
            <Key name={key} />
          </dt>
          <dd className="min-w-0">
            <Value value={v} authored={AUTHORED.has(key)} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Key({ name }: { name: string }) {
  const open = useUi((s) => s.openEvidence);
  const [, id, field] = EVIDENCE_REF.exec(name) ?? [];
  if (!id || !field) return <>{fieldLabel(name)}</>;
  return (
    <button
      type="button"
      onClick={() => open(id)}
      className="ev text-left text-caption"
      title={tr(`Mở căn cứ ${id}`, `Open evidence ${id}`)}
    >
      {fieldLabel(field)}
    </button>
  );
}

function RowTable({ rows }: { rows: Row[] }) {
  const columns = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  return (
    <div className="relative overflow-x-auto rounded-control bg-paper-sunken">
      <table className="w-full text-caption">
        <thead>
          <tr className="border-line border-b">
            {columns.map((c) => (
              <th key={c} title={c} className="px-3 py-2 text-left font-normal text-ink-muted">
                {fieldLabel(c)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a logged list never reorders
            <tr key={i} className="border-line border-t first:border-t-0">
              {columns.map((c) => (
                <td key={c} className="whitespace-nowrap px-3 py-2">
                  <Value value={r[c]} authored={AUTHORED.has(c)} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The value exactly as the API sent it, folded away, for anyone who needs the raw record. */
export function RawJson({ value, folded = false }: { value: unknown; folded?: boolean }) {
  const pre = (
    <pre className="mt-2 max-h-80 overflow-auto rounded-control bg-paper-sunken p-3.5 font-mono text-[11px] leading-relaxed text-ink-soft">
      {JSON.stringify(value, null, 2)}
    </pre>
  );
  if (!folded) return pre;
  return (
    <details className="text-caption">
      <summary className="cursor-pointer text-ink-muted hover:text-ink">
        {tr('Chi tiết kỹ thuật (JSON)', 'Technical details (JSON)')}
      </summary>
      {pre}
    </details>
  );
}
