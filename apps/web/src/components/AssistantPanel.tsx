import {
  type AnswerView,
  type AskDone,
  type AskFailed,
  type AskRestart,
  type AskSentence,
  type AskStep,
  askAssistantStream,
  type CaseDetail,
  getCaseQueryKey,
  type ScenarioView,
  type Segment,
} from '@h4b/api-client';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { errorText, refreshCase } from '../caseCache';
import { useUi } from '../store';
import { BADGE_TONES } from '../tokens';
import { badgeClass } from '../ui/Badge';
import { buttonClass } from '../ui/Button';
import { Figures } from './Figures';
import { CHECK_LABELS } from './ReviewPanel';

const askedAt = (iso: string) => new Date(iso).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });

const STARTER_QUESTIONS = [
  'Vì sao nhu cầu vốn lớn hơn thâm hụt thực tế?',
  'Phương án nào kịp hạn chi và có tổng chi phí thấp nhất?',
  'Có thể kết hợp hành động phi tín dụng nào để giảm nhu cầu vốn?',
];

// The events of POST /ask/stream; the generated client types the stream's items as unknown.
type AskEvent = AskStep | AskSentence | AskRestart | AskDone | AskFailed;

/** The answer as it streams in: sentences that already passed the checks, and what the assistant does now. */
type Live = { question: string; step: string; sentences: Segment[][]; rewriting: string[] | null };

/** The RM's questions to the assistant. The case page shows it only when allowed_events holds ask. */
export function AssistantPanel({ smeId, conversation }: { smeId: string; conversation: AnswerView[] }) {
  const queryClient = useQueryClient();
  const [question, setQuestion] = useState('');
  const [live, setLive] = useState<Live | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submitQuestion = async () => {
    if (!question.trim() || live) return;
    const asked = question;
    setError(null);
    setLive({ question: asked, step: 'Đang gửi câu hỏi', sentences: [], rewriting: null });
    const update = (change: (l: Live) => Live) => setLive((l) => l && change(l));
    let failure: string | null = null;
    let finished = false;
    try {
      const { stream } = await askAssistantStream({
        path: { sme_id: smeId },
        body: { question: asked },
        // Never retried: every attempt would ask the model, and log, again.
        sseMaxRetryAttempts: 1,
        onSseError: (e) => {
          failure = errorText(e);
        },
      });
      for await (const item of stream) {
        const e = item as AskEvent;
        if (e.type === 'step') update((l) => ({ ...l, step: e.text }));
        else if (e.type === 'sentence') update((l) => ({ ...l, sentences: [...l.sentences, e.segments] }));
        // The whole answer failed its checks: what was shown is void, and the model writes again.
        else if (e.type === 'restart') update((l) => ({ ...l, sentences: [], rewriting: e.rules }));
        else if (e.type === 'error') failure = e.detail;
        else if (e.type === 'done') {
          finished = true;
          setQuestion('');
          const key = getCaseQueryKey({ path: { sme_id: smeId } });
          queryClient.setQueryData<CaseDetail>(key, (old) => old && { ...old, conversation: e.result.conversation });
        }
      }
    } catch (e) {
      failure = errorText(e);
    } finally {
      setLive(null);
      if (!finished) setError(failure ?? 'mất kết nối với máy chủ trước khi có câu trả lời');
      // The audit log changes either way, and a refused question may mean the case moved on: refetch both.
      refreshCase(queryClient, smeId, undefined);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 px-tile py-5 xl:scroll-quiet">
        <div>
          <h3 className="text-title">Hỏi đáp về kết quả</h3>
          <p className="mt-1 text-caption text-ink-muted">
            Mọi con số mở được bằng chứng. Câu trả lời không phải quyết định cấp tín dụng, và chỉ RM thấy cuộc hỏi đáp
            này.
          </p>
        </div>

        {conversation.length === 0 && !live ? (
          <div className="mt-5 space-y-2.5">
            <p className="eyebrow">Gợi ý câu hỏi nhanh</p>
            <div className="flex flex-col items-start gap-2">
              {STARTER_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setQuestion(q)}
                  className="rounded-control bg-paper-sunken px-3.5 py-2.5 text-left text-caption text-ink-soft transition-[background-color,box-shadow,color] hover:bg-paper hover:text-ink hover:shadow-raised"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <ol className="mt-5 divide-y divide-line">
            {conversation.map((a) => (
              <li key={a.seq} className="space-y-2.5 py-5 first:pt-0 last:pb-0">
                <div className="flex flex-col items-end">
                  <Asked text={a.question} />
                  <p className="mt-1 font-mono text-[10px] text-ink-faint">
                    {a.asked_by} · {askedAt(a.asked_at)}
                  </p>
                </div>
                <Answer answer={a} />
              </li>
            ))}
            {live && (
              <li className="space-y-2.5 py-5 first:pt-0 last:pb-0">
                <div className="flex flex-col items-end">
                  <Asked text={live.question} />
                </div>
                <LiveAnswer live={live} />
              </li>
            )}
          </ol>
        )}
      </div>

      <form
        className="shrink-0 border-t border-line bg-paper px-tile py-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submitQuestion();
        }}
      >
        <label className="flex items-end gap-2 rounded-tile bg-paper py-2 pr-2 pl-4 shadow-tile transition-shadow focus-within:shadow-focus">
          <span className="sr-only">Câu hỏi</span>
          <textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              // Not while an input method is composing: a Vietnamese IME may use Enter to commit a word.
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void submitQuestion();
              }
            }}
            rows={2}
            maxLength={2000}
            placeholder="Đặt câu hỏi về số liệu hoặc kịch bản…"
            className="flex-1 resize-none bg-transparent py-1 text-label text-ink outline-none placeholder:text-ink-faint"
          />
          <button
            type="submit"
            disabled={live !== null || !question.trim()}
            aria-label="Gửi câu hỏi"
            title="Gửi câu hỏi"
            className={buttonClass({ variant: 'primary', size: 'icon' })}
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
        <p className="mt-2 px-1 text-[11px] leading-relaxed text-ink-muted">
          {live
            ? 'Trợ lý đang trả lời…'
            : 'Tên doanh nghiệp, mã số thuế và số tài khoản được che trước khi gửi và ghi nhật ký.'}
        </p>
        {error && <p className="mt-1 px-1 text-xs text-rose-ink">Chưa hỏi được: {error}</p>}
      </form>
    </div>
  );
}

