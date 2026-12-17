import { type DemoUser, listRecentCasesOptions, signOutMutation } from '@h4b/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Outlet, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { ROLE_LABELS, STATE_LABELS } from '../format';
import { useUi } from '../store';
import { STATE_DOTS, STATE_ORDER } from '../tokens';

// A vertical sidebar in the manner of Research and Distill: no fill of its own, a hairline to the right, the
// selected row a grey pill. Staff get the cases already worked on under "Hồ sơ khách hàng", like Distill's threads.
const NAV_ITEM =
  'flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm text-ink-soft transition-colors hover:bg-sand';
const NAV_ACTIVE = { className: 'bg-sand font-medium text-ink' };
const RAIL_ITEM = 'grid h-9 w-9 place-items-center rounded-lg text-ink-soft transition-colors hover:bg-sand';

/** A panel outline with the side that opens or closes shaded: the sidebar's and the AI column's toggle. */
export function PanelIcon({ side }: { side: 'left' | 'right' }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.4">
      <rect x="2" y="2.5" width="12" height="11" rx="2" />
      <path d={side === 'left' ? 'M6 2.5v11' : 'M10 2.5v11'} />
    </svg>
  );
}

export function AppLayout({ me }: { me: DemoUser }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const signOut = useMutation({
    ...signOutMutation(),
    onSuccess: () => {
      queryClient.clear();
      navigate({ to: '/login' });
    },
  });

  const folded = !useUi((s) => s.sidebarOpen);
  const toggleSidebar = useUi((s) => s.toggleSidebar);
  // Below lg the sidebar stacks on top of the page and never folds; from lg it folds to a 3.5rem rail of icons.
  const wide = folded ? 'lg:hidden' : '';
  const rail = folded ? 'hidden lg:flex' : 'hidden';
  const toggleLabel = folded ? 'Mở thanh bên' : 'Thu gọn thanh bên';

  return (
    <div className={`min-h-screen bg-paper-sunken ${folded ? 'lg:pl-14' : 'lg:pl-56'}`}>
      <aside
        className={`flex flex-col border-b border-line bg-paper px-3 pb-4 lg:fixed lg:inset-y-0 lg:left-0 lg:border-r lg:border-b-0 ${folded ? 'lg:w-14 lg:px-2' : 'lg:w-56'}`}
      >
        {/* As tall as the case header, so the brand and the case name sit on one line across the page. */}
        <div className="flex h-14 shrink-0 items-center gap-1 lg:justify-center">
          <Link to="/" className={`flex min-w-0 flex-1 items-center gap-2.5 px-2.5 ${wide}`}>
            <Logo />
            <span className="truncate text-sm font-semibold tracking-tight">Tư vấn vốn lưu động</span>
          </Link>
          <button
            type="button"
            onClick={toggleSidebar}
            title={toggleLabel}
            aria-label={toggleLabel}
            aria-expanded={!folded}
            className="hidden h-8 w-8 shrink-0 place-items-center rounded-lg text-ink-muted transition-colors hover:bg-sand hover:text-ink lg:grid"
          >
            <PanelIcon side="left" />
          </button>
        </div>
        <nav className={`mt-2 min-h-0 lg:flex-1 lg:scroll-quiet ${wide}`}>
          {me.role === 'khach_hang' && me.sme_id ? (
            <Link to="/cases/$smeId" params={{ smeId: me.sme_id }} className={NAV_ITEM} activeProps={NAV_ACTIVE}>
              <FolderIcon />
              Hồ sơ của tôi
            </Link>
          ) : (
            <CasesNav />
          )}
        </nav>
        {/* The folded rail keeps the one destination, as an icon. */}
        <nav className={`mt-2 flex-1 flex-col items-center ${rail}`}>
          {me.role === 'khach_hang' && me.sme_id ? (
            <Link
              to="/cases/$smeId"
              params={{ smeId: me.sme_id }}
              className={RAIL_ITEM}
              activeProps={NAV_ACTIVE}
              title="Hồ sơ của tôi"
              aria-label="Hồ sơ của tôi"
            >
              <FolderIcon />
            </Link>
          ) : (
            <Link
              to="/cases"
              search={{ q: '' }}
              className={RAIL_ITEM}
              activeProps={NAV_ACTIVE}
              activeOptions={{ exact: true, includeSearch: false }}
              title="Hồ sơ"
              aria-label="Hồ sơ"
            >
              <FolderIcon />
            </Link>
          )}
        </nav>
        <div
          className={`mt-4 flex items-center gap-2.5 border-t border-line px-2.5 pt-4 ${folded ? 'lg:flex-col lg:px-0' : ''}`}
        >
          <span
            title={`${me.name} · ${ROLE_LABELS[me.role]}`}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-sand text-xs font-medium text-ink-soft"
          >
            {me.name.slice(0, 1)}
          </span>
          <span className={`min-w-0 flex-1 ${wide}`}>
            <span className="block truncate text-sm font-medium">{me.name}</span>
            <span className="block truncate text-xs text-ink-muted">{ROLE_LABELS[me.role]}</span>
          </span>
          <button
            type="button"
            onClick={() => signOut.mutate({})}
            disabled={signOut.isPending}
            className="icon-btn border-0"
            title="Đăng xuất"
            aria-label="Đăng xuất"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            >
              <path d="M6 3H3.5v10H6M10 5l3 3-3 3M13 8H6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      </aside>
      {/* Each page sets its own width: the case page adds a full-height AI column on the right. */}
      <main className="min-w-0">
        <Outlet />
      </main>
    </div>
  );
}

/** "Hồ sơ khách hàng" opens the full list; the chevron folds the cases worked on so far, which the RM can
 * search, narrow to one state and sort. Each case shows its state as a coloured dot; the state's name is in
 * its tooltip and read out to screen readers. */
