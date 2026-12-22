import {
  approveAdviceMutation,
  type CaseDetail,
  type CheckView,
  closeCaseMutation,
  type OpinionView,
  recordOpinionMutation,
  reopenCaseMutation,
  requestDraftMutation,
  returnDraftMutation,
  sendAdviceMutation,
} from '@h4b/api-client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import terms from '../../../../packages/engine/engine/terms.vi.json';
import { errorText, refreshCase } from '../caseCache';
import { formatDateTime, OPINION_LABELS } from '../format';
import { BADGE_TONES, DOT_TONES, OPINION_TONES } from '../tokens';
import { Badge, StatusText } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { cx } from '../ui/cx';
import { Textarea } from '../ui/Input';
import { Figures, Sectioned, Segments } from './Figures';

export const CHECK_LABELS: Record<string, string> = terms.kiem_tra_ban_nhap;
const STALE = terms.ban_tu_van_loi_thoi;

// The review events that need the RM to write something first.
const NOTE_FORMS = {
  return: {
    button: 'Trả bản nháp',
    label: 'Nhận xét để soạn lại (bắt buộc)',
    confirm: 'Xác nhận trả bản nháp',
  },
  close: { button: 'Đóng hồ sơ', label: 'Lý do đóng hồ sơ (bắt buộc)', confirm: 'Xác nhận đóng hồ sơ' },
  reopen: {
    button: 'Mở lại hồ sơ',
    label: 'Lý do mở lại (bắt buộc). Bản tư vấn đã gửi, nếu có, sẽ được ẩn khỏi cổng khách hàng.',
    confirm: 'Mở lại hồ sơ',
  },
} as const;
type NoteEvent = keyof typeof NOTE_FORMS;

/** The draft, and the RM's review actions as a card of their own for the column beside it; the O checks sit there
 * too, in CheckList. Both parts share the edit and note state, so the page lays them out through `layout`. Which
 * actions show comes from allowed_events alone. */
