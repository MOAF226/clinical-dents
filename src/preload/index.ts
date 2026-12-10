import { contextBridge, ipcRenderer } from 'electron'

const api = {
  estado: () => ipcRenderer.invoke('app:estado'),
  criar: (senha: string) => ipcRenderer.invoke('app:criar', senha),
  abrir: (senha: string) => ipcRenderer.invoke('app:abrir', senha),
  bloquear: () => ipcRenderer.invoke('app:bloquear'),
  trocarSenha: (atual: string, nova: string) => ipcRenderer.invoke('app:trocarSenha', atual, nova),
  repo: (metodo: string, ...args: unknown[]) => ipcRenderer.invoke('repo', metodo, ...args),
  backup: {
    estado: () => ipcRenderer.invoke('backup:estado'),
    agora: () => ipcRenderer.invoke('backup:agora'),
    escolherPasta: () => ipcRenderer.invoke('backup:escolherPasta'),
    removerPastaExtra: () => ipcRenderer.invoke('backup:removerPastaExtra'),
    escolherArquivo: () => ipcRenderer.invoke('backup:escolherArquivo'),
    restaurar: (arquivo: string, senha: string) => ipcRenderer.invoke('backup:restaurar', arquivo, senha)
  },
  anexos: {
    adicionar: (pacienteId: number) => ipcRenderer.invoke('anexos:adicionar', pacienteId),
    abrir: (id: number) => ipcRenderer.invoke('anexos:abrir', id),
    miniatura: (id: number) => ipcRenderer.invoke('anexos:miniatura', id),
    exportar: (id: number) => ipcRenderer.invoke('anexos:exportar', id)
  },
  pdf: {
    abrir: (tipo: string, id: number) => ipcRenderer.invoke('pdf:abrir', tipo, id),
    salvar: (tipo: string, id: number) => ipcRenderer.invoke('pdf:salvar', tipo, id)
  },
  exportarCarneLeao: (de: string, ate: string) => ipcRenderer.invoke('financeiro:exportarCarneLeao', de, ate),
  abrirWhatsApp: (url: string) => ipcRenderer.invoke('shell:abrirWhatsApp', url),
  abrirPasta: (pasta: string) => ipcRenderer.invoke('shell:abrirPasta', pasta)
}

export type ApiBruta = typeof api

contextBridge.exposeInMainWorld('api', api)
