# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `oxlint-tsgolint` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.

---

## AD Clinic — configuración del proyecto

Stack: **Vite 8 + React 19 + TypeScript**, **Tailwind CSS 4** (plugin `@tailwindcss/vite`),
**@supabase/supabase-js**, **lucide-react** y **vite-plugin-pwa** (Workbox) para la PWA offline.

### 1. Variables de entorno

```bash
# Windows (PowerShell)
Copy-Item .env.example .env
```

| Variable | Descripción |
| --- | --- |
| `VITE_SUPABASE_URL` | Project URL del proyecto Supabase (`https://<ref>.supabase.co`). |
| `VITE_SUPABASE_ANON_KEY` | Clave pública `anon` / `publishable`. **Nunca** la `service_role`. |
| `VITE_EVOLUTION_API_URL` | URL base de Evolution API (WhatsApp de la clínica), sin `/` final. |
| `VITE_EVOLUTION_API_KEY` | `apikey` global de Evolution API (`AUTHENTICATION_API_KEY`). |
| `VITE_EVOLUTION_INSTANCE` | Nombre de la instancia conectada (por ejemplo `ad-clinic`). |
| `VITE_GEMINI_API_KEY` | API key de Google AI Studio para los dictados asistidos (historia clínica y odontograma). Opcional: sin ella la ficha se completa a mano y el odontograma solo entiende los comandos del parser rápido. |
| `VITE_GEMINI_MODEL` | Modelo de Gemini (por defecto `gemini-flash-latest`). Opcional. |

Las tres variables de Evolution son opcionales: sin ellas la agenda funciona igual y solo se
desactiva el envío automático de recordatorios (con un aviso visible en `/agenda`).

`VITE_GEMINI_API_KEY` también es opcional: si falta, la historia clínica se completa a mano y el
panel de dictado muestra el aviso. Como viaja en el bundle (Vite solo inyecta `VITE_*`), conviene
una clave exclusiva de la clínica restringida por *HTTP referrers* a su dominio y habilitada solo
para la *Generative Language API*.

Los archivos `.env*` están en `.gitignore`; solo se versiona `.env.example`.

### 2. Cliente de Supabase

`src/lib/supabase.ts` exporta el cliente ya configurado (sesión persistente + PKCE) y
valida al arrancar que las variables existan, que la URL sea http(s) y que la clave no sea
`service_role`:

```ts
import { supabase } from './lib/supabase'

const { data, error } = await supabase.from('patients').select('*')
```

Los tipos de `import.meta.env` viven en `src/vite-env.d.ts` (modo estricto: solo se
permiten las variables declaradas allí).

### 3. Tailwind CSS e identidad visual

`src/index.css` importa `tailwindcss` y define la paleta en `@theme` (no hace falta
`tailwind.config.js`):

| Grupo | Tokens | Uso |
| --- | --- | --- |
| Dorado champaña | `brand-50…950` (`#D4AF37`) | Botones primarios, estados activos, focos y detalles |
| Bronce cálido | `bronze-50…900` (`#9A7B56`) | Textos secundarios de marca, iniciales de avatar, etiquetas |
| Neutros cálidos | `slate-50…950` (redefinidos) | Toda la interfaz: hereda el tono marfil sin tocar componentes |
| Tinta | `ink-700…950` (`#2A2724`) | Texto sobre superficies doradas |
| Lienzo | `canvas`, `canvas-warm`, `surface` | Fondo marfil (`#FCFBF9`) y superficies translúcidas |
| Sombras | `shadow-sm`, `shadow-card`, `shadow-panel`, `shadow-gold` | Profundidad suave, nunca negro puro |
| Tipografía | `font-display` (serif editorial) | Logotipo y titulares de marca; el resto usa `font-sans` |

Reglas de la casa: los botones primarios son **dorados con texto `ink-950`** (contraste AA),
nunca blanco sobre dorado; las tarjetas usan `bg-white/85` + `border-slate-200/80` +
`shadow-card`; los modales y el sidebar añaden `backdrop-blur`.

### 4. PWA (offline)

`vite.config.ts` genera el manifest de **AD Clinic** y un service worker con Workbox que:

- precachea el app shell (`js`, `css`, `html`, imágenes y fuentes);
- sirve `index.html` como fallback de navegación (SPA offline), excepto `/auth/*` y `/api/*`;
- cachea con `CacheFirst` solo los objetos **públicos** de Supabase Storage. Los datos
  clínicos (REST/Auth) no se cachean a propósito para no persistir información de pacientes.

La estrategia de actualización es `registerType: 'autoUpdate'` + `skipWaiting: true` +
`clientsClaim: true` + `cleanupOutdatedCaches: true`: al publicar una versión nueva, el
service worker se activa enseguida, toma el control de las pestañas abiertas y descarta
las cachés de precache antiguas. Así los clientes reciben el bundle nuevo sin tener que
borrar caché ni cookies a mano (el contenido se ve al recargar o navegar dentro de la app).

Para probarlo: `npm run build && npm run preview`, y en DevTools → *Application* →
*Service Workers* / *Manifest*. Se puede simular el modo offline con la casilla *Offline*.

Los iconos y el favicon salen del mismo trazado vectorial
(`scripts/generate-brand-assets.mjs`), que los regenera de una sola pasada:

```powershell
npm run brand:assets
```

Genera `public/favicon.svg` + `public/favicon.ico`, `public/icons/icon.svg`,
`icon-192/512.png`, `maskable-192/512.png`, `apple-touch-icon-180.png` y los SVG de
`public/brand/` (`ad-clinic-mark.svg`, `ad-clinic-logo.svg`). Rasteriza con el Chrome/Edge
instalado en modo headless; si no lo encuentra en las rutas habituales, se indica con
`CHROME_PATH`.

El logotipo de la interfaz es el archivo definitivo `public/brand/logo-original.jpeg`
(1280 × 747, no se genera): `src/components/layout/Logo.tsx` lo inserta como placa
redondeada con dos encuadres —`full`, el lockup completo con descriptor y
`object-contain`; y `compact`, recorte de la banda de contenido para barras y cabeceras—
y `Brand.tsx` es el envoltorio que consumen `AppLayout` y `LoginPage`. El ancho se deriva
siempre del alto, así que el logotipo nunca se deforma. El `.jpeg` está incluido en el
precache de Workbox (`globPatterns` de `vite.config.ts`) para que aparezca también sin
conexión.

### 5. Base de datos (SQL)

Las migraciones viven en `supabase/migrations` y se aplican **en orden**:

