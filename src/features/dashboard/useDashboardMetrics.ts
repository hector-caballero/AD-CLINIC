import { useCallback, useEffect, useState } from 'react'
import { subscribeAssistantDataChanges } from '../voice-assistant/assistant-events'
import { fetchDashboardMetrics } from './dashboard-service'
import type { DashboardMetrics } from './dashboard-types'

type DashboardSnapshot = {
  reloadToken: number
  metrics: DashboardMetrics
}

/**
 * Métricas del tablero clínico y financiero.
 *
 * Misma estrategia que `useCashOverview`: se guarda la foto junto al token de
 * recarga, así al pedir una actualización los datos anteriores siguen visibles
 * mientras llega la respuesta (`isRefreshing`) y el esqueleto solo aparece en la
 * primera carga (`isLoading`).
 *
 * El copiloto clínico escribe en la base desde el layout, así que también se
 * escucha su aviso para refrescar la portada sin que el usuario haga nada.
 */
export function useDashboardMetrics() {
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)

  const isStale = snapshot?.reloadToken !== reloadToken
  const isLoading = isStale && snapshot === null
  const isRefreshing = isStale && snapshot !== null

  useEffect(() => {
    let isCurrent = true

    fetchDashboardMetrics()
      .then((metrics) => {
        if (!isCurrent) return

        setSnapshot({ reloadToken, metrics })
        setError(null)
      })
      .catch((cause: unknown) => {
        if (!isCurrent) return

        setError(
          cause instanceof Error
            ? cause.message
            : 'No se pudo cargar el tablero de la clínica.',
        )
      })

    return () => {
      isCurrent = false
    }
  }, [reloadToken])

  // Un cambio del copiloto (cita nueva, hallazgo del odontograma) deja la
  // portada desactualizada: se vuelve a leer sin mostrar el esqueleto.
  useEffect(
    () => subscribeAssistantDataChanges(() => setReloadToken((token) => token + 1)),
    [],
  )

  const reload = useCallback(() => setReloadToken((token) => token + 1), [])

  return {
    metrics: snapshot?.metrics ?? null,
    isLoading,
    isRefreshing,
    error,
    reload,
  }
}
