import type { CSSProperties } from 'react';

export type SvgMaskTone = 'primary' | 'secondary' | 'accent' | 'on-accent' | 'tile';

type SvgMaskIconProps = {
  src: string;
  className?: string;
  tone?: SvgMaskTone;
  label?: string;
};

/**
 * Render a same-origin SVG as a CSS alpha mask.
 * The SVG supplies geometry only; the single site palette supplies its colour.
 * Keep this component for monochrome interface symbols and monochrome interface marks.
 */
export function SvgMaskIcon({
  src,
  className = '',
  tone = 'primary',
  label,
}: SvgMaskIconProps) {
  const style = {
    '--svg-mask-source': `url("${src}")`,
  } as CSSProperties;

  return (
    <span
      className={`svg-mask-icon${className ? ` ${className}` : ''}`}
      data-tone={tone}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={style}
    />
  );
}
