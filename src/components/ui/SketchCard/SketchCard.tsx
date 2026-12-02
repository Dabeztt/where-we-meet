import { useEffect, useRef, type ReactNode } from 'react';
import rough from 'roughjs';
import './SketchCard.css';

export type TapeTone = 'butter' | 'peach' | 'mint' | 'sky' | 'lavender';

export interface SketchCardProps {
  children: ReactNode;
  className?: string;
  variant?: 'default' | 'warm' | 'flat';
  padding?: 'none' | 'sm' | 'md' | 'lg';
  tape?: TapeTone;
  roughBorder?: boolean;
  roughness?: number;
  seed?: number;
}

export function SketchCard({
  children,
  className = '',
  variant = 'default',
  padding = 'md',
  tape,
  roughBorder = false,
  roughness = 1.15,
  seed = 7,
}: SketchCardProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!roughBorder || !containerRef.current || !svgRef.current) return;

    const container = containerRef.current;
    const svg = svgRef.current;

    const draw = () => {
      const { width, height } = container.getBoundingClientRect();
      if (width < 4 || height < 4) return;
      svg.setAttribute('width', `${width}`);
      svg.setAttribute('height', `${height}`);
      svg.innerHTML = '';

      const rc = rough.svg(svg);
      const rect = rc.rectangle(2, 2, Math.max(0, width - 4), Math.max(0, height - 4), {
        stroke: '#2b2927',
        strokeWidth: 1.7,
        roughness,
        bowing: 1.1,
        seed,
      });
      svg.appendChild(rect);
    };

    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(container);
    return () => observer.disconnect();
  }, [roughBorder, roughness, seed]);

  const classes = [
    'sketch-card',
    `sketch-card--${variant}`,
    `sketch-card--pad-${padding}`,
    roughBorder ? 'sketch-card--rough' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div ref={containerRef} className={classes}>
      {tape && <span className={`sketch-card__tape sketch-card__tape--${tape}`} aria-hidden="true" />}
      {roughBorder && <svg ref={svgRef} className="sketch-card__svg" aria-hidden="true" />}
      <div className="sketch-card__body">{children}</div>
    </div>
  );
}
