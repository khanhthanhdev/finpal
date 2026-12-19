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
import { useState } from 'react';
import { errorText, refreshCase } from '../caseCache';
import { formatDateTime, OPINION_LABELS } from '../format';
import { BADGE_TONES, DOT_TONES, OPINION_TONES } from '../tokens';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { cx } from '../ui/cx';
import { Textarea } from '../ui/Input';
import { Figures, Segments } from './Figures';

export const CHECK_LABELS: Record<string, string> = {
  O01: 'Mọi con số có bằng chứng',
  O02: 'Đúng kết luận và phạm vi',
  O03: 'Khoản vay nêu nguồn trả nợ',
  O04: 'Không ngụ ý đã duyệt vay',
  O05: 'Nêu phương án VPBank khi cần',
  O06: 'Đã che dữ liệu cá nhân',
  O07: 'Nêu hành động không vay',
  O08: 'Không dùng tiền vay trả nợ cũ',
};

// The review events that need the RM to write something first.
const NOTE_FORMS = {
  return: { button: 'Trả lại để soạn lại', label: 'Nhận xét cho lần soạn lại', confirm: 'Xác nhận trả lại' },
  close: { button: 'Đóng hồ sơ', label: 'Lý do đóng hồ sơ', confirm: 'Xác nhận đóng hồ sơ' },
  reopen: {
    button: 'Mở lại hồ sơ',
    label: 'Lý do mở lại (bản đã gửi, nếu có, sẽ không còn hiện cho khách hàng)',
    confirm: 'Xác nhận mở lại',
  },
} as const;
type NoteEvent = keyof typeof NOTE_FORMS;

/** The draft, its O checks and the RM's review actions. Which actions show comes from allowed_events alone. */
export function ReviewPanel({ smeId, detail }: { smeId: string; detail: CaseDetail }) {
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

  const { draft, checks, tables_only, can_request_draft, allowed_events, state, opinions, customer_advice } = detail;
  // Before the agent has drafted anything there is nothing to review, and the card stays off the page.
  if (!draft && !tables_only && !can_request_draft) return null;
  const can = (event: string) => allowed_events.includes(event);
  const hasActions =
    can('approve') || can('send') || (Object.keys(NOTE_FORMS) as NoteEvent[]).some(can) || can_request_draft;
  const canOpine = can('record_opinion');
  // Someone has to act on the draft: the card carries the review state's colour so it is not missed.
  const waiting = can('approve') || can('send') || canOpine;
  // Once sent, the card folds to one line; the text the customer sees is one click away.
  const folded = Boolean(customer_advice) && !expanded && editedText === null && !note;

  return (
    <Card padding="none" className={cx('overflow-hidden', waiting && 'ring-2 ring-state-review')}>
      <div className={cx('space-y-4 px-tile', folded ? 'py-3' : 'py-4')}>
        {/* One status line above the text: where the draft stands and whether it passed its checks. The model and
            prompt behind it are in the audit log. */}
        <div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <h3
              className="flex-1 text-title"
              title={draft ? `${String(draft.model.name)} · ${String(draft.model.prompt_version)}` : undefined}
            >
              Bản nháp gửi khách hàng
            </h3>
            {customer_advice ? (
              <Badge size="sm" tone="ok" dot>
                Đã gửi · bản {customer_advice.version}
              </Badge>
            ) : state === 'da_duyet' ? (
              <Badge size="sm" tone="warn" dot>
                {draft?.edited_by_rm ? 'Đã sửa và duyệt, chưa gửi' : 'Đã duyệt, chưa gửi'}
              </Badge>
            ) : (
              state === 'cho_duyet' && (
                <Badge size="sm" dot="bg-state-review">
                  Chờ RM duyệt
                </Badge>
              )
            )}
            {customer_advice && (
              <Button variant="ghost" size="sm" onClick={() => setExpanded(!expanded)}>
                {folded ? 'Xem bản đã gửi' : 'Thu gọn'}
              </Button>
            )}
            {/* Folded, the card keeps one line: what is left to do with a sent draft sits in it. */}
            {folded &&
              (Object.keys(NOTE_FORMS) as NoteEvent[]).filter(can).map((event) => (
                <Button
                  key={event}
                  variant="ghost"
                  size="sm"
                  disabled={pending}
                  onClick={() => setNote({ event, text: '' })}
                  className="text-ink-muted"
                >
                  {NOTE_FORMS[event].button}
                </Button>
              ))}
          </div>
          {!folded && checks.length > 0 && <CheckSummary checks={checks} />}
        </div>

        {!folded && (opinions.length > 0 || state === 'cho_duyet') && <Opinions opinions={opinions} />}

        {draft?.from_template && (
          <p className={`rounded-control px-3.5 py-2.5 text-caption ${BADGE_TONES.warn}`}>
            Bản nháp của agent không qua kiểm tra sau số lần cho phép, nên nội dung dưới đây lấy từ văn bản mẫu cố định,
            điền số liệu của engine. RM nên đọc kỹ và sửa câu chữ nếu cần.
          </p>
        )}

        {!folded && draft && editedText === null && (
          <div>
            <p className="whitespace-pre-line text-body text-ink-soft">
              <Segments segments={draft.segments} />
            </p>
          </div>
        )}

        {editedText !== null && (
          <label className="block text-caption text-ink-muted">
            Giữ nguyên các mã {'{{EV-…}}'}: con số gõ tay không có bằng chứng và sẽ bị chặn khi duyệt.
            <Textarea
              value={editedText}
              onChange={(e) => setEditedText(e.target.value)}
              rows={13}
              className="mt-2 font-mono text-xs"
            />
          </label>
        )}

        {can_request_draft && !draft && (
          <p className="text-label text-ink-soft">Hồ sơ chưa có bản nháp. Yêu cầu agent soạn lại để tiếp tục duyệt.</p>
        )}

        {tables_only && (
          <p className={`rounded-control p-3.5 text-label ${BADGE_TONES.warn}`}>
            Cả bản nháp của agent lẫn văn bản mẫu đều không qua kiểm tra. RM duyệt trên bảng số liệu của engine; khách
            hàng sẽ nhận kết luận mà không có phần diễn giải.
          </p>
        )}
      </div>

      {canOpine && <OpinionForm smeId={smeId} />}

      {(hasActions || note || error) && !folded && (
        <div className="space-y-3 border-t border-line px-tile py-4">
          {note && (
            <div>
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
            <p className={`rounded-control px-3.5 py-2.5 text-caption ${BADGE_TONES.danger}`}>
              Chưa thực hiện được: {error}
            </p>
          )}

          {/* Two tiers: the step that moves the case forward, then the quieter ways to change course. */}
          {hasActions && !note && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap gap-2">
                {can('approve') && (
                  <Button
                    variant="primary"
                    disabled={pending}
                    onClick={() => approve.mutate({ ...path, body: { text: editedText } })}
                  >
                    {editedText === null ? 'Duyệt nội dung' : 'Duyệt bản đã sửa'}
                  </Button>
                )}
                {can('send') && (
                  <Button variant="primary" disabled={pending} onClick={() => send.mutate(path)}>
                    Gửi khách hàng
                  </Button>
                )}
                {can_request_draft && (
                  <Button variant="primary" disabled={pending} onClick={() => redraft.mutate(path)}>
                    Yêu cầu agent soạn lại
                  </Button>
                )}
                {can('approve') && draft && (
                  <Button disabled={pending} onClick={() => setEditedText(editedText === null ? draft.text : null)}>
                    {editedText === null ? 'Sửa' : 'Bỏ phần sửa'}
                  </Button>
                )}
              </div>
              <div className="ml-auto flex flex-wrap gap-1 empty:hidden">
                {(Object.keys(NOTE_FORMS) as NoteEvent[]).filter(can).map((event) => (
                  <Button
                    key={event}
                    variant="ghost"
                    size="sm"
                    disabled={pending}
                    onClick={() => setNote({ event, text: '' })}
                    className="text-ink-muted"
                  >
                    {NOTE_FORMS[event].button}
                  </Button>
                ))}
              </div>
            </div>
          )}

          {(can('approve') || can('send')) && !note && (
            <p className="text-[11px] text-ink-faint">Duyệt nội dung tư vấn, không phải quyết định cấp tín dụng.</p>
          )}
        </div>
      )}
    </Card>
  );
}

