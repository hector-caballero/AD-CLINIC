import {
  ArrowRight,
  Banknote,
  CalendarDays,
  FileText,
  Stethoscope,
  Users,
  Wallet,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatPYG } from '../../lib/format'
import type { DashboardMetrics } from './dashboard-types'

/**
 * Tarjetas KPI del tablero.
 *
 * Cada tarjeta es un enlace al módulo que la explica: pacientes, agenda,
 * odontograma, caja o facturación. Mientras no hay métricas se muestra «—» y un
 * esqueleto en la primera carga (`isLoading`).
 */

const COUNT_FORMATTER = new Intl.NumberFormat('es-PY')

function formatCount(value: number): string {
  return COUNT_FORMATTER.format(value)
}

type KpiCard = {
  id: string
  label: string
  value: string
  hint: string
  icon: typeof Users
  to: string
  iconClass: string
}

function buildCards(metrics: DashboardMetrics | null): KpiCard[] {
  const today = metrics?.today
  const patients = metrics?.patients
  const treatments = metrics?.treatments
  const finance = metrics?.finance
  const invoicing = metrics?.invoicing

  return [
    {
      id: 'patients',
      label: 'Pacientes activos',
      value: patients ? formatCount(patients.active) : '—',
      hint: patients
        ? `${formatCount(patients.newThisMonth)} nuevos este mes`
        : 'Sin datos del padrón',
      icon: Users,
      to: '/pacientes',
      iconClass: 'bg-brand-50 text-brand-700',
    },
    {
      id: 'appointments',
      label: 'Citas de hoy',
      value: today ? formatCount(today.total) : '—',
      hint: today
        ? `${today.pending} pendientes · ${today.confirmed} confirmadas · ${today.waiting} en sala · ${today.completed} atendidas`
        : 'Sin datos de la agenda',
      icon: CalendarDays,
      to: '/citas',
      iconClass: 'bg-sky-50 text-sky-700',
    },
    {
      id: 'treatments',
      label: 'Tratamientos activos',
      value: treatments ? formatCount(treatments.planned + treatments.inProgress) : '—',
      hint: treatments
        ? `${formatCount(treatments.planned)} presupuestados · ${formatCount(treatments.inProgress)} en curso`
        : 'Sin datos del odontograma',
      icon: Stethoscope,
      to: '/odontograma',
      iconClass: 'bg-bronze-50 text-bronze-700',
    },
    {
      id: 'balance',
      label: 'Saldo pendiente por cobrar',
      value: finance ? formatPYG(finance.pendingBalance) : '—',
      hint: finance
        ? `${formatCount(finance.debtors)} pacientes con deuda`
        : 'Sin datos de saldos',
      icon: Wallet,
      to: '/caja',
      iconClass: 'bg-amber-50 text-amber-700',
    },
    {
      id: 'collected',
      label: 'Cobrado hoy en Caja',
      value: finance ? formatPYG(finance.collectedToday) : '—',
      hint: finance
        ? `${formatCount(finance.paymentsToday)} cobros confirmados`
        : 'Sin datos de caja',
      icon: Banknote,
      to: '/caja',
      iconClass: 'bg-emerald-50 text-emerald-700',
    },
    {
      id: 'invoiced',
      label: 'Facturado este mes',
      value: invoicing ? formatPYG(invoicing.billedThisMonth) : '—',
      hint: invoicing
        ? `${formatCount(invoicing.invoicesThisMonth)} facturas · ${formatCount(
            invoicing.pendingToInvoice,
          )} cobros sin facturar`
        : 'Sin datos de facturación',
      icon: FileText,
      to: '/facturacion',
      iconClass: 'bg-indigo-50 text-indigo-700',
    },
  ]
}

type DashboardKpiCardsProps = {
  metrics: DashboardMetrics | null
  isLoading: boolean
}

export function DashboardKpiCards({ metrics, isLoading }: DashboardKpiCardsProps) {
  const cards = buildCards(metrics)
  const showSkeleton = isLoading && !metrics

  return (
    <section
      aria-label="Indicadores del día"
      aria-busy={showSkeleton}
      className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
    >
      {showSkeleton
        ? cards.map((card) => (
            <div
              key={card.id}
              aria-hidden="true"
              className="h-[132px] animate-pulse rounded-2xl border border-slate-200/70 bg-white/60"
            />
          ))
        : cards.map((card) => {
            const Icon = card.icon

            return (
              <Link
                key={card.id}
                to={card.to}
                className="group flex flex-col rounded-2xl border border-slate-200/80 bg-white/85 p-5 shadow-card backdrop-blur-md transition-colors hover:border-brand-300 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-medium text-slate-500">{card.label}</p>
                  <span
                    className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${card.iconClass}`}
                  >
                    <Icon className="size-4.5" aria-hidden="true" />
                  </span>
                </div>
                <p className="mt-3 text-2xl font-semibold tracking-tight tabular-nums text-slate-900 sm:text-3xl">
                  {card.value}
                </p>
                <p className="mt-1 flex items-center justify-between gap-2 text-xs text-slate-400">
                  <span>{card.hint}</span>
                  <ArrowRight
                    className="size-3.5 shrink-0 text-slate-300 transition-colors group-hover:text-brand-600"
                    aria-hidden="true"
                  />
                </p>
              </Link>
            )
          })}
    </section>
  )
}
