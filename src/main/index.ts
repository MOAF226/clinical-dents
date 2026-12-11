import { app, BrowserWindow, clipboard, ClipboardItem, dialog, ipcMain, Menu, nativeImage, net, Notification, shell, Tray } from 'electron'
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'fs'
import { basename, dirname, join } from 'path'
import { createHash } from 'crypto'
import { abrirBanco, bancoExiste, trocarSenha, type DB } from './db'
import { Repo } from './repo'
import { fazerBackup, listarBackups } from './backup'
import { cifrarDados, decifrarArquivo, espelharAnexos, limparPasta } from './anexos'
import { gerarPdf } from './pdf'
import { htmlAtestado, htmlOrcamento, htmlReceita, htmlRecibo } from './documentos'
import { contarPendentesRemotos, linkConfirmacao, sincronizarAgenda, type Buscar } from './agendaOnline'
import { cardPng } from './cards'
import type { DadosCard } from '@shared/mensagens'
import type { EstadoAgendaOnline, EstadoApp, EstadoBackup, EstadoRede, Paciente, Perfil, UsuarioPublico } from '@shared/types'
import { BLOQUEADO_SECRETARIA, CofreUsuarios, novaChaveMestra, podeGerenciar } from './usuarios'
import {
  buscarCertificado,
  CentralForaDoAr,
  chamarCentral,
  codigoPareamento,
  enderecosLocais,
  Fichas,
  gerarCertificado,
  LimiteTentativas,
  PORTA_CENTRAL,
  procurarCentrais,
  ServidorCentral,
  type CertificadoCentral,
  type ConfigCliente
} from './central'
import { LOGO_SIMBOLO } from '@shared/marca'
import { estadoAtualizacao, iniciarAtualizacoes, instalarAgora, procurarAtualizacao } from './atualizacao'

// Datas, horas e corretor ortográfico em português, qualquer que seja o idioma do Windows.
app.commandLine.appendSwitch('lang', 'pt-BR')

// ---------- Estado da sessão ----------

const pastaDados = join(app.getPath('userData'), 'dados')
const caminhoBanco = join(pastaDados, 'clinical-dents.db')
const pastaAnexos = join(pastaDados, 'anexos')
// Cópias decifradas, só enquanto o sistema está aberto; apagadas ao bloquear e ao sair.
const pastaTemp = join(app.getPath('temp'), 'clinical-dents-abertos')
const pastaBackupLocal = join(app.getPath('documents'), 'Clinical Dents', 'Backups')

let db: DB | null = null
let repo: Repo | null = null
// Chave do banco aberto (só na memória).
let mestraAberta: string | null = null
const cofre = new CofreUsuarios(join(pastaDados, 'usuarios.json'))
// Quem está usando ESTE computador agora (some ao bloquear).
let sessao: { usuario: UsuarioPublico } | null = null
let janela: BrowserWindow | null = null
let timerBackup: NodeJS.Timeout | null = null

// ---------- Rede do consultório ----------
// modo 'servidor': este PC (recepção) guarda os dados e atende os outros.
// modo 'cliente': este PC (notebook) usa os dados da central; nada de paciente fica gravado nele.
const caminhoRede = join(pastaDados, 'rede.json')
const caminhoCertCentral = join(pastaDados, 'central-certificado.json')
type ConfigRede = { modo: 'local' } | { modo: 'servidor' } | { modo: 'cliente'; cliente: ConfigCliente }
let rede: ConfigRede = lerRede()
let sessaoCliente: { usuario: UsuarioPublico; token: string } | null = null
let erroServidor: string | null = null
const fichas = new Fichas<number>()
const tentativas = new LimiteTentativas()
let tray: Tray | null = null
let saindo = false

function lerRede(): ConfigRede {
  try {
    const r = JSON.parse(readFileSync(caminhoRede, 'utf8')) as ConfigRede
    if (r.modo === 'servidor' || (r.modo === 'cliente' && r.cliente?.cert)) return r
  } catch {
    /* sem arquivo: computador sozinho */
  }
  return { modo: 'local' }
}

function salvarRede(r: ConfigRede): void {
  mkdirSync(pastaDados, { recursive: true })
  writeFileSync(caminhoRede, JSON.stringify(r, null, 2))
  rede = r
}

const cliente = (): ConfigCliente | null => (rede.modo === 'cliente' ? rede.cliente : null)

function estado(): EstadoApp {
  if (cliente()) return sessaoCliente ? 'aberto' : 'bloqueado'
  if (sessao && db) return 'aberto'
  if (!bancoExiste(caminhoBanco)) return 'novo'
  return cofre.existe() ? 'bloqueado' : 'legado'
}

function exigirGestor(u: UsuarioPublico | null | undefined = sessao?.usuario): void {
  if (!u || !podeGerenciar(u.perfil)) throw new Error('Seu perfil não tem acesso a isso.')
}
// Prontuário clínico (anexos, receitas, atestados): administrador e desenvolvedor.
const exigirGestorOuDentista = exigirGestor

/** Backup e restauração só no computador que guarda os dados. */
function exigirDadosAqui(): void {
  if (cliente()) throw new Error('Isso é feito no computador da recepção, que guarda os dados.')
}

function exigirRepo(): Repo {
  if (!repo) throw new Error('O sistema está bloqueado. Entre com a senha.')
  return repo
}

function pastasBackup(): string[] {
  const extra = repo?.configuracoes().backup_pasta_extra ?? ''
  return [pastaBackupLocal, extra].filter(Boolean)
}

