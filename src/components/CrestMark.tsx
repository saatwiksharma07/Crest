interface CrestMarkProps {
  size?: number;
  className?: string;
}

export function CrestMark({ size = 18, className }: CrestMarkProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="17.4" cy="6.9" r="3.1" fill="var(--accent)" />
      <path
        d="M3.1 19.4 9.35 8.7l3.2 5.15 2.35-3.55 5.9 9.1H3.1Z"
        fill="rgba(247,243,234,0.92)"
      />
      <path
        d="m9.35 8.7 3.2 5.15 1.1-1.65 1.9 7.2h-9.1l2.9-5.05Z"
        fill="rgba(9,12,16,0.22)"
      />
    </svg>
  );
}
