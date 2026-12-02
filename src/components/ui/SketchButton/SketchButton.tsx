import type { ButtonHTMLAttributes, ReactNode } from 'react';
import './SketchButton.css';

export type SketchButtonVariant =
  | 'primary'
  | 'peach'
  | 'mint'
  | 'sky'
  | 'lavender'
  | 'secondary'
  | 'ghost';

export type SketchButtonSize = 'sm' | 'md' | 'lg';

export interface SketchButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: SketchButtonVariant;
  size?: SketchButtonSize;
  iconOnly?: boolean;
  fullWidth?: boolean;
  active?: boolean;
  children: ReactNode;
}

export function SketchButton({
  variant = 'secondary',
  size = 'md',
  iconOnly = false,
  fullWidth = false,
  active = false,
  className = '',
  type = 'button',
  children,
  ...rest
}: SketchButtonProps) {
  const classes = [
    'sketch-btn',
    `sketch-btn--${variant}`,
    `sketch-btn--${size}`,
    iconOnly ? 'sketch-btn--icon' : '',
    fullWidth ? 'sketch-btn--full' : '',
    active ? 'sketch-btn--active' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button type={type} className={classes} {...rest}>
      {children}
    </button>
  );
}
