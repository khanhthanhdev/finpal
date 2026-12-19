import {
  type CaseDetail,
  type DocumentStatus,
  type EtaView,
  getHandoffOptions,
  type HandoffView,
  handOffMutation,
  recordEtaMutation,
  recordVerificationMutation,
  requestDocumentsMutation,
} from '@h4b/api-client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { errorText, refreshCase } from '../caseCache';
import {
  DOCUMENT_STATUS_LABELS,
  formatDate,
  formatDateTime,
  LEVEL_LABELS,
  OUTCOME_LABELS,
  STATE_LABELS,
  TASK_LABELS,
  TIMING_LABELS,
} from '../format';
import { useUi } from '../store';
import { OUTCOME_TONES, type SemanticTone, STATE_DOTS } from '../tokens';
import { Badge, badgeClass } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';

// The case's work after the engine: what it waits on, how it got here, its documents, the response ETA (H01) and
// the handoff to appraisal (H02). Every date, level and condition comes from the API; the page only lays them out.

export const DOCUMENT_TONES: Record<string, SemanticTone> = {
  co_san: 'ok',
  da_xac_minh: 'ok',
  thieu: 'warn',
  chua_kiem: 'neutral',
  hen_nop: 'info',
  cho_xac_minh: 'info',
  can_bo_sung: 'danger',
};

const TIMING_TONES: Record<string, SemanticTone> = {
  khong_ap_dung: 'neutral',
  tre_han: 'danger',
  chua_xac_dinh: 'warn',
  xac_minh_truoc: 'ok',
  du_phong_song_song: 'danger',
};

export function EvidenceChip({ id }: { id: string }) {
  const open = useUi((s) => s.openEvidence);
  return (
    <button
      type="button"
      onClick={() => open(id)}
      className={`${badgeClass({ mono: true, size: 'sm' })} hover:bg-sand-strong`}
    >
      {id} ↗
    </button>
  );
}

const day = (iso: string | null | undefined, empty = 'Chưa xác định') => (iso ? formatDate(iso) : empty);

