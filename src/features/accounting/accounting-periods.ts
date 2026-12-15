import { formatShortDate } from '../../lib/format'
import { addMonths, formatDateKey, formatMonthLabel, pad2, toDateKey } from '../cash/cash-dates'
import type { AccountingPeriod, AccountingPeriodKind } from './accounting-types'

/**
 * Períodos del balance contable (Mes, Trimestre, Año o rango de fechas).
 *
 * Las claves `fromKey`/`toKey` son fechas locales `YYYY-MM-DD` inclusivas. Las
 * facturas se comparan por el día local de `issued_at` (timestamptz) y las
 * compras por `issued_on` (date), nunca con `toISOString()` para no correr un
 * día por el huso horario.
 */

export const ACCOUNTING_PERIOD_OPTIONS: { value: AccountingPeriodKind; label: string }[] = [
  { value: 'month', label: 'Mes' },
  { value: 'quarter', label: 'Trimestre' },
  { value: 'year', label: 'Año' },
  { value: 'custom', label: 'Rango de fechas' },
]

export const QUARTER_OPTIONS = [1, 2, 3, 4]

function parseDateKey(key: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key)

  if (!match) return new Date()

  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
}

function isDateKey(key: string | null | undefined): key is string {
  return Boolean(key && /^\d{4}-\d{2}-\d{2}$/.test(key))
}

/** Período que contiene la fecha de referencia (o el rango personalizado). */
export function buildAccountingPeriod(
  kind: AccountingPeriodKind,
  anchorKey: string,
  customFromKey?: string,
  customToKey?: string,
): AccountingPeriod {
  const anchor = parseDateKey(anchorKey)
  const year = anchor.getFullYear()
  const month = anchor.getMonth()

  if (kind === 'year') {
    return {
      kind,
      fromKey: `${year}-01-01`,
      toKey: `${year}-12-31`,
      label: `Año ${year}`,
      slug: String(year),
    }
  }

  if (kind === 'quarter') {
    const quarter = Math.floor(month / 3)
    const start = new Date(year, quarter * 3, 1)
    const end = new Date(year, quarter * 3 + 3, 0)

    return {
      kind,
      fromKey: toDateKey(start),
      toKey: toDateKey(end),
      label: `Trimestre ${quarter + 1} de ${year}`,
      slug: `${year}-T${quarter + 1}`,
    }
  }

  if (kind === 'custom') {
    const fallbackTo = toDateKey(anchor)
    let fromKey = isDateKey(customFromKey) ? customFromKey : fallbackTo
    let toKey = isDateKey(customToKey) ? customToKey : fallbackTo

    if (fromKey > toKey) [fromKey, toKey] = [toKey, fromKey]

    return {
      kind,
      fromKey,
      toKey,
      label: `${formatDateKey(fromKey)} – ${formatDateKey(toKey)}`,
      slug: `${fromKey}_${toKey}`,
    }
  }

  const start = new Date(year, month, 1)
  const end = new Date(year, month + 1, 0)

  return {
    kind: 'month',
    fromKey: toDateKey(start),
    toKey: toDateKey(end),
    label: formatMonthLabel(start),
    slug: `${year}-${pad2(month + 1)}`,
  }
}

/** Mueve la fecha de referencia un período hacia atrás (`-1`) o adelante (`1`). */
export function shiftAccountingAnchor(
  kind: AccountingPeriodKind,
  anchorKey: string,
  delta: number,
): string {
  if (kind === 'custom') return anchorKey

  const anchor = parseDateKey(anchorKey)

  if (kind === 'year') return toDateKey(new Date(anchor.getFullYear() + delta, anchor.getMonth(), 1))
  if (kind === 'quarter') return toDateKey(addMonths(new Date(anchor.getFullYear(), anchor.getMonth(), 1), delta * 3))

  return toDateKey(addMonths(new Date(anchor.getFullYear(), anchor.getMonth(), 1), delta))
}

/** `true` si la clave de día (`YYYY-MM-DD`) cae dentro del período (inclusive). */
export function isWithinAccountingPeriod(period: AccountingPeriod, dateKey: string): boolean {
  const key = dateKey.slice(0, 10)

  return key >= period.fromKey && key <= period.toKey
}

/** Trimestre (1–4) de la fecha de referencia, para el selector. */
export function getQuarterOfAnchor(anchorKey: string): number {
  return Math.floor(parseDateKey(anchorKey).getMonth() / 3) + 1
}

/** Año de la fecha de referencia, para el selector. */
export function getYearOfAnchor(anchorKey: string): number {
  return parseDateKey(anchorKey).getFullYear()
}

/** Fecha de referencia a partir de trimestre y año elegidos. */
export function buildQuarterAnchor(quarter: number, year: number): string {
  const safeQuarter = Math.min(4, Math.max(1, Math.trunc(quarter) || 1))
  const safeYear = Number.isFinite(year) ? Math.trunc(year) : new Date().getFullYear()

  return `${safeYear}-${pad2((safeQuarter - 1) * 3 + 1)}-01`
}

/** Fecha de referencia a partir de un año elegido (conserva el mes actual). */
export function buildYearAnchor(year: number, anchorKey: string): string {
  const anchor = parseDateKey(anchorKey)
  const safeYear = Number.isFinite(year) ? Math.trunc(year) : anchor.getFullYear()

  return `${safeYear}-${pad2(anchor.getMonth() + 1)}-01`
}

/** Sello de fecha y hora local para el balance impreso (`14/12/2026 09:35`). */
export function formatAccountingStamp(now: Date): string {
  return `${formatShortDate(toDateKey(now))} ${pad2(now.getHours())}:${pad2(now.getMinutes())}`
}
