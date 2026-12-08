import { supabase } from '../../lib/supabase'
import { fetchAppointmentsForDay } from '../appointments/appointments-service'
import { BALANCES_LIMIT } from '../cash/cash-service'
import {
  addDays,
  addMonths,
  startOfLocalDay,
  startOfLocalMonth,
  todayKey,
} from '../cash/cash-dates'
import { INVOICES_LIMIT } from '../invoicing/invoicing-service'
import { fetchStaffDirectory, toStaffNameMap } from '../team/staff-directory'
import { toDashboardError } from './dashboard-errors'
import { buildDashboardMetrics } from './dashboard-metrics'
import type { DashboardMetrics } from './dashboard-types'

/**
 * Lectura del tablero clínico y financiero.
 *
 * Todas las consultas salen en paralelo: la portada tiene que abrir rápido.
 * PostgREST no expone `sum` sobre tablas (solo RPC), así que los importes se
 * piden como filas acotadas y se suman en `dashboard-metrics.ts`.
 */

/** Cobros de un día: más que suficiente para una clínica. */
const DAY_PAYMENTS_LIMIT = 500

/** Cobros pendientes de facturar que entran en el contador del tablero. */
const PENDING_INVOICING_LIMIT = 500

type BalanceRow = { balance: unknown }
type PaymentRow = { amount: unknown }
type InvoiceRow = { total: unknown }
type PendingInvoicingRow = { available_amount: unknown }

/** Un error de cualquier consulta corta la carga: la foto quedaría incompleta. */
function ensureOk(result: { error: unknown }): void {
  if (result.error) throw toDashboardError(result.error)
}

export async function fetchDashboardMetrics(now: Date = new Date()): Promise<DashboardMetrics> {
  const dayStart = startOfLocalDay(now)
  const dayStartIso = dayStart.toISOString()
  const dayEndIso = addDays(dayStart, 1).toISOString()
  const monthStart = startOfLocalMonth(now)
  const monthStartIso = monthStart.toISOString()
  const monthEndIso = addMonths(monthStart, 1).toISOString()

  const [
    appointments,
    staff,
    patientsActiveResult,
    patientsNewResult,
    treatmentsPlannedResult,
    treatmentsInProgressResult,
    balancesResult,
    paymentsResult,
    invoicesResult,
    pendingInvoicingResult,
  ] = await Promise.all([
    fetchAppointmentsForDay(todayKey(now)),
    fetchStaffDirectory(),
    supabase
      .from('patients')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'active')
      .is('deleted_at', null),
    supabase
      .from('patients')
      .select('id', { count: 'exact', head: true })
      .is('deleted_at', null)
      .gte('created_at', monthStartIso),
    supabase
      .from('patient_treatments')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'planned'),
    supabase
      .from('patient_treatments')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'in_progress'),
    supabase.from('patient_balances').select('balance').limit(BALANCES_LIMIT),
    supabase
      .from('transactions')
      .select('amount')
      .eq('type', 'payment')
      .eq('status', 'paid')
      .gte('paid_at', dayStartIso)
      .lt('paid_at', dayEndIso)
      .limit(DAY_PAYMENTS_LIMIT),
    supabase
      .from('invoices')
      .select('total')
      .eq('status', 'issued')
      .gte('issued_at', monthStartIso)
      .lt('issued_at', monthEndIso)
      .limit(INVOICES_LIMIT),
    supabase
      .from('transaction_invoicing')
      .select('available_amount')
      .eq('type', 'payment')
      .eq('status', 'paid')
      .gt('available_amount', 0)
      .limit(PENDING_INVOICING_LIMIT),
  ])

  ensureOk(patientsActiveResult)
  ensureOk(patientsNewResult)
  ensureOk(treatmentsPlannedResult)
  ensureOk(treatmentsInProgressResult)
  ensureOk(balancesResult)
  ensureOk(paymentsResult)
  ensureOk(invoicesResult)
  ensureOk(pendingInvoicingResult)

  return buildDashboardMetrics({
    appointments,
    staffNames: toStaffNameMap(staff),
    patients: {
      active: patientsActiveResult.count ?? 0,
      newThisMonth: patientsNewResult.count ?? 0,
    },
    treatments: {
      planned: treatmentsPlannedResult.count ?? 0,
      inProgress: treatmentsInProgressResult.count ?? 0,
    },
    balances: (balancesResult.data ?? []) as unknown as BalanceRow[],
    paymentsToday: (paymentsResult.data ?? []) as unknown as PaymentRow[],
    invoicesThisMonth: (invoicesResult.data ?? []) as unknown as InvoiceRow[],
    pendingInvoicing: (pendingInvoicingResult.data ?? []) as unknown as PendingInvoicingRow[],
    generatedAt: new Date().toISOString(),
  })
}
