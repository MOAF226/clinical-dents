import type { AnamneseRespostas } from './types'

export interface PerguntaAnamnese {
  id: string
  texto: string
  // Texto curto que aparece como alerta na agenda e no prontuário quando a resposta é "sim".
  alerta?: string
  pedeDetalhe?: boolean
}

export const PERGUNTAS_ANAMNESE: PerguntaAnamnese[] = [
  { id: 'tratamento_medico', texto: 'Está em tratamento médico?', pedeDetalhe: true },
  { id: 'medicamentos', texto: 'Usa algum medicamento?', pedeDetalhe: true },
  { id: 'alergia', texto: 'Tem alergia a algum medicamento ou material?', alerta: 'Alergia', pedeDetalhe: true },
  { id: 'anestesia', texto: 'Já teve reação a anestesia?', alerta: 'Reação a anestesia', pedeDetalhe: true },
  { id: 'anticoagulante', texto: 'Usa anticoagulante (ex.: AAS, varfarina)?', alerta: 'Anticoagulante' },
  { id: 'hipertensao', texto: 'Tem pressão alta?', alerta: 'Hipertensão' },
  { id: 'diabetes', texto: 'Tem diabetes?', alerta: 'Diabetes' },
  { id: 'cardiaco', texto: 'Tem problema cardíaco?', alerta: 'Cardiopatia', pedeDetalhe: true },
  { id: 'sangramento', texto: 'Tem sangramento excessivo ou dificuldade de cicatrização?', alerta: 'Sangramento' },
  { id: 'gestante', texto: 'Está grávida ou amamentando?', alerta: 'Gestante/lactante' },
  { id: 'infecciosa', texto: 'Tem hepatite, HIV ou outra doença infecciosa?', alerta: 'Doença infecciosa', pedeDetalhe: true },
  { id: 'bisfosfonato', texto: 'Usa ou já usou bisfosfonatos (remédio para osteoporose)?', alerta: 'Bisfosfonato' },
  { id: 'fumante', texto: 'É fumante?', alerta: 'Fumante' },
  { id: 'outros', texto: 'Algo mais que o dentista deva saber?', pedeDetalhe: true }
]

export function calcularAlertas(respostas: AnamneseRespostas): string | null {
  const alertas = PERGUNTAS_ANAMNESE.filter((p) => p.alerta && respostas[p.id]?.resposta === 'sim').map(
    (p) => {
      const detalhe = respostas[p.id]?.detalhe?.trim()
      return detalhe ? `${p.alerta}: ${detalhe}` : p.alerta!
    }
  )
  return alertas.length ? alertas.join(' · ') : null
}
