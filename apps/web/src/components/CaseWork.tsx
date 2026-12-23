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
  PLAN_LABELS,
  STATE_LABELS,
  TASK_LABELS,
  TIMING_LABELS,
} from '../format';
import { tr } from '../lang';
import { useUi } from '../store';
import { localize, terms } from '../terms';
import { type SemanticTone, STATE_DOTS } from '../tokens';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { cx } from '../ui/cx';
import { DateInput, Input } from '../ui/Input';

// The case's work after the engine: what it waits on, how it got here, its documents, the response ETA (H01) and
// the handoff to appraisal (H02). Every date, level and condition comes from the API; the page only lays them out.

// Colour only where the RM must act: missing documents amber, rejected ones rose. Every other status, verified
// included, is grey text.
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
      {tr('Xem căn cứ', 'Evidence')}
    </button>
  );
}

const day = (iso: string | null | undefined, empty = tr('Chưa xác định', 'Not determined')) =>
  iso ? formatDate(iso) : empty;

const days = (n: number) => tr(`${n} ngày`, `${n} ${n === 1 ? 'day' : 'days'}`);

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

/** What the case waits on, each with a button to the view where it is done. */
export function TaskList({ detail, onOpen }: { detail: CaseDetail; onOpen: (view: CaseView) => void }) {
  const { tasks } = detail;
  return (
    <Section title={tr(`Việc cần làm (${tasks.length})`, `To do (${tasks.length})`)}>
      {tasks.length === 0 ? (
        <p className="text-label text-ink-muted">{tr('Hồ sơ không có việc cần làm.', 'Nothing to do on this case.')}</p>
      ) : (
        // One oat block per task, set apart by space rather than lines, each with a link to where it is done.
        <ol className="space-y-2">
          {tasks.map((t, i) => {
            const view = TASK_VIEWS[t.kind];
            return (
              <li
                key={`${t.kind}-${t.item ?? ''}`}
                className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-control bg-paper-sunken px-3.5 py-3"
              >
                <span aria-hidden="true" className="text-caption font-medium text-ink-muted tabular-nums">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1 basis-60">
                  <span className="block text-sm text-ink">
                    {t.text ? localize(t.text) : (TASK_LABELS[t.kind] ?? t.kind)}
                  </span>
                  {!t.text && t.item_name && (
                    <span className="block text-caption text-ink-muted">{localize(t.item_name)}</span>
                  )}
                </span>
                {t.kind === 'ra_lai' && (
                  <Badge tone="danger">{tr('Thông tin thay đổi sau khi bàn giao', 'Changed after handoff')}</Badge>
                )}
                {view && (
                  <button
                    type="button"
                    onClick={() => onOpen(view)}
                    className="ml-auto shrink-0 whitespace-nowrap text-label font-medium text-brand underline-offset-4 hover:underline"
                  >
                    {VIEW_LABELS[view]} →
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </Section>
  );
}

export const VIEW_LABELS: Record<CaseView, string> = terms.muc_tren_thanh_tab;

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
            {AUTO_ACTOR_LABELS[s.actor] ?? localize(s.actor)} · {formatDateTime(s.at)}
          </p>
        </li>
      ))}
    </ol>
  );
}

// What each rerun rule decides, in the RM's words.
const RERUN_LABELS: Record<string, string> = terms.quy_tac_tinh_lai;

/** What changed since the advice: each rerun rule, before and after. */
export function Rereviews({ detail }: { detail: CaseDetail }) {
  const { rereviews } = detail;
  return (
    <Section title={tr('Lịch sử cập nhật đánh giá', 'Review update history')}>
      {/* Shown only once there is a rerun; before that the overview says in one line what will appear here. */}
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
                  {changed ? `${label(r.before)} → ${label(r.after)}` : label(r.after)}
                </span>
                {!changed && <Badge size="sm">{tr('Giữ nguyên', 'Unchanged')}</Badge>}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-caption text-ink-muted">
                <span>
                  {localize(r.by)} · {formatDateTime(r.at)}
                </span>
                <EvidenceChip id={r.evidence_id} />
              </div>
            </li>
          );
        })}
      </ul>
    </Section>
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
        {tr(
          'Khách báo đã có giấy tờ hoặc hẹn ngày nộp trên cổng doanh nghiệp. RM nhận giấy tờ qua kênh đã thống nhất rồi ghi kết quả xác minh. Bản demo chưa nhận tệp tải lên.',
          'Customers report documents as available, or set a submission date, on the business portal. The RM receives them through the agreed channel, then records the verification result. The demo does not accept file uploads.',
        )}
      </p>
      {detail.documents.length === 0 ? (
        <p className="rounded-control bg-paper-sunken px-3.5 py-3 text-label text-ink-muted">
          {tr('Hồ sơ không có giấy tờ cần khách cung cấp.', 'No documents are needed from the customer.')}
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
            placeholder={tr('Ghi chú gửi khách hàng (tùy chọn)', 'Note to customer (optional)')}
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
            {tr('Gửi yêu cầu bổ sung', 'Request documents')} {chosen.length > 0 ? `(${chosen.length})` : ''}
          </Button>
        </div>
      )}
      {request.isSuccess && (
        <p role="status" className="text-label text-mint-ink">
          {tr(
            <>Đã gửi yêu cầu bổ sung {request.variables.body.codes.length} giấy tờ.</>,
            <>
              Requested {request.variables.body.codes.length}{' '}
              {request.variables.body.codes.length === 1 ? 'document' : 'documents'}.
            </>,
          )}
        </p>
      )}
      {request.isError && (
        <p className="text-label text-rose-ink">
          {tr('Chưa gửi được yêu cầu bổ sung.', 'Could not send the request.')} {localize(errorText(request.error))}
        </p>
      )}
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
  // Only a status the RM must act on keeps its colour; the rest read as grey text.
  const tone = DOCUMENT_TONES[doc.status] ?? 'neutral';
  const status = (
    <>
      {DOCUMENT_STATUS_LABELS[doc.status] ?? doc.status}
      {doc.due && tr(` ngày ${formatDate(doc.due)}`, `: ${formatDate(doc.due)}`)}
    </>
  );
  // On a screen with a pointer the row's buttons show when the row is hovered, so seven rows are not fourteen
  // buttons. The button row folds to no height rather than hiding, so a keyboard still tabs into it and opens it.
  // Only keyboard focus on a button holds it open: focus left by a mouse click would fold the row, and move the list,
  // while the next button is being pressed, and that click would be lost. Touch screens always show them.
  const folding =
    '[@media(hover:hover)]:max-h-0 [@media(hover:hover)]:overflow-hidden group-hover:max-h-24 has-[:focus-visible]:max-h-24';
  return (
    <li className="group -mx-2 rounded-control px-2 py-3 hover:bg-paper-sunken">
      <div className="flex flex-wrap items-center gap-3">
        {selectable && (
          <input
            type="checkbox"
            checked={selected}
            onChange={(e) => onSelect(e.target.checked)}
            aria-label={tr(`Chọn ${doc.name}`, `Select ${localize(doc.name)}`)}
            className="h-4 w-4 accent-ink"
          />
        )}
        <span className="min-w-0 flex-1 text-sm text-ink">
          {localize(doc.name)}
          <span className="block text-caption text-ink-muted">
            {doc.group === 'phuong_an'
              ? tr('Giấy tờ theo phương án đề xuất', 'For the proposed option')
              : tr('Giấy tờ chung', 'General document')}
          </span>
        </span>
        {tone === 'neutral' || tone === 'ok' ? (
          <span className="text-caption text-ink-muted">{status}</span>
        ) : (
          <Badge tone={tone} dot className="ring-1 ring-current/30">
            {status}
          </Badge>
        )}
      </div>
      {(onRequest || canVerify) && !failing && (
        <div className={folding}>
          {/* The bottom padding keeps the outline button's ring inside the folding box, which clips. */}
          <div className="flex flex-wrap items-center gap-2 pt-2 pb-1 pl-7">
            {onRequest && (
              <Button size="sm" variant="primary" disabled={requesting} onClick={onRequest}>
                {tr('Yêu cầu bổ sung', 'Request')}
              </Button>
            )}
            {canVerify && (
              <>
                <Button size="sm" variant="outline" disabled={verify.isPending} onClick={() => record('dat')}>
                  {tr('Xác nhận giấy tờ hợp lệ', 'Confirm valid')}
                </Button>
                <Button size="sm" variant="ghost" disabled={verify.isPending} onClick={() => setFailing(true)}>
                  {tr('Ghi nhận không hợp lệ…', 'Mark invalid…')}
                </Button>
              </>
            )}
          </div>
        </div>
      )}
      {canVerify && failing && (
        <div className="mt-2 flex flex-wrap items-center gap-2 pl-7">
          <Input
            size="sm"
            autoFocus
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={tr('Lý do giấy tờ không hợp lệ (bắt buộc)', 'Why the document is invalid (required)')}
            className="min-w-0 flex-1"
          />
          <Button
            size="sm"
            variant="outline"
            disabled={verify.isPending || !note.trim()}
            onClick={() => record('khong_dat')}
          >
            {tr('Lưu kết quả', 'Save result')}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setFailing(false)}>
            {tr('Hủy', 'Cancel')}
          </Button>
        </div>
      )}
      {verify.isSuccess && (
        <p role="status" className="mt-2 pl-7 text-caption text-mint-ink">
          {tr('Đã lưu kết quả xác minh.', 'Verification result saved.')}
        </p>
      )}
      {verify.isError && (
        <p className="mt-2 pl-7 text-caption text-rose-ink">
          {tr('Chưa lưu được kết quả xác minh.', 'Could not save the verification result.')}{' '}
          {localize(errorText(verify.error))}
        </p>
      )}
      {doc.history.length > 0 && <History doc={doc} />}
    </li>
  );
}

