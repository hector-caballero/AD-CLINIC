import {
  ArrowRight,
  CalendarPlus,
  FilePlus,
  HandCoins,
  Stethoscope,
  UserPlus,
} from 'lucide-react'
import { Link } from 'react-router-dom'

/**
 * Accesos rápidos del mostrador.
 *
 * Son enlaces profundos a las pantallas con el modal ya abierto:
 * `?nuevo=1` (paciente), `?nueva=1` (cita), `?cobrar=1` (cobro) y `?emitir=1`
 * (factura). «Abrir odontograma» lleva al selector de paciente del módulo.
 */

const QUICK_ACTIONS = [
  {
    label: 'Registrar paciente',
    detail: 'Alta de ficha y datos de contacto',
    to: '/pacientes?nuevo=1',
    icon: UserPlus,
    tone: 'bg-brand-50 text-brand-700',
  },
  {
    label: 'Agendar cita',
    detail: 'Agenda del día con recordatorio',
    to: '/citas?nueva=1',
    icon: CalendarPlus,
    tone: 'bg-sky-50 text-sky-700',
  },
  {
    label: 'Abrir odontograma',
    detail: 'Historia clínica por pieza dental',
    to: '/odontograma',
    icon: Stethoscope,
    tone: 'bg-bronze-50 text-bronze-700',
  },
  {
    label: 'Registrar cobro',
    detail: 'Caja, abonos y cuenta corriente',
    to: '/caja?cobrar=1',
    icon: HandCoins,
    tone: 'bg-emerald-50 text-emerald-700',
  },
  {
    label: 'Emitir factura',
    detail: 'Comprobante con timbrado SET',
    to: '/facturacion?emitir=1',
    icon: FilePlus,
    tone: 'bg-indigo-50 text-indigo-700',
  },
]

export function DashboardQuickActions() {
  return (
    <section
      aria-labelledby="dashboard-quick-actions-title"
      className="rounded-2xl border border-slate-200/80 bg-white/85 p-4 shadow-card backdrop-blur-md sm:p-5"
    >
      <h2
        id="dashboard-quick-actions-title"
        className="text-base font-semibold tracking-tight text-slate-900"
      >
        Accesos rápidos de clínica
      </h2>
      <p className="mt-0.5 text-xs text-slate-500">Las tareas de mostrador en un toque.</p>

      <div className="mt-4 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-1">
        {QUICK_ACTIONS.map((action) => {
          const Icon = action.icon

          return (
            <Link
              key={action.label}
              to={action.to}
              className="group flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-3 transition-colors hover:border-brand-300 hover:bg-brand-50/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 active:bg-brand-50/70"
            >
              <span
                className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${action.tone}`}
              >
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-slate-900">
                  {action.label}
                </span>
                <span className="block truncate text-xs text-slate-500">{action.detail}</span>
              </span>
              <ArrowRight
                className="size-4 shrink-0 text-slate-300 transition-colors group-hover:text-brand-600"
                aria-hidden="true"
              />
            </Link>
          )
        })}
      </div>
    </section>
  )
}
