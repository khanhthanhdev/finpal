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
  if (!draft && !tables_only && !can_request_draft) {
    return <p className="px-5 py-6 text-sm text-ink-muted">Chưa có bản nháp khuyến nghị cho hồ sơ này.</p>;
  }
  const can = (event: string) => allowed_events.includes(event);
  const hasActions = can('approve') || (Object.keys(NOTE_FORMS) as NoteEvent[]).some(can) || can_request_draft;

  return (
    <section className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 space-y-4 px-5 py-4 xl:scroll-quiet">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="display text-base">Bản nháp khuyến nghị</h3>
          {draft && (
            <span className="chip font-mono text-[10px]">
              {String(draft.model.name)} · {String(draft.model.prompt_version)}
            </span>
          )}
        </div>

        {state === 'da_duyet' && (
          <p className={`rounded-xl px-3 py-2 text-xs ${BADGE_TONES.ok}`}>
            {draft?.edited_by_rm
              ? 'RM đã sửa và duyệt nội dung này. Khách hàng đang thấy bản dưới đây.'
              : 'RM đã duyệt nội dung này. Khách hàng đang thấy bản dưới đây.'}
          </p>
        )}

        {draft?.from_template && (
          <p className={`rounded-xl px-3 py-2 text-xs ${BADGE_TONES.warn}`}>
            Bản nháp của agent không qua kiểm tra sau số lần cho phép, nên nội dung dưới đây lấy từ văn bản mẫu cố định,
            điền số liệu của engine. RM nên đọc kỹ và sửa câu chữ nếu cần.
          </p>
        )}

        {draft && editedText === null && (
          <div className="rounded-xl border border-line bg-paper-sunken/70 p-4">
            <p className="whitespace-pre-line text-[14.5px] leading-7 text-ink-soft">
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
          </div>
        )}

        {editedText !== null && (
          <label className="block text-xs text-ink-muted">
            Giữ nguyên các mã {'{{EV-…}}'}: con số gõ tay không có bằng chứng và sẽ bị chặn khi duyệt.
            <textarea
              value={editedText}
              onChange={(e) => setEditedText(e.target.value)}
              rows={13}
              className="field mt-1.5 font-mono text-xs leading-relaxed"
            />
          </label>
        )}

        {can_request_draft && !draft && (
          <p className="rounded-xl border border-line bg-paper-sunken p-4 text-sm text-ink-soft">
            Hồ sơ chưa có bản nháp. Yêu cầu agent soạn lại để tiếp tục duyệt.
          </p>
        )}

        {tables_only && (
          <p className={`rounded-xl p-3 text-sm ${BADGE_TONES.warn}`}>
            Cả bản nháp của agent lẫn văn bản mẫu đều không qua kiểm tra. RM duyệt trên bảng số liệu của engine; khách
            hàng sẽ nhận kết luận mà không có phần diễn giải.
          </p>
        )}

        {checks.length > 0 && <CheckSummary checks={checks} />}
      </div>

      {(hasActions || note || error) && (
        <div className="shrink-0 space-y-3 border-t border-line bg-paper px-5 py-3.5">
          {note && (
            <div className="rounded-xl border border-line bg-paper-sunken p-3">
              <label className="block text-xs font-medium text-ink-soft">
                {NOTE_FORMS[note.event].label}
                <textarea
                  value={note.text}
                  onChange={(e) => setNote({ ...note, text: e.target.value })}
                  rows={3}
                  className="field mt-1.5"
                />
              </label>
              <div className="mt-2.5 flex gap-2">
                <button
                  type="button"
                  disabled={pending || !note.text.trim()}
                  onClick={() => {
                    if (note.event === 'return') sendBack.mutate({ ...path, body: { comment: note.text } });
                    else if (note.event === 'close') close.mutate({ ...path, body: { reason: note.text } });
                    else reopen.mutate({ ...path, body: { reason: note.text } });
                  }}
                  className={`${PRIMARY} py-1.5 text-xs`}
                >
                  {NOTE_FORMS[note.event].confirm}
                </button>
                <button type="button" onClick={() => setNote(null)} className={`${SECONDARY} py-1.5 text-xs`}>
                  Hủy
                </button>
              </div>
            </div>
          )}

          {error && <p className="rounded-xl bg-rose px-3 py-2 text-xs text-rose-ink">Chưa thực hiện được: {error}</p>}

          {hasActions && (
            <div className="flex flex-wrap gap-2">
              {can('approve') && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => approve.mutate({ ...path, body: { text: editedText } })}
                  className={PRIMARY}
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
                <button type="button" disabled={pending} onClick={() => redraft.mutate(path)} className={PRIMARY}>
                  Yêu cầu agent soạn lại
                </button>
              )}
            </div>
          )}

          {can('approve') && (
            <p className="text-[11px] leading-relaxed text-ink-muted">
              Duyệt ở đây là duyệt nội dung tư vấn gửi khách hàng, không phải quyết định cấp tín dụng.
            </p>
          )}
        </div>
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
      className={`rounded-xl px-3.5 py-2.5 text-xs ${failed ? BADGE_TONES.danger : BADGE_TONES.ok}`}
    >
      <summary className="cursor-pointer font-medium">
        {failed
          ? `${failed}/${checks.length} kiểm tra không đạt`
          : `✓ ${checks.length}/${checks.length} kiểm tra đầu ra đạt`}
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
