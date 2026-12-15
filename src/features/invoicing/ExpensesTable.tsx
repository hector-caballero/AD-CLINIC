import { Pencil, Trash2 } from 'lucide-react'
import { formatPYG, formatShortDate } from '../../lib/format'
import { PAYMENT_METHOD_LABELS } from '../cash/cash-types'
import { getStoredIvaTotal } from './invoicing-tax'
import {
  EXPENSE_DOCUMENT_TYPE_LABELS,
  EXPENSE_SCOPE_LABELS,
  expenseDocumentAllowsIvaCredit,
  getExpenseAttributionLabel,
  getExpenseCategoryLabel,
  isSharedExpense,
  type ExpenseInvoice,
} from './invoicing-types'

type ExpensesTableProps = {
  expenses: ExpenseInvoice[]
  onEdit: (expense: ExpenseInvoice) => void
  onDelete: (expense: ExpenseInvoice) => void
}

const HEAD_CLASS = 'px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500'

/** Badge de ámbito/crédito: Directa verde, Indirecta gris, Compartido ámbar. */
function ScopeBadge({ expense }: { expense: ExpenseInvoice }) {
  const shared = isSharedExpense(expense)
  const direct = expense.expense_scope === 'direct'

  return (
    <span
      className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold ring-1 ${
        direct
          ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
          : 'bg-slate-100 text-slate-600 ring-slate-200'
      }`}
    >
      {EXPENSE_SCOPE_LABELS[expense.expense_scope]}
      {shared ? ' · Compartido' : ''}
    </span>
  )
}

/**
 * Facturas de gasto (compras del consultorio).
 *
 * A diferencia de las facturas emitidas, un gasto sí se puede corregir o
 * borrar: no tiene numeración fiscal propia ni efectos sobre el correlativo
 * de la SET. Cada fila muestra su clasificación contable: ámbito (Directa /
 * Indirecta), si es compartido de la clínica, categoría, comprobante y si
 * computa IVA crédito (Modo Contable Paraguay · DNIT).
 */
export function ExpensesTable({ expenses, onEdit, onDelete }: ExpensesTableProps) {
  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="min-w-full divide-y divide-slate-200 text-left">
          <caption className="sr-only">Facturas de gasto registradas en AD Clinic</caption>
          <thead className="bg-slate-50">
            <tr>
              <th scope="col" className={HEAD_CLASS}>
                Fecha
              </th>
              <th scope="col" className={HEAD_CLASS}>
                Proveedor
              </th>
              <th scope="col" className={HEAD_CLASS}>
                Comprobante
              </th>
              <th scope="col" className={HEAD_CLASS}>
                Clasificación
              </th>
              <th scope="col" className={HEAD_CLASS}>
                Imputado a
              </th>
              <th scope="col" className={`${HEAD_CLASS} text-right`}>
                Total
              </th>
              <th scope="col" className="px-4 py-3">
                <span className="sr-only">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white/60">
            {expenses.map((expense) => (
              <tr key={expense.id}>
                <td className="px-4 py-3 text-sm text-slate-700">
                  {formatShortDate(expense.issued_on)}
                </td>

                <td className="px-4 py-3">
                  <p className="max-w-48 truncate text-sm font-medium text-slate-900">
                    {expense.supplier_name}
                  </p>
                  {expense.supplier_ruc && (
                    <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                      RUC {expense.supplier_ruc}
                    </p>
                  )}
                </td>

                <td className="px-4 py-3">
                  <p className="font-mono text-xs text-slate-700">{expense.invoice_number}</p>
                  {expense.timbrado_number && (
                    <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                      Timbrado {expense.timbrado_number}
                    </p>
                  )}
                </td>

                <td className="px-4 py-3">
                  <ScopeBadge expense={expense} />
                  <p className="mt-1 max-w-40 truncate text-xs text-slate-700">
                    {expense.expense_category === 'otros' && expense.expense_kind
                      ? expense.expense_kind
                      : getExpenseCategoryLabel(expense.expense_category)}
                  </p>
                  <p className="mt-0.5 max-w-40 truncate text-[11px] text-slate-400">
                    {EXPENSE_DOCUMENT_TYPE_LABELS[expense.document_type]} ·{' '}
                    {expense.deductible_iva && expenseDocumentAllowsIvaCredit(expense.document_type)
                      ? 'IVA crédito'
                      : 'Sin IVA crédito'}
                  </p>
                </td>

                <td className="px-4 py-3">
                  <p className="max-w-40 truncate text-sm text-slate-700">
                    {getExpenseAttributionLabel(expense)}
                  </p>
                  {expense.payment_method && (
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {PAYMENT_METHOD_LABELS[expense.payment_method]}
                    </p>
                  )}
                </td>

                <td className="px-4 py-3 text-right">
                  <p className="whitespace-nowrap text-sm font-semibold tabular-nums text-slate-900">
                    {formatPYG(expense.total)}
                  </p>
                  <p className="mt-0.5 text-[11px] tabular-nums text-slate-400">
                    IVA {formatPYG(getStoredIvaTotal(expense))}
                  </p>
                </td>

                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => onEdit(expense)}
                      aria-label={`Editar el gasto de ${expense.supplier_name}`}
                      title="Editar gasto"
                      className="rounded-lg border border-slate-300 bg-white/85 p-1.5 text-slate-500 transition-colors hover:bg-slate-50 hover:text-brand-700"
                    >
                      <Pencil className="size-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(expense)}
                      aria-label={`Borrar el gasto de ${expense.supplier_name}`}
                      title="Borrar gasto"
                      className="rounded-lg border border-slate-300 bg-white/85 p-1.5 text-slate-500 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="divide-y divide-slate-100 md:hidden">
        {expenses.map((expense) => (
          <li key={expense.id} className="px-4 py-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs text-slate-400">{formatShortDate(expense.issued_on)}</p>
                <p className="mt-1 truncate text-sm font-semibold text-slate-900">
                  {expense.supplier_name}
                </p>
                <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500">
                  {expense.invoice_number}
                </p>
                <p className="mt-0.5 truncate text-xs text-slate-500">
                  {getExpenseAttributionLabel(expense)} ·{' '}
                  {expense.expense_category === 'otros' && expense.expense_kind
                    ? expense.expense_kind
                    : getExpenseCategoryLabel(expense.expense_category)}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1">
                  <ScopeBadge expense={expense} />
                  <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 ring-1 ring-slate-200">
                    {EXPENSE_DOCUMENT_TYPE_LABELS[expense.document_type]}
                  </span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ring-1 ${
                      expense.deductible_iva &&
                      expenseDocumentAllowsIvaCredit(expense.document_type)
                        ? 'bg-sky-50 text-sky-700 ring-sky-200'
                        : 'bg-slate-100 text-slate-500 ring-slate-200'
                    }`}
                  >
                    {expense.deductible_iva && expenseDocumentAllowsIvaCredit(expense.document_type)
                      ? 'IVA crédito'
                      : 'Sin IVA crédito'}
                  </span>
                </div>
              </div>
              <div className="shrink-0 text-right">
                <p className="whitespace-nowrap text-sm font-semibold tabular-nums text-slate-900">
                  {formatPYG(expense.total)}
                </p>
                <p className="mt-0.5 whitespace-nowrap text-[11px] tabular-nums text-slate-400">
                  IVA {formatPYG(getStoredIvaTotal(expense))}
                </p>
              </div>
            </div>

            <div className="mt-2.5 flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={() => onEdit(expense)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white/85 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                <Pencil className="size-3.5" aria-hidden="true" />
                Editar
              </button>
              <button
                type="button"
                onClick={() => onDelete(expense)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white/85 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
                Borrar
              </button>
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}
