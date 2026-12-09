// Tipos compartilhados entre o processo principal (banco) e a interface.

export interface Paciente {
  id: number
  nome: string
  cpf: string | null
  nascimento: string | null // AAAA-MM-DD
  sexo: string | null
  telefone: string | null
  whatsapp: string | null
  whatsapp_optin: number // 0 ou 1
  email: string | null
  endereco: string | null
  responsavel_nome: string | null
  responsavel_cpf: string | null
  observacoes: string | null
  ativo: number // 0 ou 1
  criado_em: string
  atualizado_em: string
}

export type PacienteInput = Omit<Paciente, 'id' | 'criado_em' | 'atualizado_em' | 'ativo'> & {
  ativo?: number
}

export interface PacienteResumo {
  id: number
  nome: string
  cpf: string | null
  nascimento: string | null
  telefone: string | null
  whatsapp: string | null
  ativo: number
  alertas: string | null
  ultima_consulta: string | null
  proxima_consulta: string | null
}

export interface AnamneseRespostas {
  [pergunta: string]: { resposta: 'sim' | 'nao' | ''; detalhe?: string }
}

export interface Anamnese {
  id: number
  paciente_id: number
  respostas: AnamneseRespostas
  alertas: string | null
  criada_em: string
}

export type StatusAgendamento = 'agendado' | 'confirmado' | 'atendido' | 'faltou' | 'cancelado'

export const STATUS_AGENDAMENTO: { valor: StatusAgendamento; rotulo: string }[] = [
  { valor: 'agendado', rotulo: 'Agendado' },
  { valor: 'confirmado', rotulo: 'Confirmado' },
  { valor: 'atendido', rotulo: 'Atendido' },
  { valor: 'faltou', rotulo: 'Faltou' },
  { valor: 'cancelado', rotulo: 'Cancelado' }
]

export interface Agendamento {
  id: number
  paciente_id: number | null // null = horário bloqueado
  inicio: string // AAAA-MM-DDTHH:MM (horário local)
  fim: string
  tipo: string
  status: StatusAgendamento
  observacao: string | null
  criado_em: string
  atualizado_em: string
  // vindos do JOIN
  paciente_nome?: string | null
  paciente_telefone?: string | null
  paciente_alertas?: string | null
}

export type AgendamentoInput = Pick<
  Agendamento,
  'paciente_id' | 'inicio' | 'fim' | 'tipo' | 'status' | 'observacao'
>

export interface HorarioDia {
  aberto: boolean
  inicio: string // HH:MM
  fim: string // HH:MM
}

export interface Configuracoes {
  consultorio_nome: string
  dentista_nome: string
  cro: string
  endereco: string
  telefone: string
  email: string
  duracao_padrao: number // minutos
  intervalo_agenda: number // minutos por linha da agenda
  horarios: HorarioDia[] // índice 0 = domingo
  backup_pasta_extra: string
  backup_ultimo: string
}

export interface BackupInfo {
  arquivo: string
  pasta: string
  tamanho: number
  criado_em: string
}

export interface EstadoBackup {
  pasta_local: string
  pasta_extra: string
  ultimo: string
  arquivos: BackupInfo[]
}

export type EstadoApp = 'novo' | 'bloqueado' | 'aberto'

// ---------- Fase 2: prontuário ----------

export interface Procedimento {
  id: number
  nome: string
  categoria: string
  preco: number // reais
  duracao: number // minutos
  ativo: number
}

export type ProcedimentoInput = Omit<Procedimento, 'id'>

export type Face = 'V' | 'L' | 'M' | 'D' | 'O'
export type SituacaoItem = 'existente' | 'planejado' | 'realizado'

export interface OdontogramaItem {
  id: number
  paciente_id: number
  dente: number // FDI; 0 = boca toda / arcada
  faces: string // letras de Face, ex.: "MOD"; vazio = dente inteiro
  condicao: string | null
  procedimento_id: number | null
  procedimento_nome?: string | null
  situacao: SituacaoItem
  observacao: string | null
  criado_em: string
  realizado_em: string | null
}

export type OdontogramaItemInput = Pick<
  OdontogramaItem,
  'dente' | 'faces' | 'condicao' | 'procedimento_id' | 'situacao' | 'observacao'
>

export interface Evolucao {
  id: number
  paciente_id: number
  texto: string
  criada_em: string
  finalizada_em: string | null
  hash: string | null
  adendo_de: number | null
}

export interface Anexo {
  id: number
  paciente_id: number
  nome: string
  tipo: string // mime
  tamanho: number
  descricao: string | null
  criado_em: string
}
