import { useMemo, useState } from 'react'
import {
  AlertCircle,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Printer,
  Receipt,
  RefreshCw,
  Scale,
} from 'lucide-react'
import { formatPYG } from '../../lib/format'
import { getTodayKey } from '../invoicing/invoicing-format'
import { EXPENSES_LIMIT, INVOICES_LIMIT } from '../invoicing/invoicing-service'
import {
  EXPENSE_SCOPE_LABELS,
  getIssuerName,
  getOccasionalCustomer,
  type ClinicTaxSettings,
  type ExpenseInvoice,
  type Invoice,
  type TaxIssuer,
} from '../invoicing/invoicing-types'
import { downloadPeriodSalesLedgerCsv, downloadPurchaseLedgerCsv } from './accounting-ledger-export'
import { computeAccountingBalance } from './accounting-metrics'
import {
  ACCOUNTING_PERIOD_OPTIONS,
  QUARTER_OPTIONS,
  buildAccountingPeriod,
  buildQuarterAnchor,
  buildYearAnchor,
  formatAccountingStamp,
  getQuarterOfAnchor,
  getYearOfAnchor,
  shiftAccountingAnchor,
} from './accounting-periods'
import type { AccountingPeriodKind } from './accounting-types'
import { AccountingPrintModal } from './AccountingPrintModal'

type AccountingBalanceViewProps = {
  invoices: Invoice[]
  expenses: ExpenseInvoice[]
  issuers: TaxIssuer[]
  settings: ClinicTaxSettings | null
  isLoading: boolean
  error: string | null
  onReload: () => void
}

const INPUT_CLASS =
  'w-full rounded-xl border border-slate-300 bg-white/85 px-3 py-2.5 text-sm text-slate-900 shadow-sm transition-colors placeholder:text-slate-400 focus:border-brand-500 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500'

const LABEL_CLASS = 'mb-1 block text-sm font-medium text-slate-700'

const PRIMARY_BUTTON_CLASS =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-brand-500 px-4 py-2.5 text-sm font-semibold text-ink-950 shadow-sm shadow-brand-500/30 ring-1 ring-brand-600/25 transition-colors hover:bg-brand-400 disabled:cursor-not-allowed disabled:opacity-70'

const SECONDARY_BUTTON_CLASS =
  'inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white/85 px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50'

function SummaryRow({
  label,
  hint,
  value,
  tone = 'neutral',
}: {
  label: string
  hint?: string
  value: string
  tone?: 'neutral' | 'muted'
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className={tone === 'muted' ? 'text-slate-500' : 'text-slate-700'}>
        {label}
        {hint ? <span className="ml-1 text-xs text-slate-400">{hint}</span> : null}
      </dt>
      <dd
        className={`shrink-0 font-mono tabular-nums ${
          tone === 'muted' ? 'text-slate-500' : 'text-slate-900'
        }`}
      >
        {value}
      </dd>
    </div>
  )
}

/**
 * Tablero contable del consultorio (Modo Contable Paraguay · DNIT).
 *
 * Toma las facturas emitidas y las compras/gastos ya cargados por el libro de
 * facturación y arma, para el emisor elegido o el consolidado de la clínica:
 * - Estado de Resultados: ingresos − compras directas = margen bruto; menos
 *   compras indirectas propias y el prorrateo de gastos compartidos
 *   (`shared_expense_share_pct`) = resultado neto.
 * - Resumen fiscal de IVA (borrador Form. 120): débito − crédito.
 * - Desglose por categoría y exportaciones CSV (libros de compras y ventas) y
 *   balance A4 imprimible para el contador.
 */
