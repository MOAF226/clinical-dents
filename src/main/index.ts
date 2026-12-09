import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { copyFileSync, existsSync, mkdirSync, rmSync } from 'fs'
import { join } from 'path'
import { abrirBanco, bancoExiste, trocarSenha, type DB } from './db'
import { Repo } from './repo'
import { fazerBackup, listarBackups } from './backup'
import type { EstadoApp, EstadoBackup } from '@shared/types'

// Datas, horas e corretor ortográfico em português, qualquer que seja o idioma do Windows.
app.commandLine.appendSwitch('lang', 'pt-BR')

// ---------- Estado da sessão ----------

const pastaDados = join(app.getPath('userData'), 'dados')
const caminhoBanco = join(pastaDados, 'clinical-dents.db')
const pastaBackupLocal = join(app.getPath('documents'), 'Clinical Dents', 'Backups')

let db: DB | null = null
let repo: Repo | null = null
let janela: BrowserWindow | null = null
let timerBackup: NodeJS.Timeout | null = null

function estado(): EstadoApp {
  if (db) return 'aberto'
  return bancoExiste(caminhoBanco) ? 'bloqueado' : 'novo'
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
  fazerBackup(db, caminhoBanco, pastasBackup(), sufixo)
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

function aoAbrir(novoDb: DB): void {
  db = novoDb
  repo = new Repo(db)
  backupSeVencido()
  if (timerBackup) clearInterval(timerBackup)
  timerBackup = setInterval(() => backupSeVencido(), 3600_000)
}

function fechar(): void {
  if (timerBackup) clearInterval(timerBackup)
  timerBackup = null
  db?.close()
  db = null
  repo = null
}

// ---------- IPC ----------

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
  'aniversariantes'
])

function registrarIpc(): void {
  ipcMain.handle('app:estado', () => estado())

  ipcMain.handle('app:criar', (_e, senha: string) => {
    if (bancoExiste(caminhoBanco)) throw new Error('O banco já existe.')
    if (!senha || senha.length < 6) throw new Error('A senha precisa ter pelo menos 6 caracteres.')
    mkdirSync(pastaDados, { recursive: true })
    aoAbrir(abrirBanco(caminhoBanco, senha))
    return estado()
  })

  ipcMain.handle('app:abrir', (_e, senha: string) => {
    try {
      aoAbrir(abrirBanco(caminhoBanco, senha))
    } catch {
      throw new Error('Senha incorreta.')
    }
    return estado()
  })

  ipcMain.handle('app:bloquear', () => {
    fechar()
    return estado()
  })

  ipcMain.handle('app:trocarSenha', (_e, atual: string, nova: string) => {
    if (!db) throw new Error('O sistema está bloqueado.')
    if (!nova || nova.length < 6) throw new Error('A nova senha precisa ter pelo menos 6 caracteres.')
    // Confere a senha atual abrindo uma segunda conexão.
    try {
      abrirBanco(caminhoBanco, atual).close()
    } catch {
      throw new Error('A senha atual está incorreta.')
    }
    trocarSenha(db, nova)
    executarBackup('_nova-senha')
  })

  ipcMain.handle('repo', (_e, metodo: string, ...args: unknown[]) => {
    if (!METODOS_REPO.has(metodo)) throw new Error(`Operação desconhecida: ${metodo}`)
    const r = exigirRepo() as unknown as Record<string, (...a: unknown[]) => unknown>
    return r[metodo](...args)
  })

  ipcMain.handle('backup:estado', (): EstadoBackup => {
    const cfg = exigirRepo().configuracoes()
    return {
      pasta_local: pastaBackupLocal,
      pasta_extra: cfg.backup_pasta_extra,
      ultimo: cfg.backup_ultimo,
      arquivos: listarBackups(pastasBackup())
    }
  })

  ipcMain.handle('backup:agora', () => executarBackup())

  ipcMain.handle('backup:escolherPasta', async () => {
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
    exigirRepo().salvarConfiguracoes({ backup_pasta_extra: '' })
  })

  ipcMain.handle('backup:escolherArquivo', async () => {
    const r = await dialog.showOpenDialog(janela!, {
      title: 'Escolha o backup para restaurar',
      defaultPath: pastaBackupLocal,
      filters: [{ name: 'Backup Clinical Dents', extensions: ['cdbak'] }],
      properties: ['openFile']
    })
    return r.canceled ? null : (r.filePaths[0] ?? null)
  })

  ipcMain.handle('backup:restaurar', (_e, arquivo: string, senha: string) => {
    if (!existsSync(arquivo)) throw new Error('Arquivo não encontrado.')
    // 1. Confere se o backup abre com a senha informada, numa cópia temporária.
    const teste = join(pastaDados, 'restauracao-teste.db')
    copyFileSync(arquivo, teste)
    try {
      abrirBanco(teste, senha).close()
    } catch {
      throw new Error('A senha não abre este backup.')
    } finally {
      for (const s of ['', '-wal', '-shm']) rmSync(teste + s, { force: true })
    }
    // 2. Guarda o estado atual antes de substituir.
    if (db) executarBackup('_antes-restauracao')
    fechar()
    for (const s of ['-wal', '-shm']) rmSync(caminhoBanco + s, { force: true })
    copyFileSync(arquivo, caminhoBanco)
    aoAbrir(abrirBanco(caminhoBanco, senha))
    return estado()
  })

  ipcMain.handle('shell:abrirPasta', (_e, pasta: string) => shell.openPath(pasta))
}

// ---------- Janela ----------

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
    janela?.show()
  })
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
  app.on('second-instance', () => {
    if (janela) {
      if (janela.isMinimized()) janela.restore()
      janela.focus()
    }
  })
  app.whenReady().then(() => {
    registrarIpc()
    criarJanela()
  })
  app.on('before-quit', () => {
    backupSeVencido(1)
    fechar()
  })
  app.on('window-all-closed', () => app.quit())
}
