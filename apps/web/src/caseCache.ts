import {
  type CaseDetail,
  getAuditQueryKey,
  getCaseQueryKey,
  getQueueQueryKey,
  listRecentCasesQueryKey,
} from '@h4b/api-client';
import type { QueryClient } from '@tanstack/react-query';
import terms from '../../../packages/engine/engine/terms.vi.json';

/** What went wrong, as the API says it; without an answer from the API, the connection failed. */
export const errorText = (e: unknown) => {
  const detail = (e as { detail?: unknown } | null)?.detail;
  if (typeof detail === 'string') return detail;
  // A detail that is not text is the framework's list of invalid fields.
  return detail ? terms.thong_bao_loi.thong_tin_khong_hop_le : terms.thong_bao_loi.mat_ket_noi;
};

// A successful change returns the new case, so it goes straight into the cache; a failed one is refetched.
// The audit log, and with it the sidebar's list of cases worked on and the RM queue, changes either way.
export const refreshCase = (queryClient: QueryClient, smeId: string, data: CaseDetail | undefined) => {
  const path = { path: { sme_id: smeId } };
  if (data) queryClient.setQueryData(getCaseQueryKey(path), data);
  return Promise.all([
    data ? null : queryClient.invalidateQueries({ queryKey: getCaseQueryKey(path) }),
    queryClient.invalidateQueries({ queryKey: getAuditQueryKey(path) }),
    queryClient.invalidateQueries({ queryKey: listRecentCasesQueryKey() }),
    queryClient.invalidateQueries({ queryKey: getQueueQueryKey() }),
  ]);
};
