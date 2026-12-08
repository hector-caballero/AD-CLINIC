/**
 * Traducción de errores de PostgREST / Supabase al cargar el tablero.
 *
 * El tablero consulta varias tablas y vistas en paralelo; un error de permisos
 * o una migración sin aplicar dejaría la portada en blanco, así que el mensaje
 * tiene que decir qué revisar.
 *
 * Códigos relevantes:
 * - `42P01`: falta una tabla del módulo (migración sin aplicar).
 * - `42703` / `PGRST204`: falta una columna (p. ej. `invoices.issued_at`).
 * - `PGRST205`: falta una vista (`patient_balances`, `transaction_invoicing`).
 * - `42501` / `PGRST301` / `PGRST303`: sesión sin permisos.
 */

type PostgrestLikeError = {
  code?: string
  message?: string
  details?: string | null
  hint?: string | null
}

const NETWORK_PATTERN =
  /failed to fetch|networkerror|network request failed|load failed|fetch failed|timeout|timed out|econn|enotfound|offline/i

const GENERIC_MESSAGE = 'No se pudo cargar el tablero de la clínica. Intentá de nuevo.'

export function getDashboardErrorMessage(error: unknown): string {
  if (!error) return GENERIC_MESSAGE

  const candidate = error as PostgrestLikeError
  const rawMessage =
    typeof candidate.message === 'string' && candidate.message.trim()
      ? candidate.message.trim()
      : error instanceof Error
        ? error.message
        : ''

  const isOffline = typeof navigator !== 'undefined' && !navigator.onLine

  if (isOffline || NETWORK_PATTERN.test(rawMessage)) {
    return 'No hay conexión con el servidor. El tablero muestra los últimos datos cargados; volvé a actualizar cuando recuperes la red.'
  }

  switch (candidate.code) {
    case '42P01':
      return 'Falta una tabla del tablero en la base. Aplicá las migraciones pendientes en Supabase.'
    case '42703':
    case 'PGRST204':
      return 'Falta una columna que el tablero necesita (por ejemplo en citas, caja o facturación). Verificá las migraciones aplicadas.'
    case 'PGRST205':
      return 'Falta una vista del tablero en la base (saldos o facturación de cobros). Volvé a aplicar la migración correspondiente.'
    case '42501':
    case 'PGRST301':
    case 'PGRST303':
      return 'Tu sesión no tiene permisos para leer el tablero. Volvé a iniciar sesión.'
    default:
      break
  }

  return rawMessage || GENERIC_MESSAGE
}

/** Envuelve cualquier fallo en un `Error` con el mensaje ya traducido. */
export function toDashboardError(error: unknown): Error {
  return new Error(getDashboardErrorMessage(error))
}
