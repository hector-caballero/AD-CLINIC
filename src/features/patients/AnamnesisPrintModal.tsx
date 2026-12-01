import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Loader2, Printer, X } from 'lucide-react'
import { formatPatientDocument } from '../../lib/format'
import { AnamnesisPrintA4 } from './AnamnesisPrintA4'
import type { AnamnesisFormValues } from './anamnesis-types'
import { getPatientFullName, type Patient } from './patient-types'

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

/**
 * Vista previa A4 e impresión de la historia clínica.
 *
 * Se abre como overlay propio (`z-[60]`) y no con `<Modal>`: el diálogo de la
 * anamnesis ya está abierto y dos `Modal` anidados compartirían el cierre con
 * Escape. El teclado se atiende desde `window` en fase de captura, antes que el
 * `Modal` de la ficha: Escape cierra solo la vista previa y Tab queda atrapado
 * entre sus botones.
 *
 * La hoja que se manda a la impresora se monta en un portal
 * `body > .anamnesis-print-printonly`, igual que la factura: `@media print`
 * oculta la aplicación y deja únicamente la hoja A4.
 */

export type AnamnesisPrintModalProps = {
  patient: Patient
  /** Valores actuales del formulario (con o sin guardar). */
  values: AnamnesisFormValues
  consentSignedAt: string | null
  onClose: () => void
}

export function AnamnesisPrintModal({
  patient,
  values,
  consentSignedAt,
  onClose,
}: AnamnesisPrintModalProps) {
  const [pendingPrint, setPendingPrint] = useState(false)
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!pendingPrint) return

    // Deja que React pinte la hoja antes de abrir el diálogo del navegador.
    const timer = window.setTimeout(() => {
      window.print()
      setPendingPrint(false)
    }, 150)

    return () => window.clearTimeout(timer)
  }, [pendingPrint])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        onClose()
        return
      }

      if (event.key !== 'Tab') return

      const panel = panelRef.current
      if (!panel) return

      // El modal de la ficha queda detrás: su trampa de foco no debe moverse.
      event.stopPropagation()

      const focusable = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (element) => element.offsetParent !== null,
      )

      if (focusable.length === 0) {
        event.preventDefault()
        panel.focus()
        return
      }

      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const activeElement = document.activeElement

      if (event.shiftKey && (activeElement === first || activeElement === panel)) {
        event.preventDefault()
        last.focus()
        return
      }

      if (!event.shiftKey && activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    window.addEventListener('keydown', handleKeyDown, true)

    return () => window.removeEventListener('keydown', handleKeyDown, true)
  }, [onClose])

  const sheet = (
    <AnamnesisPrintA4
      patient={patient}
      values={values}
      consentSignedAt={consentSignedAt}
    />
  )

  return (
    <>
      {createPortal(
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label="Vista previa de la historia clínica en A4"
          tabIndex={-1}
          className="fixed inset-0 z-[60] flex flex-col bg-ink-950/70 backdrop-blur-sm"
        >
          <header className="flex shrink-0 flex-col gap-2 border-b border-white/10 bg-ink-950 px-4 py-3 text-white sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-semibold">Vista previa A4 · Historia clínica</p>
              <p className="mt-0.5 truncate text-xs text-white/60">
                {getPatientFullName(patient)} ·{' '}
                {formatPatientDocument(patient.document_type, patient.document_number)}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/20 px-3 py-2 text-sm font-medium text-white/80 transition-colors hover:bg-white/10"
              >
                <X className="size-4" aria-hidden="true" />
                Cerrar
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => setPendingPrint(true)}
                disabled={pendingPrint}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-ink-950 shadow-sm shadow-brand-500/30 ring-1 ring-brand-600/25 transition-colors hover:bg-brand-400 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {pendingPrint ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Printer className="size-4" aria-hidden="true" />
                )}
                {pendingPrint ? 'Preparando…' : 'Imprimir / Guardar PDF'}
              </button>
            </div>
          </header>

          <p className="shrink-0 border-b border-slate-200 bg-white/95 px-4 py-1.5 text-[11px] leading-relaxed text-slate-500">
            La hoja se imprime en A4 sin el fondo de la aplicación. En el diálogo del navegador
            elegí «Guardar como PDF» para descargar el archivo.
          </p>

          <div className="anamnesis-print-viewport flex-1 overflow-auto bg-slate-300/70 p-4 sm:p-6">
            <div className="mx-auto w-fit shadow-2xl">{sheet}</div>
          </div>
        </div>,
        document.body,
      )}

      {createPortal(
        <div className="anamnesis-print-printonly" aria-hidden="true">
          {sheet}
        </div>,
        document.body,
      )}
    </>
  )
}
