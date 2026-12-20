import { type AuditEntry, getAuditOptions } from '@h4b/api-client';
import { useQuery } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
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
import { BADGE_TONES, OPINION_TONES, STATE_DOTS } from '../tokens';
import { Badge, badgeClass } from '../ui/Badge';
import { cx } from '../ui/cx';
import { Figures } from './Figures';
import { CHECK_LABELS } from './ReviewPanel';
import { RawJson, Value } from './Values';

// The case's append-only log as a timeline people can follow: what happened, who did it, how the state moved,
// and the few details that matter for each kind of event. The record as logged stays one click away.

const EVENT_LABELS: Record<string, string> = {
  record_consent: 'Ghi nhận đồng ý của khách hàng',
  run_engine: 'Hệ thống tính toán hồ sơ',
  submit_draft: 'Trợ lý AI nộp bản nháp',
  run_checks: 'Kiểm tra bản nháp',
  check_passed: 'Bản nháp đạt mọi kiểm tra',
  check_failed: 'Bản nháp không đạt kiểm tra',
  approve: 'RM duyệt nội dung',
  send: 'RM gửi khách hàng',
  return: 'RM trả lại để soạn lại',
  close: 'Đóng hồ sơ',
  reopen: 'Mở lại hồ sơ',
  ask: 'RM hỏi trợ lý AI',
  run_scenario: 'Chạy kịch bản giả định',
  record_opinion: 'Ý kiến thẩm định',
  give_consent: 'Khách hàng tự đồng ý dữ liệu',
  withdraw_consent: 'Khách hàng thu hồi đồng ý',
  mark_document: 'Khách hàng đánh dấu giấy tờ',
  request_documents: 'RM yêu cầu bổ sung giấy tờ',
  record_verification: 'RM ghi kết quả xác minh',
  record_eta: 'RM ghi ngày phản hồi dự kiến',
  hand_off: 'Chuyển thẩm định',
};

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

function Entry({ entry: e, last }: { entry: AuditEntry; last: boolean }) {
  const open = useUi((s) => s.openEvidence);
  const person = PEOPLE.has(e.role);
  const moved = e.from_state !== e.to_state;
  return (
    <li className="relative flex gap-4 pb-6 last:pb-0">
      {!last && <span aria-hidden="true" className="absolute top-9 bottom-0 left-4 w-px bg-line" />}
      {/* People get their initial, the engine and the agents a mark; a refused event turns rose. */}
      <span
        aria-hidden="true"
        className={cx(
          'relative grid size-8 shrink-0 place-items-center rounded-control font-mono text-[11px] font-medium',
          !e.accepted
            ? 'bg-rose text-rose-ink'
            : person
              ? 'bg-ink text-paper'
              : e.role === 'agent'
                ? 'bg-sand text-ink'
                : 'bg-sand text-ink-soft',
        )}
      >
        {!e.accepted ? '✗' : person ? e.actor.slice(0, 2).toUpperCase() : e.role === 'agent' ? 'AI' : '⚙'}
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
              <StateBadge state={e.to_state} />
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

        <div className="mt-3 flex flex-wrap items-center gap-2 empty:hidden">
          {e.evidence_ids.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => open(id)}
              className={`${badgeClass({ mono: true, size: 'sm' })} hover:bg-sand-strong`}
            >
              {id} ↗
            </button>
          ))}
        </div>
        <div className="mt-2">
          <RawJson value={e.detail} folded />
        </div>
      </div>
    </li>
  );
}

function StateBadge({ state }: { state: string }) {
  return (
    <Badge size="sm" dot={STATE_DOTS[state] ?? 'bg-ink-faint'}>
      {STATE_LABELS[state] ?? state}
    </Badge>
  );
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
        <Facts>
          {text(d.channel) && <Badge size="sm">Kênh: {CHANNEL_LABELS[text(d.channel)] ?? text(d.channel)}</Badge>}
          <Badge size="sm" tone={d.tax_invoice ? 'ok' : 'neutral'} dot>
            Tờ khai thuế, hóa đơn điện tử (tùy chọn)
          </Badge>
          <Badge size="sm" tone={d.cic ? 'ok' : 'danger'} dot>
            Tra cứu CIC
          </Badge>
          <Badge size="sm" tone={d.customer_data ? 'ok' : 'danger'} dot>
            Dữ liệu tài khoản, công nợ, hoá đơn
          </Badge>
        </Facts>
      );
    case 'run_engine':
      return (
        <Facts>
          <span>Kết luận</span>
          <span className="font-medium text-ink">{OUTCOME_LABELS[text(d.outcome)] ?? text(d.outcome)}</span>
          <Badge size="sm" mono>
            bộ luật {text(d.rule_set_version)}
          </Badge>
        </Facts>
      );
    case 'submit_draft': {
      const model = record(d.model);
      const usage = record(model.usage);
      return (
        <>
          <Facts>
            <Badge size="sm" mono tone={model.name === 'template' ? 'warn' : 'neutral'}>
              {model.name === 'template' ? 'văn bản mẫu' : text(model.name)}
            </Badge>
            <Badge size="sm" mono>
              {text(model.prompt_version)}
            </Badge>
            {typeof usage.input_tokens === 'number' && (
              <span>
                <Value value={usage.input_tokens} /> token vào · <Value value={usage.output_tokens} /> token ra
              </span>
            )}
            {text(d.product) && (
              <span>
                đề xuất <span className="font-mono font-medium text-ink">{text(d.product)}</span>
              </span>
            )}
          </Facts>
          <Folded label="Xem nội dung bản nháp" body={text(d.text)} />
        </>
      );
    }
    case 'check_passed':
      return (
        <Badge size="sm" tone="ok">
          ✓ Đạt mọi kiểm tra O của bản nháp
        </Badge>
      );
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
          <Folded label="Xem nội dung đã duyệt" body={text(d.text)} />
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

function Folded({ label, body }: { label: string; body: string }) {
  if (!body) return null;
  return (
    <details className="text-caption">
      <summary className="cursor-pointer text-ink-muted hover:text-ink">{label}</summary>
      <p className="mt-2 whitespace-pre-line rounded-control bg-paper-sunken px-3.5 py-3 text-label text-ink-soft">
        {body}
      </p>
    </details>
  );
}
