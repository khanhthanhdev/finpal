import { getCaseOptions, getMeOptions } from '@h4b/api-client';
import type { QueryClient } from '@tanstack/react-query';
import { createRootRouteWithContext, createRoute, createRouter, Outlet, redirect } from '@tanstack/react-router';
import * as v from 'valibot';
import { AppLayout } from './pages/AppLayout';
import { CaseListPage } from './pages/CaseListPage';
import { CasePage } from './pages/CasePage';
import { LoginPage } from './pages/LoginPage';
import { SignUpPage, WelcomePage } from './pages/WelcomePage';

const rootRoute = createRootRouteWithContext<{ queryClient: QueryClient }>()({ component: Outlet });

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  // as: the one demo user to list, when a staff button on the public pages sent the visitor here.
  validateSearch: v.object({ as: v.optional(v.string()) }),
  component: function LoginRoute() {
    return <LoginPage only={loginRoute.useSearch().as} />;
  },
});
const welcomeRoute = createRoute({ getParentRoute: () => rootRoute, path: '/welcome', component: WelcomePage });
const signUpRoute = createRoute({ getParentRoute: () => rootRoute, path: '/signup', component: SignUpPage });

// Every route below needs a session; the user and role come from the API, never from the client.
const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'app',
  beforeLoad: async ({ context }) => {
    try {
      return { me: await context.queryClient.ensureQueryData(getMeOptions()) };
    } catch {
      throw redirect({ to: '/welcome' });
    }
  },
  component: function AppRoute() {
    return <AppLayout me={appRoute.useRouteContext().me} />;
  },
});

const indexRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/',
  beforeLoad: ({ context: { me } }) => {
    throw me.role === 'khach_hang' && me.sme_id
      ? redirect({ to: '/cases/$smeId', params: { smeId: me.sme_id } })
      : redirect({ to: '/cases', search: { q: '' } });
  },
});

const casesRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/cases',
  validateSearch: v.object({ q: v.optional(v.string(), '') }),
  component: function CasesRoute() {
    return <CaseListPage q={casesRoute.useSearch().q} />;
  },
});

const caseRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/cases/$smeId',
  // Hovering a link to the case preloads it. prefetchQuery never throws, so CasePage still shows a 404 or 409 itself.
  loader: ({ context: { queryClient }, params }) =>
    queryClient.prefetchQuery(getCaseOptions({ path: { sme_id: params.smeId } })),
  component: function CaseRoute() {
    return <CasePage smeId={caseRoute.useParams().smeId} me={caseRoute.useRouteContext().me} />;
  },
});

export function createAppRouter(queryClient: QueryClient) {
  return createRouter({
    routeTree: rootRoute.addChildren([
      loginRoute,
      welcomeRoute,
      signUpRoute,
      appRoute.addChildren([indexRoute, casesRoute, caseRoute]),
    ]),
    context: { queryClient },
    defaultPreload: 'intent',
    // TanStack Query owns freshness; the router runs the loader every time and lets the cache decide.
    defaultPreloadStaleTime: 0,
  });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
