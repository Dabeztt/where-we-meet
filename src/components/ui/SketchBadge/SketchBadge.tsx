import type { ReactNode } from 'react';
import './SketchBadge.css';

export type SketchBadgeTone = 'butter' | 'mint' | 'peach' | 'sky' | 'lavender' | 'neutral';

export interface SketchBadgeProps {
  children: ReactNode;
  tone?: SketchBadgeTone;
  mono?: boolean;
  className?: string;
}

export function SketchBadge({
  children,
  tone = 'neutral',
  mono = false,
  className = '',
}: SketchBadgeProps) {
  const classes = [
    'sketch-badge',
    `sketch-badge--${tone}`,
    mono ? 'sketch-badge--mono' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return <span className={classes}>{children}</span>;
}