| Migración | Contenido |
| --- | --- |
| `20261028090000_init_ad_clinic_schema.sql` | Esquema completo: `patients`, `treatments`, `appointments`, `patient_treatments` y `transactions`, índices, triggers de `updated_at`, vista `patient_balances` y políticas RLS. |
| `20261028110000_cash_indexes_and_currency.sql` | Índices de caja y moneda (`PYG`). |
| `20261031100000_team_profiles_and_roles.sql` | Equipo: enum `staff_role`, tabla `profiles`, helpers `current_staff_role()` / `is_admin()`, triggers (perfil al crear usuario en Auth, sincronización de email, protección del último admin) y RLS por rol. |
| `20261031110000_treatments_catalog_pyg.sql` | Precios de referencia del catálogo en guaraníes (solo pisa los importes placeholder en USD) + índices de búsqueda. |
| `20261031120000_odontogram_and_budget.sql` | Odontograma: enums de dentición/cara/estado, tablas `odontograms` y `odontogram_items` con el precio en PYG, validación FDI (11-48 y 51-85), índices anti-duplicado y RLS (lectura para el personal, escritura para odontología y administración). |
| `20261031130000_odontogram_billing.sql` | Cobro del plan: `odontogram_items.patient_treatment_id` (FK al tratamiento de caja, `on delete set null`), índice único por línea cobrada, CHECK de coherencia con el estado `completed` e índice de las líneas pendientes de cobro. |
| `20261104120000_appointment_reschedule_status.sql` | Agrega el valor `reschedule_requested` al enum `appointment_status`. Va solo en su archivo porque PostgreSQL no permite usar un valor de enum nuevo dentro de la misma transacción que lo crea. |
| `20261104120100_appointment_responses.sql` | Tabla de auditoría `appointment_responses` (teléfono, texto recibido, elección, resultado, `payload` sin credenciales) con `wa_message_id` **único** —es la llave de idempotencia del webhook— y las columnas `appointments.patient_response`, `patient_response_at` y `reschedule_requested_at`. |
| `20261104120200_apply_appointment_response.sql` | RPC `apply_appointment_response(...)`: valida el mensaje, busca al paciente por teléfono (últimos 9 dígitos), aplica `1 → confirmed` / `2 → reschedule_requested` sobre la próxima cita pendiente y devuelve el resultado. Todo en una transacción, así que el cambio de estado y la fila de auditoría se guardan juntos. |
| `20261104130000_patient_medical_history.sql` | Historia clínica: tabla `patient_medical_history` (una ficha por paciente, `unique (patient_id)`), trigger de `updated_at`, `child_weight_kg` con CHECK de rango, sello del consentimiento informado y RLS para el personal autenticado. |
| `20261110100000_waiting_room_display.sql` | Pantalla de sala: columnas `room`, `called_at` y `called_by` en `appointments` (+ CHECK de largo y índice parcial de los que están en sala), `appointments` agregada a la publicación `supabase_realtime` con `replica identity full`, y vista `staff_directory` (id, nombre y rol del personal activo) para el selector de profesional y el turnero. |
| `20261111100000_invoicing_paraguay.sql` | Facturación Paraguay: enums fiscales, tablas `tax_issuers`, `clinic_tax_settings`, `invoicing_timbrados`, `invoices` y `expense_invoices`, funciones `next_timbrado_sequence()` / `issue_invoice()` (numeración atómica dentro del timbrado) y RLS. |
| `20261111110000_invoicing_ruc_width.sql` | Ajusta la validación del RUC a base de 5–8 dígitos + verificador (`3870633-4`, `80012345-6`). |
| `20261111120000_fiscal_receiver_documents.sql` | `patients.legal_name` (razón social del contribuyente que completa Tu RUC) y `clinic_tax_settings.occasional_customer_name` / `occasional_customer_ruc` (cliente ocasional / consumidor final configurable, por defecto `44444401-7`). |
| `20261112100000_invoicing_payments_and_installments.sql` | Cobros y cuotas: `invoices.condition` / `installments_count`, `paid_amount`, `balance` generado y `payment_status`; tablas `invoice_payment_allocations` e `invoice_installments` con triggers de recálculo (`refresh_invoice_payment_totals`), vista `transaction_invoicing` (facturado y disponible por cobro) y RPCs `link_invoice_payment`, `register_invoice_payment` y `plan_invoice_installments`. `issue_invoice` ahora recibe la condición, el plan de cuotas, los cobros ya en caja y el cobro que se registra al emitir. |
| `20261113100000_issuer_print_preferences.sql` | Preferencias de impresión por emisor: `tax_issuers.print_format` (`electronic_kude`, `autoimpresor_a4`, `preprinted_overlay`, `manual_none`), `print_copies`, `print_offset_x_mm` / `print_offset_y_mm` (±50 mm, pasos de 0,5) con CHECKs, backfill del formato según el timbrado activo y default `autoimpresor_a4`. |
| `20261214100000_accounting_mode_paraguay.sql` | Modo contable Paraguay (DNIT): en `expense_invoices` agrega `is_shared`, `expense_scope` (`direct`/`indirect`), `expense_category`, `document_type` (`factura`, `boleta_resimple`, `autofactura`, `exterior`, `sin_comprobante`) y `deductible_iva`, con CHECKs de coherencia (compartido ⇒ sin emisor; solo comprobantes legales computan IVA crédito) y backfill de gastos viejos; en `tax_issuers` agrega `shared_expense_share_pct` (0–100); crea la vista `expenses` (`security_invoker`) con los alias canónicos `tax_issuer_id`, `timbrado`, `expense_date`, `taxable_10/5`, `exempt_amount`, `total_amount`; índices y permisos para `authenticated`. |

Se aplican de cualquiera de estas dos formas:

1. Supabase Dashboard → **SQL Editor** → pegar cada archivo completo → *Run* (en orden).
2. Supabase CLI: `supabase db push` (con el proyecto enlazado).

> **Historial de migraciones:** este proyecto se creó pegando el SQL a mano, así que el
> remoto arrancó sin filas en `supabase_migrations.schema_migrations` y `db push` no sabía
> qué estaba aplicado. Se resolvió marcando las migraciones viejas como ya aplicadas y
> dejando que la CLI suba solo las nuevas:
>
> ```bash
> supabase link --project-ref <project-ref>
> supabase migration repair <version>… --status applied --remote --yes   # las 6 iniciales
> supabase db push --remote --yes                                       # solo las nuevas
> supabase migration list --remote                                      # verificar
> ```
>
> `migration repair` **no** ejecuta SQL: solo escribe el registro. Antes de reparar, confírmá
> que los objetos de esa migración existen de verdad en el remoto.


> **RLS de `profiles`:** cada persona ve su propio perfil y administración ve a todo el
> equipo; las escrituras directas a `profiles` quedan restringidas a `admin`. El resto de
> las tablas clínicas sigue con `for all to authenticated` (el rol `anon` no tiene acceso).
>
> **Bootstrap:** al aplicar la migración de equipo, el usuario **más antiguo** de
> `auth.users` queda como `admin` y el resto como `receptionist`, así nadie se queda sin
> administración. Para promover a otra persona:
>
> ```sql
> update public.profiles set role = 'admin' where email = 'persona@clinica.com';
> ```
>
> La base rechaza (`23514`) cualquier cambio que deje al consultorio **sin un
> administrador activo**; la UI muestra el mismo aviso antes de intentarlo.

### 6. Edge Function `team-admin`

Crear usuarios de Auth desde el cliente no es viable: `supabase.auth.signUp()` reemplaza la
sesión del administrador que está en pantalla. Por eso todas las escrituras del módulo de
equipo pasan por una función que usa la `service_role` del proyecto:

```bash
supabase login
supabase link --project-ref <project-ref>
supabase functions deploy team-admin
```

Acciones soportadas (`action` en el body JSON):

| Acción | Body | Efecto |
| --- | --- | --- |
| `create` | `fullName`, `email`, `password`, `role` | Crea el usuario en Auth con `email_confirm: true`, guarda `full_name`/`role` en los metadatos (el trigger crea el perfil) y devuelve el perfil. |
| `update` | `memberId`, `fullName`, `role`, `isActive` | Actualiza `profiles` y sincroniza el acceso en Auth (`ban_duration` en lugar de borrar). Devuelve `warning` si el perfil se guardó pero Auth no quedó sincronizado. |
| `reset-password` | `memberId`, `password` | Define la contraseña nueva; apto para entregar en persona o por un canal seguro. |

La función valida que quien llama sea **admin activo** (con el JWT del request) y que nunca se
quede el consultorio sin administración. Los secretos `SUPABASE_URL`,
`SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` los inyecta Supabase; no se versiona nada.

### 7. Autenticación, roles y navegación

Rutas con **react-router-dom** (`BrowserRouter`) y sesión con **Supabase Auth**. El rol del
personal se lee de `public.profiles`, no de Auth:

