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
  abrirPasta: (pasta: string) => ipcRenderer.invoke('shell:abrirPasta', pasta)
}

export type ApiBruta = typeof api

contextBridge.exposeInMainWorld('api', api)
