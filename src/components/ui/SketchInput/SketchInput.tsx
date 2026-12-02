import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react';
import './SketchInput.css';

export interface SketchInputProps extends InputHTMLAttributes<HTMLInputElement> {
  leftSlot?: ReactNode;
  rightSlot?: ReactNode;
  invalid?: boolean;
  compact?: boolean;
}

export const SketchInput = forwardRef<HTMLInputElement, SketchInputProps>(function SketchInput(
  { leftSlot, rightSlot, invalid = false, compact = false, className = '', ...rest },
  ref,
) {
  const classes = [
    'sketch-input',
    compact ? 'sketch-input--compact' : '',
    invalid ? 'sketch-input--invalid' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={classes}>
      {leftSlot && <span className="sketch-input__slot sketch-input__slot--left">{leftSlot}</span>}
      <input ref={ref} className="sketch-input__field" {...rest} />
      {rightSlot && (
        <span className="sketch-input__slot sketch-input__slot--right">{rightSlot}</span>
      )}
    </div>
  );
});
