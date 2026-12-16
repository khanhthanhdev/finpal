import {
  approveAdviceMutation,
  type CaseDetail,
  type CheckView,
  closeCaseMutation,
  reopenCaseMutation,
  requestDraftMutation,
  returnDraftMutation,
} from '@h4b/api-client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { errorText, refreshCase } from '../caseCache';
import { useUi } from '../store';
import { BADGE_TONES } from '../tokens';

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
    label: 'Lý do mở lại (khách hàng sẽ không còn thấy khuyến nghị cũ)',
    confirm: 'Xác nhận mở lại',
  },
} as const;
type NoteEvent = keyof typeof NOTE_FORMS;

const PRIMARY = 'btn btn-primary';
const SECONDARY = 'btn btn-secondary';

/** The draft, its O checks and the RM's review actions. Which actions show comes from allowed_events alone. */
export function ReviewPanel({ smeId, detail }: { smeId: string; detail: CaseDetail }) {
  const open = useUi((s) => s.openEvidence);
  const queryClient = useQueryClient();
  const path = { path: { sme_id: smeId } };
  const [editedText, setEditedText] = useState<string | null>(null); // null: the draft as it stands
  const [note, setNote] = useState<{ event: NoteEvent; text: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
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
  const sendBack = useMutation({ ...returnDraftMutation(), ...handlers });
  const close = useMutation({ ...closeCaseMutation(), ...handlers });
  const reopen = useMutation({ ...reopenCaseMutation(), ...handlers });
  const pending = redraft.isPending || approve.isPending || sendBack.isPending || close.isPending || reopen.isPending;

  const { draft, checks, tables_only, can_request_draft, allowed_events, state } = detail;
  if (!draft && !tables_only && !can_request_draft) return null;
  const can = (event: string) => allowed_events.includes(event);

  return (
    <section className="card p-6">
      <h2 className="display text-xl">Bản nháp khuyến nghị</h2>
      {draft && (
        <p className="mt-1 font-mono text-[10px] text-ink-faint">
          {String(draft.model.name)} · {String(draft.model.prompt_version)}
        </p>
      )}
      {state === 'da_duyet' && (
        <p className={`mt-3 rounded-xl px-3 py-2 text-xs ${BADGE_TONES.ok}`}>
          {draft?.edited_by_rm
            ? 'RM đã sửa và duyệt nội dung này. Khách hàng đang thấy bản dưới đây.'
            : 'RM đã duyệt nội dung này. Khách hàng đang thấy bản dưới đây.'}
        </p>
      )}
      {draft?.from_template && (
        <p className={`mt-3 rounded-xl px-3 py-2 text-xs ${BADGE_TONES.warn}`}>
          Bản nháp của agent không qua kiểm tra sau số lần cho phép, nên nội dung dưới đây lấy từ văn bản mẫu cố định,
          điền số liệu của engine. RM nên đọc kỹ và sửa câu chữ nếu cần.
        </p>
      )}
      {draft && editedText === null && (
        <p className="mt-4 text-[15px] leading-7 text-ink-soft">
          {draft.segments.map((s, i) => {
            const id = s.evidence_id;
            return id ? (
              <button
                // biome-ignore lint/suspicious/noArrayIndexKey: a draft's segments are fixed and never reorder
                key={i}
                type="button"
                title={id}
                onClick={() => open(id)}
                className="ev"
              >
                {s.text}
              </button>
            ) : (
              // biome-ignore lint/suspicious/noArrayIndexKey: as above
              <span key={i}>{s.text}</span>
            );
          })}
        </p>
      )}
      {editedText !== null && (
        <label className="mt-3 block text-xs text-ink-muted">
          Giữ nguyên các mã {'{{EV-…}}'}: con số gõ tay không có bằng chứng và sẽ bị chặn khi duyệt.
          <textarea
            value={editedText}
            onChange={(e) => setEditedText(e.target.value)}
            rows={14}
            className="field mt-1 font-mono text-xs"
          />
        </label>
      )}
      {can_request_draft && !draft && (
        <p className="mt-3 text-sm text-ink-soft">Hồ sơ chưa có bản nháp. Yêu cầu agent soạn lại để tiếp tục duyệt.</p>
      )}
      {tables_only && (
        <p className={`mt-3 rounded-xl p-3 text-sm ${BADGE_TONES.warn}`}>
          Cả bản nháp của agent lẫn văn bản mẫu đều không qua kiểm tra. RM duyệt trên bảng số liệu của engine; khách
          hàng sẽ nhận kết luận mà không có phần diễn giải.
        </p>
      )}
      {checks.length > 0 && <CheckSummary checks={checks} />}

      <div className="mt-4 flex flex-wrap gap-2">
        {can('approve') && (
          <button
            type="button"
            disabled={pending}
            onClick={() => approve.mutate({ ...path, body: { text: editedText } })}
            className={`${PRIMARY} disabled:opacity-40`}
          >
            {editedText === null ? 'Duyệt gửi khách hàng' : 'Duyệt bản đã sửa'}
          </button>
        )}
        {can('approve') && draft && (
          <button
            type="button"
            disabled={pending}
            onClick={() => setEditedText(editedText === null ? draft.text : null)}
            className={SECONDARY}
          >
            {editedText === null ? 'Sửa nội dung' : 'Bỏ phần sửa'}
          </button>
        )}
        {(Object.keys(NOTE_FORMS) as NoteEvent[]).filter(can).map((event) => (
          <button
            key={event}
            type="button"
            disabled={pending}
            onClick={() => setNote({ event, text: '' })}
            className={SECONDARY}
          >
            {NOTE_FORMS[event].button}
          </button>
        ))}
        {can_request_draft && (
          <button
            type="button"
            disabled={pending}
            onClick={() => redraft.mutate(path)}
            className={`${PRIMARY} disabled:opacity-40`}
          >
            Yêu cầu agent soạn lại
          </button>
        )}
      </div>
      {note && (
        <div className="mt-3 rounded-xl bg-paper-sunken/60 p-3">
          <label className="block text-xs text-ink-soft">
            {NOTE_FORMS[note.event].label}
            <textarea
              value={note.text}
              onChange={(e) => setNote({ ...note, text: e.target.value })}
              rows={3}
              className="field mt-1"
            />
          </label>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              disabled={pending || !note.text.trim()}
              onClick={() => {
                if (note.event === 'return') sendBack.mutate({ ...path, body: { comment: note.text } });
                else if (note.event === 'close') close.mutate({ ...path, body: { reason: note.text } });
                else reopen.mutate({ ...path, body: { reason: note.text } });
              }}
              className={`${PRIMARY} disabled:opacity-40`}
            >
              {NOTE_FORMS[note.event].confirm}
            </button>
            <button type="button" onClick={() => setNote(null)} className={SECONDARY}>
              Hủy
            </button>
          </div>
        </div>
      )}
      {error && <p className="mt-3 text-sm text-rose-ink">Chưa thực hiện được: {error}</p>}
      {can('approve') && (
        <p className="mt-4 text-xs text-ink-muted">
          Duyệt ở đây là duyệt nội dung tư vấn gửi khách hàng, không phải quyết định cấp tín dụng.
        </p>
      )}
    </section>
  );
}

/** The O checks in one line; the list opens on its own when any check failed. */
function CheckSummary({ checks }: { checks: CheckView[] }) {
  const failed = checks.filter((c) => !c.passed).length;
  return (
    <details
      open={failed > 0}
      className={`mt-4 rounded-xl px-3 py-2 text-xs ${failed ? BADGE_TONES.danger : 'bg-paper-sunken text-ink-soft'}`}
    >
      <summary className="cursor-pointer font-medium">
        {failed
          ? `${failed}/${checks.length} kiểm tra không đạt`
          : `${checks.length}/${checks.length} kiểm tra đầu ra đạt`}
      </summary>
      <ul className="mt-2 space-y-1">
        {checks.map((c) => (
          <li key={c.rule_id} title={c.detail} className={c.passed ? '' : 'font-medium text-rose-ink'}>
            {c.passed ? '✓' : '✗'} <span className="font-mono">{c.rule_id}</span> {CHECK_LABELS[c.rule_id] ?? ''}
          </li>
        ))}
      </ul>
    </details>
  );
}
