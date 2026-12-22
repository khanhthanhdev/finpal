import { type ComponentProps, type ReactNode, useRef, useState } from 'react';
import { formatDate } from '../format';
import { cx } from './cx';

// A white well with a hairline ring; focus swaps the ring for blueberry.
const FIELD = cx(
  'w-full rounded-control bg-paper text-ink shadow-tile placeholder:text-ink-faint',
  'transition-shadow duration-150 ease-soft hover:shadow-raised',
  'focus:shadow-focus focus-visible:outline-none disabled:opacity-50',
);

const SIZES = {
  sm: 'h-control-sm px-3 text-caption',
  md: 'h-control px-3.5 text-label',
} as const;

type InputProps = Omit<ComponentProps<'input'>, 'size'> & {
  size?: keyof typeof SIZES;
  /** An icon inside the field on the left, such as a magnifier. */
  icon?: ReactNode;
};

export function Input({ size = 'md', icon, className, ...props }: InputProps) {
  const inset = icon ? (size === 'sm' ? 'pl-8' : 'pl-10') : null;
  const input = <input className={cx(FIELD, SIZES[size], inset, className)} {...props} />;
  if (!icon) return input;
  return (
    <span className="relative block w-full">
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-ink-faint ${size === 'sm' ? 'left-2.5' : 'left-3.5'}`}
      >
        {icon}
      </span>
      {input}
    </span>
  );
}
// The ISO date a text such as 28/12/2026 names, or '' when it is not a whole valid date.
function toIso(text: string) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text.trim());
  if (!m) return '';
  const [, dd = '', mm = '', yyyy] = m;
  const iso = `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
  const date = new Date(`${iso}T00:00:00Z`);
  // Month 13 is no date at all; 31/02 comes back from Date as another day.
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso) ? iso : '';
}

type DateInputProps = Omit<InputProps, 'value' | 'onChange' | 'type' | 'icon'> & {
  value: string;
  onChange: (iso: string) => void;
};

/** A date typed as dd/mm/yyyy whatever the browser's language, or picked from the browser's calendar; onChange
 * gets the ISO date, or '' until the text is a whole valid date. */
export function DateInput({ value, onChange, size = 'md', className, ...props }: DateInputProps) {
  const [text, setText] = useState(value ? formatDate(value) : '');
  const picker = useRef<HTMLInputElement>(null);
  const bad = text.trim() !== '' && toIso(text) === '';
  return (
    <span className={cx('relative block w-full', className)}>
      <Input
        size={size}
        inputMode="numeric"
        placeholder="dd/mm/yyyy"
        value={value || bad ? text : ''}
        aria-invalid={bad || undefined}
        onChange={(e) => {
          setText(e.target.value);
          onChange(toIso(e.target.value));
        }}
        className="pr-9 tabular-nums"
        {...props}
      />
      {/* Only its calendar is used: the native field shows dates in the browser's own order. */}
      <input
        ref={picker}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        value={value}
        onChange={(e) => {
          setText(e.target.value && formatDate(e.target.value));
          onChange(e.target.value);
        }}
        className="pointer-events-none absolute right-0 bottom-0 h-full w-px opacity-0"
      />
      <button
        type="button"
        aria-label="Mở lịch"
        disabled={props.disabled}
        onClick={() => picker.current?.showPicker()}
        className="absolute inset-y-0 right-0 grid w-9 place-items-center rounded-control text-ink-muted hover:text-ink"
      >
        <svg
          viewBox="0 0 16 16"
          className="size-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          aria-hidden="true"
        >
          <rect x="2" y="3" width="12" height="11" rx="2" />
          <path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3" strokeLinecap="round" />
        </svg>
      </button>
    </span>
  );
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cx(FIELD, 'px-3.5 py-2.5 text-label leading-relaxed', className)} {...props} />;
}
