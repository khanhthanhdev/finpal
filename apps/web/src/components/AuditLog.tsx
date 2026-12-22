import { type AuditEntry, getAuditOptions } from '@h4b/api-client';
import { useQuery } from '@tanstack/react-query';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import terms from '../../../../packages/engine/engine/terms.vi.json';
import {
  AUTO_ACTOR_LABELS,
  CHANNEL_LABELS,
  formatDate,
  formatDateTime,
  LEVEL_LABELS,
  OPINION_LABELS,
  OUTCOME_LABELS,
  ROLE_LABELS,
  STATE_LABELS,
  TIMING_LABELS,
} from '../format';
import { useUi } from '../store';
import { BADGE_TONES, OPINION_TONES } from '../tokens';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { cx } from '../ui/cx';
import { Figures, Sectioned, Segments } from './Figures';
import { CHECK_LABELS } from './ReviewPanel';
import { Value } from './Values';

// The case's append-only log as a timeline people can follow: what happened, who did it, how the state moved,
// and the few details that matter for each kind of event. The record as logged stays one click away.

const EVENT_LABELS: Record<string, string> = terms.su_kien_nhat_ky;

const ACTOR_LABELS: Record<string, string> = { ...ROLE_LABELS, system: 'Hệ thống', agent: 'Trợ lý AI' };
const PEOPLE = new Set(['rm', 'tham_dinh', 'khach_hang']);

type Filter = 'all' | 'people' | 'system' | 'rejected';
const FILTERS: ReadonlyArray<readonly [Filter, string, (e: AuditEntry) => boolean]> = [
  ['all', 'Tất cả', () => true],
  ['people', 'Người dùng', (e) => PEOPLE.has(e.role)],
  ['system', 'Hệ thống và AI', (e) => !PEOPLE.has(e.role)],
  ['rejected', 'Bị từ chối', (e) => !e.accepted],
];

