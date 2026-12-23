export function Brand({onDark = false}: {onDark?: boolean}) {
  return <span className={'inline-flex items-center gap-1 sm:gap-1.5 align-middle ' + (onDark ? 'text-navy-ink' : 'text-brand')}>
    <img className="w-[1.25em] h-[1.25em]" width="28" height="28" src="/myuno.svg" alt="" />
    <span>myUNO</span>
  </span>;
}