function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="section-title">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** BR-33: where the case stands, what it waits on, how it got here and what changed since the advice. */
export function CaseOverview({ detail }: { detail: CaseDetail }) {
  const { evaluation, eta, handoff, tasks, lifecycle, rereviews, level } = detail;
  const outcome = evaluation?.decision.outcome;
  return (
    <div className="space-y-8">
      <dl className="grid gap-3 sm:grid-cols-3">
        <Fact label="Kết luận">
          {outcome ? (
            <>
              <Badge tone={OUTCOME_TONES[outcome] ?? 'neutral'} dot>
                {OUTCOME_LABELS[outcome] ?? outcome}
              </Badge>
              {evaluation && <EvidenceChip id={evaluation.decision.evidence_id} />}
            </>
          ) : (
            'Chưa có'
          )}
        </Fact>
        <Fact label="Mức tiếp nhận">
          <span className="font-medium text-ink">{LEVEL_LABELS[level] ?? level}</span>
          {handoff && <EvidenceChip id={handoff.evidence_id} />}
        </Fact>
        <Fact label="Hạn xử lý">
          <span className="font-medium text-ink tabular-nums">{day(eta?.processing_deadline, 'Không có')}</span>
          {eta && <EvidenceChip id={eta.evidence_id} />}
        </Fact>
      </dl>

      <Section title={`Việc cần làm (${tasks.length})`}>
        {tasks.length === 0 ? (
          <p className="text-label text-ink-muted">Hồ sơ không chờ việc nào của bạn.</p>
        ) : (
          <ul className="divide-y divide-line border-y border-line text-sm">
            {tasks.map((t) => (
              <li key={`${t.kind}-${t.item ?? ''}`} className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-ink">
                  {TASK_LABELS[t.kind] ?? t.kind}
                  {t.item_name && <span className="text-ink-muted"> · {t.item_name}</span>}
                </span>
                {t.kind === 'ra_lai' && <Badge tone="danger">Dữ kiện đổi sau bàn giao</Badge>}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Vòng đời hồ sơ">
        <ol className="space-y-2.5">
          {lifecycle.map((s) => (
            <li key={s.seq} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <span className={`dot ${STATE_DOTS[s.state] ?? 'bg-ink-faint'}`} />
              <span className="font-medium text-ink">{STATE_LABELS[s.state] ?? s.state}</span>
              <span className="text-caption text-ink-muted">
                {formatDateTime(s.at)} · {s.actor}
              </span>
            </li>
          ))}
        </ol>
      </Section>

      <Section title="Rà lại khi dữ kiện đổi">
        {rereviews.length === 0 ? (
          <p className="text-label text-ink-muted">
            Chưa có dữ kiện nào thay đổi. Khi RM ghi ETA hoặc kết quả xác minh, engine chạy lại đúng luật bị ảnh hưởng
            và giữ kết quả trước để đối chiếu.
          </p>
        ) : (
          <ul className="divide-y divide-line border-y border-line text-sm">
            {[...rereviews].reverse().map((r) => {
              const label = (v: unknown) =>
                r.rule_id === 'H01' ? (TIMING_LABELS[String(v)] ?? String(v)) : (LEVEL_LABELS[Number(v)] ?? String(v));
              const changed = JSON.stringify(r.before) !== JSON.stringify(r.after);
              return (
                <li key={r.seq} className="space-y-1.5 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge mono size="sm">
                      {r.rule_id}
                    </Badge>
                    <span className={changed ? 'font-medium text-ink' : 'text-ink-soft'}>
                      {label(r.before)} → {label(r.after)}
                    </span>
                    {!changed && <Badge size="sm">Kết luận không đổi</Badge>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-caption text-ink-muted">
                    <EvidenceChip id={r.previous_evidence_id} />→<EvidenceChip id={r.evidence_id} />
                    <span>
                      {r.by} · {formatDateTime(r.at)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rounded-control bg-paper-sunken px-4 py-3">
      <dt className="eyebrow">{label}</dt>
      <dd className="mt-2 flex flex-wrap items-center gap-2 text-sm">{children}</dd>
    </div>
  );
}

/** A change returns the new case; a refused one is in the audit log, so the case is fetched again. */
function useRefresh(smeId: string) {
  const queryClient = useQueryClient();
  return (data?: CaseDetail) => refreshCase(queryClient, smeId, data);
}

/** BR-30, BR-34: the checklist, each document's status and history, and what the RM records about it. */
export function DocumentChecklist({ smeId, detail }: { smeId: string; detail: CaseDetail }) {
  const canVerify = detail.allowed_events.includes('record_verification');
  const canRequest = detail.allowed_events.includes('request_documents');
  const [chosen, setChosen] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const refresh = useRefresh(smeId);
  const request = useMutation({ ...requestDocumentsMutation(), onSettled: (d) => refresh(d) });
  const path = { path: { sme_id: smeId } };

  return (
    <div className="space-y-4">
      <p className="text-label text-ink-muted">
        Danh sách theo phương án được chọn (P09), sau đó là giấy tờ chung của hồ sơ. Khách đánh dấu "đã có" hoặc "hẹn
        nộp" kèm ngày; MVP không nhận tệp tải lên.
      </p>
      <ul className="divide-y divide-line border-y border-line">
        {detail.documents.map((d) => (
          <DocumentRow
            key={d.code}
            smeId={smeId}
            doc={d}
            canVerify={canVerify}
            selectable={canRequest}
            selected={chosen.includes(d.code)}
            onSelect={(on) => setChosen((c) => (on ? [...c, d.code] : c.filter((x) => x !== d.code)))}
          />
        ))}
      </ul>
      {canRequest && (
        <div className="flex flex-wrap items-center gap-2">
          <Input
            size="sm"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ghi chú cho khách (tùy chọn)"
            className="min-w-0 flex-1"
          />
          <Button
            size="sm"
            variant="primary"
            disabled={chosen.length === 0 || request.isPending}
            onClick={() =>
              request.mutate({ ...path, body: { codes: chosen, note } }, { onSuccess: () => setChosen([]) })
            }
          >
            Yêu cầu bổ sung {chosen.length > 0 ? `(${chosen.length})` : ''}
          </Button>
        </div>
      )}
      {request.isError && <p className="text-label text-rose-ink">{errorText(request.error)}</p>}
    </div>
  );
}

function DocumentRow({
  smeId,
  doc,
  canVerify,
  selectable,
  selected,
  onSelect,
}: {
  smeId: string;
  doc: DocumentStatus;
  canVerify: boolean;
  selectable: boolean;
  selected: boolean;
  onSelect: (on: boolean) => void;
}) {
  const [note, setNote] = useState('');
  const refresh = useRefresh(smeId);
  const verify = useMutation({ ...recordVerificationMutation(), onSettled: (d) => refresh(d) });
  const record = (result: 'dat' | 'khong_dat') =>
    verify.mutate(
      { path: { sme_id: smeId }, body: { item: doc.code, result, note } },
      { onSuccess: () => setNote('') },
    );
  return (
    <li className="space-y-2 py-3">
      <div className="flex flex-wrap items-center gap-3">
        {selectable && (
          <input
            type="checkbox"
            checked={selected}
            onChange={(e) => onSelect(e.target.checked)}
            aria-label={`Chọn ${doc.name}`}
            className="h-4 w-4 accent-ink"
          />
        )}
        <span className="min-w-0 flex-1 text-sm text-ink">
          {doc.name} <span className="font-mono text-[11px] text-ink-faint">{doc.code}</span>
        </span>
        <Badge tone={DOCUMENT_TONES[doc.status] ?? 'neutral'} dot>
          {DOCUMENT_STATUS_LABELS[doc.status] ?? doc.status}
          {doc.due && ` · ${formatDate(doc.due)}`}
        </Badge>
      </div>
      {canVerify && (
        <div className="flex flex-wrap items-center gap-2 pl-7">
          <Input
            size="sm"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ghi chú xác minh (bắt buộc khi không đạt)"
            className="min-w-0 flex-1"
          />
          <Button size="sm" variant="outline" disabled={verify.isPending} onClick={() => record('dat')}>
            Đạt
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={verify.isPending || !note.trim()}
            onClick={() => record('khong_dat')}
          >
            Không đạt
          </Button>
        </div>
      )}
      {verify.isError && <p className="pl-7 text-caption text-rose-ink">{errorText(verify.error)}</p>}
      {doc.history.length > 0 && <History doc={doc} />}
    </li>
  );
}

const HISTORY_LABELS: Record<string, string> = {
  da_co: 'Khách báo đã có',
  hen_nop: 'Khách hẹn nộp',
  dat: 'RM xác minh: đạt',
  khong_dat: 'RM xác minh: không đạt',
  request_documents: 'RM yêu cầu bổ sung',
};

function History({ doc }: { doc: DocumentStatus }) {
  return (
    <details className="pl-7 text-caption text-ink-muted">
      <summary className="cursor-pointer select-none hover:text-ink">Lịch sử ({doc.history.length} lần)</summary>
      <ol className="mt-2 space-y-1">
        {doc.history.map((h) => (
          <li key={h.seq}>
            {formatDateTime(h.at)} · {HISTORY_LABELS[h.status ?? h.result ?? h.event] ?? h.event}
            {h.due && ` ${formatDate(h.due)}`}
            {h.note && <span className="text-ink-soft"> · {h.note}</span>}
          </li>
        ))}
      </ol>
    </details>
  );
}

/** BR-35, BR-36: the response ETA against the payment deadline (H01) and the handoff conditions (H02). */
export function HandoffPanel({ smeId, detail }: { smeId: string; detail: CaseDetail }) {
  const { eta, handoff } = detail;
  if (!eta || !handoff) return null;
  return (
    <div className="space-y-8">
      <EtaSection smeId={smeId} eta={eta} canRecord={detail.allowed_events.includes('record_eta')} />
      <HandoffSection smeId={smeId} handoff={handoff} detail={detail} />
    </div>
  );
}

function EtaSection({ smeId, eta, canRecord }: { smeId: string; eta: EtaView; canRecord: boolean }) {
  const [response, setResponse] = useState('');
  const [update, setUpdate] = useState('');
  const [note, setNote] = useState('');
  const refresh = useRefresh(smeId);
  const record = useMutation({ ...recordEtaMutation(), onSettled: (d) => refresh(d) });
  const rows: [string, ReactNode][] = [
    ['Hạn chi trọng yếu', day(eta.deadline, 'Không có')],
    ['Phản hồi muộn nhất để còn kịp', day(eta.latest_response, 'Không áp dụng')],
    ['Số ngày khách tự xoay vốn', eta.bridge_days == null ? '—' : `${eta.bridge_days} ngày`],
    ['Số ngày giải ngân của sản phẩm', eta.disburse_days == null ? '—' : `${eta.disburse_days} ngày`],
    ['ETA phản hồi của đầu mối tín dụng', day(eta.response_eta)],
    ['ETA tiền dùng được nếu bắt đầu ngay (P02)', day(eta.funds_eta, 'Không áp dụng')],
    ['ETA tiền dùng được sau phản hồi', day(eta.funds_after_response, '—')],
    ['Mốc cập nhật tiếp theo', day(eta.next_update)],
  ];
  return (
    <Section title="Xác minh theo hạn chi (H01)" aside={<EvidenceChip id={eta.evidence_id} />}>
      <Badge tone={TIMING_TONES[eta.timing] ?? 'neutral'} dot>
        {TIMING_LABELS[eta.timing] ?? eta.timing}
      </Badge>
      {eta.note && <p className="text-caption text-ink-muted">Lý do chưa có ETA: {eta.note}</p>}
      {eta.latest_response && eta.bridge_days != null && eta.disburse_days != null && (
        <p className="text-caption text-ink-muted">
          Phản hồi muộn nhất = hạn chi trọng yếu + {eta.bridge_days} ngày khách tự xoay vốn − {eta.disburse_days} ngày
          giải ngân. Tiền về sau hạn chi vẫn kịp nếu nằm trong số ngày khách tự xoay được.
        </p>
      )}
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3 border-b border-line py-1.5">
            <dt className="text-ink-muted">{label}</dt>
            <dd className="whitespace-nowrap font-medium text-ink tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {canRecord && (
        <div className="grid gap-2 rounded-control bg-paper-sunken p-4 sm:grid-cols-[1fr_1fr_2fr_auto] sm:items-end">
          <label className="text-caption text-ink-muted">
            ETA phản hồi
            <Input
              size="sm"
              type="date"
              value={response}
              onChange={(e) => setResponse(e.target.value)}
              className="mt-1"
            />
          </label>
          <label className="text-caption text-ink-muted">
            Mốc cập nhật
            <Input size="sm" type="date" value={update} onChange={(e) => setUpdate(e.target.value)} className="mt-1" />
          </label>
          <label className="text-caption text-ink-muted">
            Ghi chú (bắt buộc khi chưa có ETA)
            <Input size="sm" value={note} onChange={(e) => setNote(e.target.value)} className="mt-1" />
          </label>
          <Button
            size="sm"
            variant="primary"
            disabled={record.isPending || (!response && !note.trim())}
            onClick={() =>
              record.mutate(
                {
                  path: { sme_id: smeId },
                  body: { response_eta: response || null, next_update: update || null, note },
                },
                {
                  onSuccess: () => {
                    setResponse('');
                    setUpdate('');
                    setNote('');
                  },
                },
              )
            }
          >
            Ghi ETA
          </Button>
        </div>
      )}
      {record.isError && <p className="text-label text-rose-ink">{errorText(record.error)}</p>}
    </Section>
  );
}

function HandoffSection({ smeId, handoff, detail }: { smeId: string; handoff: HandoffView; detail: CaseDetail }) {
  const queryClient = useQueryClient();
  const [note, setNote] = useState('');
  const refresh = useRefresh(smeId);
  const verify = useMutation({ ...recordVerificationMutation(), onSettled: (d) => refresh(d) });
  // The handoff returns its package, not the case; the case is fetched again.
  const handOff = useMutation({ ...handOffMutation(), onSettled: () => refresh() });
  const canVerify = detail.allowed_events.includes('record_verification');
  const names = Object.fromEntries(detail.documents.map((d) => [d.code, d.name]));
  const path = { path: { sme_id: smeId } };

  const download = async () => {
    const pkg = await queryClient.fetchQuery(getHandoffOptions(path));
    const url = URL.createObjectURL(new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `ban-giao-${smeId}.json` });
    a.click();
    URL.revokeObjectURL(url);
  };

  const conditions: [string, boolean, ReactNode][] = [
    ['Điều kiện sản phẩm (luật E, quyết định D)', handoff.product, null],
    [
      'Nguồn trả nợ đối chiếu được (P02)',
      handoff.repayment_source,
      !handoff.repayment_source_documented
        ? 'Nguồn trả nợ chỉ là dòng tiền hồi phục, không có chứng từ đứng tên: tín dụng rà như ngoại lệ.'
        : handoff.repayment_source_verification === 'khong_dat'
          ? 'RM đối chiếu không đạt.'
          : handoff.repayment_source_verification !== 'dat'
            ? 'Chờ RM đối chiếu bên trả, số tiền và ngày thu.'
            : null,
    ],
    [
      'Đủ chứng từ tối thiểu theo sản phẩm (P09)',
      handoff.documents,
      handoff.missing_documents.length > 0
        ? `Còn: ${handoff.missing_documents.map((c) => names[c] ?? c).join(', ')}`
        : null,
    ],
  ];

  return (
    <Section title="Bàn giao thẩm định (H02)" aside={<EvidenceChip id={handoff.evidence_id} />}>
      <Badge tone={handoff.ready ? 'ok' : 'warn'} dot>
        {LEVEL_LABELS[handoff.level] ?? handoff.level}
      </Badge>
      <ul className="space-y-2.5">
        {conditions.map(([label, met, hint]) => (
          <li key={label} className="flex items-start gap-3 text-sm">
            <span
              className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-[11px] ${met ? 'bg-mint-ink text-white' : 'bg-rose text-rose-ink'}`}
            >
              {met ? '✓' : '✗'}
            </span>
            <span>
              <span className="text-ink">{label}</span>
              {hint && <span className="mt-0.5 block text-caption text-ink-muted">{hint}</span>}
            </span>
          </li>
        ))}
      </ul>
      {canVerify && handoff.repayment_source_documented && (
        <div className="flex flex-wrap items-center gap-2 rounded-control bg-paper-sunken p-3">
          <span className="text-caption text-ink-muted">Đối chiếu nguồn trả nợ</span>
          <Input
            size="sm"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ghi chú (bắt buộc khi không đạt)"
            className="min-w-0 flex-1"
          />
          {(['dat', 'khong_dat'] as const).map((result) => (
            <Button
              key={result}
              size="sm"
              variant={result === 'dat' ? 'outline' : 'ghost'}
              disabled={verify.isPending || (result === 'khong_dat' && !note.trim())}
              onClick={() =>
                verify.mutate(
                  { ...path, body: { item: 'nguon_tra_no', result, note } },
                  { onSuccess: () => setNote('') },
                )
              }
            >
              {result === 'dat' ? 'Đạt' : 'Không đạt'}
            </Button>
          ))}
        </div>
      )}
      {verify.isError && <p className="text-label text-rose-ink">{errorText(verify.error)}</p>}
      <div className="flex flex-wrap items-center gap-3">
        {detail.allowed_events.includes('hand_off') && (
          <Button
            variant="primary"
            disabled={!handoff.ready || handoff.handed_off_current || handOff.isPending}
            onClick={() => handOff.mutate(path)}
          >
            Bàn giao thẩm định
          </Button>
        )}
        {handoff.handed_off_at && (
          <>
            <span className="text-caption text-ink-muted">
              Đã bàn giao {formatDateTime(handoff.handed_off_at)} · {handoff.handed_off_by}
              {!handoff.handed_off_current && ' · dữ kiện đã đổi sau đó'}
            </span>
            <Button size="sm" onClick={download}>
              Tải gói bàn giao
            </Button>
          </>
        )}
      </div>
      {!detail.allowed_events.includes('hand_off') && handoff.ready && (
        <p className="text-caption text-ink-muted">Bàn giao mở sau khi RM gửi khuyến nghị cho khách.</p>
      )}
      {handOff.isError && <p className="text-label text-rose-ink">{errorText(handOff.error)}</p>}
      <p className="text-caption text-ink-muted">
        Bàn giao là gói thông tin xuất ra; thẩm định và quyết định tín dụng do bộ phận riêng của ngân hàng thực hiện.
      </p>
    </Section>
  );
}