| Rol | Alcance |
| --- | --- |
| `admin` | Gestiona equipo (`/equipo`), catálogo de tratamientos y caja. |
| `dentist` | Atiende las citas y registra los tratamientos realizados. |
| `receptionist` | Agenda citas, registra pacientes y carga cobros. |

```
src/
├─ features/auth/
│  ├─ AuthContext.ts          contexto + hook useAuth() + tipos del perfil
│  ├─ AuthProvider.tsx        sesión (getSession + onAuthStateChange) y perfil
│  ├─ auth-profile-service.ts lectura de public.profiles
│  ├─ auth-errors.ts          errores de Auth traducidos al español
│  ├─ RequireAuth.tsx         guard de rutas privadas
│  └─ RequireAdmin.tsx        guard de rutas solo para administración
├─ features/treatments/       catálogo: servicio, hook, toolbar, tabla, modal
├─ features/odontogram/       odontograma SVG, servicio de ítems, presupuesto, estado de cobro y facturación, dictado por voz y cobro del plan
├─ features/team/             equipo: servicio, hook, toolbar, tabla y modales + directorio (`staff_directory`)
├─ features/invoicing/        facturación legal: libro de ventas, emisores, timbrados, gastos e impresión
├─ features/accounting/       modo contable DNIT: períodos, balance por doctor, IVA Form. 120, libros CSV y balance A4
├─ features/dashboard/        tablero clínico y financiero: servicio, métricas, KPI, agenda de hoy y accesos rápidos
├─ features/tv/               pantalla de sala: cola derivada, servicio, Realtime, anuncios y componentes
├─ components/
│  ├─ layout/AppLayout.tsx       sidebar fija (lg+) + drawer móvil + header
│  ├─ layout/ConnectionStatus.tsx indicador PWA en línea / sin conexión
│  ├─ layout/Logo.tsx            placa con el JPEG oficial (encuadres full / compact)
│  ├─ layout/Brand.tsx           envoltorio del logotipo para login y navegación
│  ├─ layout/nav-items.ts        definición de las secciones del menú
│  └─ ui/                        Modal, ConfirmDialog, FullScreenLoader, ComingSoon, TagInput
├─ hooks/useOnlineStatus.ts      eventos online/offline del navegador
└─ pages/                        LoginPage + una página por sección
```

| Ruta | Pantalla | Acceso |
| --- | --- | --- |
| `/login` | Inicio de sesión | Pública |
| `/` | Dashboard | Privada |
| `/pacientes` | Pacientes / fichas clínicas | Privada |
| `/citas` | Agenda de citas | Privada |
| `/tratamientos` | Catálogo de tratamientos (precios en PYG) | Privada |
| `/odontograma` | Odontograma interactivo y presupuesto dental | Privada (escritura: `dentist` / `admin`) |
| `/caja` | Caja y finanzas | Privada |
| `/facturacion` | Facturación legal, emisores, timbrados y gastos | Privada |
| `/tv` | Pantalla de sala (modo TV / turnero), sin el layout con menú | Privada |
| `/equipo` | Equipo y roles | Solo `admin` |

`useAuth()` es la única puerta al estado de sesión:

```tsx
import { useAuth } from './features/auth/AuthContext'

const {
  user,
  session,
  profile, // { id, full_name, email, role, is_active } | null
  role, // 'admin' | 'dentist' | 'receptionist' | null
  isAdmin, // rol admin + perfil activo
  isLoading,
  isLoadingProfile,
  isSigningIn,
  isAuthenticated,
  signIn,
  signOut,
  refreshProfile,
} = useAuth()

const { error } = await signIn('recepcion@adclinic.com', 'contraseña') // error: null si fue bien
```

Comportamiento relevante:

- **Guard de rutas:** todo se monta dentro de `<RequireAuth>`; sin sesión se redirige a
  `/login` guardando la ruta original en `state.from` (solo se aceptan rutas internas).
- **Guard de administración:** `/equipo` se envuelve en `<RequireAdmin>`; mientras se carga el
  perfil se muestra un loader y, si el rol no es `admin`, una pantalla de *Acceso restringido*.
  El menú lateral se arma con `getNavItems(isAdmin)`, así que la sección solo aparece para
  quien puede usarla.
- **Usuarios:** no hay registro público. Las cuentas se crean desde `/equipo` (Edge Function
  `team-admin`) o desde Supabase → *Authentication* → *Users*; en ese último caso el trigger
  crea el perfil con rol `receptionist`, que luego se ajusta en `/equipo`.
- **Bajas:** los usuarios y los tratamientos **no se borran**, se desactivan
  (`is_active = false`): pierden el acceso o dejan de ofrecerse, pero se conserva el historial
  clínico y de caja. La base impide quedarse sin ningún administrador activo.
- **Sesión persistente:** `persistSession` + PKCE en `src/lib/supabase.ts`, así que la PWA
  reabre con la sesión iniciada; mientras se resuelve se muestra un loader para evitar el
  parpadeo hacia el login.
- **Logout offline:** si `signOut()` falla por falta de red se ejecuta `scope: 'local'`, de
  forma que un dispositivo compartido no queda con la sesión abierta.
- **Indicador PWA:** `ConnectionStatus` escucha los eventos `online`/`offline` y muestra
  *En línea* / *Sin conexión*; en el login avisa además de que hace falta red para entrar.

Para añadir una sección nueva: crear la página en `src/pages`, añadir la entrada en
`src/components/layout/nav-items.ts` (label + icono + descripción + `adminOnly` si aplica) y
registrar la `<Route>` en `src/App.tsx`.

### 8. Odontograma y presupuesto dental

`/odontograma` muestra el mapa dental del paciente y arma su plan de tratamiento en guaraníes.
Se abre con el buscador de pacientes o por enlace directo: `/odontograma?paciente=<uuid>`.

- **Estructura:** `odontograms` guarda un mapa por paciente y dentición (`permanent` FDI 11-48,
  `temporary` FDI 51-85); `odontogram_items` guarda cada procedimiento sobre una pieza y,
  opcionalmente, una cara (`occlusal`, `vestibular`, `lingual`, `mesial` o `distal`). Sin cara
  significa pieza completa (corona, extracción, etc.).
- **Estados y colores:** `pending` (rojo, patología/pendiente), `budgeted` (verde,
  presupuestado), `completed` (azul, realizado) y `absent` (gris con una X, pieza ausente). Si
  una cara acumula varios procedimientos, el SVG pinta el estado más relevante.
- **Orientación clínica:** el SVG dibuja la arcada superior e inferior como se mira al paciente;
  mesial apunta siempre a la línea media, vestibular hacia fuera de la arcada y lingual/palatino
  hacia dentro. El número de la pieza abre la selección de «pieza completa».
- **Presupuesto:** el modal de la pieza consulta `treatments` (solo activos), copia el precio
  del catálogo en PYG y permite ajustarlo; el importe queda congelado en `unit_price`. El panel
  de la derecha suma pendientes + presupuestados + realizados, muestra subtotales por estado y el
  desglose pieza / cara / procedimiento, con acciones para cambiar el estado o quitar la línea.
- **Sin duplicados:** un mismo tratamiento no se repite sobre la misma pieza y cara; volver a
  guardarlo actualiza la línea existente. Un índice único parcial lo garantiza en la base.
