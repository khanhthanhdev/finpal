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
  type Passage,
  type ScenarioView,
  type Segment,
} from '@h4b/api-client';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { refreshCase } from '../caseCache';
import { LOCALE, tr } from '../lang';
import { useUi } from '../store';
import { localize, terms } from '../terms';
import { BADGE_TONES } from '../tokens';
import { badgeClass } from '../ui/Badge';
import { buttonClass } from '../ui/Button';
import { Figures, Segments } from './Figures';
import { CHECK_LABELS } from './ReviewPanel';

const askedAt = (iso: string) => new Date(iso).toLocaleString(LOCALE, { dateStyle: 'short', timeStyle: 'short' });

const STARTER_QUESTIONS = [
  tr(
    'Vì sao nhu cầu vốn dự kiến cao hơn mức thiếu hụt?',
    'Why is the projected funding need higher than the shortfall?',
  ),
  tr(
    'Phương án nào dự kiến có vốn đúng hạn với chi phí thấp nhất?',
    'Which option is expected to deliver the funds on time at the lowest cost?',
  ),
  tr(
    'Có thể thu tiền sớm hoặc giãn thanh toán để giảm số tiền cần vay không?',
    'Can collecting early or delaying payments reduce the amount to borrow?',
  ),
];
// Offered instead while selected passages wait to go with the question.
const PASSAGE_QUESTIONS = [
  tr('Giải thích đoạn này giúp tôi.', 'Explain this passage to me.'),
  tr('Con số này được tính từ dữ liệu nào?', 'Which data is this figure calculated from?'),
  tr('Đoạn này ảnh hưởng thế nào đến kết quả rà soát?', 'How does this passage affect the review result?'),
];
const NO_ANSWER = tr('Chưa lấy được câu trả lời. Vui lòng thử lại.', 'Could not get an answer. Please try again.');

// Passages selected on another case never show here.
const NO_PASSAGES: Passage[] = [];

// The events of POST /ask/stream; the generated client types the stream's items as unknown.
type AskEvent = AskStep | AskSentence | AskRestart | AskDone | AskFailed;

/** The answer as it streams in: sentences that already passed the checks, and what the assistant does now. */
type Live = {
  question: string;
  context: Passage[];
  step: string;
  sentences: Segment[][];
  rewriting: string[] | null;
};

/** The case's chats, by number, each with its questions oldest first. */
function chatsOf(conversation: AnswerView[]): Map<number, AnswerView[]> {
  const chats = new Map<number, AnswerView[]>();
  for (const a of conversation) chats.set(a.thread, [...(chats.get(a.thread) ?? []), a]);
  return new Map([...chats].sort(([a], [b]) => a - b));
}

