import { formatPatientDocument, formatPhonePY, formatShortDate } from '../../lib/format'
import { formatHistoryDateTime } from './anamnesis-format'
import type { AnamnesisFormValues } from './anamnesis-types'
import { getPatientFullName, type Patient } from './patient-types'

/**
 * Datos de la **hoja impresa** de historia clínica.
 *
 * La impresión parte de `AnamnesisFormValues` (no de la fila de la base) para
 * que la vista previa muestre lo que el doctor acaba de escribir, incluso antes
 * de guardar. La única fecha que no puede inventarse es la firma del
 * consentimiento: esa la sella el trigger `handle_medical_history_consent()` y
 * llega en `MedicalHistory.consent_signed_at`.
 */

/** Edad cumplida en años a partir de `YYYY-MM-DD`; `null` si no hay fecha válida. */
export function getPatientAge(
  birthDate: string | null | undefined,
  reference: Date = new Date(),
): number | null {
  if (!birthDate) return null

  const [year, month, day] = birthDate.slice(0, 10).split('-').map(Number)

  if (!year || !month || !day) return null

  const birth = new Date(year, month - 1, day)

  if (Number.isNaN(birth.getTime())) return null

  let age = reference.getFullYear() - birth.getFullYear()
  const beforeBirthday =
    reference.getMonth() < birth.getMonth() ||
    (reference.getMonth() === birth.getMonth() && reference.getDate() < birth.getDate())

  if (beforeBirthday) age -= 1

  return age >= 0 && age <= 130 ? age : null
}

export function isMinorPatient(
  birthDate: string | null | undefined,
  reference: Date = new Date(),
): boolean {
  const age = getPatientAge(birthDate, reference)

  return age !== null && age < 18
}

/** `12/03/1990 · 36 años`; vacío cuando la ficha no tiene fecha. */
export function formatBirthDateWithAge(
  birthDate: string | null | undefined,
  reference: Date = new Date(),
): string {
  if (!birthDate) return ''

  const date = formatShortDate(birthDate)
  const age = getPatientAge(birthDate, reference)

  if (age === null) return date

  return `${date} · ${age} ${age === 1 ? 'año' : 'años'}`
}

/** Dirección de la ficha con la ciudad (`Av. Mcal. López 1234 · Asunción`). */
export function formatPatientAddress(patient: Patient): string {
  return [patient.address?.trim(), patient.city?.trim()].filter(Boolean).join(' · ')
}

/**
 * Contacto de emergencia tal como está en la ficha. Vacío cuando no se cargó:
 * la hoja deja el renglón punteado para completarlo a mano.
 */
export function formatEmergencyContact(patient: Patient): string {
  const name = patient.emergency_contact_name?.trim() ?? ''
  const phone = patient.emergency_contact_phone
    ? formatPhonePY(patient.emergency_contact_phone)
    : ''

  if (name && phone) return `${name} · ${phone}`

  return name || phone
}

export type PatientPrintField = {
  label: string
  /** Vacío = renglón en blanco para completar a mano. */
  value: string
}

/** Sección 1 de la hoja: los datos de identificación del paciente. */
export function buildPatientDataFields(
  patient: Patient,
  reference: Date = new Date(),
): PatientPrintField[] {
  const document = formatPatientDocument(patient.document_type, patient.document_number)

  return [
    { label: 'Nombre y apellido', value: getPatientFullName(patient) },
    { label: 'C.I. / RUC', value: document === '—' ? '' : document },
    {
      label: 'Fecha de nacimiento / edad',
      value: formatBirthDateWithAge(patient.birth_date, reference),
    },
    { label: 'Teléfono', value: patient.phone ? formatPhonePY(patient.phone) : '' },
    { label: 'Dirección', value: formatPatientAddress(patient) },
    { label: 'Contacto de emergencia', value: formatEmergencyContact(patient) },
  ]
}

/** Fila de la hoja: una pregunta con su respuesta y el detalle dictado. */
export type AnamnesisPrintAnswer = {
  key: string
  question: string
  /** `null` cuando la fila no es Sí/No (peso pediátrico). */
  answer: boolean | null
  details: string | null
  /** Respuesta afirmativa que exige precaución clínica: se resalta en la hoja. */
  alert: boolean
  /** Etiqueta corta de la franja de alertas del encabezado. */
  alertLabel: string
}

export type AnamnesisPrintGroup = {
  id: string
  title: string
  answers: AnamnesisPrintAnswer[]
  /** Detalle que comparten varias preguntas (lista de alergias). */
  detailLabel?: string
  detail?: string | null
}

/** El bloque «En caso de mujer» se imprime si el género es femenino o hay respuestas. */
export function shouldPrintWomenBlock(values: AnamnesisFormValues, patient: Patient): boolean {
  if (values.is_pregnant || values.is_breastfeeding) return true

  return patient.gender === 'female'
}

/** El bloque pediátrico se imprime con peso cargado o paciente menor de edad. */
export function shouldPrintChildBlock(
  values: AnamnesisFormValues,
  patient: Patient,
  reference: Date = new Date(),
): boolean {
  return Boolean(values.child_weight_kg.trim()) || isMinorPatient(patient.birth_date, reference)
}

function detailOrNull(value: string): string | null {
  const trimmed = value.trim()

  return trimmed ? trimmed : null
}


