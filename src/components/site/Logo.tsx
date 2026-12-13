export function LeafMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        <path d="M32 6 C46 18 52 30 50 42 C48 52 40 57 32 57 C24 57 16 52 14 42 C12 30 18 18 32 6 Z" strokeWidth="3" />
        <path d="M32 10 V62" strokeWidth="2.6" />
        <path d="M32 24 L22 17 M32 24 L42 17 M32 34 L19 26 M32 34 L45 26 M32 44 L20 37 M32 44 L44 37" strokeWidth="2" />
      </g>
      <g fill="none" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.2">
        <path d="M8 30 C4 20 12 8 22 6" />
        <path d="M56 30 C60 20 52 8 42 6" />
        <path d="M6 40 C2 26 8 12 18 4" />
        <path d="M58 40 C62 26 56 12 46 4" />
      </g>
    </svg>
  );
}