function executarBackup(sufixo = ''): string {
  if (!db || !repo) throw new Error('O sistema está bloqueado.')
  fazerBackup(db, caminhoBanco, pastasBackup(), sufixo, pastaAnexos)
  // Os logins (cada um com a chave do banco cifrada pela própria senha) vão junto do backup.
  if (cofre.existe()) for (const p of pastasBackup()) copyFileSync(join(pastaDados, 'usuarios.json'), join(p, 'usuarios.json'))
  const agora = new Date().toISOString()
  repo.salvarConfiguracoes({ backup_ultimo: agora })
  return agora
}

/** Backup automático: ao abrir e a cada hora, se o último tiver mais de 24 horas. */
function backupSeVencido(horas = 24): void {
  if (!repo) return
  const ultimo = repo.configuracoes().backup_ultimo
  const vencido = !ultimo || Date.now() - new Date(ultimo).getTime() > horas * 3600_000
  if (vencido) {
    try {
      executarBackup()
    } catch (e) {
      console.error('Falha no backup automático', e)
    }
  }
}

// ---------- Agendamento online ----------

const MINUTOS_SINCRONIA = 2
let timerAgenda: NodeJS.Timeout | null = null
let sincronizando = false
const agendaOnline: EstadoAgendaOnline = { ativo: false, url: '', ultima_sincronizacao: null, erro: null }
// Guardados só na memória, para avisar de pedidos novos enquanto o sistema está bloqueado.
let tokenMemoria = ''
let pendentesAvisados = 0

const buscar: Buscar = (url, init) => net.fetch(url, init)

function notificar(corpo: string, titulo = 'Clinical Dents · agendamento online'): void {
  if (!Notification.isSupported()) return
  const n = new Notification({ title: titulo, body: corpo })
  n.on('click', () => {
    if (janela) {
      if (janela.isMinimized()) janela.restore()
      janela.focus()
      janela.webContents.send('navegar', 'mensagens')
    }
  })
  n.show()
}

async function rodarAgenda(): Promise<void> {
  if (sincronizando) return
  sincronizando = true
  try {
    if (repo) {
      const ao = repo.configuracoes().agenda_online
      agendaOnline.ativo = !!ao?.ativo
      agendaOnline.url = ao?.url ?? ''
      if (!agendaOnline.url) return
      tokenMemoria = repo.tokenAgendaOnline()
      const { novas, respostas } = await sincronizarAgenda(repo, buscar)
      for (const r of respostas) {
        const quando = `${r.inicio.slice(8, 10)}/${r.inicio.slice(5, 7)} às ${r.inicio.slice(11, 16)}`
        notificar(
          r.resposta === 'confirmar'
            ? `${r.nome} confirmou a consulta de ${quando} pelo link. Já está confirmada na agenda.`
            : r.resposta === 'cancelar'
              ? `${r.nome} cancelou a consulta de ${quando} pelo link. O horário ficou livre na agenda.`
              : `${r.nome} pediu para remarcar a consulta de ${quando}. Chame no WhatsApp para combinar outro horário.`,
          'Clinical Dents · resposta do paciente'
        )
      }
      if (respostas.length) janela?.webContents.send('agenda-online:novas', 0)
      agendaOnline.ultima_sincronizacao = new Date().toISOString()
      agendaOnline.erro = null
      pendentesAvisados = 0
      if (novas > 0 && repo) {
        const ult = repo.solicitacoesOnline().sort((a, b) => b.id - a.id)[0]
        notificar(
          novas === 1 && ult
            ? ult.status === 'aceita'
              ? `Paciente agendou pelo site: ${ult.nome.split(' ')[0]}, ${ult.inicio.slice(8, 10)}/${ult.inicio.slice(5, 7)} às ${ult.inicio.slice(11, 16)}. Já está na agenda.`
              : `Pedido pelo site para um horário que já foi ocupado: ${ult.nome.split(' ')[0]}. Veja em Mensagens.`
            : `${novas} agendamentos novos pelo site.`
        )
        janela?.webContents.send('agenda-online:novas', novas)
      }
    } else if (agendaOnline.ativo && agendaOnline.url && tokenMemoria) {
      const n = await contarPendentesRemotos(agendaOnline.url, tokenMemoria, buscar)
      if (n > pendentesAvisados) notificar(`${n} pedido${n > 1 ? 's' : ''} de agendamento esperando. Entre no sistema para ver.`)
      pendentesAvisados = n
    }
  } catch (e) {
    agendaOnline.erro = (e as Error).message
  } finally {
    sincronizando = false
  }
}

function iniciarAgendaOnline(): void {
  if (timerAgenda) clearInterval(timerAgenda)
  timerAgenda = setInterval(() => void rodarAgenda(), MINUTOS_SINCRONIA * 60_000)
  void rodarAgenda()
}

function abrirDados(novoDb: DB, mestra: string): void {
  db = novoDb
  repo = new Repo(db)
  mestraAberta = mestra
  backupSeVencido()
  if (timerBackup) clearInterval(timerBackup)
  timerBackup = setInterval(() => backupSeVencido(), 3600_000)
  iniciarAgendaOnline()
}

/** Abre o banco se ainda estiver fechado (a central abre no primeiro login, daqui ou da rede). */
function garantirAberto(mestra: string): void {
  if (db) return
  abrirDados(abrirBanco(caminhoBanco, mestra), mestra)
}

function aoAbrir(novoDb: DB, usuario: UsuarioPublico, mestra: string): void {
  abrirDados(novoDb, mestra)
  sessao = { usuario }
  repo!.usuarioAtual = usuario.usuario
}

function fecharBanco(): void {
  if (timerBackup) clearInterval(timerBackup)
  timerBackup = null
  db?.close()
  db = null
  repo = null
  mestraAberta = null
  fichas.limpar()
}

/** Bloqueio da tela. Na central, o banco continua aberto para o notebook seguir trabalhando. */
function fechar(): void {
  sessao = null
  if (!servidor.ativo) fecharBanco()
  limparPasta(pastaTemp)
}

