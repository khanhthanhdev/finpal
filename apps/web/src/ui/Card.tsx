import type { ComponentProps } from 'react';
import { cx } from './cx';

// A white tile on the oat canvas, or an oat tile inside a white one, as Clay nests its customer tiles.
const TONES = {
  paper: 'bg-paper shadow-tile',
  oat: 'bg-paper-sunken',
} as const;

const PADDING = {
  none: '',
  sm: 'p-4',
  md: 'p-tile',
  lg: 'p-tile sm:p-tile-lg',
} as const;

export type CardStyle = {
  tone?: keyof typeof TONES;
  padding?: keyof typeof PADDING;
  /** A panel is a larger, standalone surface, such as the sign-in box or the AI column. */
  radius?: 'tile' | 'panel';
  interactive?: boolean;
};

export const cardClass = ({ tone = 'paper', padding = 'md', radius = 'tile', interactive = false }: CardStyle = {}) =>
  cx(
    radius === 'panel' ? 'rounded-panel' : 'rounded-tile',
    TONES[tone],
    PADDING[padding],
    interactive && 'transition-shadow duration-150 ease-soft hover:shadow-raised',
  );

export function Card({
  as: Tag = 'section',
  tone,
  padding,
  radius,
  interactive,
  className,
  ...props
}: Omit<ComponentProps<'section'>, 'ref'> & CardStyle & { as?: 'section' | 'div' | 'article' | 'aside' }) {
  return <Tag className={cx(cardClass({ tone, padding, radius, interactive }), className)} {...props} />;
}
