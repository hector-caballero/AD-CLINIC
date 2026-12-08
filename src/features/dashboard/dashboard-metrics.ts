import {
  getAppointmentPatientName,
  type AppointmentWithPatient,
} from '../appointments/appointment-types'
import { getStaffName, type StaffNameMap } from '../team/staff-directory'
import {
  DASHBOARD_OPEN_STATUSES,
  type DashboardAppointment,
  type DashboardMetrics,
  type DashboardTodaySummary,
} from './dashboard-types'

/**
 * Cálculos puros del tablero: no tocan Supabase.
 *
 * Los importes llegan de PostgREST como `numeric` (a veces string), así que
 * todas las sumas pasan por `toAmount` y nunca devuelven `NaN`.
 */

/** `numeric` de PostgREST → número (0 si viene vacío o inválido). */
export function toAmount(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(value)

  return Number.isFinite(parsed) ? parsed : 0
}

/** Suma una columna numérica de filas ya traídas (PostgREST no hace `sum`). */
export function sumColumn<T>(rows: T[], getValue: (row: T) => unknown): number {
  return rows.reduce((total, row) => total + toAmount(getValue(row)), 0)
}

/** Citas del día → entradas del tablero con paciente y profesional resueltos. */
export function buildAgenda(
  appointments: AppointmentWithPatient[],
  staffNames: StaffNameMap,
): DashboardAppointment[] {
  return appointments
    .map((appointment) => ({
      id: appointment.id,
      patientId: appointment.patient_id,
      patientName: getAppointmentPatientName(appointment),
      dentistName: getStaffName(staffNames, appointment.dentist_id),
      startsAt: appointment.starts_at,
      endsAt: appointment.ends_at,
      status: appointment.status,
      reason: appointment.reason,
      room: appointment.room ?? null,
    }))
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.id.localeCompare(b.id))
}

/**
 * Desglose por estado de las citas del día.
 *
 * «Pendientes» agrupa las programadas y las que pidieron reagendar: en ambos
 * casos la clínica todavía no tiene confirmación del paciente.
 */
export function buildTodaySummary(agenda: DashboardAppointment[]): DashboardTodaySummary {
  const summary: DashboardTodaySummary = {
    total: agenda.length,
    pending: 0,
    confirmed: 0,
    waiting: 0,
    completed: 0,
    cancelled: 0,
    noShow: 0,
  }

  for (const appointment of agenda) {
    switch (appointment.status) {
      case 'scheduled':
      case 'reschedule_requested':
        summary.pending += 1
        break
      case 'confirmed':
        summary.confirmed += 1
        break
      case 'checked_in':
        summary.waiting += 1
        break
      case 'completed':
        summary.completed += 1
        break
      case 'cancelled':
        summary.cancelled += 1
        break
      case 'no_show':
        summary.noShow += 1
        break
    }
  }

  return summary
}

/**
 * Citas que todavía no terminaron (estado abierto y hora de fin por delante).
 *
 * Es la lista que muestra el tablero: no interesa lo que ya se atendió ni lo
 * que se canceló. Con una hora inválida se conserva la cita para no ocultarla.
 */
export function getUpcomingAppointments(
  agenda: DashboardAppointment[],
  now: Date = new Date(),
): DashboardAppointment[] {
  const reference = now.getTime()

  return agenda.filter((appointment) => {
    if (!DASHBOARD_OPEN_STATUSES.includes(appointment.status)) return false

    const endsAt = new Date(appointment.endsAt).getTime()

    return Number.isNaN(endsAt) || endsAt >= reference
  })
}

/** Fuentes ya consultadas por `dashboard-service.ts`. */
export type DashboardSources = {
  appointments: AppointmentWithPatient[]
  staffNames: StaffNameMap
  patients: DashboardMetrics['patients']
  treatments: DashboardMetrics['treatments']
  balances: { balance: unknown }[]
  paymentsToday: { amount: unknown }[]
  invoicesThisMonth: { total: unknown }[]
  pendingInvoicing: { available_amount: unknown }[]
  generatedAt?: string
}

/** Arma la foto del tablero a partir de las filas crudas de Supabase. */
export function buildDashboardMetrics(sources: DashboardSources): DashboardMetrics {
  const agenda = buildAgenda(sources.appointments, sources.staffNames)

  return {
    generatedAt: sources.generatedAt ?? new Date().toISOString(),
    today: buildTodaySummary(agenda),
    agenda,
    patients: sources.patients,
    treatments: sources.treatments,
    finance: {
      pendingBalance: sumColumn(sources.balances, (row) => row.balance),
      debtors: sources.balances.filter((row) => toAmount(row.balance) >= 1).length,
      collectedToday: sumColumn(sources.paymentsToday, (row) => row.amount),
      paymentsToday: sources.paymentsToday.length,
    },
    invoicing: {
      billedThisMonth: sumColumn(sources.invoicesThisMonth, (row) => row.total),
      invoicesThisMonth: sources.invoicesThisMonth.length,
      pendingToInvoice: sources.pendingInvoicing.length,
      pendingToInvoiceAmount: sumColumn(
        sources.pendingInvoicing,
        (row) => row.available_amount,
      ),
    },
  }
}
