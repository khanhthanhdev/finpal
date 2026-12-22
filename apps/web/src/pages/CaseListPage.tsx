import { getQueueOptions, listCasesOptions, type QueueItem } from '@h4b/api-client';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import terms from '../../../../packages/engine/engine/terms.vi.json';
import { errorText, signedOut } from '../caseCache';
import { SignInAgain } from '../components/SignInAgain';
import { formatDate, OUTCOME_LABELS, SCOPE_LABELS, STATE_LABELS, TASK_LABELS, URGENCY_LABELS } from '../format';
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
      <p className="eyebrow">Khách hàng doanh nghiệp vừa và nhỏ</p>
      <h1 className="mt-3 text-display-md sm:text-display-lg">Hồ sơ doanh nghiệp</h1>
      <p className="mt-3 text-body text-ink-soft">Hồ sơ cần xử lý xếp trước, sau đó là toàn bộ hồ sơ của bản demo.</p>

      <RmQueue />

      <Card padding="none" className="mt-gutter overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 px-5 pt-5">
          <h2 className="section-title flex-1">Tất cả hồ sơ</h2>
          <SearchBox
            label="Tìm trong tất cả hồ sơ"
            value={q}
            onChange={(v) => navigate({ to: '/cases', search: { q: v }, replace: true })}
          />
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            aria-label="Lọc theo phạm vi"
            className={SELECT}
          >
            <option value="">Tất cả phạm vi tư vấn</option>
            {Object.entries(SCOPE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          <select
            value={state}
            onChange={(e) => setState(e.target.value)}
            aria-label="Lọc theo trạng thái"
            className={SELECT}
          >
            <option value="">Tất cả trạng thái</option>
            {Object.entries(STATE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>
        {cases.isError ? (
          <div className="px-5 py-6 text-label text-rose-ink">
            Chưa tải được danh sách hồ sơ. {errorText(cases.error)}
            <SignInAgain error={cases.error} />
          </div>
        ) : (
          // relative: the screen-reader text inside is placed against the scroll box, not the page, so it never
          // widens the page on a phone.
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[40rem] text-label">
              <thead className="border-b border-line">
                <tr>
                  <SortHeader label="Mã hồ sơ" column="sme_id" sort={sort} onSort={setSort} />
                  <SortHeader label="Doanh nghiệp" column="ten_doanh_nghiep" sort={sort} onSort={setSort} />
                  <th className={th}>Ngành</th>
                  <th className={th}>Phạm vi tư vấn</th>
                  <SortHeader
                    label="Hạn thanh toán của khoản chi chính"
                    column="ngay_chi_trong_yeu"
                    sort={sort}
                    onSort={setSort}
                  />
                  <th className="w-12 px-5 py-3.5">
                    <span className="sr-only">Mở</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {cases.isPending && (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-label text-ink-muted">
                      Đang tải danh sách hồ sơ…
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
                        <span className="mt-0.5 block text-caption text-ink-muted">{c.loai_hinh}</span>
                      </Link>
                    </td>
                    <td className={`${td} text-caption text-ink-soft`}>{c.nganh}</td>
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
                        aria-label={`Mở hồ sơ ${c.sme_id}`}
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
                <span>Không có hồ sơ phù hợp. Thử đổi bộ lọc hoặc từ khóa tìm kiếm.</span>
                {q && (
                  <Button size="sm" onClick={() => navigate({ to: '/cases', search: { q: '' }, replace: true })}>
                    Xóa từ khóa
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
      <p className="eyebrow">Mở hồ sơ mới</p>
      <h2 className="mt-2 text-title">Ghi nhận chấp thuận của khách hàng</h2>
      <label className="mt-4 block">
        <span className="text-caption text-ink-muted">Mã hồ sơ</span>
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
          Ghi nhận chấp thuận khách đã xác nhận qua văn bản hoặc điện thoại. Khách có tài khoản cũng có thể xác nhận
          trên cổng doanh nghiệp.
        </p>
      )}
      <p className="mt-4 text-caption text-ink-muted">Sau khi ghi nhận, hệ thống lập dự báo dòng tiền 26 tuần.</p>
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
        Chưa tải được danh sách hồ sơ cần xử lý. {errorText(queue.error)}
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
              label="Cần xử lý gấp"
              count={urgent}
              note="Hạn xử lý đã qua hoặc là hôm nay"
              tint={urgent > 0 ? 'bg-rose text-rose-ink' : undefined}
            />
            {/* Counted by the API over every computed case, by the D02 conclusion; not a task. */}
            <CountCell
              label="Hồ sơ chưa đề xuất vay"
              count={noLoan}
              note="Thiếu hụt kéo dài, chưa xác định được nguồn trả nợ"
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
              <p className="text-label text-ink-muted">Không có hồ sơ cần xử lý.</p>
            </Card>
          )}
        </div>
        <OpenCase />
      </div>
      {cases.size > 0 && <QueueTable rows={[...cases.values()]} />}
      {unreadable.length > 0 && (
        <p className="text-caption text-ink-muted">
          Không mở lại được {unreadable.length} hồ sơ lập theo phiên bản quy tắc cũ: {unreadable.join(', ')}.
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
    .map(([kind, n]) => (kind === 'xac_minh' && n > 1 ? `Xác minh ${n} giấy tờ` : (TASK_LABELS[kind] ?? kind)))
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
          Hồ sơ cần xử lý · {shown.length === rows.length ? rows.length : `${shown.length}/${rows.length}`}
        </h2>
        <SearchBox label="Tìm trong hồ sơ cần xử lý" value={query} onChange={setQuery} />
        <select
          value={state}
          onChange={(e) => setState(e.target.value)}
          aria-label="Lọc theo trạng thái"
          className={SELECT}
        >
          <option value="">Tất cả trạng thái</option>
          {STATE_ORDER.filter((s) => rows.some((r) => r.next.state === s)).map((s) => (
            <option key={s} value={s}>
              {STATE_LABELS[s] ?? s}
            </option>
          ))}
        </select>
        <select
          value={urgency}
          onChange={(e) => setUrgency(e.target.value)}
          aria-label="Lọc theo mức độ gấp"
          className={SELECT}
        >
          <option value="">Tất cả mức độ gấp</option>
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
                  <SortButton label="Doanh nghiệp" column="name" sort={sort} onSort={setSort} />
                  <SortButton label="Mã" column="sme_id" sort={sort} onSort={setSort} />
                </span>
              </th>
              <th className={`${th} w-[22%]`}>Kết quả rà soát</th>
              <SortHeader label="Trạng thái" column="state" sort={sort} onSort={setSort} className="w-[11.5rem]" />
              <th className={th}>Việc cần làm</th>
              <SortHeader label="Hạn xử lý" column="deadline" sort={sort} onSort={setSort} className="w-[13.5rem]" />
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
                    <span className="text-ink-muted">Chưa phân tích</span>
                  )}
                </td>
                <td className={td}>
                  <Badge size="sm" tone={STATE_TONES[next.state] ?? 'neutral'} dot>
                    {STATE_LABELS[next.state] ?? next.state}
                  </Badge>
                </td>
                <td className={td}>
                  <span className="block font-medium text-ink">
                    {next.text ?? (
                      <>
                        {TASK_LABELS[next.kind] ?? next.kind}
                        {next.item && <span className="font-mono text-xs text-ink-muted"> · {next.item}</span>}
                      </>
                    )}
                  </span>
                  {rest.length > 0 && (
                    <span className="mt-0.5 block text-caption text-ink-muted">Sau đó: {laterTasks(rest)}</span>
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
                          {next.days_left < 0 && ` ${-next.days_left} ngày`}
                          {next.days_left > 0 && ` · còn ${next.days_left} ngày`}
                        </Badge>
                      )}
                    </>
                  ) : (
                    <span className="text-ink-muted">Chưa có hạn xử lý</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && (
          <p className="px-5 py-10 text-label text-ink-muted">
            Không có hồ sơ phù hợp. Thử đổi bộ lọc hoặc từ khóa tìm kiếm.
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
        placeholder="Tìm theo mã hoặc tên"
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
      title={active && !sort.descending ? 'Sắp xếp giảm dần' : 'Sắp xếp tăng dần'}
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
