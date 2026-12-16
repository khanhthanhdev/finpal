import { type DemoUser, signOutMutation } from '@h4b/api-client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, Outlet, useNavigate } from '@tanstack/react-router';
import { ROLE_LABELS } from '../format';

// Mercury's shell: a near-white sidebar with the product, navigation and the signed-in user; content on white.
const NAV_ITEM = 'flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm text-ink-soft hover:bg-sand';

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

  return (
    <div className="min-h-screen lg:pl-60">
      <aside className="flex flex-col border-b border-line bg-paper-sunken px-3 py-4 lg:fixed lg:inset-y-0 lg:left-0 lg:w-60 lg:border-r lg:border-b-0">
        <Link to="/" className="flex items-center gap-2.5 px-2.5">
          <Logo />
          <span className="text-sm font-medium">Tư vấn vốn lưu động</span>
        </Link>
        <nav className="mt-6 space-y-0.5">
          {me.role === 'khach_hang' && me.sme_id ? (
            <Link
              to="/cases/$smeId"
              params={{ smeId: me.sme_id }}
              className={NAV_ITEM}
              activeProps={{ className: 'bg-sand font-medium text-ink' }}
            >
              <FolderIcon />
              Hồ sơ của tôi
            </Link>
          ) : (
            <Link
              to="/cases"
              search={{ q: '' }}
              className={NAV_ITEM}
              activeProps={{ className: 'bg-sand font-medium text-ink' }}
              activeOptions={{ includeSearch: false }}
            >
              <FolderIcon />
              Hồ sơ khách hàng
            </Link>
          )}
        </nav>
        <div className="mt-6 flex items-center gap-2.5 border-t border-line px-2.5 pt-4 lg:mt-auto">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-sand text-xs font-medium text-ink-soft">
            {me.name.slice(0, 1)}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{me.name}</span>
            <span className="block truncate text-xs text-ink-muted">{ROLE_LABELS[me.role]}</span>
          </span>
          <button
            type="button"
            onClick={() => signOut.mutate({})}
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
      <main className="mx-auto max-w-6xl px-8 pt-10 pb-16">
        <Outlet />
      </main>
    </div>
  );
}

function FolderIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className="h-4 w-4 text-ink-muted"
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
