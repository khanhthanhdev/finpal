import type { ComponentProps } from 'react';
import { cx } from './cx';

// Clay's buttons: rounded squares, black for the main action, oat for the rest, lime for a call to action.
const VARIANTS = {
  primary: 'bg-ink text-paper hover:bg-black',
  accent: 'bg-accent text-ink hover:bg-accent-strong',
  secondary: 'bg-sand text-ink hover:bg-sand-strong',
  outline: 'bg-paper text-ink shadow-tile hover:shadow-raised',
  ghost: 'text-ink-soft hover:bg-sand hover:text-ink',
  // On an ink bar.
  inverse: 'text-paper hover:bg-paper/15',
} as const;

const SIZES = {
  sm: 'h-control-sm gap-1.5 px-3 text-caption',
  md: 'h-control gap-2 px-4 text-label',
  lg: 'h-control-lg gap-2 px-5 text-body',
  icon: 'size-control-sm',
} as const;

export type ButtonStyle = { variant?: keyof typeof VARIANTS; size?: keyof typeof SIZES };

export const buttonClass = ({ variant = 'secondary', size = 'md' }: ButtonStyle = {}) =>
  cx(
    'inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-control font-medium tracking-[-0.01em]',
    'transition-[background-color,box-shadow,color] duration-150 ease-soft',
    'disabled:pointer-events-none disabled:opacity-40',
    VARIANTS[variant],
    SIZES[size],
  );

export function Button({
  variant,
  size,
  className,
  type = 'button',
  ...props
}: ComponentProps<'button'> & ButtonStyle) {
  return <button type={type} className={cx(buttonClass({ variant, size }), className)} {...props} />;
}
