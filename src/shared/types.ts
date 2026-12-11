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
  profissional_id?: number | null // null = dentista titular
  profissional_nome?: string | null
  profissional_cor?: string | null
  online_id?: number | null // veio do link de agendamento do site
  online_visto?: number | null
  online_avisado_em?: string | null
}

export type AgendamentoInput = Pick<
  Agendamento,
  'paciente_id' | 'inicio' | 'fim' | 'tipo' | 'status' | 'observacao'
> & { profissional_id?: number | null }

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
  dentista_cpf: string // vai no recibo (o dentista atende como pessoa física)
  cidade: string // "São Paulo, 9 de dezembro de 2026"
  duracao_padrao: number // minutos
  intervalo_agenda: number // minutos por linha da agenda
  horarios: HorarioDia[] // índice 0 = domingo
  backup_pasta_extra: string
  backup_ultimo: string
  // WhatsApp
  whatsapp_modo: 'web' | 'app'
  retorno_meses: number
  mensagens: Record<'confirmacao' | 'aniversario' | 'retorno' | 'cobranca' | 'pos_consulta' | 'online_aceito' | 'online_recusado', string>
  agenda_online: AgendaOnlineConfig
}

// ---------- Agendamento online (link público) ----------

export interface AgendaOnlineConfig {
  ativo: boolean
  url: string // endereço da página (ex.: https://clinical-dents-agenda.xxx.workers.dev)
  dias: number // quantos dias à frente a página mostra
  antecedencia_horas: number // pedido só com esta antecedência mínima
}

export interface EstadoAgendaOnline {
  ativo: boolean
  url: string
  ultima_sincronizacao: string | null
  erro: string | null
}

export type StatusSolicitacao = 'nova' | 'aceita' | 'recusada'