- **Dictado manos libres:** la barra `OdontogramVoiceBar` escucha en continuo y registra cada
  comando sin usar el mouse («pieza 16 oclusal caries», «pieza 46 mesial resina pendiente»,
  «pieza 18 oclusal flúor presupuestado», «pieza 21 ausente»). El parser
  (`odontogram-voice-service.ts`) lee la pieza en FDI (dígitos o palabras: «dieciséis», «cuarenta
  y seis»), la cara (oclusal/incisal, vestibular/bucal/labial, lingual/palatino, mesial, distal),
  el estado y el procedimiento; un hallazgo sin estado explícito queda `pending`. Si el comando no
  alcanza, Gemini Flash lo reinterpreta con el catálogo en el prompt y devuelve un nombre que
  exista en la clínica. El precio se copia del catálogo y el registro entra con las mismas
  acciones del modal de la pieza, así que el SVG y el presupuesto se actualizan en vivo; el aviso
  confirma `Pieza 16 (Oclusal) → Obturación con resina · Pendiente`. Si el procedimiento no está
  en el catálogo (o empata entre varios, o no tiene precio), la ficha de la pieza se abre con la
  selección hecha. Solo `dentist` y `admin` ven la barra.
- **Cobro del plan:** «Cobrar este plan» abre `ChargePlanModal`, permite elegir las líneas con
  precio y sin cobro (por defecto las presupuestadas) y las envía a la caja con el mismo flujo que
  un cobro de tratamiento (`registerTreatmentCharge`): un `patient_treatments` + un `charge` por
  línea y, si se cobra en el momento, un `payment` por el total con método y recibo. También se
  puede dejar el cargo a cuenta. La nota del movimiento resume el plan
  (`Plan odontograma: Pieza 16 oclusal · Obturación; …`).
- **Sin doble cobro:** cada línea cobrada guarda `patient_treatment_id`, pasa a `completed` con
  `performed_at` y sale de la selección (el panel la marca «Cobrado» si el cargo está pagado o
  «Sin cobrar» si quedó a cuenta). Esas líneas ya no cambian de
  estado ni se borran desde el odontograma: el ajuste se hace desde `/caja`. Si el cobro se registra
  pero falla el enlace, la página recarga el odontograma y pide revisar la caja antes de reintentar;
  si un movimiento se borra en la base, la línea clínica se conserva (`on delete set null`).
- **Estado de cobro y facturación:** el panel cruza el plan con las facturas emitidas del paciente
  (`fetchPatientInvoices`) y con sus cargos y pagos de caja (`fetchPatientTransactionLinks` más
  `transaction_invoicing`) y resume **Cobrado**, **Falta por cobrar** (o **Saldado** en verde) y
  **Sin facturar / Facturado parcial / Facturado** con los números de comprobante. El cálculo vive
  en `odontogram-financials.ts` (`buildPlanFinancials`) y el hook `usePlanFinancials` lo recalcula
  en vivo al cobrar o emitir. «Facturar» propone el importe pendiente de facturar y, si el paciente
  ya pagó en caja, imputa esos cobros como `payment_allocations`: la factura nace enlazada a sus
  ingresos (sin duplicarlos) y el resumen se refresca al emitir. Un cobro imputado a una factura se
  cuenta una sola vez porque `paid_amount` no se suma aparte de los pagos de caja.
- **RLS:** cualquier integrante con perfil activo puede leer el odontograma (recepción lo usa
  para cotizar), pero solo `dentist` y `admin` insertan, actualizan o borran
  (`can_manage_odontograms()`); la UI oculta las acciones de escritura para el resto.
- **Validación:** el trigger `validate_odontogram_item` rechaza piezas que no correspondan a la
  dentición del mapa, sella `performed_at` al pasar a `completed` y limpia superficie/precio en
  los ítems `absent`.

> La migración del odontograma usa los helpers `current_staff_role()` e `is_admin()` de
> `20261031100000_team_profiles_and_roles.sql`, así que debe aplicarse después de esa.

### 9. Recordatorios de WhatsApp (Evolution API)

En `/agenda` cada cita tiene dos acciones de WhatsApp:

- **Recordar** (botón verde): envía el recordatorio automáticamente desde el número de la clínica
  vía Evolution API. Muestra un spinner mientras viaja la petición, un aviso verde con el número
  destino al terminar y un aviso rojo con el motivo si falla. Al enviarse, la cita guarda
  `reminder_sent_at` y la fila muestra «Recordatorio de WhatsApp enviado a las HH:MM».
- **Botón de chat** (icono junto a «Recordar»): abre `https://wa.me/<número>?text=…` con el
  mensaje escrito, para enviarlo a mano si la API no está disponible.

El envío vive en `src/services/whatsapp.ts`:

| Pieza | Rol |
| --- | --- |
| `toParaguayWhatsAppNumber()` | `0981 123 456`, `+595 981 123 456`, `595-981-123456` → `595981123456`. Devuelve `null` si no quedan 8-9 dígitos nacionales. |
| `getWhatsAppNumber()` | Teléfono principal del paciente y, si no sirve, el alternativo. |
| `buildAppointmentReminderText()` | Mensaje en español: nombre, fecha y hora locales, y las respuestas `1` (confirma) / `2` (reagenda). |
| `sendAppointmentReminder()` | `POST {URL}/message/sendText/{instancia}` con `apikey` y `{ number, text }`. Lanza `WhatsAppError` con el motivo ya redactado. |

Detalles de la integración:

- **Endpoint:** `POST /message/sendText/:instance` con los headers `Content-Type: application/json`
  y `apikey`. El body lleva `number` (internacional, sin `+`) y `text` (admite `*negrita*`).
- **Errores:** 401/403 se traducen a «revisá la API key», 404 a «revisá el nombre de la
  instancia», 5xx a «revisá la instancia en el VPS» y los 4xx muestran el mensaje que devuelve
  Evolution (aplanado desde `message`, `error` o `response.message`).
- **Red:** la petición se aborta a los 20 s y, si el navegador está sin conexión, se avisa antes de
  intentar el envío.
- **CORS:** verificado contra el VPS: Evolution refleja cualquier `Origin`
  (`access-control-allow-origin: <el que pida el navegador>`, `allow-headers: content-type,apikey`),
  así que el preflight `OPTIONS` pasa tanto desde `http://localhost:5173` como desde un dominio
  HTTPS. Si más adelante se cierra `CORS_ORIGIN`, hay que incluir el dominio de la clínica.
