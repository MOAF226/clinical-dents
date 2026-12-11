import type { DadosCard } from '@shared/mensagens'
import type {
  Perfil,
  UsuarioPublico,
  EstadoAgendaOnline,
  SolicitacaoOnline,
  LinhaRepasse,
  Profissional,
  ProfissionalInput,
  CentralMensagens,
  AtestadoDados,
  Despesa,
  DespesaInput,
  Documento,
  LinhaCarneLeao,
  Orcamento,
  OrcamentoInput,
  PlanoPagamento,
  ReceitaDados,
  Recebimento,
  RecebimentoInput,
  ResumoFinanceiro,
  Anexo,
  Evolucao,
  OdontogramaItem,
  OdontogramaItemInput,
  Procedimento,
  ProcedimentoInput,
  SituacaoItem,
  Agendamento,
  AgendamentoInput,
  Anamnese,
  AnamneseRespostas,
  Configuracoes,
  EstadoApp,
  EstadoBackup,
  EstadoRede,
  EstadoAtualizacao,
  CentralAchada,
  Paciente,
  PacienteInput,
  PacienteResumo,
  StatusAgendamento
} from '@shared/types'

interface ApiBruta {
  estado(): Promise<EstadoApp>
  criar(d: NovoUsuario): Promise<EstadoApp>
  migrar(d: NovoUsuario): Promise<EstadoApp>
  abrir(usuario: string, senha: string): Promise<EstadoApp>
  usuariosEntrada(): Promise<UsuarioPublico[]>
  sessao(): Promise<UsuarioPublico | null>
  usuarios: {
    listar(): Promise<UsuarioPublico[]>
    criar(d: NovoUsuario): Promise<UsuarioPublico>
    alterar(id: number, d: { nome?: string; perfil?: Perfil; ativo?: boolean }): Promise<void>
    definirSenha(id: number, senha: string): Promise<void>
  }
  bloquear(): Promise<EstadoApp>
  trocarSenha(atual: string, nova: string): Promise<void>
  repo(metodo: string, ...args: unknown[]): Promise<unknown>
  backup: {
    estado(): Promise<EstadoBackup>
    agora(): Promise<string>
    escolherPasta(): Promise<string | null>
    removerPastaExtra(): Promise<void>
    escolherArquivo(): Promise<string | null>
    restaurar(arquivo: string, senha: string): Promise<EstadoApp>
  }
  anexos: {
    adicionar(pacienteId: number): Promise<Anexo[]>
    abrir(id: number): Promise<void>
    miniatura(id: number): Promise<string | null>
    exportar(id: number): Promise<boolean>
  }
  pdf: {
    abrir(tipo: TipoPdf, id: number): Promise<void>
    salvar(tipo: TipoPdf, id: number): Promise<boolean>
  }
  exportarCarneLeao(de: string, ate: string): Promise<boolean>
  abrirWhatsApp(url: string): Promise<void>
  copiarCard(dados: DadosCard): Promise<boolean>
  linkConfirmacao(agendamentoId: number, tipo: string): Promise<{ link: string | null; aviso: string | null }>
  abrirPasta(pasta: string): Promise<string>
  agendaOnline: {
    estado(): Promise<EstadoAgendaOnline>
    sincronizar(): Promise<EstadoAgendaOnline>
  }
  atualizacao: {
    estado(): Promise<EstadoAtualizacao>
    procurar(): Promise<EstadoAtualizacao>
    instalar(): Promise<void>
  }
  rede: {
    estado(): Promise<EstadoRede>
    ligarCentral(): Promise<EstadoRede>
    desligarCentral(): Promise<EstadoRede>
    procurar(): Promise<CentralAchada[]>
    parear(endereco: string, codigo: string): Promise<EstadoApp>
    desconectar(): Promise<EstadoApp>
  }
  aoAviso(canal: 'agenda-online:novas' | 'navegar' | 'atualizacao', fn: (dado: unknown) => void): () => void
}

export interface NovoUsuario {
  nome: string
  usuario: string
  senha: string
  perfil: Perfil
}

export type TipoPdf = 'orcamento' | 'recibo' | 'documento'

