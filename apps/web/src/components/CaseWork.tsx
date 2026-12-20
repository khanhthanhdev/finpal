import {
  type CaseDetail,
  type DocumentStatus,
  type EtaView,
  getHandoffOptions,
  type HandoffView,
  handOffMutation,
  recordEtaMutation,
  recordPartnerResponseMutation,
  recordVerificationMutation,
  requestDocumentsMutation,
} from '@h4b/api-client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { errorText, refreshCase } from '../caseCache';
import {
  AUTO_ACTOR_LABELS,
  DOCUMENT_STATUS_LABELS,
  formatDate,
  formatDateTime,
  formatVnd,
  LEVEL_LABELS,
  NEED_PURPOSE_LABELS,
  OUTCOME_LABELS,
  PLAN_LABELS,
  STATE_LABELS,
  TASK_LABELS,
  TIMING_LABELS,
} from '../format';
import { useUi } from '../store';
import { BADGE_TONES, OUTCOME_TONES, type SemanticTone, STATE_DOTS, STATE_TONES } from '../tokens';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { cx } from '../ui/cx';
import { Input } from '../ui/Input';

// The case's work after the engine: what it waits on, how it got here, its documents, the response ETA (H01) and
// the handoff to appraisal (H02). Every date, level and condition comes from the API; the page only lays them out.

// Colour only where the RM must act: missing documents amber, rejected ones rose, verified ones green.
export const DOCUMENT_TONES: Record<string, SemanticTone> = {
  co_san: 'neutral',
  da_xac_minh: 'ok',
  thieu: 'warn',
  chua_kiem: 'neutral',
  hen_nop: 'neutral',
  cho_xac_minh: 'warn',
  can_bo_sung: 'danger',
};

const TIMING_TONES: Record<string, SemanticTone> = {
  khong_ap_dung: 'neutral',
  tre_han: 'danger',
  chua_xac_dinh: 'warn',
  xac_minh_truoc: 'neutral',
  du_phong_song_song: 'warn',
};

/** The link to a figure's evidence: one quiet word on the working screens; the code is in its tooltip, the
 * evidence drawer and the audit log. */