export interface SolicitacaoOnline {
  id: number
  remoto_id: string
  recebida_em: string
  criado_em: string // quando a pessoa pediu
  nome: string
  telefone: string
  profissional_id: number | null
  profissional_nome?: string | null
  inicio: string
  fim: string
  observacao: string | null
  status: StatusSolicitacao
  agendamento_id: number | null
  paciente_id: number | null
  visto: number
  avisado_em?: string | null // quando a confirmação foi enviada no WhatsApp
  agendamento_status?: StatusAgendamento | null
  // calculados
  paciente_existente?: { id: number; nome: string } | null
  conflito?: string | null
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

// novo: sem banco · legado: banco de antes dos perfis (uma senha só) · bloqueado: pede login · aberto
export type EstadoApp = 'novo' | 'legado' | 'bloqueado' | 'aberto'

/** Rede do consultório: este computador sozinho, como central (recepção) ou usando a central. */
export type EstadoRede =
  | { modo: 'local' }
  | {
      modo: 'servidor'
      servidor: { ativo: boolean; nome: string; enderecos: string[]; porta: number; codigo: string; conectados: number; erro: string | null }
    }
  | { modo: 'cliente'; central: { nome: string; endereco: string } }

export interface EstadoAtualizacao {
  situacao: 'atual' | 'procurando' | 'baixando' | 'pronta'
  versao_atual: string
  versao_nova: string | null
  progresso: number
  erro: string | null
}

export interface CentralAchada {
  endereco: string
  porta: number
  nome: string
}

// ---------- Perfis de acesso ----------

export type Perfil = 'admin' | 'secretaria' | 'desenvolvedor'

export const ROTULO_PERFIL: Record<Perfil, string> = {
  admin: 'Administrador',
  secretaria: 'Secretária',
  desenvolvedor: 'Desenvolvedor'
}

export interface UsuarioPublico {
  id: number
  nome: string
  usuario: string // login
  perfil: Perfil
  ativo: boolean
}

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

// ---------- Fase 3: orçamentos, financeiro e documentos ----------

export type StatusOrcamento = 'aberto' | 'aprovado' | 'recusado' | 'cancelado'
export type TipoDesconto = 'valor' | 'percentual'

export interface OrcamentoItem {
  id: number
  orcamento_id: number
  odontograma_item_id: number | null
  procedimento_id: number | null
  descricao: string
  dente: number // 0 = geral
  faces: string
  valor: number
  aprovado: number // 0 ou 1 (aprovação parcial)
}

export type OrcamentoItemInput = Omit<OrcamentoItem, 'id' | 'orcamento_id' | 'aprovado'>

export interface Orcamento {
  id: number
  paciente_id: number
  criado_em: string
  validade: string // AAAA-MM-DD
  status: StatusOrcamento
  desconto_tipo: TipoDesconto
  desconto: number
  forma_pagamento: string | null
  observacao: string | null
  aprovado_em: string | null
  profissional_id: number | null
  itens: OrcamentoItem[]
  subtotal: number // dos itens (aprovados, se aprovado)
  total: number // subtotal menos desconto
}

export interface OrcamentoInput {
  profissional_id?: number | null
  validade: string
  desconto_tipo: TipoDesconto
  desconto: number
  forma_pagamento: string | null
  observacao: string | null
  itens: OrcamentoItemInput[]
}

export interface PlanoPagamento {
  parcelas: number
  primeiro_vencimento: string // AAAA-MM-DD
  forma: string
  entrada_paga: boolean // primeira parcela já recebida hoje
}

export interface Recebimento {
  id: number
  paciente_id: number | null
  orcamento_id: number | null
  descricao: string
  valor: number
  vencimento: string // AAAA-MM-DD
  pago_em: string | null // AAAA-MM-DD
  forma: string | null
  parcela: string | null // "2/5"
  cancelado: number
  observacao: string | null
  criado_em: string
  profissional_id: number | null
  natureza: 'paciente' | 'aluguel' // aluguel = cobrança de uso da sala de outro dentista
  referencia: string | null
  paciente_nome?: string | null
  profissional_nome?: string | null
}

export interface RecebimentoInput {
  paciente_id: number | null
  profissional_id?: number | null
  descricao: string
  valor: number // total; dividido se parcelas > 1
  vencimento: string
  parcelas: number
  pago: boolean // primeira parcela já recebida
  forma: string
  observacao: string | null
}

export interface Despesa {
  id: number
  data: string // AAAA-MM-DD
  descricao: string
  categoria: string
  valor: number
  dedutivel: number // entra no livro-caixa do Carnê-Leão
  observacao: string | null
  criado_em: string
  profissional_id?: number | null
  referencia?: string | null
}

export type DespesaInput = Omit<Despesa, 'id' | 'criado_em'>

export interface ResumoFinanceiro {
  recebido: number
  a_receber: number // vence no período e não foi pago
  em_atraso: number // vencido até hoje, qualquer período
  despesas: number
  despesas_dedutiveis: number
}

export interface LinhaCarneLeao {
  natureza: 'paciente' | 'aluguel'
  pagador_nome: string
  pagador_cpf: string | null
  beneficiario_nome: string
  beneficiario_cpf: string | null
  valor: number
  pagamentos: number
}

export interface ItemReceita {
  medicamento: string
  quantidade: string
  posologia: string
  uso: 'interno' | 'externo'
}

export interface ReceitaDados {
  profissional_id?: number | null
  itens: ItemReceita[]
  duas_vias: boolean
  data: string
}

export interface AtestadoDados {
  profissional_id?: number | null
  modelo: 'comparecimento' | 'afastamento'
  data: string
  texto: string
  cid: string
}

export type Documento =
  | { id: number; paciente_id: number; tipo: 'receita'; dados: ReceitaDados; criado_em: string }
  | { id: number; paciente_id: number; tipo: 'atestado'; dados: AtestadoDados; criado_em: string }

// ---------- Fase 4: WhatsApp ----------

export interface ItemMensagem {
  tipo: 'confirmacao' | 'aniversario' | 'retorno' | 'cobranca' | 'pos_consulta'
  referencia: string // evita mandar a mesma mensagem duas vezes
  paciente_id: number
  paciente_nome: string
  telefone: string | null // WhatsApp, ou telefone se não houver
  optin: number
  enviada_em: string | null
  dados: Record<string, string> // valores das variáveis do modelo
  agendamento_id?: number
  status?: StatusAgendamento
  resposta_link?: 'confirmar' | 'remarcar' | 'cancelar' | null // o que o paciente respondeu pelo link
}

export interface CentralMensagens {
  data_confirmacao: string
  confirmacoes: ItemMensagem[]
  aniversarios: ItemMensagem[]
  retornos: ItemMensagem[]
  cobrancas: ItemMensagem[]
  pos_consultas: ItemMensagem[]
}

/** Resposta do paciente pelo link de confirmação (vem da página online). */
export interface RespostaConvite {
  agendamento_id: number
  resposta: 'confirmar' | 'remarcar' | 'cancelar'
  respondido_em: string
}

// ---------- Equipe: outros dentistas e acordos ----------

/**
 * comissao: atende pacientes do consultório; o consultório recebe e repassa um % ao dentista.
 * aluguel_turno / aluguel_hora / aluguel_mensal: o dentista traz o próprio paciente, recebe dele
 *   diretamente e paga ao consultório pelo uso da sala.
 * titular: o dono do consultório (sem repasse).
 */
export type Acordo = 'titular' | 'comissao' | 'aluguel_turno' | 'aluguel_hora' | 'aluguel_mensal'

export interface Profissional {
  id: number
  nome: string
  cro: string | null
  especialidade: string | null
  cpf: string | null
  telefone: string | null
  cor: string
  acordo: Acordo
  percentual: number // comissão: % do valor recebido que fica com o dentista
  valor: number // aluguel: R$ por turno, por hora ou por mês
  material: 'consultorio' | 'profissional' // quem fornece o material de consumo
  ativo: number
  observacao: string | null
}

export type ProfissionalInput = Omit<Profissional, 'id'>

export interface LinhaRepasse {
  profissional: Profissional
  // comissão
  recebido: number
  parte_profissional: number
  // aluguel
  horas: number
  turnos: number
  atendimentos: number
  cobranca: number
  // já lançado no financeiro?
  lancado: boolean
}
