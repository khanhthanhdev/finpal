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

const STARTER_QUESTIONS = [
  'Vì sao nhu cầu vốn lớn hơn thâm hụt thực tế?',
  'Phương án nào kịp hạn chi và có tổng chi phí thấp nhất?',
  'Có thể kết hợp hành động phi tín dụng nào để giảm nhu cầu vốn?',
];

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

  const submitQuestion = () => {
    if (question.trim() && !ask.isPending) {
      ask.mutate({ path: { sme_id: smeId }, body: { question } });
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 px-5 py-4 xl:scroll-quiet">
        <div className="rounded-xl border border-line bg-paper-sunken px-3.5 py-2.5">
          <h3 className="text-xs font-semibold text-ink">Hỏi đáp về kết quả</h3>
          <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">
            Mọi con số mở được bằng chứng. Câu trả lời không phải quyết định cấp tín dụng, và chỉ RM thấy cuộc hỏi đáp
            này.
          </p>
        </div>

        {conversation.length === 0 ? (
          <div className="mt-5 space-y-2.5">
            <p className="eyebrow">Gợi ý câu hỏi nhanh</p>
            <div className="flex flex-col items-start gap-2">
              {STARTER_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setQuestion(q)}
                  className="rounded-xl border border-line bg-paper px-3.5 py-2 text-left text-xs text-ink-soft transition-colors hover:border-line-strong hover:bg-paper-sunken hover:text-ink"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <ol className="mt-5 space-y-5">
            {conversation.map((a) => (
              <li key={a.seq} className="space-y-2.5">
                <div className="flex flex-col items-end">
                  <p className="max-w-[88%] whitespace-pre-wrap rounded-2xl rounded-tr-sm bg-sand px-3.5 py-2.5 text-sm text-ink">
                    {a.question}
                  </p>
                  <p className="mt-1 font-mono text-[10px] text-ink-faint">
                    {a.asked_by} · {askedAt(a.asked_at)}
                  </p>
                </div>
                <Answer answer={a} />
              </li>
            ))}
          </ol>
        )}
      </div>

      <form
        className="shrink-0 border-t border-line bg-paper px-4 py-3"
        onSubmit={(e) => {
          e.preventDefault();
          submitQuestion();
        }}
      >
        <label className="flex items-end gap-2 rounded-2xl border border-line-strong bg-paper-sunken/50 py-1.5 pr-1.5 pl-3.5 transition-colors focus-within:border-brand focus-within:bg-paper">
          <span className="sr-only">Câu hỏi</span>
          <textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              // Not while an input method is composing: a Vietnamese IME may use Enter to commit a word.
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submitQuestion();
              }
            }}
            rows={2}
            maxLength={2000}
            placeholder="Đặt câu hỏi về số liệu hoặc kịch bản…"
            className="flex-1 resize-none bg-transparent py-1 text-sm text-ink outline-none placeholder:text-ink-faint"
          />
          <button
            type="submit"
            disabled={ask.isPending || !question.trim()}
            aria-label="Gửi câu hỏi"
            title="Gửi câu hỏi"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand text-paper transition-opacity hover:bg-brand-hover disabled:bg-ink disabled:opacity-25"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </label>
        <p className="mt-1.5 px-1 text-[11px] text-ink-muted">
          {ask.isPending
            ? 'Trợ lý đang trả lời…'
            : 'Tên doanh nghiệp, mã số thuế và số tài khoản được che trước khi gửi và ghi nhật ký.'}
        </p>
        {ask.isError && <p className="mt-1 px-1 text-xs text-rose-ink">Chưa hỏi được: {errorText(ask.error)}</p>}
      </form>
    </div>
  );
}

function Answer({ answer }: { answer: AnswerView }) {
  const open = useUi((s) => s.openEvidence);
  const failed = answer.checks.filter((c) => !c.passed);
  return (
    <div className="card px-4 py-3">
      {answer.passed ? (
        <p className="whitespace-pre-line text-sm leading-7 text-ink-soft">
          {answer.segments.map((s, i) => {
            const id = s.evidence_id;
            return id ? (
              <button
                // biome-ignore lint/suspicious/noArrayIndexKey: an answer's segments are fixed and never reorder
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
      ) : (
        <div className={`rounded-xl p-3 text-sm ${BADGE_TONES.warn}`}>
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
      <p className="mt-2 font-mono text-[10px] text-ink-faint">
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
      className="ev"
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
    <div className="mt-3 rounded-xl border border-line bg-paper-sunken p-3 text-sm text-ink">
      <p className="text-xs font-medium text-ink-muted">Kịch bản giả định — chỉ để RM tham khảo, không đổi kết luận</p>
      <p className="mt-1">
        <span className="font-mono text-xs">{s.rule_id}</span> {SCENARIO_RULES[s.rule_id] ?? ''} ·{' '}
        <span className="font-mono text-xs">{s.document}</span>
      </p>
      <p className="mt-1 text-xs text-ink-soft">Giả định: {assumptions.join(' · ')}</p>
      <p className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="text-xs text-ink-soft">Nhu cầu vốn</span>
        {chip(s.need_before)}
        <span aria-hidden="true">→</span>
        {chip(s.need_after)}
        <span className="text-xs text-ink-soft">đồng</span>
      </p>
      {s.cost && (
        <p className="mt-1 flex flex-wrap items-baseline gap-x-2 text-xs text-ink-soft">
          Chi phí chiết khấu {chip(s.cost)} đồng
        </p>
      )}
      <p className="mt-2 font-mono text-[11px] text-ink-faint">{s.evidence_id}</p>
    </div>
  );
}
