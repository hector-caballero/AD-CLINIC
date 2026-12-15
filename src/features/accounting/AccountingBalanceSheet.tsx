import { formatPYG, formatShortDate } from '../../lib/format'
import { EXPENSE_SCOPE_LABELS } from '../invoicing/invoicing-types'
import type { AccountingBalance } from './accounting-types'
import './accounting-print.css'

/**
 * Balance A4: Estado de Resultados + Resumen Fiscal de IVA (Form. 120 DNIT).
 *
 * Se monta en el modal de vista previa y, por separado, en el portal
 * `body > .accounting-print-printonly` para que la impresión salga limpia.
 * El sello de emisión llega como texto (`generatedAt`) para no leer el reloj
 * durante el render.
 */

function AmountRow({
  label,
  hint,
  amount,
  strong = false,
  tone = 'neutral',
}: {
  label: string
  hint?: string
  amount: number
  strong?: boolean
  tone?: 'neutral' | 'positive' | 'negative'
}) {
  const toneClass =
    tone === 'positive'
      ? 'text-emerald-700'
      : tone === 'negative'
        ? 'text-rose-700'
        : 'text-slate-900'

  return (
    <tr>
      <td className="py-1.5 pr-3 align-top">
        <span className={strong ? 'font-bold text-slate-900' : 'text-slate-700'}>{label}</span>
        {hint && <span className="ml-1 text-[9px] text-slate-400">{hint}</span>}
      </td>
      <td
        className={`whitespace-nowrap py-1.5 text-right font-mono tabular-nums ${toneClass} ${
          strong ? 'font-bold' : ''
        }`}
      >
        {formatPYG(amount)}
      </td>
    </tr>
  )
}

function VatCell({ value, strong = false }: { value: number; strong?: boolean }) {
  return (
    <td
      className={`whitespace-nowrap px-2 py-1.5 text-right font-mono tabular-nums ${
        strong ? 'font-bold' : ''
      }`}
    >
      {formatPYG(value)}
    </td>
  )
}

