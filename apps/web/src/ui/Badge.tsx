import type { ComponentProps } from 'react';
import { BADGE_TONES, DOT_TONES, type SemanticTone } from '../tokens';
import { cx } from './cx';

const SIZES = {
  sm: 'px-1.5 py-px text-[0.6875rem]',
  md: 'px-2 py-0.5 text-caption',
} as const;

export type BadgeStyle = { tone?: SemanticTone; size?: keyof typeof SIZES; mono?: boolean };

export const badgeClass = ({ tone = 'neutral', size = 'md', mono = false }: BadgeStyle = {}) =>
  cx(
    // A short label stays on one line; a long one, such as a conclusion, wraps inside its box instead of spilling out.
    'inline-flex max-w-full items-center gap-1.5 rounded-chip font-medium',
    BADGE_TONES[tone],
    SIZES[size],
    mono && 'whitespace-nowrap font-mono', // an id never breaks at its hyphens
  );

/** A status or label chip. `dot` adds the tone's dot, or the dot class given, such as a workflow state's. */
export function Badge({
  tone = 'neutral',
  size,
  mono,
  dot,
  className,
  children,
  ...props
}: ComponentProps<'span'> & BadgeStyle & { dot?: boolean | string }) {
  return (
    <span className={cx(badgeClass({ tone, size, mono }), className)} {...props}>
      {dot && <span className={cx('dot shrink-0', typeof dot === 'string' ? dot : DOT_TONES[tone])} />}
      {children}
    </span>
  );
}
