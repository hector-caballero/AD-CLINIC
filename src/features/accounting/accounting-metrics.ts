import { toDateKey } from '../cash/cash-dates'
import { roundPYG } from '../invoicing/invoicing-tax'
import {
  expenseDocumentAllowsIvaCredit,
  getExpenseCategoryLabel,
  getIssuerName,
  isSharedExpense,
  type ClinicTaxSettings,
  type ExpenseInvoice,
  type Invoice,
  type TaxIssuer,
} from '../invoicing/invoicing-types'
import type { AccountingBalance, AccountingCategoryRow, AccountingPeriod } from './accounting-types'
import { isWithinAccountingPeriod } from './accounting-periods'

/**
 * Cálculo del balance contable por doctor/emisor o consolidado de la clínica.
 *
 * Reglas:
 * - **Ingresos facturados:** facturas `issued` del período (y del emisor si el
 *   balance es individual). Anuladas quedan fuera.
 * - **Compras directas:** gastos `direct` (rubro odontológico). Si el balance
 *   es individual se toman las compras propias del emisor más la parte
 *   prorrateada de los gastos compartidos de la clínica.
 * - **Compras indirectas:** gastos `indirect` (operativos) con el mismo
 *   criterio de prorrateo.
 * - **Gastos compartidos:** `is_shared` (o sin emisor dueño, en datos viejos)
 *   se reparten según `tax_issuers.shared_expense_share_pct`. En el consolidado
 *   entran al 100 %.
 * - **IVA crédito:** solo comprobantes `factura`, `autofactura` o `exterior`
 *   marcados `deductible_iva`; el prorrateo también aplica al crédito.
 * - **IVA débito:** IVA despejado de las facturas emitidas del período.
 */

/** Día local (`YYYY-MM-DD`) de una factura emitida (`timestamptz`). */
export function getInvoiceDayKey(invoice: Pick<Invoice, 'issued_at'>): string {
  const date = new Date(invoice.issued_at)

  if (Number.isNaN(date.getTime())) return invoice.issued_at.slice(0, 10)

  return toDateKey(date)
}

export type ExpenseAllocationContext = {
  /** `null` = consolidado (todo al 100 %). */
  issuerId: string | null
  /** Participación del doctor en gastos compartidos (0–100). */
  sharePct: number
}

/**
 * Porcentaje del gasto que entra al balance:
 * - consolidado: 100 %;
 * - doctor: 100 % si el gasto es suyo, `sharePct` si es compartido y 0 si es
 *   de otro doctor.
 */
export function getExpenseAllocationPct(
  expense: Pick<ExpenseInvoice, 'is_shared' | 'attributed_issuer_id'>,
  context: ExpenseAllocationContext,
): number {
  if (!context.issuerId) return 100
  if (isSharedExpense(expense)) return context.sharePct

  return expense.attributed_issuer_id === context.issuerId ? 100 : 0
}

export function getExpenseAllocationFactor(
  expense: Pick<ExpenseInvoice, 'is_shared' | 'attributed_issuer_id'>,
  context: ExpenseAllocationContext,
): number {
  return getExpenseAllocationPct(expense, context) / 100
}

function roundSharePct(value: number): number {
  return Number.isFinite(value) ? Math.round(value * 10) / 10 : 0
}

export type AccountingBalanceInput = {
  period: AccountingPeriod
  invoices: Invoice[]
  expenses: ExpenseInvoice[]
  issuers: TaxIssuer[]
  /** `null` = consolidado de la clínica. */
  issuerId: string | null
  /** Datos fiscales de la clínica: RUC del consolidado en el encabezado. */
  clinicSettings?: ClinicTaxSettings | null
}