// Métodos do Repo que a interface pode chamar.
const METODOS_REPO = new Set([
  'configuracoes',
  'salvarConfiguracoes',
  'listarPacientes',
  'obterPaciente',
  'criarPaciente',
  'atualizarPaciente',
  'definirAtivo',
  'ultimaAnamnese',
  'salvarAnamnese',
  'listarAgendamentos',
  'agendamentosDoPaciente',
  'salvarAgendamento',
  'mudarStatus',
  'excluirBloqueio',
  'aniversariantes',
  'listarProcedimentos',
  'salvarProcedimento',
  'odontograma',
  'adicionarItens',
  'mudarSituacaoItem',
  'removerItem',
  'evolucoes',
  'salvarRascunho',
  'excluirRascunho',
  'finalizarEvolucao',
  'criarAdendo',
  'verificarEvolucoes',
  'listarAnexos',
  'descreverAnexo',
  'removerAnexo',
  'orcamentos',
  'obterOrcamento',
  'salvarOrcamento',
  'aprovarOrcamento',
  'mudarStatusOrcamento',
  'criarRecebimento',
  'listarRecebimentos',
  'recebimentosEmAtraso',
  'recebimentosDoPaciente',
  'receber',
  'estornarRecebimento',
  'editarRecebimento',
  'cancelarRecebimento',
  'listarDespesas',
  'salvarDespesa',
  'excluirDespesa',
  'resumoFinanceiro',
  'carneLeao',
  'documentos',
  'emitirDocumento',
  'listarProfissionais',
  'salvarProfissional',
  'repasses',
  'lancarRepasse',
  'centralMensagens',
  'registrarMensagem',
  'mensagensDoPaciente',
  'solicitacoesOnline',
  'aceitarSolicitacao',
  'recusarSolicitacao',
  'dadosRespostaOnline',
  'marcarPedidoVisto'
])

function montarHtml(u: UsuarioPublico, tipo: string, id: number): { html: string; nome: string } {
  if (tipo === 'documento') exigirGestorOuDentista(u)
  const r = exigirRepo()
  const cfg = r.configuracoes()
  const paciente = (pid: number | null): Paciente => {
    const p = pid ? r.obterPaciente(pid) : undefined
    if (!p) throw new Error('Paciente não encontrado.')
    return p
  }
  const primeiroNome = (p: Paciente): string => p.nome.split(' ')[0]
  // Receita, atestado e orçamento saem com o nome e o CRO do dentista que atendeu.
  const doProfissional = (pid: number | null | undefined): typeof cfg => {
    if (!pid) return cfg
    const pr = r.obterProfissional(pid)
    return pr.acordo === 'titular' ? cfg : { ...cfg, dentista_nome: pr.nome, cro: pr.cro ?? '' }
  }
  if (tipo === 'orcamento') {
    const o = r.obterOrcamento(id)
    const p = paciente(o.paciente_id)
    return { html: htmlOrcamento(doProfissional(o.profissional_id), p, o), nome: `Orcamento ${o.id} - ${p.nome}` }
  }
  if (tipo === 'recibo') {
    const rec = r.obterRecebimento(id)
    let p = rec.paciente_id ? paciente(rec.paciente_id) : null
    if (rec.natureza === 'aluguel' && rec.profissional_id) {
      // Recibo de uso da sala: quem pagou foi o dentista parceiro.
      const pr = r.obterProfissional(rec.profissional_id)
      p = { nome: pr.nome, cpf: pr.cpf, responsavel_nome: null, responsavel_cpf: null } as Paciente
    }
    return { html: htmlRecibo(cfg, p, rec), nome: `Recibo ${rec.id}${p ? ` - ${p.nome}` : ''}` }
  }
  if (tipo === 'documento') {
    const d = r.obterDocumento(id)
    const p = paciente(d.paciente_id)
    return d.tipo === 'receita'
      ? { html: htmlReceita(doProfissional(d.dados.profissional_id), p, d.dados), nome: `Receita ${d.dados.data} - ${primeiroNome(p)}` }
      : { html: htmlAtestado(doProfissional(d.dados.profissional_id), p, d.dados), nome: `Atestado ${d.dados.data} - ${primeiroNome(p)}` }
  }
  throw new Error('Documento desconhecido.')
}

function lerAnexo(id: number): { dados: Buffer; nome: string; tipo: string } {
  const r = exigirRepo()
  const a = r.arquivoDoAnexo(id)
  const dados = decifrarArquivo(join(pastaAnexos, a.arquivo), r.chaveAnexos())
  if (createHash('sha256').update(dados).digest('hex') !== a.hash) {
    throw new Error('O arquivo deste anexo está corrompido. Restaure um backup.')
  }
  return { dados, nome: a.nome, tipo: a.tipo }
}

function csvCarneLeao(de: string, ate: string): string {
  const r = exigirRepo()
  const linhas = r.carneLeao(de, ate)
  const despesas = r.listarDespesas(de, ate).filter((d) => d.dedutivel)
  const c = (v: unknown): string => `"${String(v ?? '').replace(/"/g, '""')}"`
  const num = (v: number): string => v.toFixed(2).replace('.', ',')
  return [
    ['Rendimentos recebidos de pessoa física', `${de} a ${ate}`].map(c).join(';'),
    ['Natureza', 'Pagador (titular)', 'CPF do pagador', 'Beneficiário (paciente)', 'CPF do beneficiário', 'Pagamentos', 'Valor (R$)'].map(c).join(';'),
    ...linhas.map((l) =>
      [
        c(l.natureza === 'aluguel' ? 'Aluguel de sala' : 'Trabalho não assalariado'),
        c(l.pagador_nome),
        c(l.pagador_cpf),
        c(l.beneficiario_nome),
        c(l.beneficiario_cpf),
        l.pagamentos,
        num(l.valor)
      ].join(';')
    ),
    ['', '', '', '', '', c('Total'), num(linhas.reduce((s, l) => s + l.valor, 0))].join(';'),
    '',
    ['Despesas dedutíveis (livro-caixa)'].map(c).join(';'),
    ['Data', 'Descrição', 'Categoria', 'Valor (R$)'].map(c).join(';'),
    ...despesas.map((d) => [c(d.data), c(d.descricao), c(d.categoria), num(d.valor)].join(';')),
    ['', '', c('Total'), num(despesas.reduce((s, d) => s + d.valor, 0))].join(';')
  ].join('\r\n')
}

