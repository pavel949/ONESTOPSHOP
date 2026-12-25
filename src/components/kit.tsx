import type {ReactNode} from 'react'

/** The shared set: one height, one radius, one border for every new form. Older screens move here as they are reworked. */
const base = 'inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-ctl px-5 text-center text-base font-semibold transition-colors disabled:cursor-default disabled:opacity-50 '
export const button = {
  primary: base + 'bg-brand text-white hover:bg-brand-hover',
  secondary: base + 'border border-line bg-white text-brand hover:border-brand',
  danger: base + 'border border-line bg-white text-danger hover:border-danger',
}
export const control = 'mt-1 block min-h-12 w-full min-w-0 rounded-ctl border border-line bg-white px-3.5 text-base text-ink disabled:opacity-60'
const chip = 'relative inline-flex min-h-11 cursor-pointer items-center rounded-ctl border border-line bg-white px-3.5 text-base font-medium text-ink transition-colors hover:border-brand '
  + 'has-checked:border-brand has-checked:bg-brand has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand has-disabled:opacity-50'

/** One choice, or several with `many`. Real radio buttons and checkboxes, so the keyboard and screen readers work by themselves. */
export function Chips<T extends string>({label, hidden, name, options, value, onChange, many, children}: {
  label: string; hidden?: boolean; name: string; options: readonly (readonly [T, string])[]; value: readonly T[]; onChange: (value: T) => void; many?: boolean; children?: ReactNode
}) {
  return <fieldset className="min-w-0">
    <legend className={hidden ? 'sr-only' : 'mb-2 text-base font-semibold text-ink'}>{label}</legend>
    <div className="flex flex-wrap gap-2">
      {options.map(([id, text]) => <label key={id} className={chip}>
        <input type={many ? 'checkbox' : 'radio'} name={name} value={id} checked={value.includes(id)} onChange={() => onChange(id)} className="absolute inset-0 m-0 size-full cursor-pointer opacity-0"/>
        <span className="tabular-nums">{text}</span>
      </label>)}
      {children}
    </div>
  </fieldset>
}

/** Facts in two columns: name on the left, value on the right. Empty values are left out. */
export function Rows({rows, className = ''}: {rows: readonly (readonly [string, ReactNode])[]; className?: string}) {
  return <dl className={'space-y-2.5 ' + className}>
    {rows.filter(([, value]) => value !== '' && value !== null && value !== undefined && value !== false).map(([name, value]) => <div key={name} className="flex items-baseline justify-between gap-4 text-base">
      <dt className="min-w-0 text-muted">{name}</dt>
      <dd className="min-w-[40%] text-right font-semibold tabular-nums text-ink break-words">{value}</dd>
    </div>)}
  </dl>
}

const tones = {wait: 'bg-ochre-50 text-ochre', info: 'bg-ocean-50 text-ink', done: 'bg-confirmed-50 text-confirmed', off: 'bg-mist text-ink'}
/** The answer first: what is happening and what comes next. */
export function StatusCard({tone, title, children}: {tone: keyof typeof tones; title: string; children?: ReactNode}) {
  return <div role="status" className={'rounded-card p-4 ' + tones[tone]}>
    <h1 className="text-panel">{title}</h1>
    {children && <div className="mt-1.5 text-base text-ink">{children}</div>}
  </div>
}

export function Stepper({label, value, min, max, onChange, less, more}: {label: string; value: number; min: number; max: number; onChange: (value: number) => void; less: string; more: string}) {
  const step = 'grid size-11 cursor-pointer place-items-center rounded-ctl border border-line bg-white text-xl font-semibold text-ink hover:border-brand disabled:cursor-default disabled:opacity-40'
  return <div role="group" aria-label={label} className="flex items-center justify-between gap-3">
    <span className="text-base font-semibold text-ink">{label}</span>
    <span className="flex items-center gap-3">
      <button type="button" className={step} aria-label={less} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
      <output className="min-w-8 text-center text-lg font-semibold tabular-nums">{value}</output>
      <button type="button" className={step} aria-label={more} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
    </span>
  </div>
}
