import { useState } from 'react'
import { ShieldAlert } from 'lucide-react'
import { formatHistoryDateTime } from './anamnesis-format'
import {
  CONSENT_PRINT_TEXT,
  buildAnamnesisGroups,
  buildPatientDataFields,
  collectAlertLabels,
  getConsentPrintState,
  shouldPrintChildBlock,
  shouldPrintWomenBlock,
  type AnamnesisPrintAnswer,
  type AnamnesisPrintGroup,
  type PatientPrintField,
} from './anamnesis-print'
import type { AnamnesisFormValues } from './anamnesis-types'
import { getPatientFullName, type Patient } from './patient-types'
import './anamnesis-print.css'

/**
 * Hoja A4 de la historia clínica (anamnesis + consentimiento informado).
 *
 * Usa los mismos estilos de impresión que la factura: la hoja vive en
 * `.anamnesis-print-sheet` y la copia que va a la impresora se monta en un
 * portal `body > .anamnesis-print-printonly` (lo hace `AnamnesisPrintModal`).
 * Todos los tamaños están en milímetros y la tipografía es chica a propósito:
 * la ficha completa —datos, preguntas, consentimiento y firmas— entra en una
 * sola página A4.
 */

export type AnamnesisPrintA4Props = {
  patient: Patient
  values: AnamnesisFormValues
  /** Fecha sellada por la base al aceptar el consentimiento. */
  consentSignedAt: string | null
}

function SectionTitle({ number, title }: { number: number; title: string }) {
  return (
    <div className="flex items-center gap-[2mm] border-b border-brand-600/70 pb-[1.2mm]">
      <span className="flex size-[4.6mm] items-center justify-center rounded-full border border-brand-600 text-[7.5px] font-bold leading-none text-slate-900">
        {number}
      </span>
      <h2 className="text-[9px] font-bold uppercase tracking-[0.16em] text-slate-900">{title}</h2>
    </div>
  )
}

function PrintField({ label, value }: PatientPrintField) {
  return (
    <div className="min-w-0">
      <p className="text-[6.5px] uppercase tracking-[0.14em] text-slate-500">{label}</p>
      <p
        className={`mt-[0.8mm] min-h-[3.6mm] border-b border-dotted border-slate-300 pb-[0.5mm] text-[8.5px] font-medium leading-tight ${
          value ? 'text-slate-900' : 'text-transparent'
        }`}
      >
        {value || '\u00a0'}
      </p>
    </div>
  )
}

