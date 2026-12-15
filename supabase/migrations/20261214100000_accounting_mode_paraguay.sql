-- =============================================================================
-- AD Clinic · Modo contable Paraguay (DNIT) y balance por doctor/emisor
-- -----------------------------------------------------------------------------
-- Contenido:
--   1. `expense_invoices` → columnas contables de compras/gastos
--   2. `tax_issuers`      → participación en gastos compartidos
--   3. Backfill de gastos existentes
--   4. CHECKs de coherencia fiscal
--   5. Índices
--   6. Vista `public.expenses` (alias canónicos del libro de compras)
--   7. RLS, permisos y caché de PostgREST
--
-- La tabla de compras del sistema es `public.expense_invoices` (creada en
-- `20261111100000_invoicing_paraguay.sql`). Se amplía en lugar de crear una
-- tabla paralela, así el libro de gastos y el balance contable leen la misma
-- fila. Equivalencias con la nomenclatura contable:
--
--   tax_issuer_id   ↔ attributed_issuer_id   emisor/doctor dueño (NULL = compartido)
--   timbrado        ↔ timbrado_number
--   expense_date    ↔ issued_on
--   taxable_10/5    ↔ amount_10/amount_5     importes con IVA incluido
--   exempt_amount   ↔ amount_exempt
--   total_amount    ↔ total
--
-- La vista `public.expenses` expone esos nombres canónicos (con `taxable_*`
-- como base imponible = importe − IVA) para reportes y para el contador.
--
-- Re-ejecutable (IF NOT EXISTS / DO $$ / create or replace).
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. Columnas contables en `expense_invoices`
--    - `is_shared`: gasto común de la clínica que se prorratea entre doctores
--      según `tax_issuers.shared_expense_share_pct`. Con `is_shared = true` el
--      emisor dueño queda en NULL.
--    - `expense_scope`: directa (costo del rubro odontológico) o indirecta
--      (gasto operativo / administrativo).
--    - `expense_category`: categoría contable (insumos_dentales, laboratorio,
--      instrumental, comisiones, alquiler, servicios_basicos, sueldos_ips,
--      limpieza, marketing, honorarios_contables, mantenimiento, otros).
--    - `document_type`: solo los comprobantes fiscales legales (factura,
--      autofactura, exterior) computan IVA crédito.
--    - `deductible_iva`: el contador puede excluir un comprobante del crédito.
-- -----------------------------------------------------------------------------
alter table public.expense_invoices
  add column if not exists is_shared boolean not null default false,
  add column if not exists expense_scope text not null default 'indirect',
  add column if not exists expense_category text not null default 'otros',
  add column if not exists document_type text not null default 'factura',
  add column if not exists deductible_iva boolean not null default true;

comment on column public.expense_invoices.is_shared is
  'Gasto común de la clínica: se prorratea en el balance de cada doctor según tax_issuers.shared_expense_share_pct.';
comment on column public.expense_invoices.expense_scope is
  'direct = compra directa del rubro odontológico; indirect = gasto operativo/administrativo.';
comment on column public.expense_invoices.expense_category is
  'Categoría contable del gasto (insumos_dentales, laboratorio, instrumental, comisiones, alquiler, servicios_basicos, sueldos_ips, limpieza, marketing, honorarios_contables, mantenimiento, otros).';
comment on column public.expense_invoices.document_type is
  'Tipo de comprobante: factura, boleta_resimple, autofactura, exterior o sin_comprobante. Solo factura/autofactura/exterior habilitan IVA crédito.';
comment on column public.expense_invoices.deductible_iva is
  'true = el IVA del comprobante se computa como crédito fiscal (Form. 120 DNIT).';


-- -----------------------------------------------------------------------------
-- 2. Participación en gastos compartidos por emisor/doctor
--    0 = no participa del prorrateo; 100 = absorbe todo el gasto compartido.
-- -----------------------------------------------------------------------------
alter table public.tax_issuers
  add column if not exists shared_expense_share_pct numeric(5, 2) not null default 0;

comment on column public.tax_issuers.shared_expense_share_pct is
  'Porcentaje (0–100) de los gastos compartidos de la clínica que se descuenta en el balance individual del doctor.';


-- -----------------------------------------------------------------------------
-- 3. Backfill de gastos existentes
--    Los gastos generales (sin emisor) pasan a ser compartidos de la clínica y
--    la categoría vieja (`expense_kind`, texto libre) se mapea a la nueva.
-- -----------------------------------------------------------------------------
update public.expense_invoices
set is_shared = true
where is_shared = false
  and attributed_issuer_id is null;

update public.expense_invoices
set expense_scope = 'direct', expense_category = 'insumos_dentales'
where expense_category = 'otros'
  and (expense_kind ilike '%insumo%' or expense_kind ilike '%material%' or expense_kind ilike '%dental%');