export function ReviewPanel({
  smeId,
  detail,
  layout,
}: {
  smeId: string;
  detail: CaseDetail;
  layout: (draft: ReactNode, actions: ReactNode) => ReactNode;
}) {
  const queryClient = useQueryClient();
  const path = { path: { sme_id: smeId } };
  const [editedText, setEditedText] = useState<string | null>(null); // null: the draft as it stands
  const [note, setNote] = useState<{ event: NoteEvent; text: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const handlers = {
    onMutate: () => setError(null),
    onError: (e: unknown) => setError(errorText(e)),
    onSuccess: () => {
      setEditedText(null);
      setNote(null);
    },
    // Refresh on failure too: a refused event is in the audit log.
    onSettled: (data: CaseDetail | undefined) => refreshCase(queryClient, smeId, data),
  };
  const redraft = useMutation({ ...requestDraftMutation(), ...handlers });
  const approve = useMutation({ ...approveAdviceMutation(), ...handlers });
  const send = useMutation({ ...sendAdviceMutation(), ...handlers });
  const sendBack = useMutation({ ...returnDraftMutation(), ...handlers });
  const close = useMutation({ ...closeCaseMutation(), ...handlers });
  const reopen = useMutation({ ...reopenCaseMutation(), ...handlers });
  const pending = [redraft, approve, send, sendBack, close, reopen].some((m) => m.isPending);

  const { draft, tables_only, can_request_draft, allowed_events, state, opinions, customer_advice } = detail;
  // Before the agent has drafted anything there is nothing to review.
  if (!draft && !tables_only && !can_request_draft) {
    return layout(
      <Card>
        <p className="text-label text-ink-muted">Chưa có bản tư vấn.</p>
      </Card>,
      null,
    );
  }
  const can = (event: string) => allowed_events.includes(event);
  const noteEvents = (Object.keys(NOTE_FORMS) as NoteEvent[]).filter(can);
  const hasActions = can('approve') || can('send') || noteEvents.length > 0 || can_request_draft;
  const canOpine = can('record_opinion');
  // Once sent, the card folds to one line; the text the customer sees is one click away.
  const folded = Boolean(customer_advice) && !expanded && editedText === null;
  // A partner's answer moved the main plan after this text was written (DQ-12): the API asks the RM to redraft it.
  const stale = detail.tasks.some((t) => t.kind === 'soan_lai');
  // The API refuses stale advice as it stands; the RM's own rewrite may still pass its checks.
  const blocked = stale && (editedText === null || editedText === draft?.text);
  const redraftEvent = can('return') ? 'return' : 'reopen';
  const title = customer_advice
    ? 'Bản tư vấn đã gửi'
    : can_request_draft && !draft
      ? 'Cần soạn bản tư vấn'
      : ({ cho_duyet: 'Bản tư vấn · Chờ duyệt', da_soan: 'Bản tư vấn · Nháp' }[state] ?? 'Bản tư vấn');

  const draftCard = (
    // A plain tile: the header and the review card beside it already say the draft waits on someone, and the
    // figures inside keep their evidence colour, so a coloured frame would be one signal too many.
    <Card padding="none" className="overflow-hidden">
      <div className={cx('space-y-4 px-tile', folded ? 'py-3' : 'py-4')}>
        {/* One status line above the text: where the draft stands. The model and prompt behind it are in the
            audit log. */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <h3
            className="flex-1 text-title"
            title={draft ? `${String(draft.model.name)} · ${String(draft.model.prompt_version)}` : undefined}
          >
            {title}
          </h3>
          {customer_advice ? (
            <StatusText tone="ok">Bản {customer_advice.version}</StatusText>
          ) : (
            state === 'da_duyet' && (
              <StatusText tone="warn">
                {draft?.edited_by_rm ? 'Đã chỉnh sửa và duyệt, chờ gửi' : 'Đã duyệt, chờ gửi'}
              </StatusText>
            )
          )}
          {draft && !customer_advice && (
            <span
              className="text-caption text-ink-muted tabular-nums"
              title="Số lần trợ lý AI soạn lại vì bản nháp chưa đạt kiểm tra nội dung"
            >
              Đã soạn lại {draft.failed_attempts}/{draft.max_attempts} lần
            </span>
          )}
          {customer_advice && (
            <Button variant="ghost" size="sm" onClick={() => setExpanded(!expanded)}>
              {folded ? 'Xem nội dung' : 'Thu gọn'}
            </Button>
          )}
        </div>

        {!folded && (opinions.length > 0 || state === 'cho_duyet') && <Opinions opinions={opinions} canGoOn={!stale} />}

        {draft?.from_template && (
          <p className={`rounded-control px-3.5 py-2.5 text-caption ${BADGE_TONES.warn}`}>
            Bản nháp của trợ lý AI chưa đạt kiểm tra nội dung sau số lần cho phép. Nội dung dưới đây dùng văn bản mẫu và
            số liệu của hồ sơ. Hãy đọc kỹ và chỉnh sửa câu chữ nếu cần.
          </p>
        )}

        {stale && <p className={`rounded-control px-3.5 py-2.5 text-caption ${BADGE_TONES.warn}`}>{STALE.ly_do}</p>}

        {!folded && draft && editedText === null && (
          <Sectioned segments={draft.segments} body={(s) => <Segments segments={s} />} />
        )}

        {editedText !== null && (
          <label className="block text-caption text-ink-muted">
            Giữ nguyên các mã {'{{EV-…}}'} để số liệu có căn cứ. Bản có số liệu nhập tay sẽ không duyệt được.
            <Textarea
              value={editedText}
              onChange={(e) => setEditedText(e.target.value)}
              rows={13}
              className="mt-2 font-mono text-xs"
            />
          </label>
        )}

        {can_request_draft && !draft && (
          <p className="text-label text-ink-soft">
            Chưa có bản nháp để duyệt. Yêu cầu trợ lý AI soạn bản tư vấn để tiếp tục.
          </p>
        )}

        {tables_only && !stale && (
          <p className={`rounded-control p-3.5 text-label ${BADGE_TONES.warn}`}>
            Bản nháp và văn bản mẫu đều chưa đạt kiểm tra nội dung. Nếu bạn duyệt, khách hàng chỉ nhận kết luận và số
            liệu, không có phần giải thích.
          </p>
        )}
      </div>

      {canOpine && <OpinionForm smeId={smeId} />}
    </Card>
  );

  // Draft, approve, send: the step the case is on is filled, those behind it ticked.
  const at = customer_advice ? 3 : state === 'da_duyet' ? 2 : state === 'cho_duyet' || state === 'da_soan' ? 1 : 0;
  const actionsCard = (hasActions || error) && (
    <Card>
      <h3 className="section-title">Duyệt và gửi bản tư vấn</h3>
      {/* Numbered circles on a hairline: ink for the current step, a tick for those behind it, grey ahead. */}
      <ol className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1.5">
        {['Soạn', 'Duyệt', 'Gửi'].map((label, i) => (
          <li
            key={label}
            aria-current={i === at ? 'step' : undefined}
            className={cx(
              'flex items-center gap-1.5 text-caption',
              i === at ? 'font-medium text-ink' : i < at ? 'text-ink-soft' : 'text-ink-muted',
            )}
          >
            {i > 0 && <span aria-hidden="true" className="mr-0.5 h-px w-4 bg-line-strong" />}
            <span
              className={cx(
                'grid size-5 place-items-center rounded-full text-[11px]',
                i === at ? 'bg-ink text-paper' : i < at ? 'bg-sand text-ink-soft' : 'border border-line-strong',
              )}
            >
              {i < at ? '✓' : i + 1}
            </span>
            {label}
          </li>
        ))}
      </ol>
      <p className="mt-3 text-label text-ink-soft">
        Người nhận: <span className="font-medium text-ink">{detail.summary.ten_doanh_nghiep}</span>.{' '}
        {customer_advice
          ? `Khách đang xem bản ${customer_advice.version}.`
          : 'Khách xem bản tư vấn sau khi được gửi. Nếu sửa nội dung, hãy duyệt lại trước khi gửi.'}
      </p>

      {stale && (
        <div id="stale-steps" className="mt-4 text-label text-ink-soft">
          <p className="font-medium text-ink">{STALE.tieu_de}</p>
          <ol className="mt-1.5 list-decimal space-y-1 pl-5">
            <li>{redraftEvent === 'return' ? STALE.tra_lai : STALE.mo_lai}</li>
            <li>{STALE.soan}</li>
            <li>{STALE.duyet_gui}</li>
          </ol>
          {can('approve') && draft && <p className="mt-2 text-caption text-ink-muted">{STALE.tu_sua}</p>}
        </div>
      )}

      {note && (
        <div className="mt-4">
          <label className="block text-caption font-medium text-ink-soft">
            {NOTE_FORMS[note.event].label}
            <Textarea
              value={note.text}
              onChange={(e) => setNote({ ...note, text: e.target.value })}
              rows={3}
              className="mt-2"
            />
          </label>
          <div className="mt-3 flex gap-2">
            <Button
              variant="primary"
              size="sm"
              disabled={pending || !note.text.trim()}
              onClick={() => {
                if (note.event === 'return') sendBack.mutate({ ...path, body: { comment: note.text } });
                else if (note.event === 'close') close.mutate({ ...path, body: { reason: note.text } });
                else reopen.mutate({ ...path, body: { reason: note.text } });
              }}
            >
              {NOTE_FORMS[note.event].confirm}
            </Button>
            <Button size="sm" onClick={() => setNote(null)}>
              Hủy
            </Button>
          </div>
        </div>
      )}

      {error && (
        <p className={`mt-4 rounded-control px-3.5 py-2.5 text-caption ${BADGE_TONES.danger}`}>
          {send.isError ? 'Chưa gửi được bản tư vấn. ' : 'Chưa thực hiện được. '}
          {error}
        </p>
      )}

      {/* Two tiers: the step that moves the case forward, full width, then the quieter ways to change course. */}
      {hasActions && !note && (
        <div className="mt-4 space-y-2">
          {/* On stale advice the way forward is the redraft, so it takes the main button and the usual step is off. */}
          {blocked && can(redraftEvent) && (
            <Button
              variant="primary"
              size="lg"
              disabled={pending}
              onClick={() => setNote({ event: redraftEvent, text: '' })}
              className="w-full"
            >
              {NOTE_FORMS[redraftEvent].button}
            </Button>
          )}
          {can('approve') && (
            <Button
              variant={blocked ? 'secondary' : 'primary'}
              size="lg"
              disabled={pending || blocked}
              aria-describedby={blocked ? 'stale-steps' : undefined}
              onClick={() => approve.mutate({ ...path, body: { text: editedText } })}
              className="w-full"
            >
              {editedText === null ? 'Duyệt bản tư vấn' : 'Duyệt bản đã chỉnh sửa'}
            </Button>
          )}
          {can('send') && (
            <Button
              variant={blocked ? 'secondary' : 'primary'}
              size="lg"
              disabled={pending || blocked}
              aria-describedby={blocked ? 'stale-steps' : undefined}
              onClick={() => send.mutate(path)}
              className="w-full"
            >
              {send.isPending ? 'Đang gửi bản tư vấn…' : 'Gửi bản tư vấn'}
            </Button>
          )}
          {can_request_draft && (
            <Button
              variant="primary"
              size="lg"
              disabled={pending}
              onClick={() => redraft.mutate(path)}
              className="w-full"
            >
              {redraft.isPending ? 'Đang soạn bản tư vấn…' : 'Yêu cầu trợ lý AI soạn'}
            </Button>
          )}
          <div className="flex flex-wrap gap-2 empty:hidden">
            {can('approve') && draft && (
              <Button
                variant="outline"
                disabled={pending}
                onClick={() => setEditedText(editedText === null ? draft.text : null)}
              >
                {editedText === null ? 'Chỉnh sửa bản tư vấn' : 'Bỏ chỉnh sửa'}
              </Button>
            )}
            {noteEvents
              .filter((event) => event !== 'close' && !(blocked && event === redraftEvent))
              .map((event) => (
                <Button key={event} variant="outline" disabled={pending} onClick={() => setNote({ event, text: '' })}>
                  {NOTE_FORMS[event].button}
                </Button>
              ))}
          </div>
          {/* Closing is hard to undo, so it sits apart from the edit and return buttons, as a plain link. */}
          {noteEvents.includes('close') && (
            <div className="border-t border-line pt-3">
              <button
                type="button"
                disabled={pending}
                onClick={() => setNote({ event: 'close', text: '' })}
                className="text-caption text-ink-muted underline-offset-2 hover:text-rose-ink hover:underline"
              >
                {NOTE_FORMS.close.button}
              </button>
            </div>
          )}
        </div>
      )}

      {(can('approve') || can('send')) && !note && (
        <p className="mt-3 text-[11px] text-ink-faint">{terms.loi_nhac_phap_ly}</p>
      )}
    </Card>
  );

  return layout(draftCard, actionsCard || null);
}

/** The appraiser's opinions on the current draft, for the RM to read before approving. */
function Opinions({ opinions, canGoOn }: { opinions: OpinionView[]; canGoOn: boolean }) {
  return (
    // Ruled off from the draft below it, not boxed: the panel is already the frame.
    <div className="border-b border-line pb-4">
      {opinions.length === 0 ? (
        <p className="text-caption text-ink-muted">
          Chưa có ý kiến thẩm định.{canGoOn && ' RM có thể tiếp tục duyệt bản tư vấn.'}
        </p>
      ) : (
        <>
          <h4 className="text-caption text-ink-muted">Ý kiến thẩm định</h4>
          <ul className="mt-2 space-y-3">
            {opinions.map((o) => (
              <li key={o.seq} className="text-label">
                <p className="flex flex-wrap items-center gap-x-2">
                  <span className={`dot ${DOT_TONES[OPINION_TONES[o.stance] ?? 'neutral']}`} />
                  <span className="font-medium text-ink">{OPINION_LABELS[o.stance] ?? o.stance}</span>
                  <span className="text-caption text-ink-muted">
                    {o.by_name} · {formatDateTime(o.recorded_at)}
                  </span>
                </p>
                {o.note && (
                  <p className="mt-1 whitespace-pre-line pl-3.5 text-ink-soft">
                    <Figures text={o.note} />
                  </p>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** The appraiser's form: a stance, and a note saying why unless they agree. */
function OpinionForm({ smeId }: { smeId: string }) {
  const queryClient = useQueryClient();
  const [stance, setStance] = useState('dong_y');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const record = useMutation({
    ...recordOpinionMutation(),
    onMutate: () => setError(null),
    onError: (e) => setError(errorText(e)),
    onSuccess: () => {
      setStance('dong_y');
      setNote('');
    },
    onSettled: (data: CaseDetail | undefined) => refreshCase(queryClient, smeId, data),
  });
  const needsNote = stance !== 'dong_y';
  return (
    <div className="space-y-3 border-t border-line px-tile py-4">
      <p className="text-caption font-medium text-ink-soft">Ý kiến về bản tư vấn</p>
      <div className="segmented w-full">
        {Object.entries(OPINION_LABELS).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={stance === id}
            onClick={() => setStance(id)}
            className="segment flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap px-2 py-1 text-caption"
          >
            <span className={`dot ${DOT_TONES[OPINION_TONES[id] ?? 'neutral']}`} />
            {label}
          </button>
        ))}
      </div>
      <Textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        rows={3}
        placeholder={needsNote ? 'Lý do hoặc lưu ý cho RM (bắt buộc)' : 'Ghi chú cho RM (tùy chọn)'}
        aria-label={needsNote ? 'Lý do hoặc lưu ý cho RM (bắt buộc)' : 'Ghi chú cho RM (tùy chọn)'}
      />
      {error && (
        <p className={`rounded-control px-3.5 py-2.5 text-caption ${BADGE_TONES.danger}`}>
          Chưa lưu được ý kiến. {error}
        </p>
      )}
      <div className="flex items-center justify-between gap-3">
        <p className="text-[11px] leading-relaxed text-ink-muted">
          Chỉ RM và chuyên viên thẩm định xem được ý kiến này.
        </p>
        <Button
          variant="primary"
          size="sm"
          disabled={record.isPending || (needsNote && !note.trim())}
          onClick={() => record.mutate({ path: { sme_id: smeId }, body: { stance, note } })}
        >
          Lưu ý kiến thẩm định
        </Button>
      </div>
    </div>
  );
}

/** The O checks of the current draft for the column beside it: one line when they all pass, with the list folded
 * under it; open, with the failures in rose, when any fails. */
export function CheckList({ checks }: { checks: CheckView[] }) {
  const failed = checks.filter((c) => !c.passed).length;
  const list = (
    <ul className="mt-3 divide-y divide-line">
      {checks.map((c) => (
        <li key={c.rule_id} title={c.detail} className="flex items-baseline gap-2 py-2 text-label">
          <span className="font-mono text-caption text-ink-muted">{c.rule_id}</span>
          <span className={cx('min-w-0 flex-1', c.passed ? 'text-ink-soft' : 'font-medium text-rose-ink')}>
            {CHECK_LABELS[c.rule_id] ?? ''}
          </span>
          <Badge size="sm" tone={c.passed ? 'ok' : 'danger'} className="shrink-0">
            {c.passed ? '✓ Đạt' : '✗ Không đạt'}
          </Badge>
        </li>
      ))}
    </ul>
  );
  if (failed) {
    return (
      <div>
        <p className="text-caption font-medium text-rose-ink">
          {failed}/{checks.length} tiêu chí chưa đạt
        </p>
        {list}
      </div>
    );
  }
  return (
    <details>
      <summary className="cursor-pointer text-label font-medium text-mint-ink">
        Đạt {checks.length}/{checks.length} tiêu chí kiểm tra nội dung
      </summary>
      {list}
    </details>
  );
}
