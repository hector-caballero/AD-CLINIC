import { formatShortDate } from '../../lib/format'
import { roundPYG } from '../invoicing/invoicing-tax'
import {
  buildSalesLedger,
  downloadTextFile,
  toSalesLedgerCsv,
  type SalesLedger,
  type SalesLedgerCell,
} from '../invoicing/sales-ledger-export'
import {
  EXPENSE_DOCUMENT_TYPE_LABELS,
  EXPENSE_SCOPE_LABELS,
  expenseDocumentAllowsIvaCredit,
  getExpenseAttributionLabel,
  getExpenseCategoryLabel,
} from '../invoicing/invoicing-types'
import { getExpenseAllocationPct, type ExpenseAllocationContext } from './accounting-metrics'
import type { AccountingBalance } from './accounting-types'

/**
 * Libros contables para el contador (Marangatu / RG 90).
 *
 * - **Libro de Compras (CSV):** una fila por comprobante incluido en el balance,
 *   con la base imponible (importe − IVA), IVA por franja, total del documento,
 *   si computa IVA crédito, ámbito (Directa/Indirecta), categoría, imputación y
 *   el `% Balance` aplicado (100 % en compras propias; prorrateo en las
 *   compartidas de un balance individual).
 * - **Libro de Ventas (CSV):** reutiliza `buildSalesLedger` del módulo de
 *   facturación sobre las facturas del período/emisor del balance.
 *
 * El CSV usa separador `;` y BOM UTF-8 (Excel en español lo abre directo).
 */

export const PURCHASE_LEDGER_HEADERS = [
  'Fecha',
  'Tipo Doc',
  'Timbrado',
  'N° Comprobante',
  'RUC Proveedor',
  'Razón Social',
  'Gravada 10%',
  'IVA 10%',
  'Gravada 5%',
  'IVA 5%',
  'Exenta',
  'Total',
  'IVA Crédito',
  'Directa/Indirecta',
  'Categoría',
  'Imputado a',
  '% Balance',
] as const

/** Contexto de prorrateo derivado del balance (individual o consolidado). */
export function getAllocationContextFromBalance(
  balance: AccountingBalance,
): ExpenseAllocationContext {
  return {
    issuerId: balance.issuer?.id ?? null,
    sharePct: balance.sharePct,
  }
}

/** Filas del libro de compras a partir del balance calculado. */
export function buildPurchaseLedger(balance: AccountingBalance): SalesLedger {
  const context = getAllocationContextFromBalance(balance)

  return {
    headers: PURCHASE_LEDGER_HEADERS,
    rows: balance.expenseRows.map((expense) => {
      const creditAllowed =
        expense.deductible_iva && expenseDocumentAllowsIvaCredit(expense.document_type)
      const creditIva = creditAllowed
        ? roundPYG((expense.iva_10 ?? 0) + (expense.iva_5 ?? 0))
        : 0
      const allocationPct = getExpenseAllocationPct(expense, context)

      const row: SalesLedgerCell[] = [
        formatShortDate(expense.issued_on),
        EXPENSE_DOCUMENT_TYPE_LABELS[expense.document_type],
        expense.timbrado_number ?? '',
        expense.invoice_number,
        expense.supplier_ruc ?? '',
        expense.supplier_name,
        roundPYG((expense.amount_10 ?? 0) - (expense.iva_10 ?? 0)),
        roundPYG(expense.iva_10 ?? 0),
        roundPYG((expense.amount_5 ?? 0) - (expense.iva_5 ?? 0)),
        roundPYG(expense.iva_5 ?? 0),
        roundPYG(expense.amount_exempt ?? 0),
        roundPYG(expense.total ?? 0),
        creditIva,
        EXPENSE_SCOPE_LABELS[expense.expense_scope],
        getExpenseCategoryLabel(expense.expense_category),
        getExpenseAttributionLabel(expense),
        allocationPct,
      ]

      return row
    }),
  }
}

function ledgerFileSuffix(balance: AccountingBalance): string {
  const issuerSuffix = balance.issuer ? `-${balance.issuer.id.slice(0, 8)}` : ''

  return `${balance.period.fromKey}_${balance.period.toKey}${issuerSuffix}`
}

/** Descarga el libro de compras del período (`libro-compras-<rango>.csv`). */
export function downloadPurchaseLedgerCsv(balance: AccountingBalance): void {
  downloadTextFile(
    toSalesLedgerCsv(buildPurchaseLedger(balance)),
    `libro-compras-${ledgerFileSuffix(balance)}.csv`,
    'text/csv;charset=utf-8',
  )
}

/** Descarga el libro de ventas del período/emisor (`libro-ventas-<rango>.csv`). */
export function downloadPeriodSalesLedgerCsv(
  balance: AccountingBalance,
  options: { occasionalRuc?: string | null } = {},
): void {
  downloadTextFile(
    toSalesLedgerCsv(buildSalesLedger(balance.invoiceRows, options)),
    `libro-ventas-${ledgerFileSuffix(balance)}.csv`,
    'text/csv;charset=utf-8',
  )
}
