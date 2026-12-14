import { getEvidenceOptions } from '@h4b/api-client';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useUi } from '../store';

// Shows the ledger record behind a figure: the rule, its inputs and its output.
export function EvidenceDrawer({ smeId }: { smeId: string }) {
  const { evidenceId, closeEvidence } = useUi();
  // Leaving the case closes the drawer, so no evidence id carries over to another case or user.
  useEffect(() => closeEvidence, [closeEvidence]);
  const evidence = useQuery({
    ...getEvidenceOptions({ path: { sme_id: smeId, evidence_id: evidenceId ?? '' } }),
    enabled: evidenceId !== null,
    staleTime: Infinity, // a ledger record never changes once the engine has written it
  });
  if (evidenceId === null) return null;

  return (
    <aside className="fixed top-12 bottom-0 right-0 w-[28rem] overflow-y-auto border-l border-slate-200 bg-white p-6 shadow-xl">
      <div className="flex items-center justify-between">
        <h2 className="font-mono text-sm font-semibold">{evidenceId}</h2>
        <button type="button" onClick={closeEvidence} className="text-slate-500 hover:text-slate-900">
          Đóng
        </button>
      </div>
      {evidence.data && (
        <dl className="mt-4 space-y-3 text-sm">
          <div>
            <dt className="text-xs text-slate-500">Luật · phiên bản</dt>
            <dd>
              {evidence.data.rule_id} · {evidence.data.rule_set_version} · dữ liệu ngày {evidence.data.data_date}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Đầu vào</dt>
            <dd>
              <pre className="mt-1 overflow-x-auto rounded bg-slate-50 p-2 text-xs">
                {JSON.stringify(evidence.data.inputs, null, 2)}
              </pre>
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Kết quả</dt>
            <dd>
              <pre className="mt-1 overflow-x-auto rounded bg-slate-50 p-2 text-xs">
                {JSON.stringify(evidence.data.output, null, 2)}
              </pre>
            </dd>
          </div>
        </dl>
      )}
    </aside>
  );
}
