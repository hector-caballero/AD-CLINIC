import { useState } from 'react'
import { AlertCircle, Loader2, RefreshCw, WifiOff } from 'lucide-react'
import { formatAppointmentTime } from '../features/appointments/appointment-dates'
import { useAuth } from '../features/auth/AuthContext'
import { DashboardKpiCards } from '../features/dashboard/DashboardKpiCards'
import { DashboardQuickActions } from '../features/dashboard/DashboardQuickActions'
import { TodayAgendaPanel } from '../features/dashboard/TodayAgendaPanel'
import { getUpcomingAppointments } from '../features/dashboard/dashboard-metrics'
import type { DashboardMetrics } from '../features/dashboard/dashboard-types'
import { useDashboardMetrics } from '../features/dashboard/useDashboardMetrics'
import { useOnlineStatus } from '../hooks/useOnlineStatus'
import { formatLongDate, formatPYG, getGreeting } from '../lib/format'

/**
 * Tablero clínico y financiero de la clínica.
 *
 * Es la portada de la app y la foto del día: pacientes activos, agenda,
 * tratamientos en curso, saldos, caja y facturación, todo leído de Supabase en
 * paralelo (`useDashboardMetrics`). Los KPI enlazan al módulo que los explica y
 * la sección inferior combina la agenda de hoy con los accesos rápidos.
 */

const REFRESH_BUTTON_CLASS =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition-colors hover:border-brand-300 hover:text-brand-700 disabled:cursor-not-allowed disabled:opacity-60'

/** Frase del encabezado: agenda del día y próxima cita. */
function buildScheduleSummary(metrics: DashboardMetrics, now: Date): string {
  if (metrics.today.total === 0) {
    return 'Hoy no hay citas agendadas: podés crear una desde los accesos rápidos.'
  }

  const upcoming = getUpcomingAppointments(metrics.agenda, now)
  const next = upcoming[0]
  const counts = [
    `${metrics.today.total} ${metrics.today.total === 1 ? 'cita' : 'citas'} para hoy`,
    `${metrics.today.pending} pendientes`,
    `${metrics.today.confirmed} confirmadas`,
    `${metrics.today.waiting} en sala`,
    `${metrics.today.completed} atendidas`,
  ]
  const nextText = next
    ? ` Próxima: ${formatAppointmentTime(next.startsAt)} · ${next.patientName}.`
    : ' No quedan citas por delante.'

  return `${counts.join(' · ')}.${nextText}`
}

export default function DashboardPage() {
  const { user, profile } = useAuth()
  const isOnline = useOnlineStatus()
  const { metrics, isLoading, isRefreshing, error, reload } = useDashboardMetrics()
  // Fecha fijada al montar: `new Date()` no debe ejecutarse en cada render.
  const [today] = useState(() => new Date())

  // La agenda se evalúa contra el momento en que se leyó la información, no
  // contra el del primer render: así «próximas citas» sigue siendo coherente
  // después de actualizar el tablero.
  const referenceNow = metrics ? new Date(metrics.generatedAt) : today

  const displayName = profile?.full_name?.trim() || user?.email?.split('@')[0] || null
  const greeting = `${getGreeting(today)}${displayName ? `, ${displayName}` : ''}`
  const lastUpdated = metrics ? formatAppointmentTime(metrics.generatedAt) : null

  const scheduleText = metrics
    ? buildScheduleSummary(metrics, referenceNow)
    : isLoading
      ? 'Cargando el resumen del día…'
      : 'El resumen del día no está disponible por ahora. Volvé a intentar con «Actualizar».'

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-sm text-slate-500">{formatLongDate(today)}</p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            {greeting}
          </h2>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-slate-600">{scheduleText}</p>
          {metrics && (
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
              <span>
                Por cobrar{' '}
                <strong className="font-semibold text-slate-700">
                  {formatPYG(metrics.finance.pendingBalance)}
                </strong>
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span>
                Cobrado hoy{' '}
                <strong className="font-semibold text-slate-700">
                  {formatPYG(metrics.finance.collectedToday)}
                </strong>
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span>
                Facturado este mes{' '}
                <strong className="font-semibold text-slate-700">
                  {formatPYG(metrics.invoicing.billedThisMonth)}
                </strong>
              </span>
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {lastUpdated && (
            <span className="hidden text-xs tabular-nums text-slate-400 sm:inline">
              Datos de las {lastUpdated}
            </span>
          )}
          <button
            type="button"
            onClick={reload}
            disabled={isRefreshing}
            aria-busy={isRefreshing}
            className={REFRESH_BUTTON_CLASS}
          >
            {isRefreshing ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="size-4" aria-hidden="true" />
            )}
            {isRefreshing ? 'Actualizando…' : 'Actualizar'}
          </button>
        </div>
      </section>

      {!isOnline && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          <WifiOff className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>
            Sin conexión: el tablero muestra la última información cargada
            {lastUpdated ? ` (${lastUpdated})` : ''}. Podés seguir consultando; los cambios se
            guardan al recuperar la red.
          </p>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            {metrics
              ? `No se pudo actualizar el tablero: ${error} Seguimos mostrando los datos de las ${lastUpdated}.`
              : error}
          </span>
          <button
            type="button"
            onClick={reload}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-red-700 ring-1 ring-red-200 transition-colors hover:bg-red-100"
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            Reintentar
          </button>
        </div>
      )}

      <DashboardKpiCards metrics={metrics} isLoading={isLoading} />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <TodayAgendaPanel metrics={metrics} isLoading={isLoading} now={referenceNow} />
        <DashboardQuickActions />
      </div>
    </div>
  )
}
