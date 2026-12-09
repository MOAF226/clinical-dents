import type {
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
  Paciente,
  PacienteInput,
  PacienteResumo,
  StatusAgendamento
} from '@shared/types'

interface ApiBruta {
  estado(): Promise<EstadoApp>
  criar(senha: string): Promise<EstadoApp>
  abrir(senha: string): Promise<EstadoApp>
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
  abrirPasta(pasta: string): Promise<string>
}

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
  criar: (senha: string) => chamar<EstadoApp>(window.api.criar(senha)),
  abrir: (senha: string) => chamar<EstadoApp>(window.api.abrir(senha)),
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