const HISTORY_LABELS: Record<string, string> = terms.lich_su_giay_to;

function History({ doc }: { doc: DocumentStatus }) {
  return (
    <details className="mt-2 pl-7 text-caption text-ink-muted">
      <summary className="cursor-pointer select-none hover:text-ink">
        {tr('Lịch sử cập nhật', 'Update history')} ({doc.history.length})
      </summary>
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
          placeholder={tr('Ghi chú, hoặc lý do nếu đối tác từ chối', 'Note, or reason if the partner declines')}
          aria-label={tr('Ghi chú (bắt buộc khi đối tác từ chối)', 'Note (required if the partner declines)')}
          className="min-w-0 flex-1"
        />
        <Button size="sm" variant="outline" disabled={answer.isPending} onClick={() => record('dong_y')}>
          {tr('Ghi nhận đối tác đồng ý', 'Partner agreed')}
        </Button>
        <Button size="sm" variant="ghost" disabled={answer.isPending || !note.trim()} onClick={() => record('tu_choi')}>
          {tr('Ghi nhận đối tác từ chối', 'Partner declined')}
        </Button>
      </div>
      {answer.isError && <p className="text-caption text-rose-ink">{localize(errorText(answer.error))}</p>}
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
            [tr('Hạn mức tổng', 'Total limit'), profile?.total_limit],
            [tr('Hạn mức chưa dùng', 'Unused limit'), profile?.unused_limit],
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
          ? tr('Đã xác minh · Hạn mức còn đủ', 'Verified · Limit sufficient')
          : status === 'khong_dat'
            ? tr('Đã xác minh · Hạn mức không đủ', 'Verified · Limit insufficient')
            : tr('Chưa xác minh', 'Not verified')}
      </Badge>
      {detail.allowed_events.includes('record_verification') && (
        <div className="space-y-2">
          <Input
            size="sm"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={tr('Ghi chú, hoặc lý do nếu không đủ', 'Note, or reason if insufficient')}
            aria-label={tr('Ghi chú (bắt buộc khi hạn mức không đủ)', 'Note (required if the limit is insufficient)')}
          />
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={verify.isPending} onClick={() => record('dat')}>
              {tr('Xác nhận còn đủ', 'Confirm sufficient')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={verify.isPending || !note.trim()}
              onClick={() => record('khong_dat')}
            >
              {tr('Ghi nhận không đủ', 'Mark insufficient')}
            </Button>
          </div>
          {verify.isError && <p className="text-caption text-rose-ink">{localize(errorText(verify.error))}</p>}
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
export function EtaSection({
  smeId,
  eta,
  detail,
  canRecord,
}: {
  smeId: string;
  eta: EtaView;
  detail: CaseDetail;
  canRecord: boolean;
}) {
  const [response, setResponse] = useState<string | null>('');
  const [update, setUpdate] = useState<string | null>('');
  const [note, setNote] = useState('');
  const refresh = useRefresh(smeId);
  const record = useMutation({ ...recordEtaMutation(), onSettled: (d) => refresh(d) });
  const rows: [string, ReactNode][] = [
    [tr('Hạn thanh toán', 'Payment deadline'), day(eta.deadline, tr('Không có', 'None'))],
    [
      tr('Hạn phản hồi để kịp bố trí vốn', 'Latest response to fund in time'),
      day(eta.latest_response, tr('Không áp dụng', 'Not applicable')),
    ],
    [
      tr('Thời gian doanh nghiệp có thể tự thu xếp vốn', 'Time the business can self-fund'),
      eta.bridge_days == null ? tr('Không áp dụng', 'Not applicable') : days(eta.bridge_days),
    ],
    [
      tr('Thời gian từ xử lý đến giải ngân', 'Processing to disbursement'),
      eta.disburse_days == null ? tr('Không áp dụng', 'Not applicable') : days(eta.disburse_days),
    ],
    [tr('Ngày dự kiến tín dụng phản hồi', 'Expected credit response'), day(eta.response_eta)],
    [
      tr('Ngày dự kiến có vốn, ước tính từ ngày chốt dữ liệu', 'Expected funding, from data cut-off'),
      day(eta.funds_eta, tr('Không áp dụng', 'Not applicable')),
    ],
    [
      tr('Ngày dự kiến có vốn sau khi tín dụng phản hồi', 'Expected funding after response'),
      day(eta.funds_after_response),
    ],
    [tr('Ngày theo dõi tiếp theo', 'Next follow-up'), day(eta.next_update)],
  ];
  return (
    <Section
      title={tr('Khả năng có vốn trước hạn thanh toán', 'Funding before the payment deadline')}
      aside={
        // The reading sits on the title's line, where it is seen first; a narrow screen wraps it under the title.
        <div className="flex flex-wrap items-center gap-3">
          <Badge tone={TIMING_TONES[eta.timing] ?? 'neutral'} dot>
            {TIMING_LABELS[eta.timing] ?? eta.timing}
          </Badge>
          <EvidenceChip id={eta.evidence_id} />
        </div>
      }
    >
      {eta.note && (
        <p className="text-caption text-ink-muted">
          {tr('Lý do chưa có ngày phản hồi:', 'Why there is no response date:')} {eta.note}
        </p>
      )}
      {detail.funds_date_passed && (
        <p className="text-caption text-ink">
          {tr(
            'Ngày dự kiến có vốn của phương án đề xuất đã qua.',
            "The proposed option's expected funding date has passed.",
          )}
          {canRecord &&
            !eta.funds_after_response &&
            tr(
              ' Ghi ngày dự kiến tín dụng phản hồi để có ước tính mới.',
              ' Record the expected credit response date for a new estimate.',
            )}
        </p>
      )}
      <Milestones eta={eta} today={detail.today} />
      {eta.latest_response && eta.bridge_days != null && eta.disburse_days != null && (
        <p className="text-caption text-ink-muted">
          {tr(
            <>
              Hạn phản hồi = hạn thanh toán + {eta.bridge_days} ngày doanh nghiệp tự thu xếp vốn − {eta.disburse_days}{' '}
              ngày từ xử lý đến giải ngân. Có vốn sau hạn thanh toán vẫn kịp nếu nằm trong thời gian doanh nghiệp tự thu
              xếp được.
            </>,
            <>
              Latest response = payment deadline + {days(eta.bridge_days)} the business can self-fund −{' '}
              {days(eta.disburse_days)} from processing to disbursement. Funds arriving after the payment deadline are
              still in time if within the period the business can self-fund.
            </>,
          )}
        </p>
      )}
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="text-caption text-ink-muted">{label}</dt>
            <dd className="mt-0.5 whitespace-nowrap text-label font-medium text-ink tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {canRecord && (
        <div className="grid gap-2 rounded-control bg-paper-sunken p-4 sm:grid-cols-[1fr_1fr_2fr_auto] sm:items-end">
          <div className="text-caption text-ink-muted">
            <label htmlFor="eta-response">{tr('Ngày dự kiến tín dụng phản hồi', 'Expected credit response')}</label>
            <DateInput id="eta-response" size="sm" value={response} onChange={setResponse} className="mt-1" />
          </div>
          <div className="text-caption text-ink-muted">
            <label htmlFor="eta-update">{tr('Ngày theo dõi tiếp theo', 'Next follow-up')}</label>
            <DateInput id="eta-update" size="sm" value={update} onChange={setUpdate} className="mt-1" />
          </div>
          <label className="text-caption text-ink-muted">
            {response
              ? tr('Ghi chú (tùy chọn)', 'Note (optional)')
              : tr('Lý do chưa có ngày phản hồi (bắt buộc)', 'Why there is no response date (required)')}
            <Input size="sm" value={note} onChange={(e) => setNote(e.target.value)} className="mt-1" />
          </label>
          <Button
            size="sm"
            variant="primary"
            disabled={record.isPending || response === null || update === null || (!response && !note.trim())}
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
            {tr('Lưu cập nhật', 'Save update')}
          </Button>
        </div>
      )}
      {record.isError && (
        <p className="text-label text-rose-ink">
          {tr('Chưa lưu được cập nhật.', 'Could not save the update.')} {localize(errorText(record.error))}
        </p>
      )}
    </Section>
  );
}

/** The dates H01 reasons about on one line, in the order they fall: today, the expected response, the latest
 * response that still lands the money in time, and the payment deadline. The engine's reading of them is the
 * badge beside the section's title, so the line carries no verdict of its own; a date not known yet is named
 * under it. Points are evenly spaced, so close dates never overlap. */
function Milestones({ eta, today }: { eta: EtaView; today: string }) {
  // Each date, and what to say while it is not known. English labels stay short: the line sits at one label's height.
  const deadlineLabel = tr('Hạn thanh toán', 'Payment due');
  const all = [
    [tr('Hôm nay', 'Today'), today, ''],
    [
      tr('Tín dụng dự kiến phản hồi', 'Credit response'),
      eta.response_eta,
      tr('Chưa có ngày tín dụng dự kiến phản hồi.', 'No expected credit response date yet.'),
    ],
    [
      tr('Hạn phản hồi', 'Response by'),
      eta.latest_response,
      tr('Chưa xác định được hạn phản hồi để kịp bố trí vốn.', 'The latest response date is not yet determined.'),
    ],
    [deadlineLabel, eta.deadline, tr('Chưa có hạn thanh toán.', 'No payment deadline yet.')],
  ] as const;
  const known = all.flatMap(([label, date]) => (date ? [[label, date] as const] : []));
  // ISO dates sort as text; the sort is only for layout.
  known.sort((a, b) => a[1].localeCompare(b[1]));
  const missing = all.filter(([, date]) => !date).map(([, , text]) => text);
  return (
    <div>
      <ol className="relative flex justify-between px-2 pt-1">
        <span aria-hidden="true" className="absolute top-[1.9rem] right-8 left-8 h-px bg-line-strong" />
        {known.map(([label, date]) => (
          <li key={label} className="relative flex min-w-0 flex-1 flex-col items-center text-center">
            <span className="text-caption text-ink-muted">{label}</span>
            <span
              aria-hidden="true"
              className={cx(
                'my-1.5 size-2.5 rounded-full border-2 bg-paper',
                label === deadlineLabel ? 'border-rose-ink' : 'border-ink',
              )}
            />
            <span className="text-label font-medium text-ink tabular-nums">{formatDate(date)}</span>
          </li>
        ))}
      </ol>
      {missing.length > 0 && <p className="mt-2 text-caption text-ink-muted">{missing.join(' ')}</p>}
    </div>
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
  const names = Object.fromEntries(detail.documents.map((d) => [d.code, localize(d.name)]));
  const path = { path: { sme_id: smeId } };

  const download = async () => {
    const pkg = await queryClient.fetchQuery(getHandoffOptions(path));
    const url = URL.createObjectURL(new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), {
      href: url,
      download: tr(`ban-giao-${smeId}.json`, `handoff-${smeId}.json`),
    });
    a.click();
    URL.revokeObjectURL(url);
  };

  // Each condition, whether H02 found it met, why not, and the view where the RM can fix it.
  const conditions: [string, boolean, ReactNode, CaseView][] = [
    [tr('Có phương án phù hợp', 'A suitable option exists'), handoff.product, null, 'offers'],
    [
      tr('Đã xác minh nguồn trả nợ', 'Repayment source verified'),
      handoff.repayment_source,
      !handoff.repayment_source_documented
        ? tr(
            'Nguồn trả nợ là dòng tiền hồi phục, chưa có chứng từ. Bộ phận tín dụng cần xem xét như trường hợp ngoại lệ.',
            'The repayment source is recovering cash flow, with no supporting document. The credit team needs to treat this as an exception.',
          )
        : handoff.repayment_source_verification === 'khong_dat'
          ? tr('Kết quả xác minh nguồn trả nợ không đạt.', 'The repayment source failed verification.')
          : handoff.repayment_source_verification !== 'dat'
            ? tr(
                'Cần đối chiếu bên thanh toán, số tiền và ngày dự kiến thu.',
                'Check the payer, amount and expected collection date.',
              )
            : null,
      'handoff',
    ],
    [
      tr('Đủ giấy tờ bắt buộc', 'All required documents'),
      handoff.documents,
      handoff.missing_documents.length > 0
        ? `${tr('Còn thiếu hoặc chưa xác minh', 'Missing or unverified')}: ${handoff.missing_documents.map((c) => names[c] ?? c).join(', ')}`
        : null,
      'documents',
    ],
  ];
  const canHandOff = detail.allowed_events.includes('hand_off');
  // One line beside the button when the conditions are met but the handoff is still locked. Unmet conditions are
  // already marked in the list above, so they are not repeated here.
  const locked =
    !handoff.handed_off_current && handoff.ready && !canHandOff
      ? tr('Gửi bản tư vấn trước khi bàn giao hồ sơ.', 'Send the advice before handing off the case.')
      : null;

  return (
    <Section
      title={tr('Điều kiện bàn giao thẩm định', 'Appraisal handoff conditions')}
      aside={<EvidenceChip id={handoff.evidence_id} />}
    >
      {/* The level these conditions add up to is the step row above this card and the header, not a chip here. */}
      <ul className="divide-y divide-line border-t border-line">
        {conditions.map(([label, met, hint, view]) => (
          <li key={label} className="flex items-start gap-3 py-3 text-sm">
            <span
              className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-[11px] ${met ? 'bg-ink text-paper' : 'border border-line-strong text-ink-muted'}`}
            >
              {met ? '✓' : '–'}
            </span>
            <span className="min-w-0 flex-1">
              <span className="text-ink">{label}</span>
              {hint && <span className="mt-0.5 block text-caption text-ink-muted">{hint}</span>}
              {onOpen && view !== 'handoff' && (
                <button
                  type="button"
                  onClick={() => onOpen(view)}
                  className="mt-0.5 block text-caption font-medium text-brand underline-offset-4 hover:underline"
                >
                  {VIEW_LABELS[view]} →
                </button>
              )}
            </span>
            <span className={cx('shrink-0 text-caption', met ? 'text-ink-muted' : 'font-medium text-ink')}>
              {met ? tr('Đã đáp ứng', 'Met') : tr('Chưa đáp ứng', 'Not met')}
            </span>
          </li>
        ))}
      </ul>
      {canVerify && handoff.repayment_source_documented && (
        <div className="flex flex-wrap items-center gap-2 rounded-control bg-paper-sunken p-3">
          <span className="text-caption text-ink-muted">{tr('Xác minh nguồn trả nợ', 'Verify repayment source')}</span>
          <Input
            size="sm"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={tr('Ghi chú, hoặc lý do nếu không đạt', 'Note, or reason if it fails')}
            aria-label={tr('Ghi chú (bắt buộc khi không đạt)', 'Note (required if it fails)')}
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
              {result === 'dat' ? tr('Xác nhận đạt', 'Confirm passed') : tr('Ghi nhận không đạt', 'Mark failed')}
            </Button>
          ))}
        </div>
      )}
      {verify.isError && (
        <p className="text-label text-rose-ink">
          {tr('Chưa lưu được kết quả xác minh.', 'Could not save the verification result.')}{' '}
          {localize(errorText(verify.error))}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {canHandOff && (
          <Button
            variant="primary"
            disabled={!handoff.ready || handoff.handed_off_current || handOff.isPending}
            onClick={() => handOff.mutate(path)}
          >
            {handOff.isPending
              ? tr('Đang bàn giao…', 'Handing off…')
              : tr('Bàn giao hồ sơ thẩm định', 'Hand off to appraisal')}
          </Button>
        )}
        {locked && <span className="text-caption text-ink-muted">{locked}</span>}
        {handoff.handed_off_at && (
          <>
            <span className="text-caption text-ink-muted">
              {tr('Đã bàn giao hồ sơ thẩm định lúc', 'Handed off to appraisal at')}{' '}
              {formatDateTime(handoff.handed_off_at)} · {localize(handoff.handed_off_by ?? '')}
              {!handoff.handed_off_current &&
                tr(' · Thông tin đã thay đổi sau khi bàn giao', ' · Information changed after handoff')}
            </span>
            <Button size="sm" onClick={download}>
              {tr('Tải gói bàn giao', 'Download package')}
            </Button>
          </>
        )}
      </div>
      {handOff.isError && (
        <p className="text-label text-rose-ink">
          {tr('Chưa bàn giao được hồ sơ.', 'Could not hand off the case.')} {localize(errorText(handOff.error))}
        </p>
      )}
      <p className="text-caption text-ink-muted">
        {tr(
          'Khi đủ điều kiện, RM có thể bàn giao hồ sơ cho bộ phận thẩm định. Bộ phận thẩm định xem xét và quyết định tín dụng.',
          'Once the conditions are met, the RM can hand the case to the appraisal team, which reviews it and makes the credit decision.',
        )}
      </p>
    </Section>
  );
}
