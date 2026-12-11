// Modelos de mensagem do WhatsApp e montagem dos links de envio.

export type TipoMensagem =
  | 'confirmacao'
  | 'aniversario'
  | 'retorno'
  | 'cobranca'
  | 'pos_consulta'
  | 'online_aceito'
  | 'online_recusado'

export const MODELOS_PADRAO: Record<TipoMensagem, string> = {
  confirmacao:
    'Olá, {nome}! Aqui é da {consultorio}. Passando para lembrar da sua consulta {quando}, às {hora}. Confirme, remarque ou cancele com um toque neste link: {link}',
  aniversario:
    'Feliz aniversário, {nome}! 🎉 Toda a equipe da {consultorio} deseja um dia muito especial e um sorriso cheio de saúde.',
  retorno:
    'Olá, {nome}! Aqui é da {consultorio}. Já faz {tempo} desde a sua última consulta. Que tal agendar uma revisão? É só responder esta mensagem com o melhor dia e horário.',
  cobranca:
    'Olá, {nome}! Aqui é da {consultorio}. Consta em aberto {descricao} no valor de {valor}, com vencimento em {vencimento}. Se já pagou, por favor desconsidere. Qualquer dúvida, estamos à disposição.',
  pos_consulta:
    'Olá, {nome}! Aqui é da {consultorio}. Obrigado pela visita {quando}! Foi um prazer cuidar do seu sorriso. Se sentir qualquer desconforto ou tiver alguma dúvida, é só responder esta mensagem.',
  online_aceito:
    'Olá, {nome}! Aqui é da {consultorio}. Vimos que você agendou sua avaliação pelo nosso link: {quando}, às {hora}{dentista}. Contamos com a sua presença, vamos te esperar! Confirme, remarque ou cancele com um toque neste link: {link}',
  online_recusado:
    'Olá, {nome}! Aqui é da {consultorio}. Recebemos seu pedido de avaliação {quando}, às {hora}, mas esse horário não está mais disponível. Qual outro dia e horário fica bom para você?'
}

export const ROTULOS_MENSAGEM: Record<TipoMensagem, string> = {
  confirmacao: 'Confirmação de consulta',
  aniversario: 'Aniversário',
  retorno: 'Lembrete de retorno',
  cobranca: 'Parcela em atraso',
  pos_consulta: 'Pós-consulta',
  online_aceito: 'Agendado pelo site (confirmação)',
  online_recusado: 'Pedido online: pedir outro horário'
}

export const VARIAVEIS: Record<TipoMensagem, string[]> = {
  confirmacao: ['{nome}', '{consultorio}', '{quando}', '{data}', '{hora}', '{link}'],
  aniversario: ['{nome}', '{consultorio}'],
  retorno: ['{nome}', '{consultorio}', '{tempo}', '{ultima}'],
  cobranca: ['{nome}', '{consultorio}', '{descricao}', '{valor}', '{vencimento}'],
  pos_consulta: ['{nome}', '{consultorio}', '{quando}', '{data}'],
  online_aceito: ['{nome}', '{consultorio}', '{quando}', '{data}', '{hora}', '{dentista}', '{link}'],
  online_recusado: ['{nome}', '{consultorio}', '{quando}', '{data}', '{hora}']
}

/** Só os dígitos do telefone, sem o 55 do Brasil: serve para achar o paciente pelo número. */
export function digitosTelefone(t: string | null | undefined): string {
  const d = (t ?? '').replace(/\D/g, '')
  return d.length > 11 && d.startsWith('55') ? d.slice(2) : d
}

export function preencher(modelo: string, valores: Record<string, string>): string {
  return modelo.replace(/\{(\w+)\}/g, (m, k: string) => (k in valores ? valores[k] : m))
}

export function primeiroNome(nome: string): string {
  const n = nome.trim().split(/\s+/)[0] ?? ''
  return n.charAt(0).toUpperCase() + n.slice(1).toLowerCase()
}

/** Número no formato internacional (55 + DDD + número) ou null se inválido. */
export function numeroWhatsApp(telefone: string | null | undefined): string | null {
  const d = (telefone ?? '').replace(/\D/g, '')
  if (d.length < 10) return null
  return d.length <= 11 ? `55${d}` : d
}

export type ModoWhatsApp = 'web' | 'app'

