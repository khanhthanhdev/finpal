import { getQueueOptions, listCasesOptions, type QueueItem } from '@h4b/api-client';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { errorText, signedOut } from '../caseCache';
import { SignInAgain } from '../components/SignInAgain';
import { formatDate, OUTCOME_LABELS, SCOPE_LABELS, STATE_LABELS, TASK_LABELS, URGENCY_LABELS } from '../format';
import { tr } from '../lang';
import { localize, terms } from '../terms';
import { OUTCOME_TONES, STATE_ORDER, STATE_TONES, URGENCY_TONES } from '../tokens';
import { Badge } from '../ui/Badge';
import { Button, buttonClass } from '../ui/Button';
import { Card } from '../ui/Card';
import { cx } from '../ui/cx';
import { Input } from '../ui/Input';
import { SearchIcon } from './AppLayout';
import { ConsentCard } from './CasePage';

const SCOPE_DOTS: Record<string, string> = { thi_truong: 'bg-ink-faint', chi_vpbank: 'bg-brand' };

export function CaseListPage({ q }: { q: string }) {
  const navigate = useNavigate();
  const [scope, setScope] = useState('');
  const [state, setState] = useState('');
  const [sort, setSort] = useState<Sort<'sme_id' | 'ten_doanh_nghiep' | 'ngay_chi_trong_yeu'>>({
    key: 'sme_id',
    descending: false,
  });
  // The API returns at most 50 matches, so every filter and the sort go to the API, not here.
  const cases = useQuery({
    ...listCasesOptions({ query: { q, scope, state, sort: sort.key, descending: sort.descending, limit: 50 } }),
    placeholderData: keepPreviousData,
    // The data package is read-only, but the state filter reads the case log, which changes.
    staleTime: state ? 0 : Infinity,
  });
  const rows = cases.data ?? [];
  const th = 'eyebrow px-5 py-3.5 text-left';
  const td = 'px-5 py-4 align-middle';

  return (
    <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-page lg:py-14">
      <p className="eyebrow">{tr('Khách hàng doanh nghiệp vừa và nhỏ', 'Small and medium business customers')}</p>
      <h1 className="mt-3 text-display-md sm:text-display-lg">{tr('Hồ sơ doanh nghiệp', 'Business cases')}</h1>
      <p className="mt-3 text-body text-ink-soft">
        {tr(
          'Hồ sơ cần xử lý xếp trước, sau đó là toàn bộ hồ sơ của bản demo.',
          'Cases that need action come first, followed by every case in the demo.',
        )}
      </p>

      <RmQueue />

      <Card padding="none" className="mt-gutter overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 px-5 pt-5">
          <h2 className="section-title flex-1">{tr('Tất cả hồ sơ', 'All cases')}</h2>
          <SearchBox
            label={tr('Tìm trong tất cả hồ sơ', 'Search all cases')}
            value={q}
            onChange={(v) => navigate({ to: '/cases', search: { q: v }, replace: true })}
          />
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            aria-label={tr('Lọc theo phạm vi', 'Filter by scope')}
            className={SELECT}
          >
            <option value="">{tr('Tất cả phạm vi tư vấn', 'All advisory scopes')}</option>
            {Object.entries(SCOPE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          <select
            value={state}
            onChange={(e) => setState(e.target.value)}
            aria-label={tr('Lọc theo trạng thái', 'Filter by status')}
            className={SELECT}
          >
            <option value="">{tr('Tất cả trạng thái', 'All statuses')}</option>
            {Object.entries(STATE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>
        {cases.isError ? (
          <div className="px-5 py-6 text-label text-rose-ink">
            {tr('Chưa tải được danh sách hồ sơ.', 'Could not load the case list.')} {errorText(cases.error)}
            <SignInAgain error={cases.error} />
          </div>
        ) : (
          // relative: the screen-reader text inside is placed against the scroll box, not the page, so it never
          // widens the page on a phone.
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[40rem] text-label">
              <thead className="border-b border-line">
                <tr>
                  <SortHeader label={tr('Mã hồ sơ', 'Case ID')} column="sme_id" sort={sort} onSort={setSort} />
                  <SortHeader
                    label={tr('Doanh nghiệp', 'Business')}
                    column="ten_doanh_nghiep"
                    sort={sort}
                    onSort={setSort}
                  />
                  <th className={th}>{tr('Ngành', 'Industry')}</th>
                  <th className={th}>{tr('Phạm vi tư vấn', 'Advisory scope')}</th>
                  <SortHeader
                    label={tr('Hạn thanh toán của khoản chi chính', 'Main payment deadline')}
                    column="ngay_chi_trong_yeu"
                    sort={sort}
                    onSort={setSort}
                  />
                  <th className="w-12 px-5 py-3.5">
                    <span className="sr-only">{tr('Mở', 'Open')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {cases.isPending && (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-label text-ink-muted">
                      {tr('Đang tải danh sách hồ sơ…', 'Loading cases…')}
                    </td>
                  </tr>
                )}
                {rows.map((c) => (
                  <tr
                    key={c.sme_id}
                    className="group border-t border-line transition-colors first:border-t-0 hover:bg-paper-sunken"
                  >
                    <td className={td}>
                      <Link
                        to="/cases/$smeId"
                        params={{ smeId: c.sme_id }}
                        className="text-caption text-ink-muted group-hover:text-brand"
                      >
                        {c.sme_id}
                      </Link>
                    </td>
                    <td className={td}>
                      <Link to="/cases/$smeId" params={{ smeId: c.sme_id }} className="block">
                        <span className="block font-medium text-ink group-hover:text-brand">{c.ten_doanh_nghiep}</span>
                        <span className="mt-0.5 block text-caption text-ink-muted">{localize(c.loai_hinh)}</span>
                      </Link>
                    </td>
                    <td className={`${td} text-caption text-ink-soft`}>{localize(c.nganh)}</td>
                    <td className={td}>
                      <span className="inline-flex items-center gap-2 whitespace-nowrap text-ink-soft">
                        <span className={`dot ${SCOPE_DOTS[c.pham_vi_tu_van] ?? 'bg-ink-faint'}`} />
                        {SCOPE_LABELS[c.pham_vi_tu_van] ?? c.pham_vi_tu_van}
                      </span>
                    </td>
                    <td className={`${td} text-ink-soft tabular-nums`}>
                      {c.ngay_chi_trong_yeu ? formatDate(c.ngay_chi_trong_yeu) : '—'}
                    </td>
                    <td className={`${td} text-right`}>
                      <Link
                        to="/cases/$smeId"
                        params={{ smeId: c.sme_id }}
                        aria-label={tr(`Mở hồ sơ ${c.sme_id}`, `Open case ${c.sme_id}`)}
                        className={buttonClass({ variant: 'ghost', size: 'icon' })}
                      >
                        →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!cases.isPending && rows.length === 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-10 text-label text-ink-muted">
                <span>
                  {tr(
                    'Không có hồ sơ phù hợp. Thử đổi bộ lọc hoặc từ khóa tìm kiếm.',
                    'No matching cases. Try another filter or search term.',
                  )}
                </span>
                {q && (
                  <Button size="sm" onClick={() => navigate({ to: '/cases', search: { q: '' }, replace: true })}>
                    {tr('Xóa từ khóa', 'Clear search')}
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </Card>
    </section>
  );
}

// The queue's counts as the RM reads them: what waits on the RM, and where to go for it.
const COUNT_LABELS: Record<string, readonly [string, string]> = terms.hang_doi_cua_rm as unknown as Record<
  string,
  readonly [string, string]
>;

/** UC-01: the RM opens a case for a customer who consented on paper or by phone, by its SME id. */
function OpenCase() {
  const [smeId, setSmeId] = useState('');
  const navigate = useNavigate();
  const id = smeId.trim().toUpperCase();
  const valid = /^SME\d{4}$/.test(id);
  return (
    <Card>
      <p className="eyebrow">{tr('Mở hồ sơ mới', 'Open a new case')}</p>
      <h2 className="mt-2 text-title">{tr('Ghi nhận chấp thuận của khách hàng', 'Record customer consent')}</h2>
      <label className="mt-4 block">
        <span className="text-caption text-ink-muted">{tr('Mã hồ sơ', 'Case ID')}</span>
        <Input value={smeId} onChange={(e) => setSmeId(e.target.value)} placeholder="SME0009" className="mt-1" />
      </label>
      {valid ? (
        <ConsentCard
          key={id}
          smeId={id}
          compact
          onDone={() => navigate({ to: '/cases/$smeId', params: { smeId: id } })}
        />
      ) : (
        <p className="mt-3 text-caption text-ink-muted">
          {tr(
            'Ghi nhận chấp thuận khách đã xác nhận qua văn bản hoặc điện thoại. Khách có tài khoản cũng có thể xác nhận trên cổng doanh nghiệp.',
            'Record consent the customer confirmed on paper or by phone. Customers with an account can also confirm it in the business portal.',
          )}
        </p>
      )}
      <p className="mt-4 text-caption text-ink-muted">
        {tr(
          'Sau khi ghi nhận, hệ thống lập dự báo dòng tiền 26 tuần.',
          'Once it is recorded, the system prepares a 26-week cash flow forecast.',
        )}
      </p>
    </Card>
  );
}

/** BR-32: the tasks of every case worked on, counted by kind, then one row per case with its next task. The API
 * lists the tasks nearest processing deadline (H01) first, so a case's first task is its next one. */
function RmQueue() {
  const queue = useQuery(getQueueOptions());
  if (queue.isError && (!queue.data || signedOut(queue.error))) {
    return (
      <div className="mt-8 text-label text-rose-ink">
        {tr('Chưa tải được danh sách hồ sơ cần xử lý.', 'Could not load the cases that need action.')}{' '}
        {errorText(queue.error)}
        <SignInAgain error={queue.error} />
      </div>
    );
  }
  if (!queue.data) return null;
  const { counts, outcomes, urgencies, items, unreadable } = queue.data;
  const cases = new Map<string, { next: QueueItem; rest: QueueItem[] }>();
  for (const i of items) {
    const c = cases.get(i.sme_id);
    if (c) c.rest.push(i);
    else cases.set(i.sme_id, { next: i, rest: [] });
  }
  const urgent = (urgencies.qua_han ?? 0) + (urgencies.hom_nay ?? 0);
  const noLoan = outcomes.khong_nen_vay_thieu_hut_co_cau ?? 0;
  // Approving is the RM's own next move, so it leads the task counts.
  const kinds = Object.entries(counts).sort(([a], [b]) => Number(b === 'duyet') - Number(a === 'duyet'));
  return (
    <div className="mt-8 space-y-gutter">
      <div className="grid grid-cols-1 items-start gap-gutter xl:grid-cols-[minmax(0,1fr)_20rem]">
        {/* The counts as cells of one card. Each cell draws a hairline on its right and bottom edge; the card clips the
            ones on its outer edges, so only the lines between cells show, whatever the count. */}
        <div>
          <div className="grid grid-cols-2 overflow-hidden rounded-tile bg-paper shadow-tile 2xl:grid-cols-3">
            {/* What cannot wait comes first and is tinted; a tint with nothing in it would cry wolf. */}
            <CountCell
              label={tr('Cần xử lý gấp', 'Urgent')}
              count={urgent}
              note={tr('Hạn xử lý đã qua hoặc là hôm nay', 'Processing deadline has passed or is today')}
              tint={urgent > 0 ? 'bg-rose text-rose-ink' : undefined}
            />
            {/* Counted by the API over every computed case, by the D02 conclusion; not a task. */}
            <CountCell
              label={tr('Hồ sơ chưa đề xuất vay', 'Cases with no loan proposed')}
              count={noLoan}
              note={tr(
                'Thiếu hụt kéo dài, chưa xác định được nguồn trả nợ',
                'Persistent shortfall, no repayment source identified',
              )}
              tint={noLoan > 0 ? 'bg-rose text-rose-ink' : undefined}
            />
            {kinds.map(([kind, n]) => (
              <CountCell
                key={kind}
                label={COUNT_LABELS[kind]?.[0] ?? TASK_LABELS[kind] ?? kind}
                count={n}
                note={COUNT_LABELS[kind]?.[1]}
                tint={kind === 'duyet' && n > 0 ? 'bg-butter text-butter-ink' : undefined}
              />
            ))}
          </div>
          {items.length === 0 && (
            <Card className="mt-gutter">
              <p className="text-label text-ink-muted">{tr('Không có hồ sơ cần xử lý.', 'No cases need action.')}</p>
            </Card>
          )}
        </div>
        <OpenCase />
      </div>
      {cases.size > 0 && <QueueTable rows={[...cases.values()]} />}
      {unreadable.length > 0 && (
        <p className="text-caption text-ink-muted">
          {tr(
            `Không mở lại được ${unreadable.length} hồ sơ lập theo phiên bản quy tắc cũ: ${unreadable.join(', ')}.`,
            `Could not reopen ${unreadable.length} ${unreadable.length === 1 ? 'case' : 'cases'} created under an older rule version: ${unreadable.join(', ')}.`,
          )}
        </p>
      )}
    </div>
  );
}

function CountCell({ label, count, note, tint }: { label: string; count: number; note?: string; tint?: string }) {
  return (
    <div className={cx('p-tile shadow-[1px_1px_0_0_var(--color-line)]', tint)}>
      <p className={cx('text-caption', tint ? 'font-medium' : 'text-ink-muted')}>{label}</p>
      <p className={cx('mt-1 tabular-nums', tint ? 'text-display-md' : 'text-display-sm')}>{count}</p>
      {note && <p className={cx('mt-1 text-caption', !tint && 'text-ink-muted')}>{note}</p>}
    </div>
  );
}

type QueueRow = { next: QueueItem; rest: QueueItem[] };

/** The tasks after the next one, each kind named once: "Xác minh 3 giấy tờ", not the same words three times. */
function laterTasks(rest: QueueItem[]) {
  const kinds = new Map<string, number>();
  for (const r of rest) kinds.set(r.kind, (kinds.get(r.kind) ?? 0) + 1);
  return [...kinds]
    .map(([kind, n]) =>
      kind === 'xac_minh' && n > 1 ? tr(`Xác minh ${n} giấy tờ`, `Verify ${n} documents`) : (TASK_LABELS[kind] ?? kind),
    )
    .join(' · ');
}

const collator = new Intl.Collator('vi');
const stateRank = (s: string) => (STATE_ORDER as readonly string[]).indexOf(s);

/** One row per case waiting on the staff member. The queue API returns all of them, so search, filters and sort
 * work on the rows here; they arrive nearest deadline first. */
function QueueTable({ rows }: { rows: QueueRow[] }) {
  const [query, setQuery] = useState('');
  const [state, setState] = useState('');
  const [urgency, setUrgency] = useState('');
  const [sort, setSort] = useState<Sort<'sme_id' | 'name' | 'state' | 'deadline'>>({
    key: 'deadline',
    descending: false,
  });
  const needle = query.trim().toLowerCase();
  const shown = rows.filter(
    ({ next }) =>
      (next.sme_id.toLowerCase().includes(needle) || next.ten_doanh_nghiep.toLowerCase().includes(needle)) &&
      (!state || next.state === state) &&
      (!urgency || next.urgency === urgency),
  );
  const sign = sort.descending ? -1 : 1;
  shown.sort(({ next: a }, { next: b }) => {
    if (sort.key === 'deadline') {
      const [x, y] = [a.processing_deadline, b.processing_deadline];
      // A case with no deadline stays last in either direction.
      return x && y ? sign * x.localeCompare(y) : Number(!x) - Number(!y);
    }
    if (sort.key === 'state') return sign * (stateRank(a.state) - stateRank(b.state));
    const field = sort.key === 'sme_id' ? 'sme_id' : 'ten_doanh_nghiep';
    return sign * collator.compare(a[field], b[field]);
  });
  const th = 'eyebrow px-5 py-3.5 text-left';
  const td = 'px-5 py-4 align-top';
  return (
    <Card padding="none" className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 px-5 pt-5">
        <h2 className="section-title flex-1">
          {tr('Hồ sơ cần xử lý', 'Cases needing action')} ·{' '}
          {shown.length === rows.length ? rows.length : `${shown.length}/${rows.length}`}
        </h2>
        <SearchBox
          label={tr('Tìm trong hồ sơ cần xử lý', 'Search cases needing action')}
          value={query}
          onChange={setQuery}
        />
        <select
          value={state}
          onChange={(e) => setState(e.target.value)}
          aria-label={tr('Lọc theo trạng thái', 'Filter by status')}
          className={SELECT}
        >
          <option value="">{tr('Tất cả trạng thái', 'All statuses')}</option>
          {STATE_ORDER.filter((s) => rows.some((r) => r.next.state === s)).map((s) => (
            <option key={s} value={s}>
              {STATE_LABELS[s] ?? s}
            </option>
          ))}
        </select>
        <select
          value={urgency}
          onChange={(e) => setUrgency(e.target.value)}
          aria-label={tr('Lọc theo mức độ gấp', 'Filter by urgency')}
          className={SELECT}
        >
          <option value="">{tr('Tất cả mức độ gấp', 'All urgency levels')}</option>
          {Object.entries(URGENCY_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div className="relative overflow-x-auto">
        <table className="mt-2 w-full min-w-[60rem] table-fixed text-label">
          <thead className="border-b border-line">
            <tr>
              <th className="w-[22%] px-5 py-3.5 text-left">
                <span className="flex gap-3">
                  <SortButton label={tr('Doanh nghiệp', 'Business')} column="name" sort={sort} onSort={setSort} />
                  <SortButton label={tr('Mã', 'ID')} column="sme_id" sort={sort} onSort={setSort} />
                </span>
              </th>
              <th className={`${th} w-[22%]`}>{tr('Kết quả rà soát', 'Review result')}</th>
              <SortHeader
                label={tr('Trạng thái', 'Status')}
                column="state"
                sort={sort}
                onSort={setSort}
                className="w-[11.5rem]"
              />
              <th className={th}>{tr('Việc cần làm', 'Next task')}</th>
              <SortHeader
                label={tr('Hạn xử lý', 'Processing deadline')}
                column="deadline"
                sort={sort}
                onSort={setSort}
                className="w-[13.5rem]"
              />
            </tr>
          </thead>
          <tbody>
            {shown.map(({ next, rest }) => (
              <tr key={next.sme_id} className="group border-t border-line first:border-t-0 hover:bg-paper-sunken">
                <td className={td}>
                  <Link to="/cases/$smeId" params={{ smeId: next.sme_id }} className="block">
                    <span className="block font-medium text-ink group-hover:text-brand">{next.ten_doanh_nghiep}</span>
                    <span className="mt-0.5 block text-caption text-ink-muted">{next.sme_id}</span>
                  </Link>
                </td>
                <td className={td}>
                  {next.outcome ? (
                    <span
                      title={next.outcome_evidence_id ?? undefined}
                      className={OUTCOME_TONES[next.outcome] === 'danger' ? 'font-medium text-rose-ink' : 'text-ink'}
                    >
                      {OUTCOME_LABELS[next.outcome] ?? next.outcome}
                    </span>
                  ) : (
                    <span className="text-ink-muted">{tr('Chưa phân tích', 'Not analysed yet')}</span>
                  )}
                </td>
                <td className={td}>
                  <Badge size="sm" tone={STATE_TONES[next.state] ?? 'neutral'} dot>
                    {STATE_LABELS[next.state] ?? next.state}
                  </Badge>
                </td>
                <td className={td}>
                  <span className="block font-medium text-ink">
                    {(next.text && localize(next.text)) ?? (
                      <>
                        {TASK_LABELS[next.kind] ?? next.kind}
                        {next.item && <span className="font-mono text-xs text-ink-muted"> · {next.item}</span>}
                      </>
                    )}
                  </span>
                  {rest.length > 0 && (
                    <span className="mt-0.5 block text-caption text-ink-muted">
                      {tr('Sau đó', 'Then')}: {laterTasks(rest)}
                    </span>
                  )}
                </td>
                <td className={`${td} tabular-nums`}>
                  {next.processing_deadline ? (
                    <>
                      <span className="block font-medium text-ink" title={next.evidence_id ?? undefined}>
                        {formatDate(next.processing_deadline)}
                      </span>
                      {next.urgency && next.days_left != null && (
                        <Badge
                          size="sm"
                          tone={URGENCY_TONES[next.urgency] ?? 'neutral'}
                          className="mt-1 whitespace-nowrap"
                        >
                          {URGENCY_LABELS[next.urgency]}
                          {next.days_left < 0 &&
                            tr(
                              ` ${-next.days_left} ngày`,
                              ` by ${-next.days_left} ${next.days_left === -1 ? 'day' : 'days'}`,
                            )}
                          {next.days_left > 0 &&
                            tr(
                              ` · còn ${next.days_left} ngày`,
                              ` · ${next.days_left} ${next.days_left === 1 ? 'day' : 'days'} left`,
                            )}
                        </Badge>
                      )}
                    </>
                  ) : (
                    <span className="text-ink-muted">{tr('Chưa có hạn xử lý', 'No processing deadline yet')}</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && (
          <p className="px-5 py-10 text-label text-ink-muted">
            {tr(
              'Không có hồ sơ phù hợp. Thử đổi bộ lọc hoặc từ khóa tìm kiếm.',
              'No matching cases. Try another filter or search term.',
            )}
          </p>
        )}
      </div>
    </Card>
  );
}

const SELECT = 'rounded-chip border border-line bg-paper px-3 py-1.5 text-label text-ink';

function SearchBox({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="w-full sm:w-64">
      <span className="sr-only">{label}</span>
      <Input
        size="sm"
        type="search"
        icon={<SearchIcon className="h-3.5 w-3.5" />}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={tr('Tìm theo mã hoặc tên', 'Search by ID or name')}
      />
    </label>
  );
}

type Sort<K extends string> = { key: K; descending: boolean };
type SortProps<K extends string> = { label: string; column: K; sort: Sort<K>; onSort: (s: Sort<K>) => void };

/** Sorts by its column, ascending first; a second press reverses it. */
function SortButton<K extends string>({ label, column, sort, onSort }: SortProps<K>) {
  const active = sort.key === column;
  return (
    <button
      type="button"
      onClick={() => onSort({ key: column, descending: active && !sort.descending })}
      aria-pressed={active}
      title={
        active && !sort.descending
          ? tr('Sắp xếp giảm dần', 'Sort descending')
          : tr('Sắp xếp tăng dần', 'Sort ascending')
      }
      className={cx(
        'inline-flex items-center gap-1 whitespace-nowrap text-caption hover:text-ink',
        active ? 'font-medium text-ink' : 'text-ink-muted',
      )}
    >
      {label}
      <span aria-hidden="true">{active ? (sort.descending ? '↓' : '↑') : '↕'}</span>
    </button>
  );
}

function SortHeader<K extends string>({ className, ...props }: SortProps<K> & { className?: string }) {
  const { column, sort } = props;
  return (
    <th
      aria-sort={sort.key === column ? (sort.descending ? 'descending' : 'ascending') : undefined}
      className={cx('px-5 py-3.5 text-left', className)}
    >
      <SortButton {...props} />
    </th>
  );
}
