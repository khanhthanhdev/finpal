import { getEvidenceOptions } from '@h4b/api-client';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { errorText } from '../caseCache';
import { formatDate } from '../format';
import { tr } from '../lang';
import { useUi } from '../store';
import { localize } from '../terms';
import { BADGE_TONES } from '../tokens';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Fields, RawJson } from './Values';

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
        aria-label={tr('Đóng căn cứ tính toán', 'Close calculation evidence')}
        onClick={closeEvidence}
        className="fixed inset-0 z-40 cursor-default bg-ink/20 backdrop-blur-[1px]"
      />
      <aside
        aria-label={tr('Căn cứ tính toán', 'Calculation evidence')}
        className="fixed top-3 right-3 bottom-3 left-3 z-50 flex flex-col overflow-hidden rounded-panel bg-paper-raised shadow-float sm:left-auto sm:w-[30rem]"
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-line bg-paper px-tile-lg py-5">
          <div>
            <p className="eyebrow">{tr('Căn cứ tính toán', 'Calculation evidence')}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <h2 className="font-mono text-title text-ink">{evidenceId}</h2>
              {evidence.data && (
                <Badge mono size="sm">
                  {evidence.data.rule_id}
                </Badge>
              )}
            </div>
          </div>
          <Button size="icon" onClick={closeEvidence} aria-label={tr('Đóng', 'Close')} title={tr('Đóng', 'Close')}>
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
          </Button>
        </div>

        <div className="min-h-0 flex-1 scroll-quiet px-tile-lg py-6">
          {evidence.isPending && (
            <p className="text-sm text-ink-muted">{tr('Đang tải căn cứ…', 'Loading evidence…')}</p>
          )}
          {evidence.isError && (
            <p className="text-label text-rose-ink">
              {tr('Chưa tải được căn cứ này.', 'Could not load this evidence.')} {errorText(evidence.error)}
            </p>
          )}
          {evidence.data && (
            <>
              {(evidence.data.passed !== null || evidence.data.subject) && (
                <div className="flex flex-wrap items-center gap-2">
                  {evidence.data.passed !== null && (
                    <Badge tone={evidence.data.passed ? 'ok' : 'danger'} dot>
                      {evidence.data.passed ? tr('Đạt điều kiện', 'Condition met') : tr('Không đạt', 'Not met')}
                    </Badge>
                  )}
                  {evidence.data.subject && (
                    <Badge mono size="sm">
                      {evidence.data.subject}
                    </Badge>
                  )}
                </div>
              )}
              {evidence.data.fix_hint && (
                <p className={`mt-4 rounded-control px-3.5 py-3 text-label ${BADGE_TONES.warn}`}>
                  <span className="font-medium">{tr('Việc cần làm: ', 'What to do: ')}</span>
                  {localize(evidence.data.fix_hint)}
                </p>
              )}
              <h3 className="section-title mt-8">{tr('Kết quả', 'Result')}</h3>
              <div className="mt-2">
                <Fields value={evidence.data.output} />
              </div>
              <h3 className="section-title mt-8">{tr('Dữ liệu sử dụng', 'Data used')}</h3>
              <div className="mt-2">
                <Fields value={evidence.data.inputs} />
              </div>
              <div className="mt-8 flex flex-wrap gap-2 border-line border-t pt-5">
                <Badge size="sm">
                  {tr('Phiên bản quy tắc', 'Rule set version')} {evidence.data.rule_set_version}
                </Badge>
                <Badge size="sm">
                  {tr('Dữ liệu đến ngày', 'Data as of')} {formatDate(evidence.data.data_date)}
                </Badge>
              </div>
              <div className="mt-4">
                <RawJson value={evidence.data} folded />
              </div>
            </>
          )}
        </div>
      </aside>
    </>
  );
}