/** Preguntas y respuestas de la hoja, agrupadas como en el formulario. */
export function buildAnamnesisGroups(
  values: AnamnesisFormValues,
  options: { includeWomenBlock: boolean; includeChildBlock: boolean },
): AnamnesisPrintGroup[] {
  const hasAllergy =
    values.allergic_anesthetics || values.allergic_penicillin || values.allergic_others

  const groups: AnamnesisPrintGroup[] = [
    {
      id: 'clinical',
      title: 'Antecedentes clínicos',
      answers: [
        {
          key: 'under_treatment',
          question: '¿Está bajo tratamiento o medicación?',
          answer: values.under_treatment,
          details: detailOrNull(values.treatment_details),
          alert: values.under_treatment,
          alertLabel: 'Bajo tratamiento / medicación',
        },
        {
          key: 'has_disease',
          question: '¿Presenta alguna enfermedad?',
          answer: values.has_disease,
          details: detailOrNull(values.disease_details),
          alert: values.has_disease,
          alertLabel: 'Enfermedad de base',
        },
        {
          key: 'has_pain',
          question: '¿Tiene dolor o molestias actuales?',
          answer: values.has_pain,
          details: detailOrNull(values.pain_details),
          alert: false,
          alertLabel: 'Dolor actual',
        },
      ],
    },
    {
      id: 'allergies',
      title: 'Alergias',
      answers: [
        {
          key: 'allergic_anesthetics',
          question: '¿Es alérgico/a a los anestésicos?',
          answer: values.allergic_anesthetics,
          details: null,
          alert: values.allergic_anesthetics,
          alertLabel: 'Alergia a anestésicos',
        },
        {
          key: 'allergic_penicillin',
          question: '¿Es alérgico/a a la penicilina?',
          answer: values.allergic_penicillin,
          details: null,
          alert: values.allergic_penicillin,
          alertLabel: 'Alergia a penicilina',
        },
        {
          key: 'allergic_others',
          question: '¿Tiene otras alergias?',
          answer: values.allergic_others,
          details: null,
          alert: values.allergic_others,
          alertLabel: 'Otras alergias',
        },
      ],
      detailLabel: hasAllergy ? 'Detalle de las alergias' : undefined,
      detail: hasAllergy ? detailOrNull(values.allergic_details) : null,
    },
    {
      id: 'dental',
      title: 'Antecedentes odontológicos',
      answers: [
        {
          key: 'has_dental_issues',
          question: '¿Tuvo problemas en tratamientos odontológicos previos?',
          answer: values.has_dental_issues,
          details: detailOrNull(values.dental_issues_details),
          alert: values.has_dental_issues,
          alertLabel: 'Antecedentes odontológicos',
        },
      ],
    },
  ]


  if (options.includeWomenBlock) {
    groups.push({
      id: 'women',
      title: 'En caso de mujer',
      answers: [
        {
          key: 'is_pregnant',
          question: '¿Está embarazada?',
          answer: values.is_pregnant,
          details: null,
          alert: values.is_pregnant,
          alertLabel: 'Embarazo',
        },
        {
          key: 'is_breastfeeding',
          question: '¿Está amamantando?',
          answer: values.is_breastfeeding,
          details: null,
          alert: false,
          alertLabel: 'Lactancia',
        },
      ],
    })
  }

  if (options.includeChildBlock) {
    const weight = values.child_weight_kg.trim()

    groups.push({
      id: 'child',
      title: 'En caso de niño/a',
      answers: [
        {
          key: 'child_weight_kg',
          question: 'Peso registrado',
          answer: null,
          details: weight ? `${weight} kg` : null,
          alert: false,
          alertLabel: 'Peso',
        },
      ],
    })
  }

  return groups
}

/** Etiquetas de las respuestas afirmativas de alerta (franja del encabezado). */
export function collectAlertLabels(groups: AnamnesisPrintGroup[]): string[] {
  return groups.flatMap((group) =>
    group.answers.filter((answer) => answer.alert).map((answer) => answer.alertLabel),
  )
}

export type ConsentPrintState = {
  accepted: boolean
  /** Fecha sellada por la base; `null` si todavía no se guardó la ficha. */
  signedAt: string | null
  label: string
}

/** Estado del consentimiento informado para la hoja impresa. */
export function getConsentPrintState(
  accepted: boolean,
  signedAt: string | null | undefined,
): ConsentPrintState {
  if (!accepted) {
    return { accepted: false, signedAt: null, label: 'Pendiente de firma del paciente o tutor.' }
  }

  if (!signedAt) {
    return {
      accepted: true,
      signedAt: null,
      label: 'Aceptado en esta sesión · la fecha y hora se sellan al guardar la ficha.',
    }
  }

  const when = formatHistoryDateTime(signedAt)

  return {
    accepted: true,
    signedAt,
    // `Intl` ya cierra la hora en «p. m.»: no se agrega otro punto.
    label:
      when === '—'
        ? 'Firmado · la base no devolvió la fecha de la firma.'
        : `Firmado el ${when}`,
  }
}

/**
 * Texto legal del consentimiento: el mismo que muestra el formulario, para que
 * la hoja firmada y la pantalla digan exactamente lo mismo.
 */
export const CONSENT_PRINT_TEXT =
  'Declaro haber sido informado/a sobre mi diagnóstico, el plan de tratamiento, los riesgos y ' +
  'beneficios esperados, las alternativas disponibles y las consecuencias de no tratarme. ' +
  'Autorizo la realización de los procedimientos odontológicos necesarios en AD Clinic y el ' +
  'registro de mis datos clínicos para mi atención.'

