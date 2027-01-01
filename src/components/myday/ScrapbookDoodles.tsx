export function StarburstGlyph({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M18 2L20.8 11.4L29.3 6.7L24.6 15.2L34 18L24.6 20.8L29.3 29.3L20.8 24.6L18 34L15.2 24.6L6.7 29.3L11.4 20.8L2 18L11.4 15.2L6.7 6.7L15.2 11.4L18 2Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function HandStarDoodle({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path
        d="M12 2.5C12.5 7.4 15.1 10.6 21.5 12C15.1 13.4 12.5 16.6 12 21.5C11.5 16.6 8.9 13.4 2.5 12C8.9 10.6 11.5 7.4 12 2.5Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function SquiggleUnderline({ className = 'w-32 h-3' }: { className?: string }) {
  return (
    <svg viewBox="0 0 140 12" fill="none" aria-hidden="true" className={className}>
      <path
        d="M2 8.5C14 2.5 24 11 36 6C48 1 58 10 70 6C82 2 92 10 104 5.5C116 1 126 9 138 5"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function LoopArrowDoodle({ className = 'w-10 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 44 26" fill="none" aria-hidden="true" className={className}>
      <path
        d="M3 18C12 18 18 14 20 8C21.5 3.5 16 2.5 14 7C12 12 20 17 39 14"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M33 9.5L40 14L34.5 20"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SparkleDots({ className = 'w-7 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 24" fill="none" aria-hidden="true" className={className}>
      <path
        d="M8 4L9.3 8.2L13.5 9.5L9.3 10.8L8 15L6.7 10.8L2.5 9.5L6.7 8.2L8 4Z"
        fill="currentColor"
      />
      <circle cx="22" cy="7" r="2.2" fill="currentColor" opacity="0.65" />
      <path
        d="M25 13L25.8 15.6L28.5 16.5L25.8 17.4L25 20L24.2 17.4L21.5 16.5L24.2 15.6L25 13Z"
        fill="currentColor"
        opacity="0.85"
      />
    </svg>
  );
}
