import { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Plus,
  Receipt,
  RefreshCw,
  SearchX,
  X,
} from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { formatPYG } from '../lib/format'
import { AccountingBalanceView } from '../features/accounting/AccountingBalanceView'
import { CancelInvoiceModal } from '../features/invoicing/CancelInvoiceModal'
import { ExpenseInvoiceFormModal } from '../features/invoicing/ExpenseInvoiceFormModal'
import { ExpensesTable } from '../features/invoicing/ExpensesTable'
import { InvoiceFormModal, type InvoiceSeed } from '../features/invoicing/InvoiceFormModal'
import { InvoicePaymentModal } from '../features/invoicing/InvoicePaymentModal'
import { InvoicePrintModal } from '../features/invoicing/InvoicePrintModal'
import { InvoicingSettings } from '../features/invoicing/InvoicingSettings'
import { InvoicesTable } from '../features/invoicing/InvoicesTable'
import { deleteExpenseInvoice } from '../features/invoicing/invoicing-service'
import {
  EXPENSE_DOCUMENT_TYPE_LABELS,
  expenseDocumentAllowsIvaCredit,
  getExpenseCategoryLabel,
  getInvoiceBalance,
  getIssuerName,
  getOccasionalCustomer,
  isSharedExpense,
  type ExpenseInvoice,
  type Invoice,
} from '../features/invoicing/invoicing-types'
import {
  downloadSalesLedgerCsv,
  downloadSalesLedgerExcel,
} from '../features/invoicing/sales-ledger-export'
import { useInvoiceLedger } from '../features/invoicing/useInvoiceLedger'
import { useInvoicing } from '../features/invoicing/useInvoicing'
import { getPatientFullName } from '../features/patients/patient-types'
import { usePatients } from '../features/patients/usePatients'
import { useAssistantPatient } from '../features/voice-assistant/assistant-context'

type LedgerTab = 'invoices' | 'expenses' | 'accounting' | 'settings'

const TABS: { value: LedgerTab; label: string }[] = [
  { value: 'invoices', label: 'Facturas' },
  { value: 'expenses', label: 'Gastos' },
  { value: 'accounting', label: 'Contabilidad / Balance' },
  { value: 'settings', label: 'Configuración' },
]

/** Tipo de compra del filtro de gastos: ámbito o gastos compartidos. */
type ExpenseTypeFilter = 'all' | 'direct' | 'indirect' | 'shared'

const PRIMARY_BUTTON_CLASS =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-brand-500 px-4 py-2.5 text-sm font-semibold text-ink-950 shadow-sm shadow-brand-500/30 ring-1 ring-brand-600/25 transition-colors hover:bg-brand-400 disabled:cursor-not-allowed disabled:opacity-70'

const SECONDARY_BUTTON_CLASS =
  'inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white/85 px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50'

const INPUT_CLASS =
  'w-full rounded-xl border border-slate-300 bg-white/85 px-3 py-2.5 text-sm text-slate-900 shadow-sm transition-colors placeholder:text-slate-400 focus:border-brand-500'

/**
 * Facturación y gastos del consultorio.
 *
 * Tres pestañas:
 * - Facturas: libro de comprobantes emitidos (con anulación y motivo).
 * - Gastos: facturas de compra/insumos, editables y borrables.
 * - Configuración: modo operativo (multi-emisor o empresa única), emisores y
 *   timbrados de la SET.
 *
 * El número de factura lo resuelve la base al emitir; acá se ve el resultado.
 */