export function AuditLog({ smeId }: { smeId: string }) {
  const audit = useQuery(getAuditOptions({ path: { sme_id: smeId } }));
  const [filter, setFilter] = useState<Filter>('all');
  const all = audit.data ?? [];
  const keep = FILTERS.find(([id]) => id === filter)?.[2] ?? (() => true);
  const shown = all.filter(keep);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-display-sm">Nhật ký kiểm toán</h2>
        {all.length > 0 && (
          <div role="tablist" aria-label="Lọc nhật ký" className="segmented">
            {FILTERS.map(([id, label, match]) => {
              const count = all.filter(match).length;
              if (id === 'rejected' && count === 0) return null;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={filter === id}
                  onClick={() => setFilter(id)}
                  className="segment flex items-center gap-1.5 py-1 text-caption"
                >
                  {label}
                  <span className={cx('font-mono text-[10px]', id === 'rejected' ? 'text-rose-ink' : 'text-ink-muted')}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
      {audit.isPending && <p className="mt-3 text-label text-ink-muted">Đang tải nhật ký…</p>}
      {audit.data?.length === 0 && <p className="mt-3 text-label text-ink-muted">Chưa có sự kiện.</p>}
      {all.length > 0 && shown.length === 0 && (
        <p className="mt-3 text-label text-ink-muted">Không có sự kiện nào thuộc nhóm này.</p>
      )}
      <ol className="mt-6">
        {shown.map((e, i) => (
          <Entry key={e.seq} entry={e} last={i === shown.length - 1} />
        ))}
      </ol>
    </>
  );
}

// The events that are a result, so the timeline shows how they went. Every other event is marked by who did it.
const RESULT_MARKS: Record<string, readonly [string, string]> = {
  check_passed: ['✓', BADGE_TONES.ok],
  check_failed: ['✗', BADGE_TONES.danger],
  approve: ['✓', BADGE_TONES.ok],
  send: ['✓', BADGE_TONES.ok],
  return: ['↺', BADGE_TONES.warn],
  withdraw_consent: ['✗', BADGE_TONES.danger],
};

function marker(e: AuditEntry): readonly [string, string] {
  if (!e.accepted) return ['✗', BADGE_TONES.danger];
  const result = RESULT_MARKS[e.event];
  if (result) return result;
  if (PEOPLE.has(e.role)) return [e.actor.slice(0, 2).toUpperCase(), 'bg-ink text-paper'];
  return e.role === 'agent' ? ['AI', BADGE_TONES.info] : ['⚙', 'bg-sand text-ink-soft'];
}

function Entry({ entry: e, last }: { entry: AuditEntry; last: boolean }) {
  const open = useUi((s) => s.openEvidence);
  const person = PEOPLE.has(e.role);
  const moved = e.from_state !== e.to_state;
  const [mark, markTone] = marker(e);
  return (
    <li className="relative flex gap-4 pb-6 last:pb-0">
      {!last && <span aria-hidden="true" className="absolute top-9 bottom-0 left-4 w-px bg-line" />}
      <span
        aria-hidden="true"
        className={cx(
          'relative grid size-8 shrink-0 place-items-center rounded-control font-mono text-[11px] font-medium',
          markTone,
        )}
      >
        {mark}
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <p className="text-label font-medium text-ink">
            {EVENT_LABELS[e.event] ?? e.event}
            {!e.accepted && <span className="ml-2 text-caption font-normal text-rose-ink">· bị từ chối</span>}
          </p>
          <span className="font-mono text-[11px] text-ink-muted tabular-nums">
            #{e.seq} · {formatDateTime(e.recorded_at)}
          </span>
        </div>

        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-caption text-ink-muted">
          <span>
            {person ? (
              <>
                {ACTOR_LABELS[e.role] ?? e.role} <span className="font-mono text-[11px]">{e.actor}</span>
              </>
            ) : (
              (AUTO_ACTOR_LABELS[e.actor] ?? ACTOR_LABELS[e.role] ?? e.role)
            )}
          </span>
          <span aria-hidden="true">·</span>
          <StateBadge state={e.from_state} />
          {moved ? (
            <>
              <span aria-hidden="true">→</span>
              <span className="font-medium text-ink">
                <StateBadge state={e.to_state} />
              </span>
            </>
          ) : (
            <span>giữ nguyên trạng thái</span>
          )}
        </div>

        <div className="mt-3 space-y-2.5 empty:hidden">
          {e.accepted ? (
            <Summary entry={e} />
          ) : (
            <p className={`rounded-control px-3.5 py-2.5 text-caption ${BADGE_TONES.danger}`}>
              Lý do: {String(e.detail.reason ?? '')}
            </p>
          )}
        </div>

        {/* The record's evidence as quiet links, and the logged detail (model, prompt, tokens, rule set) a click away. */}
        <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1">
          {e.evidence_ids.map((id, i) => (
            <button
              key={id}
              type="button"
              title={id}
              onClick={() => open(id)}
              className="text-caption text-ink-muted hover:text-brand"
            >
              Căn cứ{e.evidence_ids.length > 1 ? ` ${i + 1}` : ''} ↗
            </button>
          ))}
          <Popup label="Dữ liệu gốc (JSON)" title={`#${e.seq} · ${EVENT_LABELS[e.event] ?? e.event}`}>
            <pre className="whitespace-pre-wrap break-words rounded-control bg-paper-sunken p-3.5 font-mono text-[11px] leading-relaxed text-ink-soft">
              {JSON.stringify(e.detail, null, 2)}
            </pre>
          </Popup>
        </div>
      </div>
    </li>
  );
}

// A state as plain words in the actor line, "Mới tạo → Đã ghi nhận đồng ý"; two chips per event made every entry
// a row of coloured shapes.
function StateBadge({ state }: { state: string }) {
  return <span>{STATE_LABELS[state] ?? state}</span>;
}

const text = (v: unknown) => (typeof v === 'string' ? v : '');
const record = (v: unknown) => (v !== null && typeof v === 'object' ? (v as Record<string, unknown>) : {});

/** A note someone wrote, with its figures marked. */
function Quote({ label, children }: { label: string; children: string }) {
  if (!children) return null;
  return (
    <div className="rounded-control bg-paper-sunken px-3.5 py-2.5 text-label">
      <p className="eyebrow">{label}</p>
      <p className="mt-1 whitespace-pre-line text-ink-soft">
        <Figures text={children} />
      </p>
    </div>
  );
}

function Facts({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2 text-caption text-ink-soft">{children}</div>;
}

/** What matters in each kind of event, read from its logged detail. */
function Summary({ entry: e }: { entry: AuditEntry }) {
  const d = e.detail;
  switch (e.event) {
    case 'record_consent':
    case 'give_consent':
      return (
        // One line per consent, so a refused one stands out and a long list never runs off a narrow screen.
        <ul className="space-y-1 text-caption text-ink-soft">
          {text(d.channel) && <li>Kênh {(CHANNEL_LABELS[text(d.channel)] ?? text(d.channel)).toLowerCase()}</li>}
          {(
            [
              [d.cic, 'tra cứu CIC'],
              [d.customer_data, 'dữ liệu tài khoản, công nợ, hoá đơn'],
              [d.tax_invoice, 'tờ khai thuế và hóa đơn điện tử'],
            ] as const
          ).map(([given, label]) => (
            <li key={label} className="flex gap-1.5">
              <span aria-hidden="true" className={given ? 'text-mint-ink' : 'text-rose-ink'}>
                {given ? '✓' : '✗'}
              </span>
              {given ? 'Đồng ý' : 'Không đồng ý'} {label}
            </li>
          ))}
        </ul>
      );
    case 'run_engine':
      return (
        <Facts>
          <span>Kết luận:</span>
          <span className="text-ink">{OUTCOME_LABELS[text(d.outcome)] ?? text(d.outcome)}</span>
        </Facts>
      );
    case 'submit_draft': {
      // The model, prompt version and token counts are in the folded record below; only a fallback to the
      // template is worth a line here.
      const model = record(d.model);
      return (
        <>
          <Facts>
            {model.name === 'template' && <Badge tone="warn">Dùng văn bản mẫu</Badge>}
            {text(d.product) && <span>Đề xuất {text(d.product)}</span>}
          </Facts>
          <DraftText label="Xem nội dung bản nháp" title="Nội dung bản nháp" entry={e} />
        </>
      );
    }
    case 'check_passed':
      return null; // the title and the green mark already say it
    case 'check_failed': {
      const details = record(d.details);
      return (
        <ul className="space-y-1.5">
          {(Array.isArray(d.failed) ? d.failed : []).map((rule) => (
            <li key={String(rule)} className="flex flex-wrap items-baseline gap-2 text-caption">
              <Badge size="sm" tone="danger" mono>
                ✗ {String(rule)}
              </Badge>
              <span className="text-ink-soft">{CHECK_LABELS[String(rule)] ?? ''}</span>
              {text(details[String(rule)]) && <span className="text-ink-muted">· {text(details[String(rule)])}</span>}
            </li>
          ))}
        </ul>
      );
    }
    case 'approve':
      return (
        <>
          <Badge size="sm" tone={d.edited_by_rm ? 'warn' : 'ok'}>
            {d.edited_by_rm ? 'RM đã sửa nội dung trước khi duyệt' : 'Duyệt nguyên bản nháp'}
          </Badge>
          <DraftText label="Xem nội dung đã duyệt" title="Nội dung đã duyệt" entry={e} />
        </>
      );
    case 'send':
      return (
        <Badge size="sm" tone="ok">
          Phiên bản {typeof d.version === 'number' ? d.version : '—'}
        </Badge>
      );
    case 'return':
      return <Quote label="Nhận xét cho lần soạn lại">{text(d.comment)}</Quote>;
    case 'close':
    case 'reopen':
    case 'withdraw_consent':
      return <Quote label="Lý do">{text(d.reason)}</Quote>;
    case 'mark_document':
      return (
        <>
          <Facts>
            <Badge size="sm" mono>
              {text(d.code)}
            </Badge>
            <span>
              {d.status === 'hen_nop' ? `Hẹn nộp ${text(d.due) ? formatDate(text(d.due)) : ''}` : 'Báo đã có'}
            </span>
          </Facts>
          <Quote label="Ghi chú">{text(d.note)}</Quote>
        </>
      );
    case 'request_documents':
      return (
        <>
          <Facts>
            {(Array.isArray(d.codes) ? d.codes : []).map((c) => (
              <Badge key={String(c)} size="sm" mono>
                {String(c)}
              </Badge>
            ))}
          </Facts>
          <Quote label="Ghi chú">{text(d.note)}</Quote>
        </>
      );
    case 'record_verification':
    case 'record_eta': {
      const out = record(d.output);
      return (
        <>
          <Facts>
            {e.event === 'record_verification' ? (
              <>
                <Badge size="sm" mono>
                  {text(d.item)}
                </Badge>
                <Badge size="sm" tone={d.result === 'dat' ? 'ok' : 'danger'}>
                  {d.result === 'dat' ? 'Đạt' : 'Không đạt'}
                </Badge>
                <span>H02 chạy lại: {LEVEL_LABELS[Number(out.level)] ?? text(out.level)}</span>
              </>
            ) : (
              <>
                <span>ETA phản hồi {text(d.response_eta) ? formatDate(text(d.response_eta)) : 'chưa xác định'}</span>
                <span>H01 chạy lại: {TIMING_LABELS[text(out.timing)] ?? text(out.timing)}</span>
              </>
            )}
          </Facts>
          <Quote label="Ghi chú">{text(d.note)}</Quote>
        </>
      );
    }
    case 'hand_off':
      return (
        <Badge size="sm" tone="ok">
          {LEVEL_LABELS[Number(d.level)] ?? text(d.level)}
        </Badge>
      );
    case 'record_opinion': {
      const stance = text(d.stance);
      return (
        <>
          <Badge size="sm" tone={OPINION_TONES[stance] ?? 'neutral'} dot>
            {OPINION_LABELS[stance] ?? stance}
          </Badge>
          <Quote label="Ghi chú">{text(d.note)}</Quote>
        </>
      );
    }
    case 'ask':
      return (
        <>
          <Quote label="Câu hỏi">{text(d.question)}</Quote>
          <Facts>
            <Badge size="sm" tone={d.passed ? 'ok' : 'danger'}>
              {d.passed ? '✓ Câu trả lời qua kiểm tra' : '✗ Câu trả lời bị chặn'}
            </Badge>
            <Badge size="sm" mono>
              {text(record(d.model).name)}
            </Badge>
          </Facts>
        </>
      );
    case 'run_scenario':
      return (
        <>
          <Facts>
            <Badge size="sm" mono>
              Kịch bản {String(d.scenario ?? '')} · {text(d.rule)}
            </Badge>
          </Facts>
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="rounded-control bg-paper-sunken px-3.5 py-2.5">
              <p className="eyebrow">Giả định</p>
              <div className="mt-1">
                <Value value={d.assumptions} />
              </div>
            </div>
            <div className="rounded-control bg-paper-sunken px-3.5 py-2.5">
              <p className="eyebrow">Kết quả</p>
              <div className="mt-1">
                <Value value={d.output} />
              </div>
            </div>
          </div>
        </>
      );
    default:
      return Object.keys(d).length > 0 ? <Value value={d} /> : null;
  }
}

/** The draft an entry logged, laid out as on the advice tab: its sections, with each figure a link to its
 * evidence. Without segments from the API the text shows as logged. */
function DraftText({ label, title, entry: e }: { label: string; title: string; entry: AuditEntry }) {
  const body = text(e.detail.text);
  if (!body) return null;
  return (
    <Popup label={label} title={title}>
      <Sectioned
        segments={e.segments?.length ? e.segments : [{ text: body }]}
        body={(s) => <Segments segments={s} />}
      />
    </Popup>
  );
}

/** A link that opens long content in a modal dialog, so the timeline keeps its height. Escape, the close
 * button or a click outside shuts it; so does a figure's link, or the evidence drawer would open behind it. */
function Popup({ label, title, children }: { label: string; title: string; children: ReactNode }) {
  const [shown, setShown] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (shown) dialog.current?.showModal();
  }, [shown]);
  const close = () => dialog.current?.close();
  return (
    <>
      <button type="button" onClick={() => setShown(true)} className="text-caption text-ink-muted hover:text-brand">
        {label}
      </button>
      {shown && (
        // biome-ignore lint/a11y/useKeyWithClickEvents: a modal dialog closes on Escape by itself
        <dialog
          ref={dialog}
          aria-label={title}
          onClose={() => setShown(false)}
          onClick={(event) => {
            const target = event.target as Element;
            if (target === dialog.current || target.closest('.ev')) close();
          }}
          className="m-auto w-[min(42rem,calc(100vw-1.5rem))] overflow-hidden rounded-panel bg-paper-raised text-ink shadow-float backdrop:bg-ink/20"
        >
          <div className="flex max-h-[85dvh] flex-col">
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-tile-lg py-4">
              <h3 className="text-title">{title}</h3>
              <Button size="sm" onClick={close}>
                Đóng
              </Button>
            </div>
            <div className="min-h-0 overflow-y-auto px-tile-lg py-5">{children}</div>
          </div>
        </dialog>
      )}
    </>
  );
}