const Asked = ({ text }: { text: string }) => (
  <p className="max-w-[88%] whitespace-pre-wrap rounded-tile rounded-tr-chip bg-sand px-4 py-2.5 text-label text-ink">
    {text}
  </p>
);

/** Text with its figures as evidence chips. */
function Segments({ segments }: { segments: Segment[] }) {
  const open = useUi((s) => s.openEvidence);
  return segments.map((s, i) => {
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
  });
}

/** The answer while it streams: only sentences that passed the checks on their own, then the current step. */
function LiveAnswer({ live }: { live: Live }) {
  return (
    <div aria-live="polite">
      {live.rewriting && (
        <p className={`mb-2 rounded-control px-3.5 py-2.5 text-caption ${BADGE_TONES.warn}`}>
          Câu trả lời trước vi phạm {live.rewriting.join(', ')} nên đã bị bỏ; trợ lý đang viết lại.
        </p>
      )}
      {live.sentences.length > 0 && (
        <p className="whitespace-pre-line text-body text-ink-soft">
          {live.sentences.map((segments, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: sentences only ever append
            <span key={i}>
              {i > 0 && ' '}
              <Segments segments={segments} />
            </span>
          ))}
        </p>
      )}
      <p className="mt-2 flex items-center gap-2 text-xs text-ink-muted">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand" aria-hidden="true" />
        {live.step}…
      </p>
    </div>
  );
}

function Answer({ answer }: { answer: AnswerView }) {
  const failed = answer.checks.filter((c) => !c.passed);
  return (
    <div>
      {answer.passed ? (
        <p className="whitespace-pre-line text-body text-ink-soft">
          <Segments segments={answer.segments} />
        </p>
      ) : (
        <div className={`rounded-control p-3.5 text-label ${BADGE_TONES.warn}`}>
          <p>
            Câu trả lời của trợ lý không qua kiểm tra nên không được hiển thị. Xem trực tiếp bảng số liệu và bằng chứng
            ở các tab bên cạnh.
          </p>
          <ul className="mt-2 flex flex-wrap gap-1.5 text-xs">
            {failed.map((c) => (
              <li key={c.rule_id} title={c.detail} className={badgeClass({ tone: 'danger', size: 'sm' })}>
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
    <div className="mt-3 border-t border-line pt-3 text-sm text-ink">
      <p className="text-xs font-medium text-ink-muted">Kịch bản giả định — chỉ để RM tham khảo, không đổi kết luận</p>
      <p className="mt-1">
        <span className="font-mono text-xs">{s.rule_id}</span> {SCENARIO_RULES[s.rule_id] ?? ''} ·{' '}
        <span className="font-mono text-xs">{s.document}</span>
      </p>
      <p className="mt-1 text-xs text-ink-soft">
        Giả định: <Figures text={assumptions.join(' · ')} />
      </p>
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