export function EvidenceChip({ id }: { id: string }) {
  const open = useUi((s) => s.openEvidence);
  return (
    <button
      type="button"
      title={id}
      onClick={() => open(id)}
      className="shrink-0 whitespace-nowrap text-caption text-ink-muted hover:text-brand"
    >
      Căn cứ ↗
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

/** The views of the case page, grouped in its navigation as the RM works through a case. */
export type CaseView = 'dashboard' | 'cash' | 'offers' | 'draft' | 'documents' | 'eta' | 'handoff' | 'audit';

/** Where each kind of task is done. */
export const TASK_VIEWS: Record<string, CaseView> = {
  soan: 'draft',
  duyet: 'draft',
  gui: 'draft',
  soan_lai: 'draft',
  y_kien: 'draft',
  xac_minh: 'documents',
  xac_nhan_gia_han: 'offers',
  xac_nhan_thu_som: 'offers',
  nhap_eta: 'eta',
  ban_giao: 'handoff',
  ra_lai: 'handoff',
  thu_hoi: 'audit',
};

// A step in a row of steps: done steps sand, the current one ink, the rest faint.
const STEP = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-chip px-3 py-1 text-caption font-medium';

// The path a case takes to the customer; closed and withdrawn cases leave it and show as their own state.
const PATH = ['moi_tao', 'da_dong_y', 'da_tinh', 'da_soan', 'cho_duyet', 'da_duyet', 'da_gui'] as const;

/** BR-33: the states the case passed through, the current one filled. */
export function LifecycleBar({ detail }: { detail: CaseDetail }) {
  // On the path, every state before the current one is behind the case; off it, the states it went through are.
  const at = PATH.indexOf(detail.state as (typeof PATH)[number]);
  const seen = new Set(detail.lifecycle.map((s) => s.state));
  const done = (s: (typeof PATH)[number]) => (at >= 0 ? PATH.indexOf(s) < at : s === 'moi_tao' || seen.has(s));
  const off = at < 0;
  return (
    <section className="space-y-3">
      <h3 className="section-title">Vòng đời hồ sơ</h3>
      <ol className="flex flex-wrap gap-2">
        {PATH.map((s) => {
          const current = s === detail.state;
          return (
            <li
              key={s}
              aria-current={current ? 'step' : undefined}
              className={cx(
                STEP,
                current ? 'bg-ink text-paper' : done(s) ? 'bg-sand text-ink-soft' : 'bg-paper-sunken text-ink-faint',
              )}
            >
              {done(s) && '✓'} {STATE_LABELS[s] ?? s}
            </li>
          );
        })}
        {off && (
          <li className={cx(STEP, BADGE_TONES[STATE_TONES[detail.state] ?? 'neutral'])}>
            <span className={`dot ${STATE_DOTS[detail.state] ?? 'bg-ink-faint'}`} />
            {STATE_LABELS[detail.state] ?? detail.state}
          </li>
        )}
      </ol>
    </section>
  );
}

/** What the case waits on, each with a button to the view where it is done. */
export function TaskList({ detail, onOpen }: { detail: CaseDetail; onOpen: (view: CaseView) => void }) {
  const { tasks } = detail;
  return (
    <Section title={`Việc cần làm của hồ sơ (${tasks.length})`}>
      {tasks.length === 0 ? (
        <p className="text-label text-ink-muted">Hồ sơ không còn việc cần xử lý.</p>
      ) : (
        <ul className="space-y-2">
          {tasks.map((t) => {
            const view = TASK_VIEWS[t.kind];
            return (
              <li
                key={`${t.kind}-${t.item ?? ''}`}
                className="flex flex-wrap items-center gap-3 rounded-control bg-paper-sunken px-4 py-3"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-ink">{t.text ?? TASK_LABELS[t.kind] ?? t.kind}</span>
                  {!t.text && t.item_name && <span className="block text-caption text-ink-muted">{t.item_name}</span>}
                </span>
                {t.kind === 'ra_lai' && <Badge tone="danger">Thông tin đổi sau khi chuyển</Badge>}
                {view && (
                  <Button size="sm" variant="outline" onClick={() => onOpen(view)}>
                    Mở {VIEW_LABELS[view].charAt(0).toLowerCase() + VIEW_LABELS[view].slice(1)}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}

export const VIEW_LABELS: Record<CaseView, string> = {
  dashboard: 'Tổng quan',
  cash: 'Dòng tiền',
  offers: 'Phương án vốn',
  draft: 'Bản tư vấn',
  documents: 'Tài liệu hồ sơ',
  eta: 'Hạn thanh toán',
  handoff: 'Chuyển thẩm định',
  audit: 'Nhật ký',
};

/** The case's state changes, newest first, for the right-hand column. */
export function CaseLog({ detail }: { detail: CaseDetail }) {
  return (
    <ol className="divide-y divide-line">
      {[...detail.lifecycle].reverse().map((s) => (
        <li key={s.seq} className="py-2.5 first:pt-0 last:pb-0">
          <p className="flex items-center gap-2 text-label font-medium text-ink">
            <span className={`dot ${STATE_DOTS[s.state] ?? 'bg-ink-faint'}`} />
            {STATE_LABELS[s.state] ?? s.state}
          </p>
          <p className="mt-0.5 pl-3.5 text-caption text-ink-muted">
            {AUTO_ACTOR_LABELS[s.actor] ?? s.actor} · {formatDateTime(s.at)}
          </p>
        </li>
      ))}
    </ol>
  );
}

/** The engine's conclusion, the level reached and the processing deadline, each with its evidence. */
export function CaseFacts({ detail }: { detail: CaseDetail }) {
  const { evaluation, eta, handoff, level } = detail;
  const outcome = evaluation?.decision.outcome;
  return (
    <dl className="space-y-3">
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
      <Fact label="Bước tiếp nhận">
        <span className="font-medium text-ink">{LEVEL_LABELS[level] ?? level}</span>
        {handoff && <EvidenceChip id={handoff.evidence_id} />}
      </Fact>
      <Fact label="Hạn xử lý">
        <span className="font-medium text-ink tabular-nums">{day(eta?.processing_deadline, 'Không có')}</span>
        {eta && <EvidenceChip id={eta.evidence_id} />}
      </Fact>
      {detail.stated_need && (
        <Fact label="Khách tự ước tính · tham khảo">
          <span className="text-label text-ink tabular-nums">
            {formatVnd(detail.stated_need.amount)} ·{' '}
            {NEED_PURPOSE_LABELS[detail.stated_need.purpose] ?? detail.stated_need.purpose}
            {detail.stated_need.needed_by && ` · trước ${formatDate(detail.stated_need.needed_by)}`}
          </span>
        </Fact>
      )}
    </dl>
  );
}

// What each rerun rule decides, in the RM's words.
const RERUN_LABELS: Record<string, string> = {
  H01: 'Khả năng kịp hạn thanh toán',
  H02: 'Bước tiếp nhận',
  H03: 'Phương án đề xuất',
};

/** What changed since the advice: each rerun rule, before and after. */
export function Rereviews({ detail }: { detail: CaseDetail }) {
  const { rereviews } = detail;
  return (
    <Section title="Tính lại khi thông tin thay đổi">
      {rereviews.length === 0 ? (
        <p className="text-label text-ink-muted">
          Chưa có thông tin mới. Khi cập nhật ngày phản hồi hoặc kết quả xác minh, hệ thống tính lại và giữ kết quả cũ
          để so sánh.
        </p>
      ) : (
        <ul className="divide-y divide-line border-y border-line text-sm">
          {[...rereviews].reverse().map((r) => {
            const label = (v: unknown) =>
              r.rule_id === 'H01'
                ? (TIMING_LABELS[String(v)] ?? String(v))
                : r.rule_id === 'H03'
                  ? (PLAN_LABELS[String(v)] ?? String(v))
                  : (LEVEL_LABELS[Number(v)] ?? String(v));
            const changed = JSON.stringify(r.before) !== JSON.stringify(r.after);
            return (
              <li key={r.seq} className="space-y-1.5 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-ink-muted">{RERUN_LABELS[r.rule_id] ?? r.rule_id}:</span>
                  <span className={changed ? 'font-medium text-ink' : 'text-ink-soft'}>
                    {label(r.before)} → {label(r.after)}
                  </span>
                  {!changed && <Badge size="sm">Kết luận không đổi</Badge>}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-caption text-ink-muted">
                  <span>
                    {r.by} · {formatDateTime(r.at)}
                  </span>
                  <EvidenceChip id={r.evidence_id} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Section>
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
        Giấy tờ của phương án đề xuất đứng trước, sau đó là giấy tờ chung của hồ sơ. Khách đánh dấu "đã có" hoặc "hẹn
        nộp" kèm ngày; bản thử nghiệm chưa nhận tệp tải lên.
      </p>
      {detail.documents.length === 0 ? (
        <p className="rounded-control bg-paper-sunken px-3.5 py-3 text-label text-ink-muted">
          Hồ sơ chưa có giấy tờ nào cần khách cung cấp.
        </p>
      ) : (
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
              onRequest={
                canRequest && (d.status === 'thieu' || d.status === 'chua_kiem')
                  ? () => request.mutate({ ...path, body: { codes: [d.code], note } })
                  : undefined
              }
              requesting={request.isPending}
            />
          ))}
        </ul>
      )}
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
  onRequest,
  requesting,
}: {
  smeId: string;
  doc: DocumentStatus;
  canVerify: boolean;
  selectable: boolean;
  selected: boolean;
  onSelect: (on: boolean) => void;
  /** Asks the customer for this one document; only for one missing or not yet checked, and when allowed. */
  onRequest?: () => void;
  requesting: boolean;
}) {
  const [note, setNote] = useState('');
  const [failing, setFailing] = useState(false);
  const refresh = useRefresh(smeId);
  const verify = useMutation({ ...recordVerificationMutation(), onSettled: (d) => refresh(d) });
  const record = (result: 'dat' | 'khong_dat') =>
    verify.mutate(
      { path: { sme_id: smeId }, body: { item: doc.code, result, note } },
      {
        onSuccess: () => {
          setNote('');
          setFailing(false);
        },
      },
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
          {doc.name}
          <span className="block text-caption text-ink-muted">
            {doc.group === 'phuong_an' ? 'Theo phương án đề xuất' : 'Hồ sơ chung'}
          </span>
        </span>
        <Badge tone={DOCUMENT_TONES[doc.status] ?? 'neutral'} dot>
          {DOCUMENT_STATUS_LABELS[doc.status] ?? doc.status}
          {doc.due && ` · ${formatDate(doc.due)}`}
        </Badge>
        {onRequest && (
          <Button size="sm" variant="ghost" disabled={requesting} onClick={onRequest}>
            Yêu cầu
          </Button>
        )}
      </div>
      {canVerify && !failing && (
        <div className="flex flex-wrap items-center gap-2 pl-7">
          <Button size="sm" variant="outline" disabled={verify.isPending} onClick={() => record('dat')}>
            Xác minh đạt
          </Button>
          <Button size="sm" variant="ghost" disabled={verify.isPending} onClick={() => setFailing(true)}>
            Không đạt…
          </Button>
        </div>
      )}
      {canVerify && failing && (
        <div className="flex flex-wrap items-center gap-2 pl-7">
          <Input
            size="sm"
            autoFocus
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Lý do không đạt"
            className="min-w-0 flex-1"
          />
          <Button
            size="sm"
            variant="outline"
            disabled={verify.isPending || !note.trim()}
            onClick={() => record('khong_dat')}
          >
            Ghi không đạt
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setFailing(false)}>
            Hủy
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

/** DR-08: the RM records whether the supplier (N01) or the buyer (N02) agreed; H03 reruns on it. */
export function PartnerAnswer({ smeId, action }: { smeId: string; action: string }) {
  const [note, setNote] = useState('');
  const refresh = useRefresh(smeId);
  const answer = useMutation({ ...recordPartnerResponseMutation(), onSettled: (d) => refresh(d) });
  const record = (response: 'dong_y' | 'tu_choi') =>
    answer.mutate({ path: { sme_id: smeId }, body: { action, response, note } }, { onSuccess: () => setNote('') });
  return (
    <div className="mt-3 space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          size="sm"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Ghi chú (bắt buộc khi ghi từ chối)"
          className="min-w-0 flex-1"
        />
        <Button size="sm" variant="outline" disabled={answer.isPending} onClick={() => record('dong_y')}>
          Ghi nhận đồng ý
        </Button>
        <Button size="sm" variant="ghost" disabled={answer.isPending || !note.trim()} onClick={() => record('tu_choi')}>
          Ghi nhận từ chối
        </Button>
      </div>
      {answer.isError && <p className="text-caption text-rose-ink">{errorText(answer.error)}</p>}
    </div>
  );
}

/** The existing line the chosen offer draws on: what the data says is left, and the RM's check of it (H02). */
export function ExistingLimitCheck({ smeId, detail }: { smeId: string; detail: CaseDetail }) {
  const [note, setNote] = useState('');
  const refresh = useRefresh(smeId);
  const verify = useMutation({ ...recordVerificationMutation(), onSettled: (d) => refresh(d) });
  const { handoff, profile } = detail;
  if (!handoff?.draws_on_existing_limit) return null;
  const record = (result: 'dat' | 'khong_dat') =>
    verify.mutate(
      { path: { sme_id: smeId }, body: { item: 'han_muc_hien_huu', result, note } },
      { onSuccess: () => setNote('') },
    );
  const status = handoff.existing_limit_verification;
  return (
    <div className="space-y-3">
      <dl className="divide-y divide-line text-label">
        {(
          [
            ['Hạn mức tổng', profile?.total_limit],
            ['Hạn mức chưa dùng', profile?.unused_limit],
          ] as const
        ).map(([k, v]) => (
          <div key={k} className="py-2 first:pt-0">
            <dt className="text-caption text-ink-muted">{k}</dt>
            <dd className="mt-0.5 text-ink tabular-nums">{v != null ? formatVnd(v) : '—'}</dd>
          </div>
        ))}
      </dl>
      <Badge tone={status === 'dat' ? 'ok' : status === 'khong_dat' ? 'danger' : 'warn'} dot>
        {status === 'dat'
          ? 'RM xác minh: rút được'
          : status === 'khong_dat'
            ? 'RM xác minh: không đủ'
            : 'Chưa xác minh'}
      </Badge>
      {detail.allowed_events.includes('record_verification') && (
        <div className="space-y-2">
          <Input
            size="sm"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ghi chú (bắt buộc khi không đủ)"
          />
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={verify.isPending} onClick={() => record('dat')}>
              Rút được
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={verify.isPending || !note.trim()}
              onClick={() => record('khong_dat')}
            >
              Không đủ
            </Button>
          </div>
          {verify.isError && <p className="text-caption text-rose-ink">{errorText(verify.error)}</p>}
        </div>
      )}
      <EvidenceChip id={handoff.evidence_id} />
    </div>
  );
}

/** BR-36: the three intake levels (H02), the one reached filled. */
export function LevelSteps({ level }: { level: number }) {
  return (
    <ol className="flex flex-wrap gap-2">
      {[1, 2, 3].map((n) => (
        <li
          key={n}
          aria-current={n === level ? 'step' : undefined}
          className={cx(
            STEP,
            n === level ? 'bg-ink text-paper' : n < level ? 'bg-sand text-ink-soft' : 'bg-paper-sunken text-ink-faint',
          )}
        >
          {n < level && '✓'} {LEVEL_LABELS[n]}
        </li>
      ))}
    </ol>
  );
}

/** BR-35: the response ETA against the payment deadline (H01). */
export function EtaSection({ smeId, eta, canRecord }: { smeId: string; eta: EtaView; canRecord: boolean }) {
  const [response, setResponse] = useState('');
  const [update, setUpdate] = useState('');
  const [note, setNote] = useState('');
  const refresh = useRefresh(smeId);
  const record = useMutation({ ...recordEtaMutation(), onSettled: (d) => refresh(d) });
  const rows: [string, ReactNode][] = [
    ['Hạn thanh toán', day(eta.deadline, 'Không có')],
    ['Ngày phản hồi muộn nhất để còn kịp', day(eta.latest_response, 'Không áp dụng')],
    ['Số ngày khách tự xoay vốn', eta.bridge_days == null ? '—' : `${eta.bridge_days} ngày`],
    ['Số ngày giải ngân của sản phẩm', eta.disburse_days == null ? '—' : `${eta.disburse_days} ngày`],
    ['Ngày bộ phận tín dụng dự kiến phản hồi', day(eta.response_eta)],
    ['Ngày dự kiến có vốn nếu nộp hồ sơ hôm nay', day(eta.funds_eta, 'Không áp dụng')],
    ['Ngày dự kiến có vốn sau phản hồi', day(eta.funds_after_response, '—')],
    ['Lần cập nhật tiếp theo', day(eta.next_update)],
  ];
  return (
    <Section title="Khả năng kịp hạn thanh toán" aside={<EvidenceChip id={eta.evidence_id} />}>
      <Badge tone={TIMING_TONES[eta.timing] ?? 'neutral'} dot>
        {TIMING_LABELS[eta.timing] ?? eta.timing}
      </Badge>
      {eta.note && <p className="text-caption text-ink-muted">Lý do chưa có ngày phản hồi: {eta.note}</p>}
      {/* The milestones in the order the RM reasons about them; an ETA past the latest response is the warning. */}
      <ol className="grid gap-2 sm:grid-cols-4">
        {(
          [
            ['Hôm nay', new Date().toISOString().slice(0, 10)],
            ['Ngày phản hồi dự kiến', eta.response_eta],
            ['Phản hồi muộn nhất', eta.latest_response],
            ['Hạn thanh toán', eta.deadline],
          ] as const
        ).map(([label, date], i) => (
          <li key={label} className="rounded-control border border-line px-3 py-2.5">
            <span className="flex items-center gap-2 text-caption text-ink-muted">
              <span className={cx('h-2 w-2 rounded-full', i === 3 ? 'bg-rose-ink' : date ? 'bg-ink' : 'bg-line')} />
              {label}
            </span>
            <span className="mt-1 block text-sm font-medium text-ink tabular-nums">
              {date ? formatDate(date) : 'Chưa có'}
            </span>
          </li>
        ))}
      </ol>
      {/* The three ways H01 can read the timing; the one the engine chose is filled. */}
      <div className="grid gap-2 sm:grid-cols-3">
        {(['xac_minh_truoc', 'du_phong_song_song', 'tre_han'] as const).map((t) => (
          <div
            key={t}
            aria-current={eta.timing === t ? 'true' : undefined}
            className={cx(
              'rounded-control px-3 py-2.5 text-caption',
              eta.timing === t ? BADGE_TONES[TIMING_TONES[t] ?? 'neutral'] : 'bg-paper-sunken text-ink-faint',
            )}
          >
            {TIMING_LABELS[t]}
          </div>
        ))}
      </div>
      {eta.latest_response && eta.bridge_days != null && eta.disburse_days != null && (
        <p className="text-caption text-ink-muted">
          Ngày phản hồi muộn nhất = hạn thanh toán + {eta.bridge_days} ngày khách tự xoay vốn − {eta.disburse_days} ngày
          giải ngân. Tiền về sau hạn thanh toán vẫn kịp nếu nằm trong số ngày khách tự xoay được.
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
          <DateInput label="Ngày phản hồi" value={response} onChange={setResponse} />
          <DateInput label="Cập nhật tiếp" value={update} onChange={setUpdate} />
          <label className="text-caption text-ink-muted">
            Ghi chú (bắt buộc khi chưa có ngày)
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
            Ghi lại
          </Button>
        </div>
      )}
      {record.isError && <p className="text-label text-rose-ink">{errorText(record.error)}</p>}
    </Section>
  );
}

/** A date typed as dd/mm/yyyy whatever the browser's language; onChange gets the ISO date, or '' until the
 * text is a whole valid date. */
function DateInput({ label, value, onChange }: { label: string; value: string; onChange: (iso: string) => void }) {
  const [text, setText] = useState(value ? formatDate(value) : '');
  const toIso = (s: string) => {
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s.trim());
    if (!m) return '';
    const [, dd = '', mm = '', yyyy] = m;
    const iso = `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
    // A day that does not exist, such as 31/02, comes back from Date as another day.
    return new Date(`${iso}T00:00:00Z`).toISOString().startsWith(iso) ? iso : '';
  };
  const bad = text.trim() !== '' && toIso(text) === '';
  return (
    <label className="text-caption text-ink-muted">
      {label}
      <Input
        size="sm"
        inputMode="numeric"
        placeholder="dd/mm/yyyy"
        value={value || bad ? text : ''}
        aria-invalid={bad || undefined}
        onChange={(e) => {
          setText(e.target.value);
          onChange(toIso(e.target.value));
        }}
        className="mt-1"
      />
    </label>
  );
}

/** BR-36: the handoff conditions (H02) and the handoff itself. */
export function HandoffSection({
  smeId,
  handoff,
  detail,
  onOpen,
}: {
  smeId: string;
  handoff: HandoffView;
  detail: CaseDetail;
  onOpen?: (view: CaseView) => void;
}) {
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

  // Each condition, whether H02 found it met, why not, and the view where the RM can fix it.
  const conditions: [string, boolean, ReactNode, CaseView][] = [
    ['Sản phẩm phù hợp với hồ sơ', handoff.product, null, 'offers'],
    [
      'Nguồn trả nợ đối chiếu được',
      handoff.repayment_source,
      !handoff.repayment_source_documented
        ? 'Nguồn trả nợ chỉ là dòng tiền hồi phục, không có chứng từ: bộ phận tín dụng sẽ xét như trường hợp ngoại lệ.'
        : handoff.repayment_source_verification === 'khong_dat'
          ? 'RM đối chiếu không đạt.'
          : handoff.repayment_source_verification !== 'dat'
            ? 'Chờ RM đối chiếu bên trả, số tiền và ngày thu.'
            : null,
      'handoff',
    ],
    [
      'Đủ giấy tờ tối thiểu của sản phẩm',
      handoff.documents,
      handoff.missing_documents.length > 0
        ? `Còn: ${handoff.missing_documents.map((c) => names[c] ?? c).join(', ')}`
        : null,
      'documents',
    ],
  ];
  const canHandOff = detail.allowed_events.includes('hand_off');
  // One line beside the button: why it is locked, taken from the same facts that lock it.
  const locked = handoff.handed_off_current
    ? null
    : !handoff.ready
      ? `Chưa đạt: ${conditions
          .filter(([, met]) => !met)
          .map(([label]) => label)
          .join('; ')}.`
      : !canHandOff
        ? 'Chuyển thẩm định được sau khi RM gửi bản tư vấn cho khách.'
        : null;

  return (
    <Section title="Điều kiện chuyển thẩm định" aside={<EvidenceChip id={handoff.evidence_id} />}>
      <Badge tone={handoff.ready ? 'ok' : 'warn'} dot>
        {LEVEL_LABELS[handoff.level] ?? handoff.level}
      </Badge>
      <ul className="space-y-2.5">
        {conditions.map(([label, met, hint, view]) => (
          <li key={label} className="flex items-start gap-3 text-sm">
            <span
              className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-[11px] ${met ? 'bg-mint-ink text-white' : 'bg-sand text-ink-soft'}`}
            >
              {met ? '✓' : '✗'}
            </span>
            <span className="min-w-0 flex-1">
              <span className="text-ink">{label}</span>
              {hint && <span className="mt-0.5 block text-caption text-ink-muted">{hint}</span>}
              {onOpen && view !== 'handoff' && (
                <button
                  type="button"
                  onClick={() => onOpen(view)}
                  className="mt-0.5 block text-caption font-medium text-ink-soft underline-offset-2 hover:text-ink hover:underline"
                >
                  Mở {VIEW_LABELS[view]} →
                </button>
              )}
            </span>
            <Badge size="sm" tone={met ? 'ok' : 'warn'} className="shrink-0">
              {met ? 'Đạt' : 'Chưa đạt'}
            </Badge>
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
        {canHandOff && (
          <Button
            variant="primary"
            disabled={!handoff.ready || handoff.handed_off_current || handOff.isPending}
            onClick={() => handOff.mutate(path)}
          >
            Chuyển thẩm định
          </Button>
        )}
        {locked && <span className="text-caption text-ink-muted">{locked}</span>}
        {handoff.handed_off_at && (
          <>
            <span className="text-caption text-ink-muted">
              Đã chuyển {formatDateTime(handoff.handed_off_at)} · {handoff.handed_off_by}
              {!handoff.handed_off_current && ' · thông tin đã đổi sau đó'}
            </span>
            <Button size="sm" onClick={download}>
              Tải hồ sơ đã chuyển
            </Button>
          </>
        )}
      </div>
      {handOff.isError && <p className="text-label text-rose-ink">{errorText(handOff.error)}</p>}
      <p className="text-caption text-ink-muted">
        Chuyển thẩm định là gửi gói thông tin; thẩm định và quyết định tín dụng do bộ phận riêng của ngân hàng thực
        hiện.
      </p>
    </Section>
  );
}