// ---------- Ações sobre os dados ----------
// As mesmas ações servem a tela deste computador e aos outros computadores da rede,
// sempre com as permissões de quem está logado.

type Acao = (u: UsuarioPublico, ...args: never[]) => unknown

const ACOES: Record<string, Acao> = {
  sessao: (u) => u,

  repo: (u, metodo: string, ...args: unknown[]) => {
    if (!METODOS_REPO.has(metodo)) throw new Error(`Operação desconhecida: ${metodo}`)
    if (u.perfil === 'secretaria' && BLOQUEADO_SECRETARIA.has(metodo)) throw new Error('Seu perfil não tem acesso a isso.')
    const r = exigirRepo() as unknown as Record<string, (...a: unknown[]) => unknown>
    return r[metodo](...args)
  },

  // Cada pessoa troca a própria senha (o banco não é recriptografado).
  trocarSenha: (u, atual: string, nova: string) => {
    try {
      cofre.entrar(u.usuario, atual)
    } catch {
      throw new Error('A senha atual está incorreta.')
    }
    cofre.definirSenha(u.id, nova, mestraAberta!)
  },

  'usuarios:listar': (u) => (exigirGestor(u), cofre.listar(true)),
  'usuarios:criar': (u, d: { nome: string; usuario: string; perfil: Perfil; senha: string }) => {
    exigirGestor(u)
    return cofre.criar(d, mestraAberta!)
  },
  'usuarios:alterar': (u, id: number, d: { nome?: string; perfil?: Perfil; ativo?: boolean }) => {
    exigirGestor(u)
    if (id === u.id && (d.ativo === false || (d.perfil && d.perfil === 'secretaria'))) {
      throw new Error('Você não pode tirar o seu próprio acesso.')
    }
    cofre.alterar(id, d)
  },
  'usuarios:definirSenha': (u, id: number, senha: string) => {
    exigirGestor(u)
    cofre.definirSenha(id, senha, mestraAberta!)
  },

  'anexos:adicionar': (u, pacienteId: number, arquivos: { nome: string; base64: string }[]) => {
    exigirGestorOuDentista(u)
    const r = exigirRepo()
    const chave = r.chaveAnexos()
    return arquivos.map((a) => {
      const c = cifrarDados(Buffer.from(a.base64, 'base64'), a.nome, pastaAnexos, chave)
      return r.registrarAnexo({ paciente_id: pacienteId, nome: basename(a.nome), ...c })
    })
  },
  'anexos:ler': (u, id: number) => {
    exigirGestorOuDentista(u)
    const { dados, nome, tipo } = lerAnexo(id)
    return { base64: dados.toString('base64'), nome, tipo }
  },
  'anexos:miniatura': (u, id: number) => {
    exigirGestorOuDentista(u)
    const { dados, tipo } = lerAnexo(id)
    if (!tipo.startsWith('image/') || dados.length > 15 * 1024 * 1024) return null
    return `data:${tipo};base64,${dados.toString('base64')}`
  },

  'pdf:html': (u, tipo: string, id: number) => montarHtml(u, tipo, id),

  'financeiro:carneLeao': (u, de: string, ate: string) => {
    exigirGestorOuDentista(u)
    return csvCarneLeao(de, ate)
  },

  'agendaOnline:estado': (): EstadoAgendaOnline => {
    const ao = exigirRepo().configuracoes().agenda_online
    return { ...agendaOnline, ativo: !!ao?.ativo, url: ao?.url ?? '' }
  },
  // Link de Confirmar / Preciso remarcar (só na central, que tem a chave da página).
  'whatsapp:link': async (_u, agendamentoId: number, tipo: string): Promise<{ link: string | null; aviso: string | null }> => {
    try {
      return { link: await linkConfirmacao(exigirRepo(), buscar, Number(agendamentoId), String(tipo)), aviso: null }
    } catch (e) {
      return { link: null, aviso: `A mensagem vai sem o link de confirmação: ${(e as Error).message}` }
    }
  },
  'agendaOnline:sincronizar': async (): Promise<EstadoAgendaOnline> => {
    exigirRepo()
    while (sincronizando) await new Promise((r) => setTimeout(r, 200))
    await rodarAgenda()
    return { ...agendaOnline }
  }
}

function executarAcao(u: UsuarioPublico, acao: string, args: unknown[]): unknown {
  const f = ACOES[acao]
  if (!f) throw new Error(`Operação desconhecida: ${acao}`)
  const r = exigirRepo()
  r.usuarioAtual = u.usuario
  return (f as (u: UsuarioPublico, ...a: unknown[]) => unknown)(u, ...args)
}