declare global {
  interface Window {
    api: ApiBruta
  }
}

/** Remove o prefixo técnico que o Electron põe nas mensagens de erro. */
export function mensagemErro(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e)
  return msg.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
}

async function chamar<T>(p: Promise<unknown>): Promise<T> {
  try {
    return (await p) as T
  } catch (e) {
    throw new Error(mensagemErro(e))
  }
}

const r = <T>(metodo: string, ...args: unknown[]): Promise<T> => chamar<T>(window.api.repo(metodo, ...args))

export const api = {
  estado: () => chamar<EstadoApp>(window.api.estado()),
  criar: (d: NovoUsuario) => chamar<EstadoApp>(window.api.criar(d)),
  migrar: (d: NovoUsuario) => chamar<EstadoApp>(window.api.migrar(d)),
  abrir: (usuario: string, senha: string) => chamar<EstadoApp>(window.api.abrir(usuario, senha)),
  usuariosEntrada: () => chamar<UsuarioPublico[]>(window.api.usuariosEntrada()),
  sessao: () => chamar<UsuarioPublico | null>(window.api.sessao()),
  usuarios: {
    listar: () => chamar<UsuarioPublico[]>(window.api.usuarios.listar()),
    criar: (d: NovoUsuario) => chamar<UsuarioPublico>(window.api.usuarios.criar(d)),
    alterar: (id: number, d: { nome?: string; perfil?: Perfil; ativo?: boolean }) => chamar<void>(window.api.usuarios.alterar(id, d)),
    definirSenha: (id: number, senha: string) => chamar<void>(window.api.usuarios.definirSenha(id, senha))
  },
  bloquear: () => chamar<EstadoApp>(window.api.bloquear()),
  trocarSenha: (atual: string, nova: string) => chamar<void>(window.api.trocarSenha(atual, nova)),

  configuracoes: () => r<Configuracoes>('configuracoes'),
  salvarConfiguracoes: (c: Partial<Configuracoes>) => r<Configuracoes>('salvarConfiguracoes', c),

  listarPacientes: (busca: string, incluirInativos = false) =>
    r<PacienteResumo[]>('listarPacientes', busca, incluirInativos),
  obterPaciente: (id: number) => r<Paciente | undefined>('obterPaciente', id),
  criarPaciente: (d: PacienteInput) => r<Paciente>('criarPaciente', d),
  atualizarPaciente: (id: number, d: PacienteInput) => r<Paciente>('atualizarPaciente', id, d),
  definirAtivo: (id: number, ativo: boolean) => r<void>('definirAtivo', id, ativo),
  ultimaAnamnese: (pacienteId: number) => r<Anamnese | null>('ultimaAnamnese', pacienteId),
  salvarAnamnese: (pacienteId: number, respostas: AnamneseRespostas) =>
    r<Anamnese>('salvarAnamnese', pacienteId, respostas),

  listarAgendamentos: (de: string, ate: string) => r<Agendamento[]>('listarAgendamentos', de, ate),
  agendamentosDoPaciente: (id: number) => r<Agendamento[]>('agendamentosDoPaciente', id),
  salvarAgendamento: (d: AgendamentoInput, id?: number) => r<Agendamento>('salvarAgendamento', d, id),
  mudarStatus: (id: number, status: StatusAgendamento) => r<void>('mudarStatus', id, status),
  excluirBloqueio: (id: number) => r<void>('excluirBloqueio', id),
  aniversariantes: (mes: number) =>
    r<{ id: number; nome: string; nascimento: string; whatsapp: string | null }[]>('aniversariantes', mes),

  listarProcedimentos: (incluirInativos = false) => r<Procedimento[]>('listarProcedimentos', incluirInativos),
  salvarProcedimento: (d: ProcedimentoInput, id?: number) => r<Procedimento>('salvarProcedimento', d, id),
  odontograma: (pacienteId: number) => r<OdontogramaItem[]>('odontograma', pacienteId),
  adicionarItens: (pacienteId: number, itens: OdontogramaItemInput[]) =>
    r<OdontogramaItem[]>('adicionarItens', pacienteId, itens),
  mudarSituacaoItem: (id: number, s: SituacaoItem) => r<void>('mudarSituacaoItem', id, s),
  removerItem: (id: number) => r<void>('removerItem', id),
  evolucoes: (pacienteId: number) => r<Evolucao[]>('evolucoes', pacienteId),
  salvarRascunho: (pacienteId: number, texto: string, id?: number) =>
    r<Evolucao>('salvarRascunho', pacienteId, texto, id),
  excluirRascunho: (id: number) => r<void>('excluirRascunho', id),
  finalizarEvolucao: (id: number) => r<Evolucao>('finalizarEvolucao', id),
  criarAdendo: (id: number, texto: string) => r<Evolucao>('criarAdendo', id, texto),
  verificarEvolucoes: (pacienteId: number) => r<number[]>('verificarEvolucoes', pacienteId),
  listarAnexos: (pacienteId: number) => r<Anexo[]>('listarAnexos', pacienteId),
  descreverAnexo: (id: number, d: string) => r<void>('descreverAnexo', id, d),
  removerAnexo: (id: number) => r<void>('removerAnexo', id),
  anexos: {
    adicionar: (pacienteId: number) => chamar<Anexo[]>(window.api.anexos.adicionar(pacienteId)),
    abrir: (id: number) => chamar<void>(window.api.anexos.abrir(id)),
    miniatura: (id: number) => chamar<string | null>(window.api.anexos.miniatura(id)),
    exportar: (id: number) => chamar<boolean>(window.api.anexos.exportar(id))
  },

  orcamentos: (pacienteId: number) => r<Orcamento[]>('orcamentos', pacienteId),
  salvarOrcamento: (pacienteId: number, d: OrcamentoInput, id?: number) => r<Orcamento>('salvarOrcamento', pacienteId, d, id),
  aprovarOrcamento: (id: number, itens: number[], plano: PlanoPagamento) => r<Orcamento>('aprovarOrcamento', id, itens, plano),
  mudarStatusOrcamento: (id: number, s: 'recusado' | 'cancelado' | 'aberto') => r<Orcamento>('mudarStatusOrcamento', id, s),
  criarRecebimento: (d: RecebimentoInput) => r<Recebimento[]>('criarRecebimento', d),
  listarRecebimentos: (de: string, ate: string) => r<Recebimento[]>('listarRecebimentos', de, ate),
  recebimentosEmAtraso: () => r<Recebimento[]>('recebimentosEmAtraso'),
  recebimentosDoPaciente: (pacienteId: number) => r<Recebimento[]>('recebimentosDoPaciente', pacienteId),
  receber: (id: number, data: string, forma: string) => r<Recebimento>('receber', id, data, forma),
  estornarRecebimento: (id: number) => r<Recebimento>('estornarRecebimento', id),
  editarRecebimento: (id: number, d: { descricao: string; valor: number; vencimento: string; observacao: string | null }) =>
    r<Recebimento>('editarRecebimento', id, d),
  cancelarRecebimento: (id: number, cancelado = true) => r<Recebimento>('cancelarRecebimento', id, cancelado),
  listarDespesas: (de: string, ate: string) => r<Despesa[]>('listarDespesas', de, ate),
  salvarDespesa: (d: DespesaInput, id?: number) => r<Despesa>('salvarDespesa', d, id),
  excluirDespesa: (id: number) => r<void>('excluirDespesa', id),
  resumoFinanceiro: (de: string, ate: string) => r<ResumoFinanceiro>('resumoFinanceiro', de, ate),
  carneLeao: (de: string, ate: string) => r<LinhaCarneLeao[]>('carneLeao', de, ate),
  documentos: (pacienteId: number) => r<Documento[]>('documentos', pacienteId),
  emitirDocumento: (pacienteId: number, tipo: 'receita' | 'atestado', dados: ReceitaDados | AtestadoDados) =>
    r<Documento>('emitirDocumento', pacienteId, tipo, dados),
  pdf: {
    abrir: (tipo: TipoPdf, id: number) => chamar<void>(window.api.pdf.abrir(tipo, id)),
    salvar: (tipo: TipoPdf, id: number) => chamar<boolean>(window.api.pdf.salvar(tipo, id))
  },
  exportarCarneLeao: (de: string, ate: string) => chamar<boolean>(window.api.exportarCarneLeao(de, ate)),

  listarProfissionais: (incluirInativos = false) => r<Profissional[]>('listarProfissionais', incluirInativos),
  salvarProfissional: (d: ProfissionalInput, id?: number) => r<Profissional>('salvarProfissional', d, id),
  repasses: (de: string, ate: string) => r<LinhaRepasse[]>('repasses', de, ate),
  lancarRepasse: (profissionalId: number, de: string, ate: string) => r<void>('lancarRepasse', profissionalId, de, ate),
  centralMensagens: (data?: string) => r<CentralMensagens>('centralMensagens', data),
  registrarMensagem: (pacienteId: number, tipo: string, referencia: string, texto: string) =>
    r<void>('registrarMensagem', pacienteId, tipo, referencia, texto),
  mensagensDoPaciente: (pacienteId: number) =>
    r<{ tipo: string; texto: string; canal: string; enviado_em: string }[]>('mensagensDoPaciente', pacienteId),
  abrirWhatsApp: (url: string) => chamar<void>(window.api.abrirWhatsApp(url)),
  copiarCard: (dados: DadosCard) => chamar<boolean>(window.api.copiarCard(dados)),
  linkConfirmacao: (agendamentoId: number, tipo: string) =>
    chamar<{ link: string | null; aviso: string | null }>(window.api.linkConfirmacao(agendamentoId, tipo)),

  solicitacoesOnline: (apenasNovas = false) => r<SolicitacaoOnline[]>('solicitacoesOnline', apenasNovas),
  aceitarSolicitacao: (id: number) =>
    r<{ solicitacao: SolicitacaoOnline; paciente_id: number; agendamento_id: number }>('aceitarSolicitacao', id),
  recusarSolicitacao: (id: number) => r<void>('recusarSolicitacao', id),
  dadosRespostaOnline: (id: number) => r<Record<string, string>>('dadosRespostaOnline', id),
  marcarPedidoVisto: (id: number) => r<void>('marcarPedidoVisto', id),
  agendaOnline: {
    estado: () => chamar<EstadoAgendaOnline>(window.api.agendaOnline.estado()),
    sincronizar: () => chamar<EstadoAgendaOnline>(window.api.agendaOnline.sincronizar())
  },
  atualizacao: {
    estado: () => chamar<EstadoAtualizacao>(window.api.atualizacao.estado()),
    procurar: () => chamar<EstadoAtualizacao>(window.api.atualizacao.procurar()),
    instalar: () => chamar<void>(window.api.atualizacao.instalar())
  },
  rede: {
    estado: () => chamar<EstadoRede>(window.api.rede.estado()),
    ligarCentral: () => chamar<EstadoRede>(window.api.rede.ligarCentral()),
    desligarCentral: () => chamar<EstadoRede>(window.api.rede.desligarCentral()),
    procurar: () => chamar<CentralAchada[]>(window.api.rede.procurar()),
    parear: (endereco: string, codigo: string) => chamar<EstadoApp>(window.api.rede.parear(endereco, codigo)),
    desconectar: () => chamar<EstadoApp>(window.api.rede.desconectar())
  },
  aoAviso: (canal: 'agenda-online:novas' | 'navegar' | 'atualizacao', fn: (dado: unknown) => void) => window.api.aoAviso(canal, fn),

  backup: {
    estado: () => chamar<EstadoBackup>(window.api.backup.estado()),
    agora: () => chamar<string>(window.api.backup.agora()),
    escolherPasta: () => chamar<string | null>(window.api.backup.escolherPasta()),
    removerPastaExtra: () => chamar<void>(window.api.backup.removerPastaExtra()),
    escolherArquivo: () => chamar<string | null>(window.api.backup.escolherArquivo()),
    restaurar: (arquivo: string, senha: string) => chamar<EstadoApp>(window.api.backup.restaurar(arquivo, senha))
  },
  abrirPasta: (pasta: string) => chamar<string>(window.api.abrirPasta(pasta))
}
