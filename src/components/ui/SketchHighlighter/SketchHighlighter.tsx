import { useEffect, useRef, type ReactNode } from 'react';
import { annotate } from 'rough-notation';

export interface SketchHighlighterProps {
  children: ReactNode;
  type?: 'highlight' | 'underline' | 'circle' | 'box';
  color?: string;
  show?: boolean;
  strokeWidth?: number;
  padding?: number;
  className?: string;
}

export function SketchHighlighter({
  children,
  type = 'highlight',
  color = '#ffe169',
  show = true,
  strokeWidth = 2,
  padding = 3,
  className = '',
}: SketchHighlighterProps) {
  const spanRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = spanRef.current;
    if (!el || !show) return;

    const annotation = annotate(el, {
      type,
      color,
      strokeWidth,
      padding,
      animationDuration: 450,
      multiline: true,
    });

    const timer = window.setTimeout(() => {
      annotation.show();
    }, 120);

    return () => {
      window.clearTimeout(timer);
      annotation.remove();
    };
  }, [type, color, show, strokeWidth, padding]);

  return (
    <span ref={spanRef} className={className}>
      {children}
    </span>
  );
}