/** Casilla visual `[✓]` / `[ ]` de la hoja de papel. */
function AnswerBox({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex size-[3mm] items-center justify-center border text-[7px] font-bold leading-none ${
        checked ? 'border-slate-900 text-slate-900' : 'border-slate-400 text-transparent'
      }`}
    >
      ✓
    </span>
  )
}

function YesNoMarks({ value }: { value: boolean }) {
  return (
    <span className="flex shrink-0 items-center gap-[2.5mm] text-[7px] font-medium text-slate-700">
      <span className="flex items-center gap-[1mm]">
        <AnswerBox checked={value} />
        Sí
      </span>
      <span className="flex items-center gap-[1mm]">
        <AnswerBox checked={!value} />
        No
      </span>
    </span>
  )
}

function AnswerCard({ answer }: { answer: AnamnesisPrintAnswer }) {
  return (
    <div
      className={`anamnesis-print-block rounded-[1px] border px-[2mm] py-[1.4mm] ${
        answer.alert
          ? 'border-brand-600 border-l-[1mm] bg-brand-50'
          : 'border-slate-200 bg-white'
      }`}
    >
      <div className="flex items-start justify-between gap-[2mm]">
        <p
          className={`text-[8.5px] leading-snug ${
            answer.alert ? 'font-semibold text-slate-900' : 'text-slate-800'
          }`}
        >
          {answer.question}
        </p>
        {answer.answer === null ? (
          <span className="shrink-0 text-[8.5px] font-semibold text-slate-900">
            {answer.details ?? 'Sin registrar'}
          </span>
        ) : (
          <YesNoMarks value={answer.answer} />
        )}
      </div>

      {answer.answer !== null && answer.details && (
        <p className="mt-[1.2mm] border-t border-dotted border-slate-300 pt-[1mm] text-[8px] italic leading-snug text-slate-700">
          {answer.details}
        </p>
      )}
    </div>
  )
}

function AnswerGroup({ group }: { group: AnamnesisPrintGroup }) {
  return (
    <div className="anamnesis-print-block">
      <h3 className="mb-[1.4mm] flex items-center gap-[1.5mm] text-[6.8px] font-bold uppercase tracking-[0.16em] text-bronze-700">
        <span aria-hidden="true" className="h-[0.4mm] w-[4mm] bg-brand-600" />
        {group.title}
      </h3>

      <div className={`grid gap-[1.6mm] ${group.answers.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
        {group.answers.map((answer) => (
          <AnswerCard key={answer.key} answer={answer} />
        ))}
      </div>

      {group.detailLabel && (
        <p className="mt-[1.4mm] border-l-[0.8mm] border-brand-600 bg-slate-50 px-[2mm] py-[1.2mm] text-[8px] leading-snug text-slate-700">
          <span className="font-semibold">{group.detailLabel}: </span>
          {group.detail ?? 'Sin especificar'}
        </p>
      )}
    </div>
  )
}

export function AnamnesisPrintA4({ patient, values, consentSignedAt }: AnamnesisPrintA4Props) {
  // Una sola referencia de fecha para la edad y el pie de emisión. Se fija al
  // montar (mismo patrón que `PatientFormModal`) para no leer `Date` en render.
  const [issuedAt] = useState(() => new Date())
  const fullName = getPatientFullName(patient)

  const groups = buildAnamnesisGroups(values, {
    includeWomenBlock: shouldPrintWomenBlock(values, patient),
    includeChildBlock: shouldPrintChildBlock(values, patient, issuedAt),
  })

  const clinicalGroups = groups.filter((group) => group.id !== 'women' && group.id !== 'child')
  const patientGroups = groups.filter((group) => group.id === 'women' || group.id === 'child')
  const alerts = collectAlertLabels(groups)
  const consent = getConsentPrintState(values.consent_accepted, consentSignedAt)

  return (
    <article className="anamnesis-print-sheet flex flex-col px-[14mm] py-[12mm] text-slate-900">
      <header className="flex items-start justify-between gap-[6mm] border-b-[0.7mm] border-brand-600 pb-[3mm]">
        <div className="flex items-center gap-[3mm]">
          <span className="flex size-[13mm] items-center justify-center rounded-full border-[0.6mm] border-brand-600 font-display text-[13px] font-semibold tracking-[0.04em] text-slate-900">
            AD
          </span>
          <div>
            <p className="font-display text-[15px] font-semibold uppercase leading-none tracking-[0.2em] text-slate-900">
              AD Clinic
            </p>
            <p className="mt-[1.4mm] text-[6.5px] uppercase tracking-[0.24em] text-bronze-700">
              Clínica odontológica
            </p>
          </div>
        </div>

        <div className="text-right">
          <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-slate-900">
            Historia clínica / Anamnesis
          </p>
          <p className="mt-[1mm] text-[7.5px] font-medium text-slate-700">{fullName}</p>
          <p className="text-[6.5px] text-slate-500">
            Emitida el {formatHistoryDateTime(issuedAt.toISOString())}
          </p>
        </div>
      </header>

      {alerts.length > 0 && (
        <div className="mt-[3mm] flex items-start gap-[2mm] border-l-[1.2mm] border-rose-600 bg-rose-50 px-[2.5mm] py-[1.6mm]">
          <ShieldAlert className="mt-[0.2mm] size-[3.6mm] shrink-0 text-rose-700" aria-hidden="true" />
          <p className="text-[8px] leading-snug text-rose-900">
            <span className="font-bold uppercase tracking-[0.12em]">Alerta médica · </span>
            {alerts.join(' · ')}
          </p>
        </div>
      )}

      {/* --- 1. Datos del paciente ------------------------------------------ */}
      <section className="mt-[4.5mm]">
        <SectionTitle number={1} title="Datos del paciente" />
        <div className="mt-[2.5mm] grid grid-cols-3 gap-x-[5mm] gap-y-[3mm]">
          {buildPatientDataFields(patient, issuedAt).map((field) => (
            <PrintField key={field.label} {...field} />
          ))}
        </div>
      </section>

      {/* --- 2. Antecedentes médicos y odontológicos ------------------------- */}
      <section className="mt-[5mm]">
        <SectionTitle number={2} title="Antecedentes médicos y odontológicos" />
        <div className="mt-[2.5mm] space-y-[3mm]">
          {clinicalGroups.map((group) => (
            <AnswerGroup key={group.id} group={group} />
          ))}
        </div>
      </section>

      {/* --- 3. Datos según el paciente (condicional) ------------------------ */}
      {patientGroups.length > 0 && (
        <section className="mt-[5mm]">
          <SectionTitle number={3} title="Datos según el paciente" />
          <div className="mt-[2.5mm] space-y-[3mm]">
            {patientGroups.map((group) => (
              <AnswerGroup key={group.id} group={group} />
            ))}
          </div>
        </section>
      )}

      {/* --- 4. Consentimiento informado y firmas ---------------------------- */}
      <section className="mt-auto pt-[6mm]">
        <SectionTitle
          number={patientGroups.length > 0 ? 4 : 3}
          title="Consentimiento informado y firmas"
        />

        <div className="mt-[2.5mm] border border-slate-300 bg-slate-50 px-[3mm] py-[2.5mm]">
          <p className="text-[8px] leading-relaxed text-slate-700">{CONSENT_PRINT_TEXT}</p>
          <p
            className={`mt-[2mm] text-[8px] font-semibold ${
              consent.accepted ? 'text-slate-900' : 'text-rose-800'
            }`}
          >
            {consent.label}
          </p>
        </div>

        <div className="mt-[10mm] grid grid-cols-2 gap-[14mm] text-center">
          <div>
            <div className="border-t border-slate-500 pt-[1.5mm] text-[7.5px] font-semibold uppercase tracking-[0.1em] text-slate-800">
              Firma y aclaración del paciente / tutor
            </div>
            <p className="mt-[1.2mm] text-[7px] text-slate-600">
              Aclaración: ________________________________
            </p>
            <p className="mt-[1mm] text-[7px] text-slate-600">
              C.I. Nº ____________________________________
            </p>
          </div>

          <div>
            <div className="border-t border-slate-500 pt-[1.5mm] text-[7.5px] font-semibold uppercase tracking-[0.1em] text-slate-800">
              Firma y sello del profesional
            </div>
            <p className="mt-[1.2mm] text-[7px] text-slate-600">
              Dr./Dra.: __________________________________
            </p>
            <p className="mt-[1mm] text-[7px] text-slate-600">
              Reg. profesional: __________________________
            </p>
          </div>
        </div>
      </section>

      <footer className="mt-[6mm] flex items-center justify-between gap-[4mm] border-t border-slate-200 pt-[1.5mm] text-[6px] uppercase tracking-[0.16em] text-slate-400">
        <span>AD Clinic · Historia clínica</span>
        <span>Documento confidencial · uso clínico</span>
        <span>Hoja 1 de 1</span>
      </footer>
    </article>
  )
}