update public.expense_invoices
set expense_scope = 'direct', expense_category = 'laboratorio'
where expense_category = 'otros'
  and (expense_kind ilike '%laboratorio%' or expense_kind ilike '%prótesis%' or expense_kind ilike '%protesis%');

update public.expense_invoices
set expense_scope = 'direct', expense_category = 'instrumental'
where expense_category = 'otros'
  and expense_kind ilike '%instrumental%';

update public.expense_invoices
set expense_scope = 'indirect', expense_category = 'alquiler'
where expense_category = 'otros'
  and expense_kind ilike '%alquiler%';

update public.expense_invoices
set expense_scope = 'indirect', expense_category = 'servicios_basicos'
where expense_category = 'otros'
  and expense_kind ilike '%servicio%';

update public.expense_invoices
set expense_scope = 'indirect', expense_category = 'sueldos_ips'
where expense_category = 'otros'
  and (expense_kind ilike '%sueldo%' or expense_kind ilike '%honorario%');

update public.expense_invoices
set expense_scope = 'indirect', expense_category = 'mantenimiento'
where expense_category = 'otros'
  and expense_kind ilike '%mantenimiento%';


-- -----------------------------------------------------------------------------
-- 4. CHECKs de coherencia fiscal
-- -----------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'expense_invoices_scope_check'
  ) then
    alter table public.expense_invoices
      add constraint expense_invoices_scope_check
      check (expense_scope in ('direct', 'indirect'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'expense_invoices_document_type_check'
  ) then
    alter table public.expense_invoices
      add constraint expense_invoices_document_type_check
      check (document_type in ('factura', 'boleta_resimple', 'autofactura', 'exterior', 'sin_comprobante'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'expense_invoices_category_check'
  ) then
    alter table public.expense_invoices
      add constraint expense_invoices_category_check
      check (length(btrim(expense_category)) > 0);
  end if;

  -- Un gasto compartido es de la clínica: no pertenece a un emisor concreto.
  if not exists (
    select 1 from pg_constraint where conname = 'expense_invoices_shared_issuer_check'
  ) then
    alter table public.expense_invoices
      add constraint expense_invoices_shared_issuer_check
      check (not is_shared or attributed_issuer_id is null);
  end if;

  -- Solo los comprobantes fiscales legales pueden computar IVA crédito.
  if not exists (
    select 1 from pg_constraint where conname = 'expense_invoices_deductible_doc_check'
  ) then
    alter table public.expense_invoices
      add constraint expense_invoices_deductible_doc_check
      check (
        document_type in ('factura', 'autofactura', 'exterior')
        or deductible_iva = false
      );
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'tax_issuers_shared_share_check'
  ) then
    alter table public.tax_issuers
      add constraint tax_issuers_shared_share_check
      check (shared_expense_share_pct >= 0 and shared_expense_share_pct <= 100);
  end if;
end
$$;


-- -----------------------------------------------------------------------------
-- 5. Índices
-- -----------------------------------------------------------------------------
create index if not exists expense_invoices_scope_idx
  on public.expense_invoices (expense_scope, expense_category);

create index if not exists expense_invoices_issuer_issued_idx
  on public.expense_invoices (attributed_issuer_id, issued_on desc)
  where attributed_issuer_id is not null;

create index if not exists expense_invoices_shared_idx
  on public.expense_invoices (issued_on desc)
  where is_shared;


-- -----------------------------------------------------------------------------
-- 6. Vista `public.expenses` (alias canónico del libro de compras)
--    `taxable_*` es la base imponible (importe con IVA incluido − IVA).
--    `security_invoker` respeta la RLS de `expense_invoices` y `tax_issuers`.
-- -----------------------------------------------------------------------------
create or replace view public.expenses as
select
  id,
  attributed_issuer_id as tax_issuer_id,
  is_shared,
  expense_scope,
  expense_category,
  document_type,
  supplier_name,
  supplier_ruc,
  timbrado_number as timbrado,
  invoice_number,
  issued_on as expense_date,
  description,
  (amount_10 - iva_10) as taxable_10,
  iva_10,
  (amount_5 - iva_5) as taxable_5,
  iva_5,
  amount_exempt as exempt_amount,
  total as total_amount,
  deductible_iva,
  currency,
  payment_method,
  notes,
  created_by,
  created_at,
  updated_at
from public.expense_invoices;

alter view public.expenses set (security_invoker = true);

comment on view public.expenses is
  'Libro de compras/gastos con nombres canónicos (tax_issuer_id, timbrado, taxable_10/5, exempt_amount, total_amount). Vista sobre expense_invoices.';


-- -----------------------------------------------------------------------------
-- 7. RLS, permisos y caché de PostgREST
--    Las políticas de `expense_invoices` y `tax_issuers` no cambian: las
--    columnas nuevas heredan la misma política (authenticated, todo el módulo).
-- -----------------------------------------------------------------------------
grant select on public.expenses to authenticated;
revoke all on public.expenses from anon;

notify pgrst, 'reload schema';
