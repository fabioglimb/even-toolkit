import { cn } from '../utils/cn.js';

interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
}

/*
 * Pixel-art toggle switch using Even Realities SVG design.
 * Track: pixelated rounded rect, #232323 (on) / #E4E4E4 (off).
 * Knob: pixelated circle, always white, slides left↔right via CSS transition.
 * ViewBox: 36×24.
 */

const TRACK =
  'M30.75 3H33V4.5H34.5V6.75H36V17.25H34.5V19.5H33V21H30.75V22.5H5.25V21H3V19.5H1.5V17.25H0V6.75H1.5V4.5H3V3H5.25V1.5H30.75V3Z';

const KNOB =
  'M14.25 19.5H6.75V18H4.5V15.75H3V8.25H4.5V6H6.75V4.5H14.25V6H16.5V8.25H18V15.75H16.5V18H14.25V19.5Z';

function Toggle({ checked, onChange, disabled, className }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'inline-flex shrink-0 cursor-pointer items-center disabled:opacity-50 disabled:pointer-events-none',
        className,
      )}
    >
      <svg width={36} height={24} viewBox="0 0 36 24" fill="none">
        <path
          d={TRACK}
          style={{
            fill: checked ? '#232323' : '#E4E4E4',
            transition: 'fill 200ms ease',
          }}
        />
        <path
          d={KNOB}
          fill="white"
          style={{
            transform: checked ? 'translateX(15px)' : 'translateX(0)',
            transition: 'transform 200ms ease',
          }}
        />
      </svg>
    </button>
  );
}

export { Toggle };
export type { ToggleProps };