/** Link que abre a conversa já com o texto: no WhatsApp Web (navegador) ou no aplicativo do Windows. */
export function linkEnvio(modo: ModoWhatsApp, telefone: string | null | undefined, texto: string): string | null {
  const n = numeroWhatsApp(telefone)
  if (!n) return null
  const t = encodeURIComponent(texto)
  return modo === 'app' ? `whatsapp://send?phone=${n}&text=${t}` : `https://web.whatsapp.com/send?phone=${n}&text=${t}`
}

const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado']

/** "amanhã, terça-feira (15/12)" ou "na segunda-feira (15/12)" conforme a distância de hoje. */
export function quando(dataISO: string, hojeISO: string): string {
  const [a, m, d] = dataISO.split('-').map(Number)
  const alvo = new Date(a, m - 1, d)
  const [ha, hm, hd] = hojeISO.split('-').map(Number)
  const dias = Math.round((alvo.getTime() - new Date(ha, hm - 1, hd).getTime()) / 86400000)
  const dm = `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`
  if (dias === 0) return `hoje (${dm})`
  if (dias === 1) return `amanhã, ${DIAS[alvo.getDay()]} (${dm})`
  const art = alvo.getDay() === 0 || alvo.getDay() === 6 ? 'no' : 'na'
  return `${art} ${DIAS[alvo.getDay()]} (${dm})`
}

export function tempoDesde(dataISO: string, hojeISO: string): string {
  const [a, m] = dataISO.split('-').map(Number)
  const [ha, hm] = hojeISO.split('-').map(Number)
  const meses = (ha - a) * 12 + (hm - m)
  if (meses >= 24) return `${Math.floor(meses / 12)} anos`
  if (meses >= 12) return meses >= 18 ? 'mais de um ano e meio' : 'mais de um ano'
  return `${Math.max(1, meses)} ${meses === 1 ? 'mês' : 'meses'}`
}

/** Mensagens que levam o link de Confirmar / Preciso remarcar. */
export const COM_LINK = new Set<string>(['confirmacao', 'online_aceito'])

/**
 * Põe o link de confirmação no texto. Se o modelo (salvo antes desta versão) não tem {link},
 * o link vai no fim. Sem link (página online desligada), a frase com {link} sai do texto.
 */
export function aplicarLink(texto: string, link: string | null): string {
  if (link) {
    return texto.includes('{link}') ? texto.split('{link}').join(link) : `${texto.trimEnd()}\n\nConfirme, remarque ou cancele com um toque: ${link}`
  }
  // Sem página online: a frase do link vira o pedido de resposta de antes.
  return texto
    .replace(/[^.!?\n]*\{link\}[^.!?\n]*[.!?]?/g, ' Podemos confirmar? Se precisar remarcar, é só responder esta mensagem.')
    .replace(/ {2,}/g, ' ')
    .trim()
}

/** Pedaços que vão no card (imagem) que acompanha a mensagem. */
export interface DadosCard {
  tipo: 'confirmacao' | 'agendamento' | 'retorno' | 'aniversario' | 'pos_consulta'
  nome: string
  data?: string // "terça-feira, 15/12"
  hora?: string
  dentista?: string
  tempo?: string
  com_link?: boolean
}

const DIAS_CURTOS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado']

/** "terça-feira, 15/12" */
export function dataCard(dataISO: string): string {
  const [a, m, d] = dataISO.slice(0, 10).split('-').map(Number)
  const dia = DIAS_CURTOS[new Date(a, m - 1, d).getDay()]
  return `${dia.charAt(0).toUpperCase()}${dia.slice(1)}, ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`
}

/** Qual card acompanha cada mensagem (cobrança e pedido recusado vão só com texto). */
export function cardPara(tipo: string, dados: Record<string, string>, comLink: boolean): DadosCard | null {
  const nome = dados.nome ?? ''
  switch (tipo) {
    case 'confirmacao':
      return { tipo: 'confirmacao', nome, data: dados.dia || dados.data, hora: dados.hora, com_link: comLink }
    case 'online_aceito':
      return { tipo: 'agendamento', nome, data: dados.dia || dados.data, hora: dados.hora, dentista: dados.nome_dentista || undefined, com_link: comLink }
    case 'retorno':
      return { tipo: 'retorno', nome, tempo: dados.tempo }
    case 'aniversario':
      return { tipo: 'aniversario', nome }
    case 'pos_consulta':
      return { tipo: 'pos_consulta', nome }
    default:
      return null
  }
}
