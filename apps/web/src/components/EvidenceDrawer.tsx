import { getEvidenceOptions } from '@h4b/api-client';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useUi } from '../store';

// Shows the ledger record behind a figure: the rule, its inputs and its output.
export function EvidenceDrawer({ smeId }: { smeId: string }) {
  const { evidenceId, closeEvidence } = useUi();
  // Leaving the case closes the drawer, so no evidence id carries over to another case or user.
  useEffect(() => closeEvidence, [closeEvidence]);

  useEffect(() => {
    if (evidenceId === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeEvidence();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [evidenceId, closeEvidence]);

  const evidence = useQuery({
    ...getEvidenceOptions({ path: { sme_id: smeId, evidence_id: evidenceId ?? '' } }),
    enabled: evidenceId !== null,
    staleTime: Infinity, // a ledger record never changes once the engine has written it
  });
  if (evidenceId === null) return null;

  return (
    <>
      <button
        type="button"
        aria-label="Đóng bằng chứng"
        onClick={closeEvidence}
        className="fixed inset-0 z-40 cursor-default bg-ink/20 backdrop-blur-[1px]"
      />
      <aside
        aria-label="Bằng chứng của engine"
        className="fixed top-3 right-3 bottom-3 left-3 z-50 flex flex-col overflow-hidden rounded-card border border-line bg-paper-raised shadow-float sm:left-auto sm:w-[28rem]"
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-line bg-paper px-6 py-4">
          <div>
            <p className="eyebrow">Bằng chứng của engine</p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <h2 className="font-mono text-sm font-semibold text-ink">{evidenceId}</h2>
              {evidence.data && <span className="chip font-mono text-[11px]">{evidence.data.rule_id}</span>}
            </div>
          </div>
          <button type="button" onClick={closeEvidence} className="icon-btn" aria-label="Đóng" title="Đóng">
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              className="h-3.5 w-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
            >
              <path d="m4 4 8 8M12 4l-8 8" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <div className="min-h-0 flex-1 scroll-quiet px-6 py-5">
          {evidence.isPending && <p className="text-sm text-ink-muted">Đang tải…</p>}
          {evidence.data && (
            <>
              <div className="flex flex-wrap gap-2">
                <span className="chip">phiên bản {evidence.data.rule_set_version}</span>
                <span className="chip">dữ liệu ngày {evidence.data.data_date}</span>
              </div>
              <h3 className="section-title mt-6">Đầu vào</h3>
              <Fields value={evidence.data.inputs} />
              <h3 className="section-title mt-6">Kết quả</h3>
              <Fields value={evidence.data.output} />
            </>
          )}
        </div>
      </aside>
    </>
  );
}

/** A record's top-level fields as rows; nested values stay as the JSON the engine wrote. */
function Fields({ value }: { value: unknown }) {
  if (value === null || typeof value !== 'object' || Array.isArray(value))
    return (
      <pre className="mt-3 overflow-x-auto rounded-xl bg-paper-sunken p-3 text-xs">
        {JSON.stringify(value, null, 2)}
      </pre>
    );
  return (
    <dl className="mt-3 divide-y divide-line text-sm">
      {Object.entries(value).map(([key, v]) => (
        <div key={key} className="py-2">
          <dt className="font-mono text-[11px] text-ink-muted">{key}</dt>
          <dd className="mt-0.5 tabular-nums">
            {v !== null && typeof v === 'object' ? (
              <pre className="mt-1 overflow-x-auto rounded-xl bg-paper-sunken p-3 text-xs">
                {JSON.stringify(v, null, 2)}
              </pre>
            ) : (
              <span className="font-mono text-xs text-ink">{JSON.stringify(v)}</span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