/** Chama a central; se o IP dela mudou, procura na rede pelo mesmo certificado. */
async function chamarRemoto(acao: string, args: unknown[], token: string | null): Promise<unknown> {
  const cfg = cliente()!
  try {
    return await chamarCentral(cfg, acao, args, token)
  } catch (e) {
    if (!(e instanceof CentralForaDoAr)) throw e
    for (const c of await procurarCentrais(1500)) {
      if (c.endereco === cfg.endereco && c.porta === cfg.porta) continue
      const novo = { ...cfg, endereco: c.endereco, porta: c.porta }
      try {
        const v = await chamarCentral(novo, acao, args, token)
        salvarRede({ modo: 'cliente', cliente: novo })
        return v
      } catch {
        /* outra central ou outro certificado */
      }
    }
    throw e
  }
}

/** Executa aqui ou na central, conforme o modo deste computador. */
async function chamar(acao: string, ...args: unknown[]): Promise<unknown> {
  if (cliente()) {
    if (!sessaoCliente) throw new Error('O sistema está bloqueado. Entre com a senha.')
    try {
      return await chamarRemoto(acao, args, sessaoCliente.token)
    } catch (e) {
      if ((e as Error).message === SESSAO_EXPIRADA) {
        sessaoCliente = null
        janela?.webContents.send('navegar', 'bloquear')
        throw new Error('Sua entrada expirou. Entre de novo.')
      }
      throw e
    }
  }
  if (!sessao) throw new Error('O sistema está bloqueado. Entre com a senha.')
  return executarAcao(sessao.usuario, acao, args)
}

// ---------- Central (PC da recepção) ----------

const SESSAO_EXPIRADA = 'SESSAO_EXPIRADA'

const servidor = new ServidorCentral(async (acao, args, token, ip) => {
  if (acao === 'usuariosEntrada') return cofre.listar()
  if (acao === 'entrar') {
    tentativas.verificar(ip)
    let r: { usuario: UsuarioPublico; mestra: string }
    try {
      r = cofre.entrar(String(args[0] ?? ''), String(args[1] ?? ''))
    } catch (e) {
      tentativas.falhou(ip)
      throw e
    }
    garantirAberto(r.mestra)
    return { token: fichas.criar(r.usuario.id), usuario: r.usuario }
  }
  if (acao === 'sair') {
    fichas.remover(token)
    return null
  }
  const id = fichas.obter(token)
  const u = id === null ? undefined : cofre.listar(true).find((x) => x.id === id && x.ativo)
  if (!u || !db) {
    fichas.remover(token)
    throw new Error(SESSAO_EXPIRADA)
  }
  return executarAcao(u, acao, args)
})

async function certificadoCentral(): Promise<CertificadoCentral> {
  try {
    return JSON.parse(readFileSync(caminhoCertCentral, 'utf8')) as CertificadoCentral
  } catch {
    const c = await gerarCertificado()
    mkdirSync(pastaDados, { recursive: true })
    writeFileSync(caminhoCertCentral, JSON.stringify(c))
    return c
  }
}

async function ligarServidor(): Promise<void> {
  try {
    await servidor.iniciar(await certificadoCentral(), PORTA_CENTRAL)
    erroServidor = null
  } catch (e) {
    erroServidor =
      (e as NodeJS.ErrnoException).code === 'EADDRINUSE'
        ? `A porta ${PORTA_CENTRAL} está sendo usada por outro programa.`
        : (e as Error).message
  }
  atualizarBandeja()
}

/** Ícone perto do relógio: com a central ligada, fechar a janela não desliga o sistema. */
function atualizarBandeja(): void {
  if (rede.modo !== 'servidor') {
    tray?.destroy()
    tray = null
    return
  }
  if (!tray) {
    tray = new Tray(nativeImage.createFromDataURL(LOGO_SIMBOLO).resize({ width: 16, height: 16 }))
    tray.on('click', mostrarJanela)
  }
  tray.setToolTip(servidor.ativo ? 'Clinical Dents · central ligada' : 'Clinical Dents · central com problema')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Abrir o Clinical Dents', click: mostrarJanela },
      { type: 'separator' },
      {
        label: 'Sair (o notebook perde o acesso)',
        click: () => {
          saindo = true
          app.quit()
        }
      }
    ])
  )
}

function mostrarJanela(): void {
  if (!janela) return criarJanela()
  if (janela.isMinimized()) janela.restore()
  janela.show()
  janela.focus()
}

function estadoRede(): EstadoRede {
  const c = cliente()
  if (c) return { modo: 'cliente', central: { nome: c.nome, endereco: c.endereco } }
  if (rede.modo === 'servidor') {
    let codigo = ''
    try {
      codigo = codigoPareamento(JSON.parse(readFileSync(caminhoCertCentral, 'utf8')).cert)
    } catch {
      /* certificado ainda não gerado */
    }
    return {
      modo: 'servidor',
      servidor: { ativo: servidor.ativo, nome: servidor.nome, enderecos: enderecosLocais(), porta: PORTA_CENTRAL, codigo, conectados: fichas.quantidade, erro: erroServidor }
    }
  }
  return { modo: 'local' }
}

// ---------- IPC ----------