- **HTTPS / contenido mixto:** una página HTTPS no puede llamar a `http://…`; el navegador corta
  el `fetch` antes de salir a la red. Por eso la API se publica con **Cloudflare Tunnel**:

  ```bash
  # En el VPS: expone el 8080 local como https://<palabras>.trycloudflare.com
  cloudflared tunnel --url http://localhost:8080
  ```

  Ese hostname es el que va en `VITE_EVOLUTION_API_URL`. Verificado punta a punta: `OPTIONS`,
  `GET /instance/connectionState/ad-clinic` (`state: open`) y `POST /message/sendText` responden
  por el túnel con los headers CORS intactos.

  - El quick tunnel es **efímero**: el hostname cambia cada vez que se reinicia `cloudflared` y
    deja de funcionar si el proceso se cae. Para producción conviene un **named tunnel** con
    subdominio propio (`cloudflared tunnel create ad-clinic` + `cloudflared tunnel route dns …
    ad-clinic.dominio.com`) o Caddy/nginx con certificado (Let's Encrypt) en el VPS.
  - Al cambiar la URL hay que **recompilar** (`npm run build`): las variables `VITE_*` se inyectan
    en el bundle. El service worker (`skipWaiting` + `clientsClaim`) entrega la versión nueva.
  - El túnel expone Evolution a internet: quien tenga la URL y la `apikey` puede enviar mensajes.
    Si se usa un subdominio público, restringí `CORS_ORIGIN` al dominio de la clínica y no
    reutilices la clave del panel de Evolution.
- **Guardas en la UI:** `getWhatsAppStatus()` resume el estado (`ready` / `warning`) y la agenda
  muestra un banner ámbar si falta configuración, si `VITE_EVOLUTION_API_URL` no es una URL
  absoluta (una ruta relativa manda el `fetch` al servidor del frontend y devuelve
  «405 Not Allowed») o si la página va por HTTPS con una URL `http://`;
  `sendAppointmentReminder()` lanza ese mismo aviso antes de intentar el envío.
- **Credenciales:** `VITE_EVOLUTION_API_KEY` viaja en el bundle del navegador (como la `anon` key),
  así que conviene una clave exclusiva para la API y no reutilizar la del panel de Evolution.

### 10. Respuestas del paciente por WhatsApp (webhook)

El recordatorio termina con «responde *1* para confirmar tu asistencia o *2* para reagendar». El
camino de vuelta lo resuelve una **Edge Function** que escucha los eventos de Evolution API:

```
Paciente responde «1» o «2»
        ↓  Evolution API (instancia ad-clinic)
POST https://<project-ref>.supabase.co/functions/v1/whatsapp-webhook
        header x-webhook-secret: <WHATSAPP_WEBHOOK_SECRET>
        ↓  supabase/functions/whatsapp-webhook/index.ts
rpc('apply_appointment_response')  →  appointments.status + appointment_responses (auditoría)
        ↓  (en segundo plano, con EdgeRuntime.waitUntil)
Acuse al paciente por /message/sendText
        ↓
/agenda muestra el estado nuevo (badge «Confirmada» o «Reagendar» + chip de la respuesta)
```

| Respuesta | Estado resultante | Qué ve recepción |
| --- | --- | --- |
| `1` (también `confirmo`, `sí`, `dale`, `ok`, `voy`) | `confirmed` | Badge **«Confirmada»** (verde) más el chip «Confirmó por WhatsApp»; la cita deja de contar como pendiente. |
| `2` (también `reagendar`, `reprogramar`, `cambiar`, `no puedo`) | `reschedule_requested` | Badge **«Reagendar»** (ámbar) más el chip «Pidió reagendar por WhatsApp», y suma al contador de pendientes de la agenda. |
| Cualquier otra cosa | sin cambios | La respuesta queda registrada en `appointment_responses` (`choice = 'unknown'`) para revisarla. |

Al reagendar desde la app, `buildRescheduleResetPatch()` deja la cita en `scheduled` y limpia
`reschedule_requested_at` / `patient_response` / `patient_response_at`, así que el chip desaparece solo.


**Piezas nuevas:**

| Archivo | Rol |
| --- | --- |
| `supabase/migrations/20261104120000_…` … `20261104120200_…` | Enum `reschedule_requested`, tabla `appointment_responses` y RPC atómica (ver §5). |
| `supabase/config.toml` | `verify_jwt = false` solo para `whatsapp-webhook` (lo llama el VPS, no un usuario logueado). |
| `supabase/functions/whatsapp-webhook/index.ts` | Valida el secreto, filtra el evento, interpreta el texto, llama a la RPC y manda el acuse. |
| `src/features/appointments/appointment-types.ts` | `reschedule_requested` en `AppointmentStatus`, tipo `PatientResponse` y textos de `PATIENT_RESPONSE_META`. |
| `src/features/appointments/AgendaList.tsx` / `AppointmentsPage.tsx` | Icono por estado, chip de la respuesta y contador de pendientes. |

**Decisiones de la implementación:**

- **Idempotencia:** `appointment_responses.wa_message_id` es único. Evolution reintenta hasta 10
  veces si no recibe `2xx`, y el reintento devuelve `{ applied: false, reason: "duplicate" }` sin
  volver a tocar la cita.
- **Autenticación:** no hay JWT. El único control es el secreto compartido del header; un secreto
  inválido responde **401** (código que Evolution **no** reintenta, igual que 400/403/404/422).
  El resto de los casos de negocio responde **200** para no generar reintentos inútiles.
- **Teléfonos:** el paciente se busca comparando los **últimos 9 dígitos**, porque la ficha guarda
  `0981 123 456` y Evolution manda `595981123456@s.whatsapp.net`.
- **Privacidad:** el `payload` que se guarda se recorta a lo mínimo y **descarta la `apikey`** que
  Evolution reenvía dentro del evento; los logs muestran el teléfono enmascarado (`5959****56`).
- **Acuse:** se envía en segundo plano para responder al webhook en menos de un segundo y evitar
  timeouts. Si el acuse falla, el estado de la cita ya quedó guardado.
- **Zona horaria:** el acuse formatea con `America/Asuncion` fijo, no con la del servidor.

#### Puesta en marcha (una sola vez)

1. **Secreto compartido.** Generar y guardar el mismo valor en el `.env` local y en los secretos
   de Supabase:

   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

2. **Secretos de la función** (la CLI los cifra en el proyecto; `SUPABASE_URL` y
   `SUPABASE_SERVICE_ROLE_KEY` los inyecta Supabase sola):

   ```bash
   supabase secrets set \
     WHATSAPP_WEBHOOK_SECRET=<secreto> \
     EVOLUTION_API_URL=https://<host-del-tunel> \
     EVOLUTION_API_KEY=<apikey> \
     EVOLUTION_INSTANCE=ad-clinic --yes
   ```

   > `EVOLUTION_API_URL` es la **misma** URL del túnel que usa el frontend. Si cambia el túnel, el
   > cambio de estado sigue funcionando (lo inicia Evolution), pero el **acuse** deja de salir hasta
   > que se actualice el secreto: `supabase secrets set EVOLUTION_API_URL=… --yes`.

3. **Desplegar.**

   ```bash
   supabase functions deploy whatsapp-webhook --no-verify-jwt --yes
   supabase functions list          # confirmar la versión publicada
   ```

4. **Registrar el webhook en Evolution** (una vez por instancia; `headers` es donde viaja el secreto):

   ```bash
   curl -X POST "https://<host-del-tunel>/webhook/set/ad-clinic" \
     -H "apikey: <apikey>" -H "Content-Type: application/json" \
     -d '{
       "webhook": {
         "enabled": true,
         "url": "https://<project-ref>.supabase.co/functions/v1/whatsapp-webhook",
         "events": ["MESSAGES_UPSERT"],
         "headers": { "x-webhook-secret": "<secreto>" },
         "byEvents": false,
         "base64": false
       }
     }'
   ```

   En PowerShell conviene armar el body con un hashtable y `ConvertTo-Json -Depth 6` (las comillas
   simples del JSON se escapan mal en la consola). Verificar con
   `GET /webhook/find/ad-clinic`: debe devolver `enabled: true`, la URL, `events` y el header.

#### Cómo probarlo

Con el túnel activo y la instancia en `state: open` (el webhook **no** depende del túnel, así que el
cambio de estado funciona aunque la URL esté caída):

| Prueba | Cómo | Resultado esperado |
| --- | --- | --- |
| Salud | `GET /functions/v1/whatsapp-webhook` | `{"ok":true,"service":"whatsapp-webhook"}` |
| Sin secreto | `POST` sin `x-webhook-secret` | `401 {"error":"No autorizado."}` |
| Número desconocido | `POST` con `data.key.remoteJid = "595999999999@s.whatsapp.net"` | `200 {"ok":true,"applied":false,"reason":"patient_not_found"}` |
| Reintento | repetir el `POST` anterior (mismo `data.key.id`) | `200 {"ok":true,"applied":false,"reason":"duplicate"}` |
| Texto libre | `message.conversation = "hola"` | `200 … "reason":"unknown_choice"` |
| Mensaje propio | `data.key.fromMe = true` | `200 … "reason":"from_me"` (el bot no se responde a sí mismo) |
| **Real** | mandar el recordatorio desde `/agenda` y responder `1` o `2` desde otro teléfono | La cita cambia de estado en segundos, el paciente recibe el acuse y queda la fila en `appointment_responses`. |

Payload mínimo para las pruebas manuales (el mismo que manda Evolution):

```json
{
  "event": "MESSAGES_UPSERT",
  "instance": "ad-clinic",
  "data": {
    "key": { "remoteJid": "595981123456@s.whatsapp.net", "fromMe": false, "id": "TEST-1" },
    "pushName": "Prueba",
    "messageType": "conversation",
    "message": { "conversation": "1" },
    "messageTimestamp": 1762291200
  }
}
```

Para limpiar filas de prueba (con la `service_role`, nunca con la `anon`):

```bash
curl -X DELETE "https://<project-ref>.supabase.co/rest/v1/appointment_responses?wa_message_id=like.TEST-*" \
  -H "apikey: <service_role>" -H "Authorization: Bearer <service_role>"
```

#### Diagnóstico

| Síntoma | Causa probable | Solución |
| --- | --- | --- |
| Evolution no reintenta y el log dice `401` | El header `x-webhook-secret` del webhook no coincide con el secreto de Supabase. | Repetir el paso 4 (`/webhook/set`) con el valor correcto. |
| Responde `503 Webhook sin configurar` | Falta `WHATSAPP_WEBHOOK_SECRET` (o tiene menos de 24 caracteres). | `supabase secrets set …` y volver a desplegar. |
| Responde `Error 401 / JWT` de la plataforma | La función se desplegó con `verify_jwt` activo. | `supabase functions deploy whatsapp-webhook --no-verify-jwt --yes` (y revisar `supabase/config.toml`). |
| `reason: patient_not_found` con un paciente real | El teléfono de la ficha no coincide en los últimos 9 dígitos, o el paciente respondió desde otro número. | Corregir el teléfono en la ficha; la respuesta queda en `appointment_responses` para reasignarla. |
| `reason: appointment_not_found` | Respondió por una cita ya pasada, cancelada o de hace más de 12 h. | Nada que hacer: la cita no se toca. |
| El estado cambia pero no llega el acuse | `EVOLUTION_API_URL` / `EVOLUTION_API_KEY` desactualizados o el túnel caído. | Actualizar el secreto y revisar el log de la función. |
| El evento aparece como `event_ignored:…` | Evolution manda otro tipo de evento. | Dejar solo `MESSAGES_UPSERT` en el webhook (los demás no hacen falta). |

Los logs de la función (Dashboard → **Edge Functions → whatsapp-webhook → Logs**) muestran una línea
por evento con el teléfono enmascarado y el estado aplicado.

#### Rollback

- **Desactivar el webhook sin tocar la base:** `POST /webhook/set/ad-clinic` con `"enabled": false`
  (o `DELETE /webhook/ad-clinic`). La app sigue enviando recordatorios normalmente.
- **Revertir el estado de una cita a mano:**

  ```sql
  update public.appointments
     set status = 'scheduled',
         reschedule_requested_at = null,
         patient_response = null,
         patient_response_at = null
   where id = '<uuid>';
  ```

- **Quitar el enum:** PostgreSQL no permite borrar un valor de enum; para revertir del todo habría
  que recrear el tipo (no se recomienda con datos en producción). Lo seguro es dejar de usar el
  estado en la UI.

### 11. Historia clínica y anamnesis digital

El botón **Historia clínica** (`ClipboardList`) de `/pacientes` —en las acciones de la fila en
escritorio y en la tarjeta en móvil— abre `PatientAnamnesisModal`, la versión digital de la hoja de
anamnesis + consentimiento informado que se completa en la primera consulta.

- **Estructura:** una fila por paciente en `patient_medical_history` (`unique (patient_id)`), así
  que el formulario guarda con `upsert on conflict (patient_id)` y nunca acumula versiones. Cada
  pregunta clínica es un Sí/No (`YesNoToggle`) y, al marcar «Sí», se despliega su detalle
  (`FlagField`), igual que en el papel.
- **Módulos:** `anamnesis-types.ts` define `MedicalHistory`, `AnamnesisFormValues` y las
  conversiones fila ↔ formulario ↔ payload; `anamnesis-service.ts` expone `fetchMedicalHistory` /
  `saveMedicalHistory`; `anamnesis-format.ts` formatea las fechas (`formatHistoryDateTime` para
  `updated_at`, `formatConsentSignedAt` para la firma) y `anamnesis-errors.ts` traduce los errores
  de Supabase a mensajes accionables.
- **Dictado asistido (`src/services/anamnesis-ai.ts`):** «Dictar con IA» transcribe en español
  (`es-PY`) con la Web Speech API del navegador y se reinicia sola cuando Chrome corta la sesión
  por silencio; «Detener y procesar» envía el texto a Gemini Flash en JSON Mode y vuelca las
  casillas en el formulario para que el doctor las valide. Estados `idle` / `listening` /
  `processing`, con «Descartar dictado» para empezar de nuevo. Si el navegador no soporta dictado,
  falta `VITE_GEMINI_API_KEY` o no hay conexión, el botón queda deshabilitado con el motivo a la
  vista y la ficha se completa a mano.
- **Modelo de Gemini:** el cliente vive en `src/services/gemini-flash.ts` (lo comparten el
  dictado de la anamnesis y el del odontograma). Se prueba `VITE_GEMINI_MODEL` (por ejemplo
  `gemini-3.5-flash-lite`), el último modelo que funcionó, el alias `gemini-flash-latest` y los
  respaldos (`gemini-2.5-flash-lite`, `gemini-2.5-flash`, `gemini-1.5-flash`); si un modelo
  responde `404` se pasa al siguiente y se recuerda el que funcionó, porque Google retira
  versiones sin aviso. La clave viaja en el header `x-goog-api-key` (no en la query) y la petición
  tiene un timeout de 30 s.
- **Consentimiento informado:** el texto y la casilla están en el formulario, pero la IA **nunca**
  la marca. `consent_signed_at` lo sella el trigger `handle_medical_history_consent()` al aceptar y
  lo limpia al desmarcar, así que la fecha es la del servidor y no la del navegador; la UI muestra
  «Firmado el …», «Se firmará al guardar la ficha» o «Sin firmar».
- **Peso pediátrico:** `child_weight_kg` es `numeric(5,2)` con CHECK (`> 0 and <= 250`); el campo
  acepta coma o punto y queda `NULL` en adultos.
- **RLS:** mismo criterio que el resto de las tablas clínicas — todo el personal autenticado lee y
  escribe; el rol `anon` no tiene acceso.

> La migración `20261104130000_patient_medical_history.sql` reutiliza `public.handle_updated_at()`
> del esquema inicial, así que debe aplicarse después de `20261028090000_init_ad_clinic_schema.sql`.

### 12. Pantalla de sala (modo TV / turnero)

`/tv` es el televisor de la sala de espera: pantalla completa, tema oscuro con los acentos
dorados de la marca, reloj en vivo y estado del canal de Realtime. **No** usa `AppLayout` (se
registra fuera del layout, pero dentro de `<RequireAuth>`): los nombres de los pacientes no son
públicos, así que la tele se abre con una sesión del personal.

- **Acceso:** el botón **Pantalla de sala** de la agenda (`/citas`) abre `/tv` en una pestaña
  nueva; `F11` o el botón de la cabecera la ponen en pantalla completa. La pantalla queda
  abierta y no necesita interacción diaria.
- **Qué muestra:** tarjeta gigante con el paciente llamado (nombre completo, profesional,
  consultorio/box y motivo), pulso dorado mientras la llamada está vigente, panel con los
  próximos en espera (ordenados por horario, con los minutos que llevan esperando), los que ya
  están en consultorio y los últimos atendidos del día.
- **Fases derivadas:** la base no tiene estados `waiting` / `calling` / `in_progress`; se derivan
  de la agenda (`features/tv/tv-types.ts`): `checked_in` sin `called_at` → **en espera**;
  `checked_in` con `called_at` de los últimos 10 minutos → **llamando** (pulso); `checked_in`
  con `called_at` más viejo → **en consultorio**; `completed` → **atendido**. El turnero consulta
  solo el día actual con esos dos estados.
- **Realtime:** `useWaitingRoom` se suscribe con `supabase.channel('public:appointments')` a
  `postgres_changes`, con filtro `starts_at=gte.<medianoche local>`, y descarta los eventos que
  no son del día. Como Realtime manda solo las columnas de la tabla (sin el paciente embebido),
  cada evento agrupa una reconsulta 250 ms después en lugar de aplicar el payload. Hay refresco
  de respaldo cada 5 minutos, al volver a la pestaña y al recuperar la red, y rollover automático
  del día a medianoche. La cabecera marca **En vivo** / **Conectando…** / **Reconectando…** /
  **Sin conexión**.
- **Aviso sonoro:** campanilla de dos notas con WebAudio + `SpeechSynthesis` en español
  («Paciente Ana Gómez, pasar a Box 1, por favor.») cuando aparece una llamada nueva; la firma es
  `id|called_at`, así «Volver a llamar» vuelve a sonar. El botón de la cabecera silencia o
  reactiva el audio y la preferencia se guarda en `localStorage`; al activarlo se reproduce una
  prueba para desbloquear el audio del navegador (los navegadores bloquean el sonido hasta un
  gesto del usuario). Sin voces instaladas queda solo la campanilla.
- **Disparador en la agenda:** cada tarjeta de `/citas` en estado programada, confirmada o en
  sala tiene **Llamar a sala** (altavoz). `callAppointmentToRoom()` deja la cita en `checked_in`
  (conserva la hora de llegada si ya existía), escribe `called_at` y `called_by`, y la tele
  reacciona al instante; al volver a llamar el botón dice **Volver a llamar** y la tarjeta
  muestra «Llamado 10:12». Reabrir, cancelar o marcar inasistencia limpia `called_at`.
- **Consultorio y profesional:** el formulario de citas tiene «Consultorio / box» (texto libre,
  ≤ 40 caracteres) y «Profesional» (select del personal activo). El nombre del profesional sale
  del directorio (`fetchStaffDirectory`), que lee la vista `staff_directory`; así recepción y
  odontología pueden asignar y ver el profesional sin abrir `profiles` (que sigue siendo solo
  para administración).
- **Datos y migración:** todo depende de `20261110100000_waiting_room_display.sql`. Si todavía no
  se aplicó, `/tv` y la agenda siguen **leyendo** con el select viejo (`APPOINTMENT_SELECT_LEGACY`)
  y la tele muestra un aviso ámbar sin consultorio ni llamadas en tiempo real; guardar una cita o
  llamar a sala falla con «Falta una columna en la tabla de citas. Verificá la migración aplicada».
  Para que lleguen los eventos, `appointments` tiene que estar en la publicación
  `supabase_realtime` (lo hace la migración).
- **Privacidad:** el turnero muestra nombres y apellidos completos en una pantalla pública dentro
  de la clínica. Si se necesita más discreción, se puede abreviar el apellido en
  `buildWaitingRoomSnapshot` (`features/tv/tv-queue.ts`), que es el único lugar que arma el
  nombre visible.

Prueba manual: aplicá la migración, abrí `/tv` en la tele y `/citas` en recepción; con la cita del
día en estado **En sala** (o directamente desde **Llamar a sala**) el nombre debe aparecer en la
pantalla en menos de un segundo, con campanilla y voz. Al marcarla **Atendida**, la llamada sale
de la tarjeta y el paciente pasa a «Últimos atendidos». Si el canal se corta, la cabecera pasa a
**Reconectando…** y la pantalla se sigue refrescando cada 5 minutos.





### 13. Impresión de facturas: formato por emisor

Cada emisor (`tax_issuers`) guarda **cómo se imprime** su factura; el timbrado solo define la
numeración autorizada. Se edita en **Facturación → Configuración → Emisores** (selector visual de
formato, copias y márgenes) y vive en las columnas `print_format`, `print_copies`,
`print_offset_x_mm` y `print_offset_y_mm`
(`20261113100000_issuer_print_preferences.sql`).

| Formato | Qué imprime | Cuándo usarlo |
| --- | --- | --- |
| `electronic_kude` | KuDE A4 con CDC de 44 dígitos y bloque de QR | Factura electrónica del SIFEN (el QR definitivo lo agrega el proveedor). |
| `autoimpresor_a4` | Factura fiscal completa sobre hoja A4 | Impresora láser o inyección con hoja en blanco. |
| `preprinted_overlay` | Solo los datos, en tinta negra y sin bordes | Formulario o talonario preimpreso: se calza con márgenes en mm. |
| `manual_none` | Recibo de Dinero A4 | Talonarios llenados a mano: no se imprime factura fiscal. |

- **Copias:** `original_only` imprime solo el original del cliente y `original_duplicate` agrega
  el duplicado de archivo (`ORIGINAL — CLIENTE`, `DUPLICADO — ARCHIVO`). El preimpreso siempre
  usa una sola hoja rotulada `ORIGINAL`, porque el formulario físico ya trae sus copias.
- **Calibración del preimpreso:** los márgenes X (izquierda) e Y (superior) van de −50 a 50 mm en
  pasos de 0,5 mm; los positivos mueven los datos a la derecha y hacia abajo. Los campos aceptan
  valores negativos y coma o punto decimal (`-2,5`), y se normalizan al salir del campo. La vista
  previa permite probar sin guardar, imprimir una **hoja de prueba** con reglas de 10 mm y recién
  después fijar los valores en el emisor con «Editar».
- **Flujo posterior a la emisión:** al emitir desde `/facturacion`, `/caja` u `/odontograma` se
  abre `InvoicePrintModal` con el formato del emisor, la vista previa A4 y el botón de impresión
  que corresponde. El libro de facturas repite la acción por fila (icono de impresora) para
  reimprimir, y el formato se puede cambiar solo para esa impresión sin tocar la configuración.
- **Modo manual:** el modal avisa «Factura manual registrada en el Libro de Ventas» y ofrece el
  **Recibo de Dinero A4**, que deja constancia del cobro pero no reemplaza al comprobante legal
  (el formulario preimpreso del timbrado).
- **Papel:** la impresión declara `@page { size: A4 portrait }` y monta únicamente la hoja en
  `body > .invoice-print-printonly` (`invoice-print.css`), así el navegador no agrega encabezados,
  pies ni recorta el contenido; cada copia ocupa una página.
- **Compatibilidad:** si la migración todavía no se aplicó, `invoicing-service.ts` detecta la
  columna faltante y sigue leyendo/escribiendo los emisores sin preferencias; la impresión cae al
  formato sugerido por la modalidad del timbrado (`getSuggestedPrintFormat`).

### 14. Tablero clínico y financiero (Dashboard)

`/` es la portada de la app y la foto del día de la clínica. El tablero no guarda datos propios:
lee Supabase en paralelo con `useDashboardMetrics` → `dashboard-service.ts` y resume todo en una
sola pasada (`Promise.all`).

- **KPIs superiores (`DashboardKpiCards`):** cada tarjeta enlaza al módulo que la explica.
  - **Pacientes activos** (`/pacientes`): `patients` con `status = 'active'` y `deleted_at is null`,
    más altas del mes (`created_at` desde el día 1 local).
  - **Citas de hoy** (`/citas`): citas del día con desglose de pendientes, confirmadas, en sala y
    atendidas (`fetchAppointmentsForDay(todayKey())`).
  - **Tratamientos activos** (`/odontograma`): `patient_treatments` en `planned` e `in_progress`.
  - **Saldo pendiente por cobrar** (`/caja`): suma de `patient_balances.balance` y pacientes con
    deuda (₲ 1 o más).
  - **Cobrado hoy en Caja** (`/caja`): `transactions` tipo `payment`, `status = 'paid'` y
    `paid_at` dentro del día local.
  - **Facturado este mes** (`/facturacion`): `invoices` con `status = 'issued'` e `issued_at` en
    el mes, más los cobros con `available_amount > 0` en `transaction_invoicing`
    (`type = 'payment'`, `status = 'paid'`).
- **Datos y sumas:** PostgREST no expone `sum`, así que los importes se piden como filas acotadas
  (`BALANCES_LIMIT`, `INVOICES_LIMIT`, topes de cobros) y se suman en `dashboard-metrics.ts`
  (`toAmount`/`sumColumn` nunca devuelven `NaN`). Las horas se cortan con los helpers de
  `cash-dates.ts` (medianoche **local**, nunca `toISOString()` para la clave del día).
- **Agenda de hoy (`TodayAgendaPanel`):** citas abiertas que todavía no terminaron, ordenadas por
  hora, con paciente, profesional (`staff_directory`), consultorio, badge de estado y botón
  directo a `/odontograma?paciente=<uuid>`. El pie muestra atendidas, canceladas y ausencias.
- **Accesos rápidos (`DashboardQuickActions`):** enlaces profundos que abren el modal ya listo:
  `/pacientes?nuevo=1`, `/citas?nueva=1`, `/caja?cobrar=1`, `/facturacion?emitir=1` y
  `/odontograma`.
- **Estados:** esqueleto solo en la primera carga (`isLoading`), los datos previos quedan visibles
  mientras se refresca (`isRefreshing`) y hay botón «Actualizar» manual. El copiloto clínico
  refresca la portada con `subscribeAssistantDataChanges` sin mostrar el esqueleto. Sin red se
  muestra el aviso offline con la última actualización; los errores se traducen en
  `dashboard-errors.ts` (tabla/columna/vista faltante, permisos o conexión).

### 15. Modo contable Paraguay (DNIT) y balance por doctor

La pestaña **Contabilidad / Balance** de `/facturacion` (`AccountingBalanceView`) y la
clasificación contable de las compras implementan el circuito de IVA y el balance gerencial por
emisor. Todo se apoya en las mismas tablas del módulo de facturación (`invoices`,
`expense_invoices`, `tax_issuers`), ampliadas en
`20261214100000_accounting_mode_paraguay.sql`.

- **Compras directas e indirectas (`ExpenseInvoiceFormModal`):**
  - Toggle **Directa (rubro odontológico)** vs. **Indirecta (operativa)** que filtra las
    categorías sugeridas (`EXPENSE_SCOPE_CATEGORIES`: `insumos_dentales`, `laboratorio`,
    `instrumental`, `comisiones` / `alquiler`, `servicios_basicos`, `sueldos_ips`, `limpieza`,
    `marketing`, `honorarios_contables`, `mantenimiento`, `otros`).
  - **Emisor / doctor dueño del gasto** (`attributed_issuer_id` = `tax_issuer_id`) o casilla
    **Gasto compartido de la clínica** (`is_shared`, con emisor NULL). El gasto general de la
    clínica se prorratea entre doctores.
  - **Tipo de comprobante** (`factura`, `boleta_resimple`, `autofactura`, `exterior`,
    `sin_comprobante`) con consulta de RUC en Tu RUC (mismo `RucLookupField`). Solo `factura`,
    `autofactura` y `exterior` pueden marcar **Computa IVA crédito (Form. 120)**; el resto se
    guarda con `deductible_iva = false`. El CHECK `expense_invoices_deductible_doc_check` lo
    refuerza en la base.
  - El desglose de IVA incluido (10 % ÷ 11, 5 % ÷ 21 y exenta) se sigue calculando en el cliente
    con `computeVatBreakdown` y se valida en `saveExpenseInvoice`.
- **Listado de gastos (`ExpensesTable` + filtros en `InvoicingPage`):** cada fila muestra ámbito,
  «Compartido», categoría, comprobante y si computa IVA crédito. Los filtros permiten acotar por
  **Emisor / Doctor** (incluye «Compartidos / clínica»), **Período (mes)**, **Tipo** (directas,
  indirectas, compartidas) y **Solo deducibles de IVA**; el total de la cabecera refleja el
  subconjunto filtrado.
- **Balance individual / consolidado (`accounting-metrics.ts`):**
  - Selector de **Doctor / Emisor** (o *Consolidado Clínica*) y **Período** (mes, trimestre, año o
    rango de fechas) con navegación anterior/siguiente. Los límites se comparan con claves de día
    **local** (`getInvoiceDayKey` sobre `issued_at`; `issued_on` para compras).
  - **Estado de Resultados:** Ingresos facturados (facturas `issued`) − Compras directas = **Margen
    bruto**; − Compras indirectas propias − prorrateo de gastos compartidos
    (`tax_issuers.shared_expense_share_pct`) = **Resultado neto (ganancia / pérdida)**.
  - **Gastos compartidos:** se reparten por `shared_expense_share_pct` (se configura en
    Configuración → Emisores, campo «Participación en gastos compartidos (%)»). En el consolidado
    entran al 100 % sin prorrateo. Un gasto sin emisor cuenta como compartido aunque sea de datos
    viejos.
  - **Resumen Fiscal de IVA (Borrador Form. 120 DNIT):** IVA Débito Fiscal (10 %/5 % de las ventas
    emitidas) − IVA Crédito Fiscal (10 %/5 % de compras deducibles y con comprobante legal, también
    prorrateado si es compartido). El saldo se muestra como **IVA a pagar** o **Saldo a favor**.
  - **Gastos por categoría:** desglose ordenado de mayor a menor con barra proporcional y % sobre
    el total de gastos del período.
- **Exportaciones (`accounting-ledger-export.ts`):**
  - **Libro de Compras (CSV):** fecha, tipo de documento, timbrado, número, RUC y razón social del
    proveedor, gravadas 10 %/5 % (base = importe − IVA), IVA 10 %/5 %, exenta, total, IVA crédito,
    ámbito, categoría, imputación y `% Balance` aplicado. Separador `;` y BOM UTF-8 (Excel /
    Marangatu RG 90). Archivo `libro-compras-<desde>_<hasta>[-<emisor>].csv`.
  - **Libro de Ventas (CSV):** reutiliza `buildSalesLedger`/`toSalesLedgerCsv` con las facturas del
    período y emisor; archivo `libro-ventas-<desde>_<hasta>[-<emisor>].csv`.
  - **Imprimir Balance A4 (`AccountingPrintModal` + `AccountingBalanceSheet`):** vista previa y
    hoja A4 con cabecera (doctor/empresa, RUC, período, sello de emisión), Estado de Resultados,
    Resumen de IVA, gastos por categoría y líneas de firma. Usa el mismo contrato de portal que las
    facturas: `body > .accounting-print-printonly` con `accounting-print.css`; los tres CSS de
    impresión (`invoice-print.css`, `anamnesis-print.css`, `accounting-print.css`) se excluyen
    mutuamente en `@media print`.
- **Datos y límites:** el balance se calcula en el cliente sobre las filas ya cargadas por el libro
  (`INVOICES_LIMIT` = 500 facturas, `EXPENSES_LIMIT` = 500 gastos). Si se alcanza el tope, la vista
  lo advierte; para períodos con más volumen conviene reemplazar las sumas por una función RPC con
  `sum()` en SQL. PostgREST no expone `sum` y el guaraní no tiene centavos (`roundPYG`).
- **Compatibilidad:** si la migración contable no está aplicada, `invoicing-service.ts` detecta las
  columnas faltantes y lee/guarda los gastos con el esquema anterior (categoría `otros`, indirecta,
  sin prorrateo) sin romper la pantalla.


