import {useId, useState} from 'react'
import {useLanguage} from '../i18n'
import {Chips} from './kit'

const SHOWN = 6

/** One question of the filter window. Every answer is in sight; a long list opens in place with «Ещё N». */
export function FilterOptions<T extends string>({title, items, values, change, single, any}: {
  key?: string; title: string; items: readonly (readonly [T, string])[]; values: readonly T[]; change: (next: T[]) => void
  /** One answer instead of several. */
  single?: boolean
  /** Name of the answer «no matter». Left out when the first item already says it. */
  any?: string
}) {
  const {t} = useLanguage()
  const name = useId()
  const [all, setAll] = useState(false)
  const options = [...new Map(items)] as [T, string][]
  if (options.length < 2 && !values.length) return null
  const long = options.length > SHOWN + 1
  const shown = long && !all ? options.filter(([id], i) => i < SHOWN || values.includes(id)) : options
  const none = '' as T
  return <Chips<T> label={title} name={name} many={!single}
    options={any === undefined ? shown : [[none, any], ...shown]}
    value={values.length ? values : [none]}
    onChange={(id) => change(id === none ? [] : single ? [id] : values.includes(id) ? values.filter((v) => v !== id) : [...values, id])}>
    {long && shown.length < options.length && <button type="button" onClick={() => setAll(true)}
      className="inline-flex min-h-11 cursor-pointer items-center px-2 text-base font-semibold text-brand underline underline-offset-4">
      {t('Ещё', 'More')} {options.length - shown.length}
    </button>}
  </Chips>
}

/** Yes-or-no conditions side by side. */
type Check = readonly [label: string, on: boolean, set: (on: boolean) => void]
export function FilterChecks({title, items}: {title: string; items: (Check | false | undefined)[]}) {
  const name = useId()
  const rows = items.filter((row): row is Check => !!row)
  if (!rows.length) return null
  return <Chips label={title} name={name} many options={rows.map(([label], i) => [String(i), label] as const)}
    value={rows.flatMap(([, on], i) => on ? [String(i)] : [])} onChange={(i) => { const [, on, set] = rows[Number(i)]; set(!on) }}/>
}
