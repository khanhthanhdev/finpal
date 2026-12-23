import { type DemoUser, listRecentCasesOptions, signOutMutation } from '@h4b/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Outlet, useLocation, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { errorText } from '../caseCache';
import { ROLE_LABELS, STATE_LABELS } from '../format';
import { tr } from '../lang';
import { useUi } from '../store';
import { localize } from '../terms';
import { BADGE_TONES, STATE_DOTS, STATE_ORDER, STATE_TONES } from '../tokens';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { cx } from '../ui/cx';
import { Input } from '../ui/Input';
import { LangSwitch } from '../ui/LangSwitch';

// The sidebar sits on the oat canvas with no frame of its own; the selected row is a white tile, as Clay marks
// the chosen use case. Staff get the cases already worked on under "Hồ sơ", like Distill's threads.
const NAV_ITEM =
  'flex h-control min-w-0 flex-1 items-center gap-2.5 rounded-control px-3 text-label text-ink-soft transition-[background-color,box-shadow] hover:bg-sand';
const NAV_ACTIVE = { className: 'bg-paper font-medium text-ink shadow-tile hover:bg-paper' };
const RAIL_ITEM = 'grid size-control place-items-center rounded-control text-ink-soft transition-colors hover:bg-sand';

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
  // Below lg the sidebar is a bar with the brand and a menu button, and the menu covers the page while open;
  // from lg it is a column that folds to a 3.5rem rail of icons.
  const [menu, setMenu] = useState(false);
  // Opening a page from the menu closes it.
  const path = useLocation({ select: (l) => l.pathname });
  const [shownAt, setShownAt] = useState(path);
  if (shownAt !== path) {
    setShownAt(path);
    setMenu(false);
  }
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [menu]);
  const wide = folded ? 'lg:hidden' : '';
  const rail = folded ? 'hidden lg:flex' : 'hidden';
  const toggleLabel = folded ? tr('Mở thanh bên', 'Open sidebar') : tr('Thu gọn thanh bên', 'Collapse sidebar');
  const menuBody = menu ? '' : 'max-lg:hidden';

  return (
    <div className={`min-h-screen bg-paper-sunken ${folded ? 'lg:pl-16' : 'lg:pl-64'}`}>
      <aside
        className={cx(
          'flex flex-col border-b border-line px-3 lg:fixed lg:inset-y-0 lg:left-0 lg:border-b-0 lg:pt-3 lg:pb-4',
          folded ? 'lg:w-16 lg:px-2.5' : 'lg:w-64 lg:px-4',
          menu && 'max-lg:fixed max-lg:inset-0 max-lg:z-50 max-lg:overflow-y-auto max-lg:bg-paper-sunken max-lg:pb-4',
        )}
      >
        {/* As tall as the case header bar, so the brand and the case name line up across the page. */}
        <div className={cx('flex h-header shrink-0 items-center lg:justify-center', !folded && 'lg:-mx-2')}>
          <Link to="/" className={`flex min-w-0 flex-1 items-center gap-2 ${wide}`}>
            <Logo />
            <Wordmark />
          </Link>
          <LangSwitch className={wide} />
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleSidebar}
            title={toggleLabel}
            aria-label={toggleLabel}
            aria-expanded={!folded}
            className="max-lg:hidden"
          >
            <PanelIcon side="left" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setMenu(!menu)}
            aria-label={menu ? tr('Đóng menu', 'Close menu') : tr('Mở menu', 'Open menu')}
            aria-expanded={menu}
            aria-controls="app-menu"
            className="lg:hidden"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
            >
              <path d={menu ? 'M4 4l8 8M12 4l-8 8' : 'M2.5 4.5h11M2.5 8h11M2.5 11.5h11'} strokeLinecap="round" />
            </svg>
          </Button>
        </div>
        <nav
          id="app-menu"
          className={`mt-3 shrink-0 lg:min-h-0 lg:flex-1 lg:shrink lg:scroll-quiet ${wide} ${menuBody}`}
        >
          {me.role === 'khach_hang' && me.sme_id ? (
            <Link to="/cases/$smeId" params={{ smeId: me.sme_id }} className={NAV_ITEM} activeProps={NAV_ACTIVE}>
              <FolderIcon />
              {tr('Hồ sơ của tôi', 'My case')}
            </Link>
          ) : (
            <CasesNav />
          )}
        </nav>
        {/* The folded rail keeps the one destination, as an icon. */}
        <nav className={`mt-3 flex-1 flex-col items-center ${rail}`}>
          {me.role === 'khach_hang' && me.sme_id ? (
            <Link
              to="/cases/$smeId"
              params={{ smeId: me.sme_id }}
              className={RAIL_ITEM}
              activeProps={NAV_ACTIVE}
              title={tr('Hồ sơ của tôi', 'My case')}
              aria-label={tr('Hồ sơ của tôi', 'My case')}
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
              title={tr('Hồ sơ', 'Cases')}
              aria-label={tr('Hồ sơ', 'Cases')}
            >
              <FolderIcon />
            </Link>
          )}
          <LangSwitch />
        </nav>
        {/* The signed-in user as a white tile at the foot, like Clay's account switcher. */}
        <div
          className={cx(
            'mt-4 flex items-center gap-2.5 rounded-tile bg-paper p-2.5 shadow-tile',
            menuBody,
            // The folded rail has no room for a tile: the avatar and the sign-out button stack bare.
            folded && 'lg:flex-col lg:bg-transparent lg:p-0 lg:shadow-none',
          )}
        >
          <span
            title={`${localize(me.name)} · ${ROLE_LABELS[me.role]}`}
            className="grid size-control-sm shrink-0 place-items-center rounded-full bg-ink text-caption font-medium text-paper"
          >
            {localize(me.name).slice(0, 1)}
          </span>
          <span className={`min-w-0 flex-1 ${wide}`}>
            <span className="block truncate text-label font-medium">{localize(me.name)}</span>
            <span className="block truncate text-caption text-ink-muted">{ROLE_LABELS[me.role]}</span>
          </span>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => signOut.mutate({})}
            disabled={signOut.isPending}
            title={tr('Đăng xuất', 'Log out')}
            aria-label={tr('Đăng xuất', 'Log out')}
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
          </Button>
        </div>
        {signOut.isError && (
          <p role="alert" className="mt-2 px-1 text-caption text-rose-ink">
            {tr('Chưa đăng xuất được.', 'Could not log out.')} {localize(errorText(signOut.error))}
          </p>
        )}
      </aside>
      {/* Each page sets its own width: the case page adds a full-height AI column on the right. */}
      <main className="min-w-0">
        <Outlet />
      </main>
    </div>
  );
}

