import { useId } from "react";

/** Same UHealth cross-and-leaf mark as the Sarah Chen reference dashboard. */
export function UHealthLogo({ size = 36 }: { size?: number }): React.ReactElement {
  const maskId = useId();
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} fill="currentColor" aria-hidden="true">
      <defs>
        <mask id={maskId}>
          <rect width="48" height="48" fill="#fff" />
          <path d="M16.5 31.5C15.5 21.5 22 15.5 32 16c.5 10-5.5 17-15.5 15.5Z" fill="#000" />
          <path
            d="M18 30c4-5 8-8.5 12.5-11.5"
            fill="none"
            stroke="#fff"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </mask>
      </defs>
      <g mask={`url(#${maskId})`}>
        <rect x="17" y="2" width="14" height="44" rx="5" />
        <rect x="2" y="17" width="44" height="14" rx="5" />
      </g>
    </svg>
  );
}
