import { ArrowRight, CalendarClock, Stethoscope } from 'lucide-react'
import { Link } from 'react-router-dom'
import { APPOINTMENT_STATUS_META } from '../appointments/appointment-types'
import { formatAppointmentTime } from '../appointments/appointment-dates'
import { getUpcomingAppointments } from './dashboard-metrics'
import type { DashboardAppointment, DashboardMetrics } from './dashboard-types'

/**
 * Agenda de hoy: las citas que todavía no terminaron, en orden de horario.
 *
 * Cada fila abre el odontograma del paciente (`/odontograma?paciente=<id>`), que
 * es la acción clínica que sigue después de recibir a la persona en el box.
 */

const SKELETON_ROWS = [0, 1, 2, 3]

type TodayAgendaPanelProps = {
  metrics: DashboardMetrics | null
  isLoading: boolean
  /** Momento del render: define qué citas todavía están por delante. */
  now: Date
}

export function TodayAgendaPanel({ metrics, isLoading, now }: TodayAgendaPanelProps) {
  const upcoming = metrics ? getUpcomingAppointments(metrics.agenda, now) : []
  const showSkeleton = isLoading && !metrics
  const subtitle = metrics
    ? `${upcoming.length} por delante · ${metrics.today.total} en total`
    : 'Citas del día ordenadas por hora'

  return (
    <section
      aria-labelledby="dashboard-agenda-title"
      aria-busy={showSkeleton}
      className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/85 shadow-card backdrop-blur-md"
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-4 sm:px-5">
        <div>
          <h2
            id="dashboard-agenda-title"
            className="text-base font-semibold tracking-tight text-slate-900"
          >
            Agenda de hoy
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
        </div>
        <Link
          to="/citas"
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-brand-700 transition-colors hover:bg-brand-50"
        >
          Ver agenda
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </header>

      {showSkeleton ? (
        <ul className="divide-y divide-slate-100" aria-hidden="true">
          {SKELETON_ROWS.map((row) => (
            <li key={row} className="flex animate-pulse items-center gap-3 px-4 py-4 sm:px-5">
              <span className="h-4 w-12 rounded bg-slate-100" />
              <span className="h-4 flex-1 rounded bg-slate-100" />
              <span className="h-4 w-16 rounded bg-slate-100" />
            </li>
          ))}
        </ul>
      ) : !metrics ? (
        <p className="px-4 py-10 text-center text-sm text-slate-500 sm:px-5">
          No se pudo cargar la agenda del día. Usá «Actualizar» para reintentar.
        </p>
      ) : upcoming.length === 0 ? (
        <div className="flex flex-col items-center px-6 py-10 text-center">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
            <CalendarClock className="size-6" aria-hidden="true" />
          </span>
          <p className="mt-3 text-sm font-semibold text-slate-900">
            No quedan citas por delante hoy
          </p>
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
            {metrics.today.total === 0
              ? 'Todavía no hay citas agendadas para hoy. Agendá una desde la agenda o con un acceso rápido.'
              : `Se atendieron ${metrics.today.completed} de ${metrics.today.total} citas. Revisá la agenda para ver el detalle del día.`}
          </p>
          <Link
            to="/citas?nueva=1"
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-ink-950 shadow-sm shadow-brand-500/30 ring-1 ring-brand-600/25 transition-colors hover:bg-brand-400"
          >
            <CalendarClock className="size-4" aria-hidden="true" />
            Agendar cita
          </Link>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {upcoming.map((appointment) => (
            <AgendaRow key={appointment.id} appointment={appointment} />
          ))}
        </ul>
      )}

      {metrics && (
        <p className="border-t border-slate-100 px-4 py-3 text-xs tabular-nums text-slate-400 sm:px-5">
          {metrics.today.completed} atendidas · {metrics.today.cancelled} canceladas ·{' '}
          {metrics.today.noShow} no asistió
        </p>
      )}
    </section>
  )
}

type AgendaRowProps = {
  appointment: DashboardAppointment
}

function AgendaRow({ appointment }: AgendaRowProps) {
  const meta = APPOINTMENT_STATUS_META[appointment.status]

  return (
    <li className="relative flex flex-col gap-2 py-3.5 pl-5 pr-4 sm:flex-row sm:items-center sm:justify-between sm:pr-5">
      <span
        aria-hidden="true"
        className={`absolute inset-y-3 left-0 w-1 rounded-r-full ${meta.accent}`}
      />

      <div className="flex min-w-0 items-start gap-3">
        <div className="w-14 shrink-0">
          <p className="text-sm font-semibold tabular-nums text-slate-900">
            {formatAppointmentTime(appointment.startsAt)}
          </p>
          <p className="text-[11px] tabular-nums text-slate-400">
            hasta {formatAppointmentTime(appointment.endsAt)}
          </p>
        </div>

        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-900">
            {appointment.patientName}
          </p>
          <p className="truncate text-xs text-slate-500">
            {appointment.dentistName ?? 'Sin profesional asignado'}
            {appointment.room ? ` · ${appointment.room}` : ''}
          </p>
          <p className="truncate text-xs text-slate-400">{appointment.reason}</p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 pl-[68px] sm:pl-0">
        <span
          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${meta.badge}`}
        >
          {meta.label}
        </span>
        <Link
          to={`/odontograma?paciente=${appointment.patientId}`}
          title={`Abrir el odontograma de ${appointment.patientName}`}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-brand-300 hover:text-brand-700"
        >
          <Stethoscope className="size-3.5" aria-hidden="true" />
          Odontograma
        </Link>
      </div>
    </li>
  )
}