function CasesNav() {
  const [open, setOpen] = useState(true);
  const [query, setQuery] = useState('');
  const [state, setState] = useState<string | null>(null);
  const [byState, setByState] = useState(false);
  const recent = useQuery(listRecentCasesOptions());
  const all = recent.data ?? [];

  const counts = new Map<string, number>();
  for (const c of all) counts.set(c.state, (counts.get(c.state) ?? 0) + 1);
  const needle = query.trim().toLowerCase();
  const shown = all.filter(
    (c) =>
      (state === null || c.state === state) &&
      (c.sme_id.toLowerCase().includes(needle) || c.ten_doanh_nghiep.toLowerCase().includes(needle)),
  );
  // The API sends the newest first; a stable sort by state keeps that order inside each state.
  const rank = (s: string) => {
    const i = (STATE_ORDER as readonly string[]).indexOf(s);
    return i === -1 ? STATE_ORDER.length : i;
  };
  if (byState) shown.sort((a, b) => rank(a.state) - rank(b.state));

  const filterButton =
    'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] tabular-nums transition-colors';

  return (
    <div>
      <div className="flex items-center gap-1">
        <Link
          to="/cases"
          search={{ q: '' }}
          className={NAV_ITEM}
          activeProps={NAV_ACTIVE}
          activeOptions={{ exact: true, includeSearch: false }}
        >
          <FolderIcon />
          <span className="truncate">Hồ sơ</span>
        </Link>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="recent-cases"
          aria-label={open ? 'Thu gọn hồ sơ đã xử lý' : 'Mở hồ sơ đã xử lý'}
          className="grid h-7 w-6 shrink-0 place-items-center rounded-lg text-ink-faint transition-colors hover:bg-sand hover:text-ink"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-90' : ''}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
          >
            <path d="M6 4l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
      {open && (
        <div id="recent-cases" className="mt-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2 px-2.5">
            <p className="eyebrow">Đã xử lý · {all.length}</p>
            <button
              type="button"
              onClick={() => setByState((v) => !v)}
              aria-pressed={byState}
              title="Đổi cách sắp xếp"
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-ink-muted transition-colors hover:bg-sand hover:text-ink"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 16 16"
                className="h-3 w-3"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
              >
                <path d="M5 3v10M2.5 10.5 5 13l2.5-2.5M11 13V3M8.5 5.5 11 3l2.5 2.5" strokeLinecap="round" />
              </svg>
              {byState ? 'Theo trạng thái' : 'Mới nhất'}
            </button>
          </div>

          <label className="relative mx-1 block">
            <span className="sr-only">Tìm trong hồ sơ đã xử lý</span>
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            >
              <circle cx="7" cy="7" r="4.5" />
              <path d="M10.5 10.5 14 14" strokeLinecap="round" />
            </svg>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm mã hoặc tên"
              className="field rounded-full py-1.5 pl-8 text-xs"
            />
          </label>

          {counts.size > 0 && (
            <fieldset className="flex flex-wrap gap-1 px-1">
              <legend className="sr-only">Lọc theo trạng thái</legend>
              <button
                type="button"
                onClick={() => setState(null)}
                aria-pressed={state === null}
                className={`${filterButton} ${state === null ? 'bg-ink text-paper' : 'bg-sand text-ink-soft hover:bg-sand-strong'}`}
              >
                Tất cả
              </button>
              {STATE_ORDER.filter((s) => counts.has(s)).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setState(state === s ? null : s)}
                  aria-pressed={state === s}
                  aria-label={`${STATE_LABELS[s] ?? s}: ${counts.get(s)}`}
                  title={STATE_LABELS[s] ?? s}
                  className={`${filterButton} ${state === s ? 'bg-paper text-ink ring-1 ring-ink' : 'bg-sand text-ink-soft hover:bg-sand-strong'}`}
                >
                  <span className={`dot ${STATE_DOTS[s]}`} />
                  {counts.get(s)}
                </button>
              ))}
            </fieldset>
          )}

          {recent.isError && <p className="px-2.5 text-xs text-rose-ink">Không tải được danh sách.</p>}
          {recent.data && all.length === 0 && (
            <p className="px-2.5 text-xs text-ink-muted">Chưa có hồ sơ nào. Mở một hồ sơ để bắt đầu.</p>
          )}
          {all.length > 0 && shown.length === 0 && (
            <p className="px-2.5 text-xs text-ink-muted">Không có hồ sơ nào khớp.</p>
          )}
          <ul className="space-y-0.5">
            {shown.map((c) => (
              <li key={c.sme_id}>
                <Link
                  to="/cases/$smeId"
                  params={{ smeId: c.sme_id }}
                  title={`${c.ten_doanh_nghiep} · ${STATE_LABELS[c.state] ?? c.state}`}
                  className="flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 transition-colors hover:bg-sand"
                  activeProps={{ className: 'bg-sand' }}
                >
                  <span className={`dot ${STATE_DOTS[c.state] ?? 'bg-ink-faint'}`} />
                  <span className="sr-only">{STATE_LABELS[c.state] ?? c.state}:</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] text-ink">{c.ten_doanh_nghiep}</span>
                    <span className="block font-mono text-[10px] text-ink-faint">{c.sme_id}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function FolderIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className="h-4 w-4 shrink-0 text-ink-muted"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
    >
      <path
        d="M2 4.5V12a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1H8L6.5 3.5H3a1 1 0 0 0-1 1z"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="grid h-7 w-7 place-items-center rounded-full border border-ink/80 text-ink" aria-hidden="true">
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        className="h-3.5 w-3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
      >
        <path d="M2 11.5c2-4 4-4 6-1.5s4 2.5 6-2" strokeLinecap="round" />
      </svg>
    </span>
  );
}
