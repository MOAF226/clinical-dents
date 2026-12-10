// Atualização automática pela internet. As versões novas ficam publicadas no GitHub
// (repositório público só com os instaladores, sem código e sem dado nenhum de paciente).
// O app confere ao abrir e a cada 4 horas, baixa em segundo plano e avisa "versão nova pronta".
// Instala ao clicar em "Reiniciar e atualizar" ou, se ninguém clicar, na próxima vez que o app fechar.

import { app, type BrowserWindow } from 'electron'
import electronUpdater from 'electron-updater'
import type { EstadoAtualizacao } from '@shared/types'

const { autoUpdater } = electronUpdater

const HORAS_ENTRE_VERIFICACOES = 4

let estado: EstadoAtualizacao = { situacao: 'atual', versao_atual: app.getVersion(), versao_nova: null, progresso: 0, erro: null }
let janela: () => BrowserWindow | null = () => null

function mudar(parte: Partial<EstadoAtualizacao>): void {
  estado = { ...estado, ...parte }
  janela()?.webContents.send('atualizacao', estado)
}

export function estadoAtualizacao(): EstadoAtualizacao {
  return estado
}

export function iniciarAtualizacoes(obterJanela: () => BrowserWindow | null): void {
  janela = obterJanela
  // Em desenvolvimento (npm run dev) não há instalador para atualizar.
  if (!app.isPackaged) return
  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.logger = null
  autoUpdater.on('checking-for-update', () => estado.situacao !== 'pronta' && mudar({ situacao: 'procurando', erro: null }))
  autoUpdater.on('update-not-available', () => estado.situacao !== 'pronta' && mudar({ situacao: 'atual' }))
  autoUpdater.on('update-available', (i) => mudar({ situacao: 'baixando', versao_nova: i.version, progresso: 0 }))
  autoUpdater.on('download-progress', (p) => mudar({ situacao: 'baixando', progresso: Math.round(p.percent) }))
  autoUpdater.on('update-downloaded', (i) => mudar({ situacao: 'pronta', versao_nova: i.version, progresso: 100 }))
  // Sem internet ou GitHub fora do ar: tenta de novo na próxima rodada, sem incomodar ninguém.
  autoUpdater.on('error', (e) => estado.situacao !== 'pronta' && mudar({ situacao: 'atual', erro: String(e?.message ?? e).slice(0, 200) }))
  setTimeout(() => void procurarAtualizacao(), 15_000)
  setInterval(() => void procurarAtualizacao(), HORAS_ENTRE_VERIFICACOES * 3600_000)
}

export async function procurarAtualizacao(): Promise<EstadoAtualizacao> {
  if (!app.isPackaged) return { ...estado, erro: 'Atualização automática só funciona no app instalado.' }
  if (estado.situacao === 'pronta' || estado.situacao === 'baixando') return estado
  try {
    await autoUpdater.checkForUpdates()
  } catch (e) {
    mudar({ situacao: 'atual', erro: (e as Error).message })
  }
  return estado
}

/** Fecha, instala em silêncio e abre de novo. */
export function instalarAgora(antes: () => void): void {
  if (estado.situacao !== 'pronta') throw new Error('Nenhuma versão nova baixada.')
  antes()
  autoUpdater.quitAndInstall(true, true)
}