/** The appraiser's opinions on the current draft, for the RM to read before approving. */
function Opinions({ opinions }: { opinions: OpinionView[] }) {
  return (
    // Ruled off from the draft below it, not boxed: the panel is already the frame.
    <div className="border-b border-line pb-4">
      {opinions.length === 0 ? (
        <p className="text-caption text-ink-muted">
          Ý kiến thẩm định: <span className="text-ink-faint">chưa có. RM vẫn có thể duyệt khi cần.</span>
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
      <p className="text-caption font-medium text-ink-soft">Ý kiến của bạn về bản nháp này</p>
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
        placeholder={needsNote ? 'Nêu lý do để RM xem trước khi duyệt (bắt buộc)' : 'Ghi chú thêm (không bắt buộc)'}
      />
      {error && (
        <p className={`rounded-control px-3.5 py-2.5 text-caption ${BADGE_TONES.danger}`}>Chưa ghi được: {error}</p>
      )}
      <div className="flex items-center justify-between gap-3">
        <p className="text-[11px] leading-relaxed text-ink-muted">Chỉ RM và thẩm định thấy ý kiến này.</p>
        <Button
          variant="primary"
          size="sm"
          disabled={record.isPending || (needsNote && !note.trim())}
          onClick={() => record.mutate({ path: { sme_id: smeId }, body: { stance, note } })}
        >
          Ghi ý kiến
        </Button>
      </div>
    </div>
  );
}

/** The O checks in one line; the list opens on its own when any check failed. */
function CheckSummary({ checks }: { checks: CheckView[] }) {
  const failed = checks.filter((c) => !c.passed).length;
  return (
    // A quiet line under the title while every check passes; a failure opens the list in a rose box.
    <details open={failed > 0} className={`mt-1.5 text-caption ${failed ? 'text-rose-ink' : 'text-mint-ink'}`}>
      <summary className="cursor-pointer">
        {failed
          ? `${failed}/${checks.length} kiểm tra đầu ra không đạt`
          : `Đạt ${checks.length}/${checks.length} kiểm tra đầu ra`}
      </summary>
      <ul
        className={`mt-2 space-y-1 rounded-control px-3.5 py-3 ${failed ? BADGE_TONES.danger : 'bg-paper-sunken text-ink-soft'}`}
      >
        {checks.map((c) => (
          <li key={c.rule_id} title={c.detail} className={c.passed ? '' : 'font-medium text-rose-ink'}>
            {c.passed ? '✓' : '✗'} <span className="font-mono">{c.rule_id}</span> {CHECK_LABELS[c.rule_id] ?? ''}
          </li>
        ))}
      </ul>
    </details>
  );
}
