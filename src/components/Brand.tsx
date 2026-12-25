// The mark follows the text colour, so it stays readable on cream and on the navy footer.
export function Brand({ onDark = false }: { onDark?: boolean }) {
  return <span className={`inline-flex items-center gap-1 sm:gap-1.5 align-middle ${onDark ? 'text-white' : 'text-brand'}`}>
    <svg className="w-[1.25em] h-[1.25em]" width="28" height="28" viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <circle cx="20" cy="10.5" r="5.5" className="fill-gold" />
      <g stroke="currentColor" strokeLinecap="round">
        <path d="M5 6v14a15 15 0 0 0 30 0V6" strokeWidth="5.5" />
        <path d="M11.5 22q4.25-3.5 8.5 0t8.5 0" strokeWidth="3.2" />
      </g>
    </svg>
    <span>myUNO</span>
  </span>;
}