export default function InvoicingPage() {
  const { patients, isLoading: isPatientsLoading } = usePatients()
  const invoicing = useInvoicing()
  const ledger = useInvoiceLedger()

  const [tab, setTab] = useState<LedgerTab>('invoices')
  const [invoiceQuery, setInvoiceQuery] = useState('')
  const [expenseQuery, setExpenseQuery] = useState('')
  const [issueSeed, setIssueSeed] = useState<InvoiceSeed | null>(null)
  const [expenseModal, setExpenseModal] = useState<{ expense: ExpenseInvoice | null } | null>(null)
  const [cancelTarget, setCancelTarget] = useState<Invoice | null>(null)
  const [paymentTarget, setPaymentTarget] = useState<Invoice | null>(null)
  const [printTarget, setPrintTarget] = useState<Invoice | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<ExpenseInvoice | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  // Filtros contables del listado de compras/gastos.
  const [expenseIssuerFilter, setExpenseIssuerFilter] = useState('all')
  const [expenseTypeFilter, setExpenseTypeFilter] = useState<ExpenseTypeFilter>('all')
  const [expenseMonth, setExpenseMonth] = useState('')
  const [onlyDeductible, setOnlyDeductible] = useState(false)

  const { setActivePatient } = useAssistantPatient()
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedPatientId = searchParams.get('paciente')
  const shouldIssue = searchParams.get('emitir') === '1'

  // El copiloto abre la emisión con el paciente cargado
  // (`/facturacion?paciente=<id>&emitir=1`); el tablero usa `/facturacion?emitir=1`
  // para una factura en blanco.
  useEffect(() => {
    if (!shouldIssue) return
    // El modal precarga razón social y RUC: esperamos el listado de pacientes.
    if (requestedPatientId && isPatientsLoading) return

    const target = requestedPatientId
      ? (patients.find((patient) => patient.id === requestedPatientId) ?? null)
      : null

    // Precargar la emisión desde el enlace profundo del copiloto o del tablero.
    // oxlint-disable-next-line react/set-state-in-effect
    setIssueSeed(
      requestedPatientId
        ? {
            patientId: requestedPatientId,
            patientName: target ? getPatientFullName(target) : null,
          }
        : {},
    )

    if (target) setActivePatient(target)

    setSearchParams({}, { replace: true })
  }, [
    isPatientsLoading,
    patients,
    requestedPatientId,
    setActivePatient,
    setSearchParams,
    shouldIssue,
  ])

  /** RUC genérico del consumidor final (Configuración → Cliente ocasional). */
  const occasionalRuc = useMemo(
    () => getOccasionalCustomer(invoicing.settings).ruc,
    [invoicing.settings],
  )

  const visibleInvoices = useMemo(() => {
    const term = invoiceQuery.trim().toLowerCase()

    if (!term) return ledger.invoices

    return ledger.invoices.filter((invoice) =>
      [
        invoice.invoice_number,
        invoice.customer_name,
        invoice.customer_ruc ?? '',
        invoice.issuer?.display_name ?? '',
        invoice.timbrado_number,
      ]
        .join(' ')
        .toLowerCase()
        .includes(term),
    )
  }, [invoiceQuery, ledger.invoices])

  const visibleExpenses = useMemo(() => {
    const term = expenseQuery.trim().toLowerCase()

    return ledger.expenses.filter((expense) => {
      if (expenseMonth && !expense.issued_on.startsWith(expenseMonth)) return false

      if (expenseTypeFilter === 'direct' && expense.expense_scope !== 'direct') return false
      if (expenseTypeFilter === 'indirect' && expense.expense_scope !== 'indirect') return false
      if (expenseTypeFilter === 'shared' && !isSharedExpense(expense)) return false

      if (expenseIssuerFilter === 'shared' && !isSharedExpense(expense)) return false
      if (
        expenseIssuerFilter !== 'all' &&
        expenseIssuerFilter !== 'shared' &&
        expense.attributed_issuer_id !== expenseIssuerFilter
      ) {
        return false
      }

      if (
        onlyDeductible &&
        !(expense.deductible_iva && expenseDocumentAllowsIvaCredit(expense.document_type))
      ) {
        return false
      }

      if (!term) return true

      return [
        expense.supplier_name,
        expense.supplier_ruc ?? '',
        expense.invoice_number,
        expense.expense_kind ?? '',
        getExpenseCategoryLabel(expense.expense_category),
        EXPENSE_DOCUMENT_TYPE_LABELS[expense.document_type],
        expense.attributed_issuer?.display_name ?? '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(term)
    })
  }, [
    expenseIssuerFilter,
    expenseMonth,
    expenseQuery,
    expenseTypeFilter,
    ledger.expenses,
    onlyDeductible,
  ])

  const expenseFiltersActive =
    expenseIssuerFilter !== 'all' ||
    expenseTypeFilter !== 'all' ||
    expenseMonth !== '' ||
    onlyDeductible

  const visibleExpensesTotal = useMemo(
    () => visibleExpenses.reduce((total, expense) => total + expense.total, 0),
    [visibleExpenses],
  )

  const issuedTotal = useMemo(
    () =>
      ledger.invoices
        .filter((invoice) => invoice.status === 'issued')
        .reduce((total, invoice) => total + invoice.total, 0),
    [ledger.invoices],
  )

  /** Saldo pendiente de cobro de las facturas vigentes. */
  const pendingTotal = useMemo(
    () =>
      ledger.invoices
        .filter((invoice) => invoice.status === 'issued')
        .reduce((total, invoice) => total + getInvoiceBalance(invoice), 0),
    [ledger.invoices],
  )

  function handleIssued(invoice: Invoice) {
    ledger.addInvoice(invoice)
    setIssueSeed(null)
    setTab('invoices')
    setNotice(`Factura ${invoice.invoice_number} emitida por ${formatPYG(invoice.total)}.`)
    // Después de emitir se abre la vista previa: el emisor decide si es KuDE,
    // A4, caída sobre preimpreso o solo un recibo (talonario manual).
    setPrintTarget(invoice)
  }

  function handleCancelled(invoice: Invoice) {
    ledger.replaceInvoice(invoice)
    setCancelTarget(null)
    setNotice(`Factura ${invoice.invoice_number} anulada.`)
  }

  function handlePaymentRegistered(invoice: Invoice) {
    ledger.replaceInvoice(invoice)
    setPaymentTarget(null)
    setNotice(
      `Cobro registrado en la factura ${invoice.invoice_number}. Saldo ${formatPYG(
        getInvoiceBalance(invoice),
      )}.`,
    )
  }

  function handleExpenseSaved(expense: ExpenseInvoice) {
    const exists = ledger.expenses.some((item) => item.id === expense.id)

    if (exists) ledger.replaceExpense(expense)
    else ledger.addExpense(expense)

    setExpenseModal(null)
    setNotice(
      exists ? 'Gasto actualizado.' : `Gasto de ${expense.supplier_name} registrado.`,
    )
  }

  async function handleDeleteExpense() {
    if (!deleteTarget || isDeleting) return

    setIsDeleting(true)
    setDeleteError(null)

    try {
      await deleteExpenseInvoice(deleteTarget.id)
      ledger.removeExpense(deleteTarget.id)
      setDeleteTarget(null)
      setNotice('Gasto eliminado.')
    } catch (cause) {
      setDeleteError(
        cause instanceof Error ? cause.message : 'No se pudo borrar el gasto. Volvé a intentar.',
      )
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Secciones de facturación"
          className="flex w-fit flex-wrap gap-1 rounded-xl bg-white/70 p-1 ring-1 ring-slate-200"
        >
          {TABS.map((item) => (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={tab === item.value}
              onClick={() => {
                setTab(item.value)
                setNotice(null)
              }}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                tab === item.value
                  ? 'bg-brand-500 text-ink-950 shadow-sm'
                  : 'text-slate-600 hover:bg-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab === 'invoices' && (
            <button
              type="button"
              onClick={() => {
                setNotice(null)
                setIssueSeed({})
              }}
              className={PRIMARY_BUTTON_CLASS}
            >
              <Plus className="size-4" aria-hidden="true" />
              Emitir factura
            </button>
          )}
          {tab === 'expenses' && (
            <button
              type="button"
              onClick={() => {
                setNotice(null)
                setExpenseModal({ expense: null })
              }}
              className={PRIMARY_BUTTON_CLASS}
            >
              <Plus className="size-4" aria-hidden="true" />
              Registrar gasto
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800"
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Cerrar aviso"
            className="rounded-md p-1 text-emerald-700 transition-colors hover:bg-emerald-100"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {tab === 'accounting' && (
        <AccountingBalanceView
          invoices={ledger.invoices}
          expenses={ledger.expenses}
          issuers={invoicing.issuers}
          settings={invoicing.settings}
          isLoading={ledger.isLoading}
          error={ledger.error}
          onReload={ledger.reload}
        />
      )}

      {tab === 'settings' && (
        <InvoicingSettings
          settings={invoicing.settings}
          issuers={invoicing.issuers}
          timbrados={invoicing.timbrados}
          isLoading={invoicing.isLoading}
          error={invoicing.error}
          onReload={invoicing.reload}
        />
      )}

      {tab === 'invoices' && (
        <section
          aria-label="Facturas emitidas"
          aria-busy={ledger.isLoading}
          className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/85 shadow-card backdrop-blur-md"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
            <div className="relative min-w-0 flex-1 sm:max-w-xs">
              <FileText
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={invoiceQuery}
                onChange={(event) => setInvoiceQuery(event.target.value)}
                placeholder="Buscar número, cliente o emisor"
                aria-label="Buscar facturas"
                className={`${INPUT_CLASS} pl-9`}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs text-slate-500">
                Facturado:{' '}
                <span className="font-semibold tabular-nums text-emerald-700">
                  {formatPYG(issuedTotal)}
                </span>
              </p>
              {pendingTotal > 0 && (
                <p className="text-xs text-slate-500">
                  Por cobrar:{' '}
                  <span className="font-semibold tabular-nums text-amber-700">
                    {formatPYG(pendingTotal)}
                  </span>
                </p>
              )}
              <button
                type="button"
                onClick={() => downloadSalesLedgerCsv(visibleInvoices, { occasionalRuc })}
                disabled={visibleInvoices.length === 0}
                title="Libro de ventas para el contador (CSV con separador ; para Excel)"
                className={SECONDARY_BUTTON_CLASS}
              >
                <Download className="size-4" aria-hidden="true" />
                Exportar libro (CSV)
              </button>
              <button
                type="button"
                onClick={() => downloadSalesLedgerExcel(visibleInvoices, { occasionalRuc })}
                disabled={visibleInvoices.length === 0}
                title="Libro de ventas en Excel con importes numéricos"
                className={SECONDARY_BUTTON_CLASS}
              >
                <FileSpreadsheet className="size-4" aria-hidden="true" />
                Exportar libro (Excel)
              </button>
              <button
                type="button"
                onClick={ledger.reload}
                disabled={ledger.isLoading}
                className={SECONDARY_BUTTON_CLASS}
              >
                <RefreshCw
                  className={`size-4 ${ledger.isLoading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                Actualizar
              </button>
            </div>
          </div>

          {ledger.error ? (
            <div role="alert" className="flex flex-col items-center px-6 py-16 text-center">
              <span className="flex size-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
                <AlertCircle className="size-7" aria-hidden="true" />
              </span>
              <h2 className="mt-4 text-sm font-semibold text-slate-900">
                No pudimos cargar las facturas
              </h2>
              <p className="mt-1 max-w-sm text-sm leading-relaxed text-slate-500">{ledger.error}</p>
              <button type="button" onClick={ledger.reload} className={`mt-5 ${PRIMARY_BUTTON_CLASS}`}>
                <RefreshCw className="size-4" aria-hidden="true" />
                Reintentar
              </button>
            </div>
          ) : ledger.isLoading && ledger.invoices.length === 0 ? (
            <div
              role="status"
              aria-live="polite"
              className="flex flex-col items-center gap-3 px-6 py-20 text-center"
            >
              <Loader2 className="size-6 animate-spin text-brand-600" aria-hidden="true" />
              <p className="text-sm text-slate-500">Cargando las facturas…</p>
            </div>
          ) : visibleInvoices.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-16 text-center">
              <span className="flex size-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                {invoiceQuery.trim() ? (
                  <SearchX className="size-7" aria-hidden="true" />
                ) : (
                  <Receipt className="size-7" aria-hidden="true" />
                )}
              </span>
              <h2 className="mt-4 text-sm font-semibold text-slate-900">
                {invoiceQuery.trim()
                  ? 'Sin resultados para esa búsqueda'
                  : 'Todavía no hay facturas emitidas'}
              </h2>
              <p className="mt-1 max-w-sm text-sm leading-relaxed text-slate-500">
                {invoiceQuery.trim()
                  ? 'Probá con otro número, cliente o emisor.'
                  : 'Emití la primera factura desde un cobro de caja o con el botón «Emitir factura».'}
              </p>
              {invoiceQuery.trim() ? (
                <button
                  type="button"
                  onClick={() => setInvoiceQuery('')}
                  className={`mt-5 ${SECONDARY_BUTTON_CLASS}`}
                >
                  Limpiar búsqueda
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setIssueSeed({})}
                  className={`mt-5 ${PRIMARY_BUTTON_CLASS}`}
                >
                  <Plus className="size-4" aria-hidden="true" />
                  Emitir factura
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5 text-xs text-slate-500 sm:px-5">
                <span>
                  Mostrando{' '}
                  <span className="font-semibold text-slate-700">{visibleInvoices.length}</span> de{' '}
                  {ledger.invoices.length} facturas
                </span>
                <span>Las anuladas se conservan con su motivo</span>
              </div>
              <InvoicesTable
                invoices={visibleInvoices}
                occasionalRuc={occasionalRuc}
                onCancel={setCancelTarget}
                onRegisterPayment={setPaymentTarget}
                onPrint={setPrintTarget}
              />
            </>
          )}
        </section>
      )}

      {tab === 'expenses' && (
        <section
          aria-label="Facturas de gasto"
          aria-busy={ledger.isLoading}
          className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/85 shadow-card backdrop-blur-md"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
            <div className="relative min-w-0 flex-1 sm:max-w-xs">
              <Receipt
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={expenseQuery}
                onChange={(event) => setExpenseQuery(event.target.value)}
                placeholder="Buscar proveedor, RUC o comprobante"
                aria-label="Buscar gastos"
                className={`${INPUT_CLASS} pl-9`}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs text-slate-500">
                Gastos{expenseFiltersActive ? ' filtrados' : ''}:{' '}
                <span className="font-semibold tabular-nums text-red-700">
                  {formatPYG(visibleExpensesTotal)}
                </span>
              </p>
              <button
                type="button"
                onClick={ledger.reload}
                disabled={ledger.isLoading}
                className={SECONDARY_BUTTON_CLASS}
              >
                <RefreshCw
                  className={`size-4 ${ledger.isLoading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                Actualizar
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-3 border-b border-slate-100 px-4 py-3 sm:px-5">
            <div className="w-full sm:w-52">
              <label
                htmlFor="expense-filter-issuer"
                className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
              >
                Emisor / Doctor
              </label>
              <select
                id="expense-filter-issuer"
                value={expenseIssuerFilter}
                onChange={(event) => setExpenseIssuerFilter(event.target.value)}
                className={INPUT_CLASS}
              >
                <option value="all">Todos</option>
                <option value="shared">Compartidos / clínica</option>
                {invoicing.issuers.map((issuer) => (
                  <option key={issuer.id} value={issuer.id}>
                    {getIssuerName(issuer)}
                  </option>
                ))}
              </select>
            </div>

            <div className="w-full sm:w-40">
              <label
                htmlFor="expense-filter-month"
                className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
              >
                Período (mes)
              </label>
              <input
                id="expense-filter-month"
                type="month"
                value={expenseMonth}
                onChange={(event) => setExpenseMonth(event.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div className="w-full sm:w-48">
              <label
                htmlFor="expense-filter-type"
                className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
              >
                Tipo
              </label>
              <select
                id="expense-filter-type"
                value={expenseTypeFilter}
                onChange={(event) => setExpenseTypeFilter(event.target.value as ExpenseTypeFilter)}
                className={INPUT_CLASS}
              >
                <option value="all">Todas</option>
                <option value="direct">Directas (rubro)</option>
                <option value="indirect">Indirectas (operativas)</option>
                <option value="shared">Compartidas</option>
              </select>
            </div>

            <label className="flex items-center gap-2 pb-2.5 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={onlyDeductible}
                onChange={(event) => setOnlyDeductible(event.target.checked)}
                className="size-4 accent-brand-600"
              />
              Solo deducibles de IVA
            </label>

            {expenseFiltersActive && (
              <button
                type="button"
                onClick={() => {
                  setExpenseIssuerFilter('all')
                  setExpenseTypeFilter('all')
                  setExpenseMonth('')
                  setOnlyDeductible(false)
                }}
                className="pb-2.5 text-xs font-medium text-brand-700 underline-offset-2 hover:underline"
              >
                Limpiar filtros
              </button>
            )}
          </div>

          {ledger.error ? (
            <div role="alert" className="flex flex-col items-center px-6 py-16 text-center">
              <span className="flex size-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
                <AlertCircle className="size-7" aria-hidden="true" />
              </span>
              <h2 className="mt-4 text-sm font-semibold text-slate-900">
                No pudimos cargar los gastos
              </h2>
              <p className="mt-1 max-w-sm text-sm leading-relaxed text-slate-500">{ledger.error}</p>
              <button type="button" onClick={ledger.reload} className={`mt-5 ${PRIMARY_BUTTON_CLASS}`}>
                <RefreshCw className="size-4" aria-hidden="true" />
                Reintentar
              </button>
            </div>
          ) : ledger.isLoading && ledger.expenses.length === 0 ? (
            <div
              role="status"
              aria-live="polite"
              className="flex flex-col items-center gap-3 px-6 py-20 text-center"
            >
              <Loader2 className="size-6 animate-spin text-brand-600" aria-hidden="true" />
              <p className="text-sm text-slate-500">Cargando los gastos…</p>
            </div>
          ) : visibleExpenses.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-16 text-center">
              <span className="flex size-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                {expenseQuery.trim() ? (
                  <SearchX className="size-7" aria-hidden="true" />
                ) : (
                  <Receipt className="size-7" aria-hidden="true" />
                )}
              </span>
              <h2 className="mt-4 text-sm font-semibold text-slate-900">
                {expenseQuery.trim()
                  ? 'Sin resultados para esa búsqueda'
                  : 'Todavía no hay gastos registrados'}
              </h2>
              <p className="mt-1 max-w-sm text-sm leading-relaxed text-slate-500">
                {expenseQuery.trim()
                  ? 'Probá con otro proveedor, RUC o número de comprobante.'
                  : 'Cargá las facturas de compra del consultorio para llevar el IVA crédito y los egresos.'}
              </p>
              {expenseQuery.trim() ? (
                <button
                  type="button"
                  onClick={() => setExpenseQuery('')}
                  className={`mt-5 ${SECONDARY_BUTTON_CLASS}`}
                >
                  Limpiar búsqueda
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setExpenseModal({ expense: null })}
                  className={`mt-5 ${PRIMARY_BUTTON_CLASS}`}
                >
                  <Plus className="size-4" aria-hidden="true" />
                  Registrar gasto
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5 text-xs text-slate-500 sm:px-5">
                <span>
                  Mostrando{' '}
                  <span className="font-semibold text-slate-700">{visibleExpenses.length}</span> de{' '}
                  {ledger.expenses.length} gastos
                </span>
                <span>Los gastos no consumen correlativos de la SET</span>
              </div>
              <ExpensesTable
                expenses={visibleExpenses}
                onEdit={(expense) => setExpenseModal({ expense })}
                onDelete={(expense) => {
                  setDeleteError(null)
                  setDeleteTarget(expense)
                }}
              />
            </>
          )}
        </section>
      )}

      <p className="text-xs leading-relaxed text-slate-400">
        Los importes están en guaraníes con IVA incluido. El número de factura lo asigna la base al
        emitir, dentro del timbrado y sin repetir correlativos; el IVA se despeja con los divisores
        de la SET (10 % ÷ 11, 5 % ÷ 21). Una factura emitida no se borra: se anula con su motivo.
        El libro de ventas se exporta en CSV o Excel con las columnas que pide el contador (fecha,
        timbrado, número, RUC/C.I., gravadas, IVA y total). Cada gasto se clasifica como Directa
        (rubro odontológico) o Indirecta (operativa), se imputa a un emisor o se marca como
        compartido de la clínica, y solo los comprobantes fiscales legales computan IVA crédito.
        La pestaña «Contabilidad / Balance» resume el Estado de Resultados, el borrador del Form.
        120 y los libros de compras y ventas por período y por doctor.
      </p>

      {issueSeed && (
        <InvoiceFormModal
          key={issueSeed.transactionId ?? issueSeed.patientId ?? 'new-invoice'}
          patients={patients}
          seed={issueSeed}
          onClose={() => setIssueSeed(null)}
          onIssued={handleIssued}
        />
      )}

      {expenseModal && (
        <ExpenseInvoiceFormModal
          key={expenseModal.expense?.id ?? 'new-expense'}
          issuers={invoicing.issuers}
          expense={expenseModal.expense}
          onClose={() => setExpenseModal(null)}
          onSaved={handleExpenseSaved}
        />
      )}

      {cancelTarget && (
        <CancelInvoiceModal
          key={cancelTarget.id}
          invoice={cancelTarget}
          onClose={() => setCancelTarget(null)}
          onCancelled={handleCancelled}
        />
      )}

      {paymentTarget && (
        <InvoicePaymentModal
          key={paymentTarget.id}
          invoice={paymentTarget}
          onClose={() => setPaymentTarget(null)}
          onRegistered={handlePaymentRegistered}
        />
      )}

      {printTarget && (
        <InvoicePrintModal
          key={printTarget.id}
          invoice={printTarget}
          onClose={() => setPrintTarget(null)}
        />
      )}

      {deleteTarget && (
        <ConfirmDialog
          title="Borrar factura de gasto"
          description={`Se va a borrar el gasto de ${deleteTarget.supplier_name} por ${formatPYG(
            deleteTarget.total,
          )}. Esta acción no se puede deshacer.`}
          confirmLabel="Borrar gasto"
          busyLabel="Borrando…"
          isBusy={isDeleting}
          error={deleteError}
          onConfirm={handleDeleteExpense}
          onClose={() => {
            if (isDeleting) return

            setDeleteTarget(null)
            setDeleteError(null)
          }}
        />
      )}
    </div>
  )
}