export function computeAccountingBalance({
  period,
  invoices,
  expenses,
  issuers,
  issuerId,
  clinicSettings = null,
}: AccountingBalanceInput): AccountingBalance {
  const issuer = issuerId ? (issuers.find((item) => item.id === issuerId) ?? null) : null
  const selectedIssuerId = issuer?.id ?? null
  const sharePct = issuer?.shared_expense_share_pct ?? 0
  const context: ExpenseAllocationContext = { issuerId: selectedIssuerId, sharePct }

  const invoiceRows = invoices
    .filter(
      (invoice) =>
        invoice.status === 'issued' &&
        isWithinAccountingPeriod(period, getInvoiceDayKey(invoice)) &&
        (!selectedIssuerId || invoice.issuer_id === selectedIssuerId),
    )
    .sort((left, right) => left.issued_at.localeCompare(right.issued_at))

  let revenueTotal = 0
  let amount10 = 0
  let amount5 = 0
  let exempt = 0
  let iva10 = 0
  let iva5 = 0

  for (const invoice of invoiceRows) {
    revenueTotal += Number(invoice.total) || 0
    amount10 += Number(invoice.amount_10) || 0
    amount5 += Number(invoice.amount_5) || 0
    exempt += Number(invoice.amount_exempt) || 0
    iva10 += Number(invoice.iva_10) || 0
    iva5 += Number(invoice.iva_5) || 0
  }

  const periodExpenses = expenses.filter((expense) =>
    isWithinAccountingPeriod(period, expense.issued_on),
  )

  const includedExpenses = periodExpenses
    .filter((expense) => getExpenseAllocationPct(expense, context) > 0)
    .sort((left, right) => left.issued_on.localeCompare(right.issued_on))

  let sharedPurchasesTotal = 0
  let directOwn = 0
  let directShared = 0
  let indirectOwn = 0
  let indirectShared = 0
  let directCount = 0
  let indirectCount = 0
  let deductibleCount = 0
  let creditIva10 = 0
  let creditIva5 = 0
  const byCategory = new Map<string, AccountingCategoryRow>()

  for (const expense of periodExpenses) {
    if (isSharedExpense(expense)) sharedPurchasesTotal += Number(expense.total) || 0
  }

  for (const expense of includedExpenses) {
    const factor = getExpenseAllocationFactor(expense, context)
    const allocated = (Number(expense.total) || 0) * factor
    const shared = isSharedExpense(expense)
    const direct = expense.expense_scope === 'direct'

    if (direct) {
      if (shared) directShared += allocated
      else directOwn += allocated
      directCount += 1
    } else {
      if (shared) indirectShared += allocated
      else indirectOwn += allocated
      indirectCount += 1
    }

    const creditAllowed =
      expense.deductible_iva && expenseDocumentAllowsIvaCredit(expense.document_type)

    if (creditAllowed) {
      creditIva10 += (Number(expense.iva_10) || 0) * factor
      creditIva5 += (Number(expense.iva_5) || 0) * factor
      deductibleCount += 1
    }

    const categoryKey = expense.expense_category?.trim() || 'otros'
    const current = byCategory.get(categoryKey)

    if (current) {
      current.total += allocated
    } else {
      byCategory.set(categoryKey, {
        category: categoryKey,
        label: getExpenseCategoryLabel(categoryKey),
        scope: expense.expense_scope,
        total: allocated,
        sharePct: 0,
      })
    }
  }

  const directTotal = roundPYG(directOwn + directShared)
  const indirectTotal = roundPYG(indirectOwn + indirectShared)
  const totalExpenses = directTotal + indirectTotal
  const revenue = roundPYG(revenueTotal)

  const categories: AccountingCategoryRow[] = [...byCategory.values()]
    .map((row) => {
      const total = roundPYG(row.total)

      return {
        ...row,
        total,
        sharePct: totalExpenses > 0 ? roundSharePct((total / totalExpenses) * 100) : 0,
      }
    })
    .sort((left, right) => right.total - left.total)

  const debitIva10 = roundPYG(iva10)
  const debitIva5 = roundPYG(iva5)
  const creditIva10Total = roundPYG(creditIva10)
  const creditIva5Total = roundPYG(creditIva5)
  const debitTotal = debitIva10 + debitIva5
  const creditTotal = creditIva10Total + creditIva5Total

  return {
    period,
    issuer,
    heading: issuer ? getIssuerName(issuer) : 'Consolidado Clínica',
    ruc: issuer?.ruc ?? clinicSettings?.ruc ?? null,
    sharePct,
    revenue: {
      total: revenue,
      taxable10: roundPYG(amount10) - debitIva10,
      taxable5: roundPYG(amount5) - debitIva5,
      exempt: roundPYG(exempt),
      amount10: roundPYG(amount10),
      amount5: roundPYG(amount5),
      iva10: debitIva10,
      iva5: debitIva5,
      invoiceCount: invoiceRows.length,
    },
    directPurchases: {
      own: roundPYG(directOwn),
      sharedProrated: roundPYG(directShared),
      total: directTotal,
      count: directCount,
    },
    indirectPurchases: {
      own: roundPYG(indirectOwn),
      sharedProrated: roundPYG(indirectShared),
      total: indirectTotal,
      count: indirectCount,
    },
    sharedPurchasesTotal: roundPYG(sharedPurchasesTotal),
    grossMargin: revenue - directTotal,
    netResult: revenue - directTotal - indirectTotal,
    vat: {
      debitIva10,
      debitIva5,
      debitTotal,
      creditIva10: creditIva10Total,
      creditIva5: creditIva5Total,
      creditTotal,
      balance: debitTotal - creditTotal,
    },
    categories,
    expenseCount: includedExpenses.length,
    deductibleCount,
    expenseRows: includedExpenses,
    invoiceRows,
  }
}

