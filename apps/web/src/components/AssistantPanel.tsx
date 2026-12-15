import {
  type AnswerView,
  askAssistantMutation,
  type CaseDetail,
  getCaseQueryKey,
  type ScenarioView,
  type Segment,
} from '@h4b/api-client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { errorText, refreshCase } from '../caseCache';
import { useUi } from '../store';
import { BADGE_TONES } from '../tokens';
import { CHECK_LABELS } from './ReviewPanel';

const askedAt = (iso: string) => new Date(iso).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });

/** The RM's questions to the assistant. The case page shows it only when allowed_events holds ask. */
export function AssistantPanel({ smeId, conversation }: { smeId: string; conversation: AnswerView[] }) {
  const queryClient = useQueryClient();
  const [question, setQuestion] = useState('');
  const ask = useMutation({
    ...askAssistantMutation(),
    onSuccess: (data) => {
      setQuestion('');
      const key = getCaseQueryKey({ path: { sme_id: smeId } });
      queryClient.setQueryData<CaseDetail>(key, (old) => old && { ...old, conversation: data.conversation });
    },
    // The audit log changes either way, and a refused question may mean the case moved on: refetch both.
    onSettled: () => refreshCase(queryClient, smeId, undefined),
  });

  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold">Hỏi trợ lý về kết quả của engine</h2>
        <p className="text-xs text-slate-500">Chỉ RM thấy cuộc hỏi đáp này</p>
      </div>
      <p className="mt-1 text-xs text-slate-500">
        Trợ lý chỉ giải thích con số và kết luận engine đã tính; mọi con số mở được bằng chứng. Câu trả lời không phải
        quyết định cấp tín dụng.
      </p>

      {conversation.length === 0 && <p className="mt-4 text-sm text-slate-500">Chưa có câu hỏi nào.</p>}
      <ol className="mt-4 space-y-4">
        {conversation.map((a) => (
          <li key={a.seq} className="space-y-2">
            <div className="ml-auto max-w-[85%] rounded-lg bg-surface-subtle px-3 py-2 text-sm text-slate-800">
              <p className="whitespace-pre-wrap">{a.question}</p>
              <p className="mt-1 font-mono text-[11px] text-slate-500">
                {a.asked_by} · {askedAt(a.asked_at)}
              </p>
            </div>
            <Answer answer={a} />
          </li>
        ))}
      </ol>

      <form
        className="mt-5 border-t border-slate-200 pt-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (question.trim()) ask.mutate({ path: { sme_id: smeId }, body: { question } });
        }}
      >
        <label className="block text-xs text-slate-600">
          Câu hỏi (tên doanh nghiệp, mã số thuế và số tài khoản được che trước khi gửi và ghi nhật ký)
          <textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            rows={3}
            maxLength={2000}
            placeholder="Ví dụ: Vì sao nhu cầu vốn lớn hơn thâm hụt thực tế?"
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm text-slate-800"
          />
        </label>
        <div className="mt-2 flex items-center gap-3">
          <button
            type="submit"
            disabled={ask.isPending || !question.trim()}
            className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-40"
          >
            {ask.isPending ? 'Trợ lý đang trả lời…' : 'Gửi câu hỏi'}
          </button>
          {ask.isError && <p className="text-sm text-red-700">Chưa hỏi được: {errorText(ask.error)}</p>}
        </div>
      </form>
    </div>
  );
}

function Answer({ answer }: { answer: AnswerView }) {
  const open = useUi((s) => s.openEvidence);
  const failed = answer.checks.filter((c) => !c.passed);
  return (
    <div className="max-w-[92%] rounded-lg border border-slate-200 bg-white px-3 py-2">
      {answer.passed ? (
        <p className="text-sm leading-7 text-slate-700">
          {answer.segments.map((s, i) => {
            const id = s.evidence_id;
            return id ? (
              <button
                // biome-ignore lint/suspicious/noArrayIndexKey: an answer's segments are fixed and never reorder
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
      ) : (
        <div className={`rounded-lg p-3 text-sm ${BADGE_TONES.warn}`}>
          <p>
            Câu trả lời của trợ lý không qua kiểm tra nên không được hiển thị. Xem trực tiếp bảng số liệu và bằng chứng
            ở các tab bên cạnh.
          </p>
          <ul className="mt-2 flex flex-wrap gap-1.5 text-xs">
            {failed.map((c) => (
              <li key={c.rule_id} title={c.detail} className={`rounded-full px-2 py-0.5 ${BADGE_TONES.danger}`}>
                ✗ {c.rule_id} {CHECK_LABELS[c.rule_id] ?? ''}
              </li>
            ))}
          </ul>
        </div>
      )}
      {answer.scenarios.map((s) => (
        <ScenarioCard key={s.number} scenario={s} />
      ))}
      <p className="mt-1 font-mono text-[11px] text-slate-400">
        Trợ lý · {String(answer.model.name)} · {String(answer.model.prompt_version)}
      </p>
    </div>
  );
}

const SCENARIO_RULES: Record<string, string> = {
  N01: 'Nhà cung cấp gia hạn',
  N02: 'Người mua trả sớm',
};

/** A what-if the engine computed for the question; every figure is an evidence chip from the API. */
function ScenarioCard({ scenario: s }: { scenario: ScenarioView }) {
  const open = useUi((st) => st.openEvidence);
  const chip = (seg: Segment) => (
    <button
      type="button"
      title={seg.evidence_id ?? undefined}
      onClick={() => seg.evidence_id && open(seg.evidence_id)}
      className="rounded bg-emerald-50 px-1 font-medium text-emerald-800 tabular-nums underline decoration-dotted underline-offset-4 hover:bg-emerald-100"
    >
      {seg.text}
    </button>
  );
  const assumptions = [
    s.extension_days != null && `gia hạn ${s.extension_days} ngày`,
    `${s.share_pct}% chứng từ`,
    s.discount_annual_pct != null && `chiết khấu ${s.discount_annual_pct}%/năm`,
  ].filter(Boolean);
  return (
    <div className="mt-2 rounded-lg border border-dashed border-amber-300 bg-amber-50/60 p-3 text-sm text-slate-700">
      <p className="text-xs font-medium text-amber-800">Kịch bản giả định — chỉ để RM tham khảo, không đổi kết luận</p>
      <p className="mt-1">
        <span className="font-mono text-xs">{s.rule_id}</span> {SCENARIO_RULES[s.rule_id] ?? ''} ·{' '}
        <span className="font-mono text-xs">{s.document}</span>
      </p>
      <p className="mt-1 text-xs text-slate-600">Giả định: {assumptions.join(' · ')}</p>
      <p className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="text-xs text-slate-600">Nhu cầu vốn</span>
        {chip(s.need_before)}
        <span aria-hidden="true">→</span>
        {chip(s.need_after)}
        <span className="text-xs text-slate-600">đồng</span>
      </p>
      {s.cost && (
        <p className="mt-1 flex flex-wrap items-baseline gap-x-2 text-xs text-slate-600">
          Chi phí chiết khấu {chip(s.cost)} đồng
        </p>
      )}
      <p className="mt-1 font-mono text-[11px] text-slate-400">{s.evidence_id}</p>
    </div>
  );
}