export function AccountingBalanceView({
  invoices,
  expenses,
  issuers,
  settings,
  isLoading,
  error,
  onReload,
}: AccountingBalanceViewProps) {
  const todayKey = useMemo(() => getTodayKey(), [])

  const [issuerId, setIssuerId] = useState('')
  const [periodKind, setPeriodKind] = useState<AccountingPeriodKind>('month')
  const [anchorKey, setAnchorKey] = useState(todayKey)
  const [customFrom, setCustomFrom] = useState(`${todayKey.slice(0, 7)}-01`)
  const [customTo, setCustomTo] = useState(todayKey)
  const [showPrint, setShowPrint] = useState(false)
  const [printStamp, setPrintStamp] = useState('')

  const period = useMemo(
    () => buildAccountingPeriod(periodKind, anchorKey, customFrom, customTo),
    [periodKind, anchorKey, customFrom, customTo],
  )

  const balance = useMemo(
    () =>
      computeAccountingBalance({
        period,
        invoices,
        expenses,
        issuers,
        issuerId: issuerId || null,
        clinicSettings: settings,
      }),
    [period, invoices, expenses, issuers, issuerId, settings],
  )

  const selectedIssuer = issuerId ? (issuers.find((item) => item.id === issuerId) ?? null) : null
  const monthValue = anchorKey.slice(0, 7)
  const quarter = getQuarterOfAnchor(anchorKey)
  const year = getYearOfAnchor(anchorKey)
  const occasionalRuc = getOccasionalCustomer(settings).ruc

  const hasRowsAtCap = invoices.length >= INVOICES_LIMIT || expenses.length >= EXPENSES_LIMIT
  const vatFavor = balance.vat.balance < 0

  function handleExportPurchases() {
    downloadPurchaseLedgerCsv(balance)
  }

  function handleExportSales() {
    downloadPeriodSalesLedgerCsv(balance, { occasionalRuc })
  }

  if (error) {
    return (
      <div
        role="alert"
        className="flex flex-col items-center rounded-2xl border border-slate-200/80 bg-white/85 px-6 py-14 text-center shadow-card backdrop-blur-md"
      >
        <span className="flex size-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
          <AlertCircle className="size-7" aria-hidden="true" />
        </span>
        <h2 className="mt-4 text-sm font-semibold text-slate-900">
          No pudimos cargar los datos contables
        </h2>
        <p className="mt-1 max-w-md text-sm leading-relaxed text-slate-500">{error}</p>
        <button type="button" onClick={onReload} className={`mt-5 ${PRIMARY_BUTTON_CLASS}`}>
          <RefreshCw className="size-4" aria-hidden="true" />
          Reintentar
        </button>
      </div>
    )
  }

  if (isLoading && invoices.length === 0 && expenses.length === 0) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex flex-col items-center gap-3 rounded-2xl border border-slate-200/80 bg-white/85 px-6 py-20 text-center shadow-card"
      >
        <Loader2 className="size-6 animate-spin text-brand-600" aria-hidden="true" />
        <p className="text-sm text-slate-500">Calculando el balance contable…</p>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <section
        aria-label="Balance contable"
        aria-busy={isLoading}
        className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/85 shadow-card backdrop-blur-md"
      >
        <div className="border-b border-slate-200 px-4 py-4 sm:px-5">
          <div className="grid gap-3 lg:grid-cols-3">
            <div>
              <label htmlFor="accounting-issuer" className={LABEL_CLASS}>
                Doctor / Emisor
              </label>
              <select
                id="accounting-issuer"
                value={issuerId}
                onChange={(event) => setIssuerId(event.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Consolidado Clínica (todos los emisores)</option>
                {issuers.map((issuer) => (
                  <option key={issuer.id} value={issuer.id}>
                    {getIssuerName(issuer)} · RUC {issuer.ruc}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="accounting-period-kind" className={LABEL_CLASS}>
                Período
              </label>
              <select
                id="accounting-period-kind"
                value={periodKind}
                onChange={(event) => setPeriodKind(event.target.value as AccountingPeriodKind)}
                className={INPUT_CLASS}
              >
                {ACCOUNTING_PERIOD_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-slate-700">
                  {periodKind === 'custom' ? 'Rango de fechas' : 'Fecha de referencia'}
                </span>
                {periodKind !== 'custom' && (
                  <span className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setAnchorKey(shiftAccountingAnchor(periodKind, anchorKey, -1))}
                      aria-label="Período anterior"
                      title="Período anterior"
                      className="rounded-lg border border-slate-300 bg-white/85 p-1 text-slate-500 transition-colors hover:bg-slate-50 hover:text-brand-700"
                    >
                      <ChevronLeft className="size-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setAnchorKey(shiftAccountingAnchor(periodKind, anchorKey, 1))}
                      aria-label="Período siguiente"
                      title="Período siguiente"
                      className="rounded-lg border border-slate-300 bg-white/85 p-1 text-slate-500 transition-colors hover:bg-slate-50 hover:text-brand-700"
                    >
                      <ChevronRight className="size-4" aria-hidden="true" />
                    </button>
                  </span>
                )}
              </div>

              {periodKind === 'month' && (
                <input
                  type="month"
                  aria-label="Mes del balance"
                  value={monthValue}
                  onChange={(event) => {
                    if (/^\d{4}-\d{2}$/.test(event.target.value)) {
                      setAnchorKey(`${event.target.value}-01`)
                    }
                  }}
                  className={INPUT_CLASS}
                />
              )}

              {periodKind === 'quarter' && (
                <div className="grid grid-cols-2 gap-2">
                  <select
                    aria-label="Trimestre del balance"
                    value={quarter}
                    onChange={(event) =>
                      setAnchorKey(buildQuarterAnchor(Number(event.target.value), year))
                    }
                    className={INPUT_CLASS}
                  >
                    {QUARTER_OPTIONS.map((value) => (
                      <option key={value} value={value}>
                        Trimestre {value}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    aria-label="Año del trimestre"
                    min={2000}
                    max={2100}
                    value={year}
                    onChange={(event) => {
                      const nextYear = Number(event.target.value)

                      if (Number.isFinite(nextYear) && nextYear >= 2000 && nextYear <= 2100) {
                        setAnchorKey(buildQuarterAnchor(quarter, nextYear))
                      }
                    }}
                    className={INPUT_CLASS}
                  />
                </div>
              )}

              {periodKind === 'year' && (
                <input
                  type="number"
                  aria-label="Año del balance"
                  min={2000}
                  max={2100}
                  value={year}
                  onChange={(event) => {
                    const nextYear = Number(event.target.value)

                    if (Number.isFinite(nextYear) && nextYear >= 2000 && nextYear <= 2100) {
                      setAnchorKey(buildYearAnchor(nextYear, anchorKey))
                    }
                  }}
                  className={INPUT_CLASS}
                />
              )}

              {periodKind === 'custom' && (
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    aria-label="Desde"
                    value={customFrom}
                    max={customTo}
                    onChange={(event) => setCustomFrom(event.target.value)}
                    className={INPUT_CLASS}
                  />
                  <input
                    type="date"
                    aria-label="Hasta"
                    value={customTo}
                    min={customFrom}
                    onChange={(event) => setCustomTo(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              )}

              <p className="mt-1 text-xs text-slate-400">
                Período: <span className="font-medium text-slate-600">{period.label}</span>
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportPurchases}
              disabled={balance.expenseRows.length === 0}
              title="Libro de compras del período para Excel / Marangatu RG 90"
              className={SECONDARY_BUTTON_CLASS}
            >
              <Download className="size-4" aria-hidden="true" />
              Exportar Libro de Compras (CSV)
            </button>
            <button
              type="button"
              onClick={handleExportSales}
              disabled={balance.invoiceRows.length === 0}
              title="Libro de ventas del período para Excel / Marangatu"
              className={SECONDARY_BUTTON_CLASS}
            >
              <Download className="size-4" aria-hidden="true" />
              Exportar Libro de Ventas (CSV)
            </button>
            <button
              type="button"
              onClick={() => {
                setPrintStamp(formatAccountingStamp(new Date()))
                setShowPrint(true)
              }}
              className={PRIMARY_BUTTON_CLASS}
            >
              <Printer className="size-4" aria-hidden="true" />
              Imprimir Balance A4
            </button>
            <button
              type="button"
              onClick={onReload}
              disabled={isLoading}
              title="Recargar facturas y gastos"
              className={SECONDARY_BUTTON_CLASS}
            >
              <RefreshCw
                className={`size-4 ${isLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Actualizar
            </button>
          </div>

          <div className="mt-3 space-y-1 text-xs leading-relaxed text-slate-500">
            <p className="flex items-start gap-1.5">
              <CalendarRange className="mt-0.5 size-3.5 shrink-0 text-slate-400" aria-hidden="true" />
              <span>
                {selectedIssuer ? (
                  <>
                    Balance individual de{' '}
                    <span className="font-semibold text-slate-700">
                      {selectedIssuer.display_name}
                    </span>
                    : se descuentan sus compras propias y su participación del{' '}
                    <span className="font-semibold text-slate-700">
                      {selectedIssuer.shared_expense_share_pct} %
                    </span>{' '}
                    en los gastos compartidos de la clínica (se configura en Configuración →
                    Emisores).
                  </>
                ) : (
                  <>
                    Consolidado de la clínica: ingresos y gastos de todos los emisores al 100 %, sin
                    prorrateo.
                  </>
                )}
              </span>
            </p>
            {hasRowsAtCap && (
              <p className="flex items-start gap-1.5 text-amber-700">
                <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Se alcanzó el tope de filas cargadas ({INVOICES_LIMIT} facturas /{' '}
                  {EXPENSES_LIMIT} gastos): en períodos muy largos el balance puede quedar
                  incompleto.
                </span>
              </p>
            )}
          </div>
        </div>

        <div className="grid gap-4 p-4 sm:p-5 lg:grid-cols-2">
          <article className="rounded-2xl border border-slate-200 bg-white/80 p-4">
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <Scale className="size-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Estado de Resultados</h2>
                <p className="text-xs text-slate-500">Balance operativo · {period.label}</p>
              </div>
            </div>

            <dl className="mt-4 space-y-2.5 text-sm">
              <SummaryRow
                label="Ingresos facturados"
                hint={`(${balance.revenue.invoiceCount} factura${
                  balance.revenue.invoiceCount === 1 ? '' : 's'
                })`}
                value={formatPYG(balance.revenue.total)}
              />
              <SummaryRow
                label="(−) Compras directas del rubro"
                hint={
                  balance.directPurchases.sharedProrated > 0
                    ? `(incluye ${formatPYG(balance.directPurchases.sharedProrated)} compartidas)`
                    : `(${balance.directPurchases.count} compra${
                        balance.directPurchases.count === 1 ? '' : 's'
                      })`
                }
                value={formatPYG(-balance.directPurchases.total)}
              />
              <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2 ring-1 ring-slate-200">
                <dt className="font-semibold text-slate-900">= Margen bruto</dt>
                <dd className="shrink-0 font-mono font-semibold tabular-nums text-slate-900">
                  {formatPYG(balance.grossMargin)}
                </dd>
              </div>
              <SummaryRow
                label="(−) Compras indirectas propias"
                value={formatPYG(-balance.indirectPurchases.own)}
              />
              {balance.indirectPurchases.sharedProrated > 0 && (
                <SummaryRow
                  label={
                    selectedIssuer
                      ? `(−) Prorrateo gastos compartidos (${balance.sharePct} %)`
                      : '(−) Gastos compartidos de la clínica (100 %)'
                  }
                  hint={`sobre ${formatPYG(balance.sharedPurchasesTotal)}`}
                  value={formatPYG(-balance.indirectPurchases.sharedProrated)}
                />
              )}
              <div
                className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 ring-1 ${
                  balance.netResult >= 0
                    ? 'bg-emerald-50 ring-emerald-200'
                    : 'bg-rose-50 ring-rose-200'
                }`}
              >
                <dt
                  className={`font-semibold ${
                    balance.netResult >= 0 ? 'text-emerald-900' : 'text-rose-900'
                  }`}
                >
                  Resultado neto {balance.netResult >= 0 ? '(ganancia)' : '(pérdida)'}
                </dt>
                <dd
                  className={`shrink-0 font-mono text-base font-bold tabular-nums ${
                    balance.netResult >= 0 ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {formatPYG(balance.netResult)}
                </dd>
              </div>
            </dl>

            <p className="mt-3 text-[11px] leading-relaxed text-slate-400">
              {balance.expenseCount} compra{balance.expenseCount === 1 ? '' : 's'} incluida
              {balance.expenseCount === 1 ? '' : 's'} · {balance.deductibleCount} con IVA crédito.
              {selectedIssuer && balance.sharePct === 0
                ? ' Participación en gastos compartidos: 0 % (no se prorratean gastos comunes).'
                : ''}
            </p>
          </article>

          <article className="rounded-2xl border border-slate-200 bg-white/80 p-4">
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
                <Receipt className="size-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Resumen Fiscal de IVA</h2>
                <p className="text-xs text-slate-500">Borrador Form. 120 DNIT · {period.label}</p>
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wide text-slate-500">
                    <th scope="col" className="py-1.5 text-left font-semibold">
                      Concepto
                    </th>
                    <th scope="col" className="py-1.5 text-right font-semibold">
                      IVA 10 %
                    </th>
                    <th scope="col" className="py-1.5 text-right font-semibold">
                      IVA 5 %
                    </th>
                    <th scope="col" className="py-1.5 text-right font-semibold">
                      Total
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="py-2 pr-3 text-slate-700">IVA Débito Fiscal (ventas)</td>
                    <td className="whitespace-nowrap py-2 text-right font-mono tabular-nums text-slate-900">
                      {formatPYG(balance.vat.debitIva10)}
                    </td>
                    <td className="whitespace-nowrap py-2 text-right font-mono tabular-nums text-slate-900">
                      {formatPYG(balance.vat.debitIva5)}
                    </td>
                    <td className="whitespace-nowrap py-2 text-right font-mono font-semibold tabular-nums text-slate-900">
                      {formatPYG(balance.vat.debitTotal)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 text-slate-700">
                      (−) IVA Crédito Fiscal (compras deducibles)
                    </td>
                    <td className="whitespace-nowrap py-2 text-right font-mono tabular-nums text-slate-900">
                      {formatPYG(balance.vat.creditIva10)}
                    </td>
                    <td className="whitespace-nowrap py-2 text-right font-mono tabular-nums text-slate-900">
                      {formatPYG(balance.vat.creditIva5)}
                    </td>
                    <td className="whitespace-nowrap py-2 text-right font-mono font-semibold tabular-nums text-slate-900">
                      {formatPYG(balance.vat.creditTotal)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div
              className={`mt-3 flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 ring-1 ${
                vatFavor ? 'bg-emerald-50 ring-emerald-200' : 'bg-slate-50 ring-slate-200'
              }`}
            >
              <span
                className={`text-sm font-semibold ${
                  vatFavor ? 'text-emerald-900' : 'text-slate-900'
                }`}
              >
                {vatFavor ? 'Saldo a favor (arrastre)' : 'IVA a pagar'}
              </span>
              <span
                className={`font-mono text-base font-bold tabular-nums ${
                  vatFavor ? 'text-emerald-700' : 'text-slate-900'
                }`}
              >
                {formatPYG(Math.abs(balance.vat.balance))}
              </span>
            </div>

            <p className="mt-3 text-[11px] leading-relaxed text-slate-400">
              El crédito toma solo comprobantes fiscales legales (factura, autofactura, exterior)
              marcados como deducibles. En un balance individual los gastos compartidos prorratean
              también su IVA crédito según la participación del emisor.
            </p>
          </article>
        </div>

        <article className="mx-4 mb-4 rounded-2xl border border-slate-200 bg-white/80 p-4 sm:mx-5 sm:mb-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Gastos por categoría</h2>
              <p className="text-xs text-slate-500">
                {balance.categories.length === 0
                  ? 'Sin gastos en el período'
                  : `${balance.categories.length} categoría${
                      balance.categories.length === 1 ? '' : 's'
                    } · ordenadas de mayor a menor`}
              </p>
            </div>
            <p className="text-xs text-slate-500">
              Total:{' '}
              <span className="font-mono font-semibold tabular-nums text-slate-900">
                {formatPYG(balance.directPurchases.total + balance.indirectPurchases.total)}
              </span>
            </p>
          </div>

          {balance.categories.length === 0 ? (
            <p className="mt-4 rounded-xl bg-slate-50 px-3 py-4 text-sm text-slate-500 ring-1 ring-slate-200">
              No hay compras registradas para este emisor y período. Cargalas desde la pestaña
              «Gastos» para ver el desglose y el IVA crédito.
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {balance.categories.map((row) => (
                <li key={row.category}>
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ring-1 ${
                          row.scope === 'direct'
                            ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                            : 'bg-slate-100 text-slate-600 ring-slate-200'
                        }`}
                      >
                        {EXPENSE_SCOPE_LABELS[row.scope]}
                      </span>
                      <span className="truncate text-sm text-slate-700">{row.label}</span>
                    </div>
                    <div className="shrink-0 text-right">
                      <span className="font-mono text-sm tabular-nums text-slate-900">
                        {formatPYG(row.total)}
                      </span>
                      <span className="ml-2 inline-block w-11 text-right font-mono text-[11px] tabular-nums text-slate-400">
                        {row.sharePct.toFixed(1)} %
                      </span>
                    </div>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${
                        row.scope === 'direct' ? 'bg-emerald-500' : 'bg-slate-400'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(0, row.sharePct))}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </article>
      </section>

      <p className="text-xs leading-relaxed text-slate-400">
        El balance se calcula sobre las facturas emitidas y las compras cargadas en esta pantalla
        (hasta {INVOICES_LIMIT} facturas y {EXPENSES_LIMIT} gastos recientes). Los importes están en
        guaraníes con IVA incluido; el IVA se despeja con los divisores de la SET (10 % ÷ 11, 5 % ÷
        21) y el crédito solo computa comprobantes fiscales legales deducibles.
      </p>

      {showPrint && (
        <AccountingPrintModal
          balance={balance}
          generatedAt={printStamp}
          onClose={() => setShowPrint(false)}
        />
      )}
    </div>
  )
}






