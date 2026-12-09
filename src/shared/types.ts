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
