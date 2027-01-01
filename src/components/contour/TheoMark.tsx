/** The calendar and rice bowl from Theo's launcher, in the current surface colors. */
export function TheoMark({ size }: { size: number }) {
  return (
    <svg className="theo-mark" aria-hidden="true" width={size} height={size} viewBox="0 0 100 100"
      fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path fill="var(--mark-ink, var(--ic-ink))" d="M18 36Q18 27 27 27H73Q82 27 82 36V40H18Z" />
      <path stroke="var(--mark-fill, var(--primary))" strokeWidth="8" d="M35 20V34M65 20V34" />
      <path fill="var(--mark-fill, var(--primary))" d="M17 45H83C83 64 69 80 50 80C31 80 17 64 17 45Z" />
      <path stroke="var(--mark-check, var(--primary-foreground))" strokeWidth="7" d="M39 57L47 65L62 50" />
    </svg>
  );
}
