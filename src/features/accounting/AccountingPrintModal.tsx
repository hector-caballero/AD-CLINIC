import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Loader2, Printer } from 'lucide-react'
import { Modal } from '../../components/ui/Modal'
import { AccountingBalanceSheet } from './AccountingBalanceSheet'
import type { AccountingBalance } from './accounting-types'

type AccountingPrintModalProps = {
  balance: AccountingBalance
  /** Sello de emisión ya formateado (`14/12/2026 09:35`). */
  generatedAt: string
  onClose: () => void
}

/**
 * Vista previa e impresión del balance contable en A4.
 *
 * La hoja que va a la impresora se monta en un portal
 * `body > .accounting-print-printonly`, fuera del modal y de la aplicación,
 * igual que la factura y la historia clínica: el navegador pagina A4 sin
 * recortes y `@media print` (`accounting-print.css`) oculta el resto.
 */
export function AccountingPrintModal({
  balance,
  generatedAt,
  onClose,
}: AccountingPrintModalProps) {
  const [pendingPrint, setPendingPrint] = useState(false)

  useEffect(() => {
    if (!pendingPrint) return

    // Deja que React pinte la hoja antes de abrir el diálogo del navegador.
    const timer = window.setTimeout(() => {
      window.print()
      setPendingPrint(false)
    }, 150)

    return () => window.clearTimeout(timer)
  }, [pendingPrint])

  return (
    <>
      <Modal
        title="Imprimir balance A4"
        description={`${balance.heading} · ${balance.period.label}`}
        size="xl"
        onClose={onClose}
        footer={
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs leading-relaxed text-slate-500">
              Una hoja A4 con Estado de Resultados, IVA (Form. 120), gastos por categoría y firmas.
            </p>
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <button
                type="button"
                onClick={onClose}
                disabled={pendingPrint}
                className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white/85 px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50 disabled:opacity-50"
              >
                Cerrar
              </button>
              <button
                type="button"
                onClick={() => setPendingPrint(true)}
                disabled={pendingPrint}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-500 px-4 py-2.5 text-sm font-semibold text-ink-950 shadow-sm shadow-brand-500/30 ring-1 ring-brand-600/25 transition-colors hover:bg-brand-400 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {pendingPrint ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Printer className="size-4" aria-hidden="true" />
                )}
                {pendingPrint ? 'Preparando…' : 'Imprimir A4'}
              </button>
            </div>
          </div>
        }
      >
        <div className="accounting-print-viewport max-h-[60vh] overflow-auto rounded-xl bg-slate-100 p-3 ring-1 ring-slate-200">
          <div className="mx-auto w-fit shadow-lg">
            <AccountingBalanceSheet balance={balance} generatedAt={generatedAt} />
          </div>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
          La impresión usa una hoja A4 sin encabezados ni pies del navegador.
        </p>
      </Modal>

      {createPortal(
        <div className="accounting-print-printonly" aria-hidden="true">
          <AccountingBalanceSheet balance={balance} generatedAt={generatedAt} />
        </div>,
        document.body,
      )}
    </>
  )
}
