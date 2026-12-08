import type { AppointmentStatus } from '../appointments/appointment-types'

/**
 * Contrato del tablero clínico y financiero (`/`).
 *
 * Reúne en una sola foto lo que la clínica necesita ver al abrir la app:
 * pacientes activos, citas del día, tratamientos en curso, saldos por cobrar,
 * cobros de caja y facturación del mes.
 */

/** Cita del día tal como la muestra el tablero (paciente y profesional ya resueltos). */
export type DashboardAppointment = {
  id: string
  patientId: string
  patientName: string
  /** Profesional que atiende (`null` si la cita no tiene odontólogo asignado). */
  dentistName: string | null
  startsAt: string
  endsAt: string
  status: AppointmentStatus
  reason: string
  room: string | null
}

/** Desglose por estado de las citas de hoy. */
export type DashboardTodaySummary = {
  total: number
  /** Programadas o con pedido de reagenda: todavía sin confirmar. */
  pending: number
  confirmed: number
  /** En sala de espera (`checked_in`). */
  waiting: number
  completed: number
  cancelled: number
  noShow: number
}

/** Foto completa del tablero. */
export type DashboardMetrics = {
  /** Momento en que se leyó la información (ISO). */
  generatedAt: string
  today: DashboardTodaySummary
  /** Citas del día ordenadas por hora de inicio. */
  agenda: DashboardAppointment[]
  patients: {
    active: number
    newThisMonth: number
  }
  treatments: {
    /** Presupuestados: cargados en el odontograma pero todavía sin realizar. */
    planned: number
    inProgress: number
  }
  finance: {
    /** Suma de los saldos a favor de la clínica (`patient_balances.balance > 0`). */
    pendingBalance: number
    /** Pacientes con deuda (₲ 1 o más). */
    debtors: number
    /** Cobros confirmados de hoy (`transactions` tipo pago, estado pagado). */
    collectedToday: number
    paymentsToday: number
  }
  invoicing: {
    /** Total facturado en el mes (facturas emitidas y vigentes). */
    billedThisMonth: number
    invoicesThisMonth: number
    /** Cobros confirmados con importe todavía sin facturar. */
    pendingToInvoice: number
    pendingToInvoiceAmount: number
  }
}

/**
 * Estados en los que la cita todavía espera al paciente o al profesional.
 * Se usan para armar la lista de «próximas citas» del día.
 */
export const DASHBOARD_OPEN_STATUSES: AppointmentStatus[] = [
  'scheduled',
  'confirmed',
  'reschedule_requested',
  'checked_in',
]