/** The RM's questions to the assistant, in chats. The case page shows it only when allowed_events holds ask. */
export function AssistantPanel({ smeId, conversation }: { smeId: string; conversation: AnswerView[] }) {
  const queryClient = useQueryClient();
  const [question, setQuestion] = useState('');
  const [live, setLive] = useState<Live | null>(null);
  const [error, setError] = useState<string | null>(null);
  const passages = useUi((s) => (s.passagesOf === smeId ? s.passages : NO_PASSAGES));
  const removePassage = useUi((s) => s.removePassage);
  const clearPassages = useUi((s) => s.clearPassages);

  const chats = chatsOf(conversation);
  const latest = [...chats.keys()].at(-1) ?? null;
  // undefined follows the latest chat; 'new' is a chat the next question starts.
  const [chosen, setChosen] = useState<number | 'new' | undefined>(undefined);
  const thread = chosen === 'new' ? null : (chosen ?? latest);
  const answers = thread === null ? [] : (chats.get(thread) ?? []);

  const submitQuestion = async () => {
    if (!question.trim() || live) return;
    const asked = question;
    const context = passages;
    setError(null);
    setLive({
      question: asked,
      context,
      step: tr('Đang phân tích câu hỏi', 'Analysing the question'),
      sentences: [],
      rewriting: null,
    });
    const update = (change: (l: Live) => Live) => setLive((l) => l && change(l));
    let failure: string | null = null;
    let finished = false;
    try {
      const { stream } = await askAssistantStream({
        path: { sme_id: smeId },
        // No chat number starts a new chat; the API numbers it.
        body: { question: asked, thread, context },
        // Never retried: every attempt would ask the model, and log, again.
        sseMaxRetryAttempts: 1,
        onSseError: () => {
          failure = NO_ANSWER;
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
          clearPassages();
          setChosen(e.result.answer.thread);
          const key = getCaseQueryKey({ path: { sme_id: smeId } });
          queryClient.setQueryData<CaseDetail>(key, (old) => old && { ...old, conversation: e.result.conversation });
        }
      }
    } catch {
      failure = NO_ANSWER;
    } finally {
      setLive(null);
      if (!finished) setError(failure ?? NO_ANSWER);
      // The audit log changes either way, and a refused question may mean the case moved on: refetch both.
      refreshCase(queryClient, smeId, undefined);
    }
  };

  const starters = passages.length > 0 ? PASSAGE_QUESTIONS : STARTER_QUESTIONS;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* The chats of this case: pick one to continue it, or start a new one with its own context. */}
      <div className="flex shrink-0 items-center gap-1.5 border-b border-line px-tile py-2.5">
        <label className="min-w-0 flex-1">
          <span className="sr-only">{tr('Cuộc trao đổi', 'Chat')}</span>
          <select
            value={thread ?? 'new'}
            disabled={live !== null}
            onChange={(e) => setChosen(e.target.value === 'new' ? 'new' : Number(e.target.value))}
            className="h-control-sm w-full truncate rounded-control bg-paper-sunken px-2.5 text-caption text-ink-soft transition-colors hover:bg-sand focus:shadow-focus focus-visible:outline-none disabled:opacity-50"
          >
            {thread === null && <option value="new">{tr('Cuộc trao đổi mới', 'New chat')}</option>}
            {[...chats].reverse().map(([n, items]) => {
              const first = items[0]?.question ?? '';
              return (
                <option key={n} value={n}>
                  {tr('Cuộc trao đổi', 'Chat')} {n} · {first.length > 48 ? `${first.slice(0, 48)}…` : first} (
                  {items.length})
                </option>
              );
            })}
          </select>
        </label>
        <button
          type="button"
          disabled={live !== null || thread === null}
          onClick={() => {
            setChosen('new');
            setError(null);
          }}
          title={tr(
            'Bắt đầu cuộc trao đổi mới. Trợ lý không dùng nội dung của các cuộc trao đổi khác.',
            'Start a new chat. The assistant does not use what was said in other chats.',
          )}
          aria-label={tr('Bắt đầu cuộc trao đổi mới', 'Start a new chat')}
          className={buttonClass({ variant: 'ghost', size: 'sm' })}
        >
          <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor">
            <path d="M8 3.5v9M3.5 8h9" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          {tr('Bắt đầu mới', 'New chat')}
        </button>
      </div>

      <div className="min-h-0 flex-1 scroll-quiet px-tile py-4">
        {answers.length === 0 && !live ? (
          <div>
            <p className="text-caption text-ink-muted">
              {passages.length > 0
                ? tr('Hỏi về đoạn đã chọn, ví dụ:', 'Ask about the selected passage, for example:')
                : tr(
                    'Bạn có thể hỏi về số liệu của hồ sơ, ví dụ:',
                    'You can ask about the figures of the case, for example:',
                  )}
            </p>
            <ul className="mt-2 divide-y divide-line border-y border-line">
              {starters.map((s) => (
                <li key={s}>
                  <button
                    type="button"
                    onClick={() => setQuestion(s)}
                    className="group flex w-full items-center gap-3 py-2.5 text-left text-label text-ink-soft hover:text-ink"
                  >
                    <span className="flex-1">{s}</span>
                    <span aria-hidden="true" className="text-ink-faint group-hover:text-brand">
                      →
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <ol className="divide-y divide-line">
            {answers.map((a) => (
              <li key={a.seq} className="space-y-2.5 py-4 first:pt-0 last:pb-0">
                <div className="flex flex-col items-end">
                  <Asked text={a.question} context={a.context} />
                  <p className="mt-1 text-[11px] text-ink-faint">
                    {a.asked_by} · {askedAt(a.asked_at)}
                  </p>
                </div>
                <Answer answer={a} />
              </li>
            ))}
            {live && (
              <li className="space-y-2.5 py-4 first:pt-0 last:pb-0">
                <div className="flex flex-col items-end">
                  <Asked text={live.question} context={live.context} />
                </div>
                <LiveAnswer live={live} />
              </li>
            )}
          </ol>
        )}
      </div>

      <form
        className="shrink-0 border-t border-line bg-paper px-tile py-3"
        onSubmit={(e) => {
          e.preventDefault();
          void submitQuestion();
        }}
      >
        {passages.length > 0 && (
          <ul className="mb-2.5 space-y-1.5" aria-label={tr('Đoạn đã chọn để hỏi', 'Passages selected to ask about')}>
            {passages.map((p, i) => (
              <li
                key={p.text}
                className="flex items-start gap-2 rounded-control bg-paper-sunken py-1.5 pr-1.5 pl-3 text-caption text-ink-soft"
              >
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2">“{p.text}”</span>
                  {(p.evidence_ids?.length ?? 0) > 0 && (
                    <span className="mt-0.5 block truncate font-mono text-[10px] text-ink-faint">
                      {p.evidence_ids?.join(' · ')}
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  disabled={live !== null}
                  onClick={() => removePassage(i)}
                  aria-label={tr('Bỏ đoạn này', 'Remove this passage')}
                  title={tr('Bỏ đoạn này', 'Remove this passage')}
                  className={buttonClass({ variant: 'ghost', size: 'icon' })}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
        <label className="flex items-end gap-2 rounded-tile bg-paper py-2 pr-2 pl-4 shadow-tile transition-shadow focus-within:shadow-focus">
          <span className="sr-only">{tr('Câu hỏi', 'Question')}</span>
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
            placeholder={tr('Nhập câu hỏi về hồ sơ…', 'Ask about the case…')}
            className="flex-1 resize-none bg-transparent py-1 text-label text-ink outline-none placeholder:text-ink-faint"
          />
          <button
            type="submit"
            disabled={live !== null || !question.trim()}
            aria-label={tr('Gửi câu hỏi', 'Send question')}
            title={tr('Gửi câu hỏi', 'Send question')}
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
        <p
          className="mt-2 px-1 text-[11px] text-ink-faint"
          title={tr(
            'Tên doanh nghiệp, mã số thuế và số tài khoản được che trước khi gửi và ghi nhật ký. Khách hàng không xem được cuộc trao đổi này.',
            'Business names, tax codes and account numbers are masked before sending and logging. The customer cannot see this chat.',
          )}
        >
          {live
            ? tr('Đang phân tích câu hỏi…', 'Analysing the question…')
            : tr(
                'Chọn một đoạn trên hồ sơ để hỏi kèm. Thông tin định danh được che.',
                'Select a passage in the case to ask about it. Identifying details are masked.',
              )}
        </p>
        {error && <p className="mt-1 px-1 text-xs text-rose-ink">{localize(error)}</p>}
      </form>
    </div>
  );
}

/** A question, under the passages the RM selected for it. */
const Asked = ({ text, context }: { text: string; context: Passage[] }) => (
  <div className="flex max-w-[88%] flex-col items-end gap-1.5">
    {context.map((p) => (
      <p
        key={p.text}
        title={p.evidence_ids?.join(' · ') || undefined}
        className="line-clamp-3 border-r-2 border-line-strong pr-3 text-right text-caption text-ink-muted"
      >
        “{p.text}”
      </p>
    ))}
    <p className="whitespace-pre-wrap rounded-tile rounded-tr-chip bg-sand px-4 py-2.5 text-label text-ink">{text}</p>
  </div>
);

/** The answer while it streams: only sentences that passed the checks on their own, then the current step. */
function LiveAnswer({ live }: { live: Live }) {
  return (
    <div aria-live="polite">
      {live.rewriting && (
        <p className={`mb-2 rounded-control px-3.5 py-2.5 text-caption ${BADGE_TONES.warn}`}>
          {tr(
            'Câu trả lời vừa rồi chưa đạt kiểm tra nội dung. Trợ lý đang viết lại.',
            'The last answer did not pass the content checks. The assistant is rewriting it.',
          )}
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
        {localize(live.step)}…
      </p>
    </div>
  );
}

function Answer({ answer }: { answer: AnswerView }) {
  const failed = answer.checks.filter((c) => !c.passed);
  return (
    // The model and prompt behind the answer are in the audit log; here they only show on hover.
    <div title={`${String(answer.model.name)} · ${String(answer.model.prompt_version)}`}>
      {answer.passed ? (
        <p lang={answer.lang} className="whitespace-pre-line text-body text-ink-soft">
          <Segments segments={answer.segments} />
        </p>
      ) : (
        <div className={`rounded-control p-3.5 text-label ${BADGE_TONES.warn}`}>
          <p>
            {tr(
              'Chưa thể hiển thị câu trả lời vì nội dung chưa đạt kiểm tra. Thử đặt câu hỏi cụ thể hơn, hoặc xem số liệu và căn cứ trong hồ sơ.',
              'The answer cannot be shown because it did not pass the checks. Try a more specific question, or look at the figures and evidence in the case.',
            )}
          </p>
          <ul className="mt-2 flex flex-wrap gap-1.5 text-xs">
            {failed.map((c) => (
              <li key={c.rule_id} title={localize(c.detail)} className={badgeClass({ tone: 'danger', size: 'sm' })}>
                {tr('Chưa đạt:', 'Failed:')} {CHECK_LABELS[c.rule_id] ?? c.rule_id}
              </li>
            ))}
          </ul>
        </div>
      )}
      {answer.scenarios.map((s) => (
        <ScenarioCard key={s.number} scenario={s} />
      ))}
    </div>
  );
}

const SCENARIO_RULES: Record<string, string> = terms.kich_ban_gia_dinh;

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
  const whole = Number(s.share_pct) === 100;
  const share = tr(
    `${whole ? 'toàn bộ' : `${s.share_pct}%`} giá trị chứng từ được chọn`,
    `${whole ? 'the full' : `${s.share_pct}% of the`} value of the selected document`,
  );
  const assumption =
    s.extension_days != null
      ? tr(
          `Gia hạn thêm ${s.extension_days} ngày cho ${share}.`,
          `Extend by ${s.extension_days} ${s.extension_days === 1 ? 'day' : 'days'} for ${share}.`,
        )
      : tr(
          `Thu sớm ${share}${s.discount_annual_pct != null ? `, chiết khấu ${s.discount_annual_pct}%/năm` : ''}.`,
          `Collect ${share} early${s.discount_annual_pct != null ? `, at a ${s.discount_annual_pct}% annual discount` : ''}.`,
        );
  return (
    <div className="mt-3 border-l-2 border-line-strong pl-3.5 text-sm text-ink">
      <p className="text-caption text-ink-muted">
        {tr('Kịch bản tham khảo · Kết luận hồ sơ giữ nguyên', 'What-if scenario · The case conclusion is unchanged')}
      </p>
      <p className="mt-1">
        {SCENARIO_RULES[s.rule_id] ?? s.rule_id} · <span className="font-mono text-xs">{s.document}</span>
      </p>
      <p className="mt-1 text-xs text-ink-soft">
        <Figures text={assumption} />
      </p>
      <p className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="text-xs text-ink-soft">{tr('Nhu cầu vốn dự kiến', 'Projected funding need')}</span>
        {chip(s.need_before)}
        <span aria-hidden="true">→</span>
        {chip(s.need_after)}
        <span className="text-xs text-ink-soft">{tr('đồng', 'VND')}</span>
      </p>
      {s.cost && (
        <p className="mt-1 flex flex-wrap items-baseline gap-x-2 text-xs text-ink-soft">
          {tr('Chi phí chiết khấu', 'Discount cost')} {chip(s.cost)} {tr('đồng', 'VND')}
        </p>
      )}
    </div>
  );
}