export function AccountingBalanceSheet({
  balance,
  generatedAt,
}: {
  balance: AccountingBalance
  generatedAt: string
}) {
  const { revenue, directPurchases, indirectPurchases, vat, categories } = balance
  const isIndividual = Boolean(balance.issuer)
  const sharedLabel = isIndividual
    ? `Prorrateo de gastos compartidos (${balance.sharePct}%)`
    : 'Gastos compartidos de la clínica (100%)'
  const sharedAmount = indirectPurchases.sharedProrated
  const vatFavor = vat.balance < 0

  return (
    <article className="accounting-print-sheet flex flex-col px-[14mm] py-[12mm] text-slate-800">
      <header className="border-b-2 border-slate-800 pb-3">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
              AD Clinic · Balance contable Paraguay
            </p>
            <h1 className="mt-1 truncate text-[17px] font-bold text-slate-900">
              {balance.heading}
            </h1>
            <p className="mt-0.5 text-[10px] text-slate-600">
              {balance.ruc ? `RUC ${balance.ruc}` : 'Sin RUC configurado'}
              {balance.issuer
                ? ` · ${balance.issuer.kind === 'company' ? 'Persona jurídica' : 'Persona física'}`
                : ' · Consolidado de todos los emisores'}
            </p>
          </div>
          <div className="shrink-0 text-right text-[10px] text-slate-600">
            <p className="text-[9px] uppercase tracking-wide text-slate-500">Período</p>
            <p className="text-[11px] font-semibold text-slate-900">{balance.period.label}</p>
            <p className="mt-0.5 tabular-nums text-slate-500">
              {formatShortDate(balance.period.fromKey)} – {formatShortDate(balance.period.toKey)}
            </p>
            <p className="mt-1 tabular-nums text-slate-400">Emitido: {generatedAt}</p>
          </div>
        </div>
      </header>

      <section className="accounting-print-block mt-5">
        <h2 className="text-[11px] font-bold uppercase tracking-wide text-slate-700">
          Estado de Resultados (Balance Operativo)
        </h2>
        <table className="mt-1.5 w-full text-[10px]">
          <tbody className="divide-y divide-slate-200">
            <AmountRow
              label="Ingresos facturados"
              hint={`(${revenue.invoiceCount} factura${revenue.invoiceCount === 1 ? '' : 's'})`}
              amount={revenue.total}
            />
            <AmountRow
              label="(−) Compras directas del rubro odontológico"
              hint={
                directPurchases.sharedProrated > 0
                  ? `(incluye ${formatPYG(directPurchases.sharedProrated)} de gastos compartidos)`
                  : `(${directPurchases.count} compra${directPurchases.count === 1 ? '' : 's'})`
              }
              amount={-directPurchases.total}
            />
            <AmountRow label="= Margen bruto" amount={balance.grossMargin} strong />
            <AmountRow
              label="(−) Compras indirectas propias"
              hint={`(${indirectPurchases.count} compra${indirectPurchases.count === 1 ? '' : 's'})`}
              amount={-indirectPurchases.own}
            />
            {sharedAmount > 0 && (
              <AmountRow label={`(−) ${sharedLabel}`} amount={-sharedAmount} />
            )}
            <AmountRow
              label="= Resultado neto (ganancia / pérdida)"
              amount={balance.netResult}
              strong
              tone={balance.netResult >= 0 ? 'positive' : 'negative'}
            />
          </tbody>
        </table>
      </section>

      <section className="accounting-print-block mt-5">
        <h2 className="text-[11px] font-bold uppercase tracking-wide text-slate-700">
          Resumen Fiscal de IVA (Borrador Form. 120 DNIT)
        </h2>
        <table className="mt-1.5 w-full text-[10px]">
          <thead>
            <tr className="border-b border-slate-300 text-[9px] uppercase tracking-wide text-slate-500">
              <th scope="col" className="py-1 text-left font-semibold">
                Concepto
              </th>
              <th scope="col" className="px-2 py-1 text-right font-semibold">
                IVA 10%
              </th>
              <th scope="col" className="px-2 py-1 text-right font-semibold">
                IVA 5%
              </th>
              <th scope="col" className="py-1 text-right font-semibold">
                Total
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            <tr>
              <td className="py-1.5">IVA Débito Fiscal (ventas emitidas)</td>
              <VatCell value={vat.debitIva10} />
              <VatCell value={vat.debitIva5} />
              <VatCell value={vat.debitTotal} strong />
            </tr>
            <tr>
              <td className="py-1.5">
                (−) IVA Crédito Fiscal (compras deducibles)
                <span className="ml-1 text-[9px] text-slate-400">
                  ({balance.deductibleCount} comprobante{balance.deductibleCount === 1 ? '' : 's'})
                </span>
              </td>
              <VatCell value={-vat.creditIva10} />
              <VatCell value={-vat.creditIva5} />
              <VatCell value={-vat.creditTotal} strong />
            </tr>
            <tr className="border-t-2 border-slate-400">
              <td className="py-2 font-bold text-slate-900">
                {vatFavor ? '= Saldo a favor (arrastre)' : '= IVA a pagar'}
              </td>
              <td colSpan={2} />
              <td
                className={`whitespace-nowrap py-2 text-right font-mono text-[11px] font-bold tabular-nums ${
                  vatFavor ? 'text-emerald-700' : 'text-slate-900'
                }`}
              >
                {formatPYG(vatFavor ? -vat.balance : vat.balance)}
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="accounting-print-block mt-5">
        <h2 className="text-[11px] font-bold uppercase tracking-wide text-slate-700">
          Gastos por categoría
        </h2>
        <table className="mt-1.5 w-full text-[10px]">
          <thead>
            <tr className="border-b border-slate-300 text-[9px] uppercase tracking-wide text-slate-500">
              <th scope="col" className="py-1 text-left font-semibold">
                Categoría
              </th>
              <th scope="col" className="px-2 py-1 text-left font-semibold">
                Ámbito
              </th>
              <th scope="col" className="px-2 py-1 text-right font-semibold">
                Importe
              </th>
              <th scope="col" className="py-1 text-right font-semibold">
                %
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {categories.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-2 text-slate-400">
                  Sin gastos registrados en el período.
                </td>
              </tr>
            ) : (
              categories.map((row) => (
                <tr key={row.category}>
                  <td className="py-1.5">{row.label}</td>
                  <td className="px-2 py-1.5 text-slate-500">
                    {EXPENSE_SCOPE_LABELS[row.scope]}
                  </td>
                  <td className="whitespace-nowrap px-2 py-1.5 text-right font-mono tabular-nums">
                    {formatPYG(row.total)}
                  </td>
                  <td className="whitespace-nowrap py-1.5 text-right font-mono tabular-nums text-slate-600">
                    {row.sharePct.toFixed(1)} %
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      <div className="mt-auto pt-10">
        <div className="grid grid-cols-2 gap-10 text-[9px] text-slate-500">
          <div className="border-t border-slate-400 pt-1 text-center">{balance.heading}</div>
          <div className="border-t border-slate-400 pt-1 text-center">Contador / Responsable</div>
        </div>
        <p className="mt-4 border-t border-slate-200 pt-2 text-[8px] leading-relaxed text-slate-400">
          Importes en guaraníes (₲) con IVA incluido; el IVA se despeja con los divisores de la SET
          (10 % ÷ 11, 5 % ÷ 21). El IVA crédito solo computa comprobantes fiscales legales
          (factura, autofactura, exterior) marcados como deducibles. Documento gerencial generado
          por AD Clinic: el Form. 120 definitivo lo presenta el contador ante la DNIT.
        </p>
      </div>
    </article>
  )
}

