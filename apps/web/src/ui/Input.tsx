import type { ComponentProps, ReactNode } from 'react';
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

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cx(FIELD, 'px-3.5 py-2.5 text-label leading-relaxed', className)} {...props} />;
}
