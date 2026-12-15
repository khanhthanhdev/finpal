import {
  approveAdviceMutation,
  type CaseDetail,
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

const PRIMARY = 'rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800';
const SECONDARY = 'rounded-lg border border-slate-300 px-3 py-2 text-sm hover:border-slate-400';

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
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-sm font-semibold">Bản nháp khuyến nghị của agent</h2>
        {draft && (
          <span className="text-right font-mono text-[11px] text-slate-500">
            {String(draft.model.name)}
            <br />
            {String(draft.model.prompt_version)}
          </span>
        )}
      </div>
      {state === 'da_duyet' && (
        <p className={`mt-3 rounded-lg px-3 py-2 text-xs ${BADGE_TONES.ok}`}>
          {draft?.edited_by_rm
            ? 'RM đã sửa và duyệt nội dung này. Khách hàng đang thấy bản dưới đây.'
            : 'RM đã duyệt nội dung này. Khách hàng đang thấy bản dưới đây.'}
        </p>
      )}
      {draft?.from_template && (
        <p className={`mt-3 rounded-lg px-3 py-2 text-xs ${BADGE_TONES.warn}`}>
          Bản nháp của agent không qua kiểm tra sau số lần cho phép, nên nội dung dưới đây lấy từ văn bản mẫu cố định,
          điền số liệu của engine. RM nên đọc kỹ và sửa câu chữ nếu cần.
        </p>
      )}
      {draft && editedText === null && (
        <p className="mt-3 text-sm leading-7 text-slate-700">
          {draft.segments.map((s, i) => {
            const id = s.evidence_id;
            return id ? (
              <button
                // biome-ignore lint/suspicious/noArrayIndexKey: a draft's segments are fixed and never reorder
                key={i}
                type="button"
                title={id}
                onClick={() => open(id)}
                className="rounded bg-emerald-50 px-1 font-medium text-emerald-800 tabular-nums underline decoration-dotted underline-offset-4 hover:bg-emerald-100"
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
        <label className="mt-3 block text-xs text-slate-500">
          Giữ nguyên các mã {'{{EV-…}}'}: con số gõ tay không có bằng chứng và sẽ bị chặn khi duyệt.
          <textarea
            value={editedText}
            onChange={(e) => setEditedText(e.target.value)}
            rows={14}
            className="mt-1 w-full rounded-lg border border-slate-300 p-2 font-mono text-xs text-slate-800"
          />
        </label>
      )}
      {can_request_draft && !draft && (
        <p className="mt-3 text-sm text-slate-600">Hồ sơ chưa có bản nháp. Yêu cầu agent soạn lại để tiếp tục duyệt.</p>
      )}
      {tables_only && (
        <p className={`mt-3 rounded-lg p-3 text-sm ${BADGE_TONES.warn}`}>
          Cả bản nháp của agent lẫn văn bản mẫu đều không qua kiểm tra. RM duyệt trên bảng số liệu của engine; khách
          hàng sẽ nhận kết luận mà không có phần diễn giải.
        </p>
      )}
      {checks.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-1.5 text-xs">
          {checks.map((c) => (
            <li
              key={c.rule_id}
              title={c.detail}
              className={`rounded-full px-2 py-0.5 ${c.passed ? BADGE_TONES.ok : BADGE_TONES.danger}`}
            >
              {c.passed ? '✓' : '✗'} {c.rule_id} {CHECK_LABELS[c.rule_id] ?? ''}
            </li>
          ))}
        </ul>
      )}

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
        <div className="mt-3 rounded-lg bg-slate-50 p-3">
          <label className="block text-xs text-slate-600">
            {NOTE_FORMS[note.event].label}
            <textarea
              value={note.text}
              onChange={(e) => setNote({ ...note, text: e.target.value })}
              rows={3}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm text-slate-800"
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
      {error && <p className="mt-3 text-sm text-red-700">Chưa thực hiện được: {error}</p>}
      {can('approve') && (
        <p className="mt-4 text-xs text-slate-500">
          Duyệt ở đây là duyệt nội dung tư vấn gửi khách hàng, không phải quyết định cấp tín dụng.
        </p>
      )}
    </section>
  );
}