function registrarIpc(): void {
  ipcMain.handle('app:estado', () => estado())

  // Logins para a tela de entrada (só nome, usuário e perfil).
  ipcMain.handle('app:usuarios', () => (cliente() ? chamarRemoto('usuariosEntrada', [], null) : cofre.listar()))
  ipcMain.handle('app:sessao', () => (cliente() ? sessaoCliente?.usuario : sessao?.usuario) ?? null)

  // Primeiro acesso: cria o banco (com chave aleatória) e o primeiro login.
  ipcMain.handle('app:criar', (_e, d: { nome: string; usuario: string; senha: string; perfil: Perfil }) => {
    exigirDadosAqui()
    if (bancoExiste(caminhoBanco)) throw new Error('O banco já existe.')
    if (!d.senha || d.senha.length < 6) throw new Error('A senha precisa ter pelo menos 6 caracteres.')
    mkdirSync(pastaDados, { recursive: true })
    const mestra = novaChaveMestra()
    const u = cofre.criar({ ...d, perfil: d.perfil === 'desenvolvedor' ? 'desenvolvedor' : 'admin' }, mestra)
    aoAbrir(abrirBanco(caminhoBanco, mestra), u, mestra)
    return estado()
  })

  // Banco de antes dos perfis: a senha antiga vira a chave mestra e o primeiro login usa a mesma senha.
  ipcMain.handle('app:migrar', (_e, d: { senha: string; nome: string; usuario: string; perfil: Perfil }) => {
    exigirDadosAqui()
    if (cofre.existe()) throw new Error('Os perfis já foram criados.')
    let novoDb: DB
    try {
      novoDb = abrirBanco(caminhoBanco, d.senha)
    } catch {
      throw new Error('Senha incorreta.')
    }
    try {
      const u = cofre.criar({ ...d, perfil: d.perfil === 'desenvolvedor' ? 'desenvolvedor' : 'admin' }, d.senha)
      aoAbrir(novoDb, u, d.senha)
    } catch (e) {
      novoDb.close()
      throw e
    }
    return estado()
  })

  ipcMain.handle('app:abrir', async (_e, usuario: string, senha: string) => {
    if (cliente()) {
      const r = (await chamarRemoto('entrar', [usuario, senha], null)) as { token: string; usuario: UsuarioPublico }
      sessaoCliente = r
      return estado()
    }
    const { usuario: u, mestra } = cofre.entrar(usuario, senha)
    garantirAberto(mestra)
    sessao = { usuario: u }
    repo!.usuarioAtual = u.usuario
    return estado()
  })

  ipcMain.handle('app:bloquear', () => {
    if (cliente()) {
      const t = sessaoCliente?.token ?? null
      sessaoCliente = null
      if (t) chamarRemoto('sair', [], t).catch(() => undefined)
      limparPasta(pastaTemp)
    } else fechar()
    return estado()
  })

  ipcMain.handle('app:trocarSenha', (_e, atual: string, nova: string) => chamar('trocarSenha', atual, nova))

  // ---------- Usuários (administrador e desenvolvedor) ----------
  ipcMain.handle('usuarios:listar', () => chamar('usuarios:listar'))
  ipcMain.handle('usuarios:criar', (_e, d: unknown) => chamar('usuarios:criar', d))
  ipcMain.handle('usuarios:alterar', (_e, id: number, d: unknown) => chamar('usuarios:alterar', id, d))
  ipcMain.handle('usuarios:definirSenha', (_e, id: number, senha: string) => chamar('usuarios:definirSenha', id, senha))

  ipcMain.handle('repo', (_e, metodo: string, ...args: unknown[]) => chamar('repo', metodo, ...args))

  // ---------- Backup (só no computador que guarda os dados) ----------
  ipcMain.handle('backup:estado', (): EstadoBackup => {
    exigirDadosAqui()
    const cfg = exigirRepo().configuracoes()
    return {
      pasta_local: pastaBackupLocal,
      pasta_extra: cfg.backup_pasta_extra,
      ultimo: cfg.backup_ultimo,
      arquivos: listarBackups(pastasBackup())
    }
  })

  ipcMain.handle('backup:agora', () => (exigirDadosAqui(), exigirGestor(), executarBackup()))

  ipcMain.handle('backup:escolherPasta', async () => {
    exigirDadosAqui()
    exigirGestorOuDentista()
    const r = await dialog.showOpenDialog(janela!, {
      title: 'Escolha a pasta da nuvem (OneDrive ou Google Drive)',
      properties: ['openDirectory', 'createDirectory']
    })
    if (r.canceled || !r.filePaths[0]) return null
    exigirRepo().salvarConfiguracoes({ backup_pasta_extra: r.filePaths[0] })
    executarBackup()
    return r.filePaths[0]
  })

  ipcMain.handle('backup:removerPastaExtra', () => {
    exigirDadosAqui()
    exigirGestorOuDentista()
    exigirRepo().salvarConfiguracoes({ backup_pasta_extra: '' })
  })

  ipcMain.handle('backup:escolherArquivo', async () => {
    exigirDadosAqui()
    const r = await dialog.showOpenDialog(janela!, {
      title: 'Escolha o backup para restaurar',
      defaultPath: pastaBackupLocal,
      filters: [{ name: 'Backup Clinical Dents', extensions: ['cdbak'] }],
      properties: ['openFile']
    })
    return r.canceled ? null : (r.filePaths[0] ?? null)
  })

  ipcMain.handle('backup:restaurar', (_e, arquivo: string, senha: string) => {
    exigirDadosAqui()
    exigirGestor()
    if (!existsSync(arquivo)) throw new Error('Arquivo não encontrado.')
    const usuario = sessao!.usuario
    const mestra = mestraAberta!
    // 1. Descobre a chave que abre o backup (a atual, a de algum login com essa senha, ou a senha antiga).
    const teste = join(pastaDados, 'restauracao-teste.db')
    copyFileSync(arquivo, teste)
    const candidatas = [mestra, cofre.mestraPorSenha(senha), senha].filter((c): c is string => !!c)
    let chave: string | null = null
    try {
      for (const c of candidatas) {
        try {
          abrirBanco(teste, c).close()
          chave = c
          break
        } catch {
          /* tenta a próxima */
        }
      }
    } finally {
      for (const s of ['', '-wal', '-shm']) rmSync(teste + s, { force: true })
    }
    if (!chave) throw new Error('A senha não abre este backup.')
    // 2. Guarda o estado atual antes de substituir.
    if (db) executarBackup('_antes-restauracao')
    sessao = null
    fecharBanco()
    limparPasta(pastaTemp)
    for (const s of ['-wal', '-shm']) rmSync(caminhoBanco + s, { force: true })
    copyFileSync(arquivo, caminhoBanco)
    // Traz os anexos cifrados guardados junto do backup.
    espelharAnexos(join(dirname(arquivo), 'anexos'), pastaAnexos)
    const restaurado = abrirBanco(caminhoBanco, chave)
    // Backup de antes dos perfis (outra chave): passa a usar a chave dos logins atuais.
    if (chave !== mestra) trocarSenha(restaurado, mestra)
    aoAbrir(restaurado, usuario, mestra)
    return estado()
  })

  // ---------- Anexos ----------
  ipcMain.handle('anexos:adicionar', async (_e, pacienteId: number) => {
    const escolha = await dialog.showOpenDialog(janela!, {
      title: 'Escolha os arquivos (radiografias, fotos, PDFs)',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Imagens e documentos', extensions: ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'pdf', 'dcm', 'doc', 'docx', 'txt'] },
        { name: 'Todos os arquivos', extensions: ['*'] }
      ]
    })
    if (escolha.canceled) return []
    const arquivos = escolha.filePaths.map((f) => {
      if (statSync(f).size > 50 * 1024 * 1024) throw new Error(`${basename(f)} tem mais de 50 MB.`)
      return { nome: basename(f), base64: readFileSync(f).toString('base64') }
    })
    return chamar('anexos:adicionar', pacienteId, arquivos)
  })

  async function baixarAnexo(id: number): Promise<{ dados: Buffer; nome: string }> {
    const a = (await chamar('anexos:ler', id)) as { base64: string; nome: string }
    return { dados: Buffer.from(a.base64, 'base64'), nome: a.nome }
  }

  ipcMain.handle('anexos:abrir', async (_e, id: number) => {
    const { dados, nome } = await baixarAnexo(id)
    const destino = join(pastaTemp, String(id))
    mkdirSync(destino, { recursive: true })
    const caminho = join(destino, nome.replace(/[<>:"/\\|?*]/g, '_'))
    writeFileSync(caminho, dados)
    const erro = await shell.openPath(caminho)
    if (erro) throw new Error(erro)
  })

  ipcMain.handle('anexos:miniatura', (_e, id: number) => chamar('anexos:miniatura', id))

  ipcMain.handle('anexos:exportar', async (_e, id: number) => {
    const { dados, nome } = await baixarAnexo(id)
    const r = await dialog.showSaveDialog(janela!, { defaultPath: nome })
    if (r.canceled || !r.filePath) return false
    writeFileSync(r.filePath, dados)
    return true
  })

  // ---------- PDFs (orçamento, recibo, receita, atestado) ----------
  const nomeSeguro = (s: string): string => s.replace(/[<>:"/\\|?*]/g, '_')
  const htmlDe = (tipo: string, id: number): Promise<{ html: string; nome: string }> =>
    chamar('pdf:html', tipo, id) as Promise<{ html: string; nome: string }>

  // Abre o PDF no leitor padrão do Windows (de onde se imprime). A cópia some ao bloquear/sair.
  ipcMain.handle('pdf:abrir', async (_e, tipo: string, id: number) => {
    const { html, nome } = await htmlDe(tipo, id)
    const pdf = await gerarPdf(html)
    const pasta = join(pastaTemp, 'pdf')
    mkdirSync(pasta, { recursive: true })
    const caminho = join(pasta, `${nomeSeguro(nome)}.pdf`)
    writeFileSync(caminho, pdf)
    const erro = await shell.openPath(caminho)
    if (erro) throw new Error(erro)
  })

  ipcMain.handle('pdf:salvar', async (_e, tipo: string, id: number) => {
    const { html, nome } = await htmlDe(tipo, id)
    const destino = await dialog.showSaveDialog(janela!, {
      defaultPath: join(app.getPath('documents'), `${nomeSeguro(nome)}.pdf`),
      filters: [{ name: 'PDF', extensions: ['pdf'] }]
    })
    if (destino.canceled || !destino.filePath) return false
    writeFileSync(destino.filePath, await gerarPdf(html))
    return true
  })

  // Planilha (CSV, abre no Excel) com os rendimentos do período para lançar no Carnê-Leão.
  ipcMain.handle('financeiro:exportarCarneLeao', async (_e, de: string, ate: string) => {
    const csv = (await chamar('financeiro:carneLeao', de, ate)) as string
    const destino = await dialog.showSaveDialog(janela!, {
      defaultPath: join(app.getPath('documents'), `Carne-Leao ${de.slice(0, 7)}.csv`),
      filters: [{ name: 'Planilha (CSV)', extensions: ['csv'] }]
    })
    if (destino.canceled || !destino.filePath) return false
    // BOM para o Excel reconhecer os acentos.
    writeFileSync(destino.filePath, '﻿' + csv, 'utf8')
    return true
  })

  // Abre a conversa no WhatsApp (Web no navegador ou aplicativo do Windows).
  ipcMain.handle('shell:abrirWhatsApp', async (_e, url: string) => {
    if (!/^(https:\/\/(web\.whatsapp\.com|wa\.me|api\.whatsapp\.com)\/|whatsapp:\/\/send\?)/.test(url)) {
      throw new Error('Endereço não permitido.')
    }
    try {
      await shell.openExternal(url)
    } catch {
      throw new Error(url.startsWith('whatsapp:') ? 'O aplicativo do WhatsApp não está instalado. Troque para WhatsApp Web em Configurações.' : 'Não foi possível abrir o navegador.')
    }
  })

  // Card do WhatsApp: gerado neste computador e copiado para colar (Ctrl+V) na conversa.
  ipcMain.handle('whatsapp:copiarCard', async (_e, dados: DadosCard) => {
    const png = await cardPng(dados)
    await clipboard.write([new ClipboardItem({ 'image/png': new Blob([new Uint8Array(png)], { type: 'image/png' }) })])
    return true
  })
  ipcMain.handle('whatsapp:link', (_e, agendamentoId: number, tipo: string) => chamar('whatsapp:link', agendamentoId, tipo))

  ipcMain.handle('shell:abrirPasta', (_e, pasta: string) => shell.openPath(pasta))

  ipcMain.handle('agendaOnline:estado', () => chamar('agendaOnline:estado'))
  ipcMain.handle('agendaOnline:sincronizar', () => chamar('agendaOnline:sincronizar'))

  // ---------- Rede do consultório ----------
  // ---------- Atualização automática ----------
  ipcMain.handle('atualizacao:estado', () => estadoAtualizacao())
  ipcMain.handle('atualizacao:procurar', () => procurarAtualizacao())
  ipcMain.handle('atualizacao:instalar', () =>
    instalarAgora(() => {
      // Backup e banco fechado antes de o instalador substituir os arquivos.
      saindo = true
      backupSeVencido(1)
      sessao = null
      fecharBanco()
      limparPasta(pastaTemp)
    })
  )

  ipcMain.handle('rede:estado', () => estadoRede())

  // Liga a central neste computador (precisa de administrador ou desenvolvedor logado aqui).
  ipcMain.handle('rede:ligarCentral', async () => {
    exigirDadosAqui()
    exigirGestor()
    salvarRede({ modo: 'servidor' })
    await ligarServidor()
    // A central abre sozinha quando o Windows liga, já minimizada.
    if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: true, args: ['--minimizado'] })
    return estadoRede()
  })

  ipcMain.handle('rede:desligarCentral', async () => {
    exigirGestor()
    await servidor.parar()
    fichas.limpar()
    salvarRede({ modo: 'local' })
    if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: false })
    atualizarBandeja()
    return estadoRede()
  })

  ipcMain.handle('rede:procurar', () => procurarCentrais())

  // Notebook: liga-se à central conferindo o código de 6 dígitos mostrado na tela dela.
  ipcMain.handle('rede:parear', async (_e, endereco: string, codigo: string) => {
    if (rede.modo === 'servidor') throw new Error('Este computador é a central. Desligue a central antes.')
    if (sessao && !podeGerenciar(sessao.usuario.perfil)) throw new Error('Seu perfil não tem acesso a isso.')
    const [host, porta] = endereco.trim().split(':')
    if (!host) throw new Error('Informe o endereço da central.')
    const { cert, nome } = await buscarCertificado(host, Number(porta) || PORTA_CENTRAL)
    if (codigoPareamento(cert).replace(/\D/g, '') !== codigo.replace(/\D/g, '')) {
      throw new Error('O código não confere. Veja o código na tela do computador da recepção.')
    }
    // Os dados que estiverem neste computador ficam guardados, só não são mais usados.
    sessao = null
    fecharBanco()
    limparPasta(pastaTemp)
    salvarRede({ modo: 'cliente', cliente: { endereco: host, porta: Number(porta) || PORTA_CENTRAL, cert, nome } })
    sessaoCliente = null
    return estado()
  })

  // Volta a usar os dados deste computador (ou a tela de primeiro acesso).
  ipcMain.handle('rede:desconectar', () => {
    if (!cliente()) return estado()
    const t = sessaoCliente?.token ?? null
    if (t) chamarRemoto('sair', [], t).catch(() => undefined)
    sessaoCliente = null
    salvarRede({ modo: 'local' })
    limparPasta(pastaTemp)
    return estado()
  })
}


