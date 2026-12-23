import { client } from '@h4b/api-client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { LANG } from './lang';
import { createAppRouter } from './router';
import './styles.css';

// Empty base URL: requests go to the same origin, which Vite proxies to the API in development.
// X-Lang: the language a draft or an assistant answer asked for now is written in.
client.setConfig({ baseUrl: import.meta.env.VITE_API_BASE_URL ?? '', headers: { 'X-Lang': LANG } });

// Data stays fresh for 30 s, so revisiting a page or refocusing the tab does not refetch at once.
// Changes made here update the cache directly; staleTime only bounds how late another user's change shows.
// A change made offline fails at once with its message; by default it would wait, unseen, for the network.
const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, staleTime: 30_000 }, mutations: { networkMode: 'always' } },
});
const router = createAppRouter(queryClient);

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
