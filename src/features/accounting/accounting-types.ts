import type {
  ExpenseInvoice,
  ExpenseScope,
  Invoice,
  TaxIssuer,
} from '../invoicing/invoicing-types'

/**
 * Tipos del Modo Contable Paraguay (DNIT).
 *
 * El balance es gerencial y fiscal a la vez: parte de las facturas emitidas
 * (`invoices`) y de las compras/gastos (`expense_invoices`), y los resume en
 * Estado de Resultados + borrador del Form. 120. Todo se calcula en el cliente
 * sobre las filas ya cargadas por el libro de facturación.
 */

/** Granularidad del período contable. */
export type AccountingPeriodKind = 'month' | 'quarter' | 'year' | 'custom'

export type AccountingPeriod = {
  kind: AccountingPeriodKind
  /** Primer día del período (`YYYY-MM-DD`, hora local). */
  fromKey: string
  /** Último día del período (`YYYY-MM-DD`, inclusive). */
  toKey: string
  /** Texto legible: «Octubre de 2026», «Trimestre 4 de 2026», «Año 2026»… */
  label: string
  /** Clave corta para nombres de archivo (`2026-10` o `2026-10-01_2026-10-31`). */
  slug: string
}

export type AccountingCategoryRow = {
  category: string
  label: string
  scope: ExpenseScope
  /** Importe que afecta el resultado (prorrateado si es compartido y el balance es individual). */
  total: number
  /** Porcentaje sobre el total de gastos del período (0–100, un decimal). */
  sharePct: number
}

export type AccountingVatSummary = {
  debitIva10: number
  debitIva5: number
  debitTotal: number
  creditIva10: number
  creditIva5: number
  creditTotal: number
  /** `debitTotal − creditTotal`: positivo = IVA a pagar; negativo = saldo a favor. */
  balance: number
}

export type AccountingBalance = {
  period: AccountingPeriod
  /** Emisor del balance individual; `null` cuando es el consolidado de la clínica. */
  issuer: TaxIssuer | null
  /** Encabezado del balance: nombre del doctor/empresa o «Consolidado Clínica». */
  heading: string
  /** RUC del emisor (o el de la clínica en el consolidado, si está configurado). */
  ruc: string | null
  /** Participación (0–100) del doctor en los gastos compartidos. */
  sharePct: number
  revenue: {
    total: number
    /** Base imponible (importe con IVA incluido − IVA). */
    taxable10: number
    taxable5: number
    exempt: number
    amount10: number
    amount5: number
    iva10: number
    iva5: number
    invoiceCount: number
  }
  directPurchases: {
    own: number
    sharedProrated: number
    total: number
    count: number
  }
  indirectPurchases: {
    own: number
    sharedProrated: number
    total: number
    count: number
  }
  /** Total de gastos compartidos del período (100 %, informativo). */
  sharedPurchasesTotal: number
  grossMargin: number
  netResult: number
  vat: AccountingVatSummary
  categories: AccountingCategoryRow[]
  expenseCount: number
  deductibleCount: number
  /** Compras incluidas en el balance (base del libro de compras). */
  expenseRows: ExpenseInvoice[]
  /** Facturas emitidas incluidas en el balance (base del libro de ventas). */
  invoiceRows: Invoice[]
}