// ---------- Janela ----------

let janelaJaMostrada = false
let avisouBandeja = false

function criarJanela(): void {
  janela = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    title: 'Clinical Dents',
    backgroundColor: '#F5F7FA',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  janela.once('ready-to-show', () => {
    janela?.maximize()
    // Ao ligar o Windows, a central abre escondida perto do relógio.
    if (!(rede.modo === 'servidor' && process.argv.includes('--minimizado') && !janelaJaMostrada)) janela?.show()
    janelaJaMostrada = true
  })
  // Com a central ligada, fechar a janela só a esconde: o notebook continua trabalhando.
  janela.on('close', (e) => {
    if (rede.modo === 'servidor' && servidor.ativo && !saindo) {
      e.preventDefault()
      janela?.hide()
      // Tela bloqueada enquanto escondida.
      fechar()
      janela?.webContents.send('navegar', 'bloquear')
      if (Notification.isSupported() && !avisouBandeja) {
        avisouBandeja = true
        new Notification({
          title: 'Clinical Dents continua ligado',
          body: 'Este computador é a central do consultório. Para abrir de novo, clique no ícone perto do relógio.'
        }).show()
      }
    }
  })
  janela.on('closed', () => (janela = null))
  // Links externos abrem no navegador, nunca dentro do app.
  janela.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url)
    return { action: 'deny' }
  })
  if (!app.isPackaged && process.env['ELECTRON_RENDERER_URL']) {
    janela.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    janela.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => mostrarJanela())
  app.whenReady().then(async () => {
    registrarIpc()
    criarJanela()
    if (rede.modo === 'servidor') await ligarServidor()
    iniciarAtualizacoes(() => janela)
  })
  app.on('before-quit', () => {
    saindo = true
    backupSeVencido(1)
    sessao = null
    fecharBanco()
    limparPasta(pastaTemp)
    void servidor.parar()
  })
  app.on('window-all-closed', () => {
    if (!(rede.modo === 'servidor' && servidor.ativo) || saindo) app.quit()
  })
}