/** "Hồ sơ khách hàng" opens the full list; the chevron folds the cases worked on so far, which the RM can
 * search, narrow to one state and sort. Each row names its state in the state's colour, and the filter chips
 * count the states in the same colours. */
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

  // The chosen chip takes an ink outline; a state's chip is filled with the state's colour.
  const filterButton =
    'inline-flex items-center gap-1.5 rounded-chip border px-2 py-0.5 text-[11px] tabular-nums transition-colors';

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
          <span className="truncate">{tr('Hồ sơ', 'Cases')}</span>
        </Link>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="recent-cases"
          aria-label={
            open ? tr('Thu gọn hồ sơ gần đây', 'Collapse recent cases') : tr('Mở hồ sơ gần đây', 'Show recent cases')
          }
          className="grid h-control w-7 shrink-0 place-items-center rounded-control text-ink-faint transition-colors hover:bg-sand hover:text-ink"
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
        <div id="recent-cases" className="mt-5 space-y-3">
          <div className="flex items-center justify-between gap-2 px-1">
            <p className="eyebrow">
              {tr('Hồ sơ gần đây', 'Recent cases')} · {all.length}
            </p>
            <button
              type="button"
              onClick={() => setByState((v) => !v)}
              aria-pressed={byState}
              title={
                byState
                  ? tr('Đang xếp theo trạng thái', 'Sorted by status')
                  : tr('Đang xếp theo cập nhật mới nhất', 'Sorted by latest update')
              }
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
              {byState ? tr('Trạng thái', 'Status') : tr('Mới nhất', 'Latest')}
            </button>
          </div>

          <label className="block">
            <span className="sr-only">{tr('Tìm trong hồ sơ gần đây', 'Search recent cases')}</span>
            <Input
              size="sm"
              icon={<SearchIcon className="h-3.5 w-3.5" />}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tr('Tìm theo mã hoặc tên', 'Search by ID or name')}
            />
          </label>

          {counts.size > 0 && (
            <fieldset className="flex flex-wrap gap-1">
              <legend className="sr-only">{tr('Lọc theo trạng thái', 'Filter by status')}</legend>
              <button
                type="button"
                onClick={() => setState(null)}
                aria-pressed={state === null}
                className={`${filterButton} ${state === null ? FILTER_ON : FILTER_OFF}`}
              >
                {tr('Tất cả', 'All')}
              </button>
              {STATE_ORDER.filter((s) => counts.has(s)).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setState(state === s ? null : s)}
                  aria-pressed={state === s}
                  aria-label={`${STATE_LABELS[s] ?? s}: ${counts.get(s)}`}
                  title={STATE_LABELS[s] ?? s}
                  className={cx(
                    filterButton,
                    BADGE_TONES[STATE_TONES[s] ?? 'neutral'],
                    state === s ? 'border-ink' : 'border-transparent hover:border-ink-faint',
                  )}
                >
                  <span className={`dot ${STATE_DOTS[s]}`} />
                  {counts.get(s)}
                </button>
              ))}
            </fieldset>
          )}

          {recent.isError && (
            <p className="px-1 text-xs text-rose-ink">
              {tr('Chưa tải được danh sách hồ sơ.', 'Could not load the case list.')}
            </p>
          )}
          {recent.data && all.length === 0 && (
            <p className="px-1 text-xs text-ink-muted">{tr('Chưa có hồ sơ gần đây.', 'No recent cases yet.')}</p>
          )}
          {all.length > 0 && shown.length === 0 && (
            <p className="px-1 text-xs text-ink-muted">{tr('Không có hồ sơ phù hợp.', 'No matching cases.')}</p>
          )}
          <ul className="space-y-1">
            {shown.map((c) => (
              <li key={c.sme_id}>
                <Link
                  to="/cases/$smeId"
                  params={{ smeId: c.sme_id }}
                  title={`${c.ten_doanh_nghiep} · ${STATE_LABELS[c.state] ?? c.state}`}
                  className="flex items-center gap-2.5 rounded-control px-3 py-2 transition-[background-color,box-shadow] hover:bg-sand"
                  activeProps={{ className: 'bg-paper shadow-tile hover:bg-paper' }}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-caption text-ink">{c.ten_doanh_nghiep}</span>
                    <span className="mt-1 flex flex-wrap items-center justify-between gap-1">
                      <Badge size="sm" tone={STATE_TONES[c.state] ?? 'neutral'} dot>
                        {STATE_LABELS[c.state] ?? c.state}
                      </Badge>
                      <span className="ml-auto font-mono text-[10px] text-ink-faint">{c.sme_id}</span>
                    </span>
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

const FILTER_ON = 'border-ink text-ink';
const FILTER_OFF = 'border-line-strong text-ink-soft hover:border-ink-faint hover:text-ink';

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

export function SearchIcon({ className }: { className: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <circle cx="7" cy="7" r="4.5" />
      <path d="M10.5 10.5 14 14" strokeLinecap="round" />
    </svg>
  );
}

// Finpal's mark: an ink tile holding a lowercase f whose crossbar ends in a lime dot, the partner beside the
// figures. public/favicon.svg draws the same mark; change both together.
export function Logo({ large = false }: { large?: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" className={`shrink-0 ${large ? 'size-12' : 'size-8'}`}>
      <rect width="32" height="32" rx="9" className="fill-ink" />
      <path
        d="M12 24.5V13a5 5 0 0 1 5-5h4.5M12 16.5h4.5"
        fill="none"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-paper"
      />
      <circle cx="21.5" cy="16.5" r="2.25" className="fill-accent" />
    </svg>
  );
}

// The name with its tagline, for the sidebar and the public header.
export function Wordmark() {
  return (
    <span className="flex min-w-0 flex-col leading-tight">
      <span className="truncate text-label font-semibold tracking-tight">Finpal</span>
      <span className="truncate text-caption text-ink-muted">Your Finance Partner</span>
    </span>
  );
}
