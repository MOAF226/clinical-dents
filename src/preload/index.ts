import { contextBridge, ipcRenderer } from 'electron'

const api = {
  estado: () => ipcRenderer.invoke('app:estado'),
  criar: (d: unknown) => ipcRenderer.invoke('app:criar', d),
  migrar: (d: unknown) => ipcRenderer.invoke('app:migrar', d),
  abrir: (usuario: string, senha: string) => ipcRenderer.invoke('app:abrir', usuario, senha),
  usuariosEntrada: () => ipcRenderer.invoke('app:usuarios'),
  sessao: () => ipcRenderer.invoke('app:sessao'),
  usuarios: {
    listar: () => ipcRenderer.invoke('usuarios:listar'),
    criar: (d: unknown) => ipcRenderer.invoke('usuarios:criar', d),
    alterar: (id: number, d: unknown) => ipcRenderer.invoke('usuarios:alterar', id, d),
    definirSenha: (id: number, senha: string) => ipcRenderer.invoke('usuarios:definirSenha', id, senha)
  },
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
  copiarCard: (dados: unknown) => ipcRenderer.invoke('whatsapp:copiarCard', dados),
  linkConfirmacao: (agendamentoId: number, tipo: string) => ipcRenderer.invoke('whatsapp:link', agendamentoId, tipo),
  abrirPasta: (pasta: string) => ipcRenderer.invoke('shell:abrirPasta', pasta),
  agendaOnline: {
    estado: () => ipcRenderer.invoke('agendaOnline:estado'),
    sincronizar: () => ipcRenderer.invoke('agendaOnline:sincronizar')
  },
  atualizacao: {
    estado: () => ipcRenderer.invoke('atualizacao:estado'),
    procurar: () => ipcRenderer.invoke('atualizacao:procurar'),
    instalar: () => ipcRenderer.invoke('atualizacao:instalar')
  },
  rede: {
    estado: () => ipcRenderer.invoke('rede:estado'),
    ligarCentral: () => ipcRenderer.invoke('rede:ligarCentral'),
    desligarCentral: () => ipcRenderer.invoke('rede:desligarCentral'),
    procurar: () => ipcRenderer.invoke('rede:procurar'),
    parear: (endereco: string, codigo: string) => ipcRenderer.invoke('rede:parear', endereco, codigo),
    desconectar: () => ipcRenderer.invoke('rede:desconectar')
  },
  /** Avisos do processo principal (pedido novo chegou, clique na notificação). */
  aoAviso: (canal: 'agenda-online:novas' | 'navegar' | 'atualizacao', fn: (dado: unknown) => void) => {
    const h = (_e: unknown, dado: unknown): void => fn(dado)
    ipcRenderer.on(canal, h)
    return () => ipcRenderer.removeListener(canal, h)
  }
}

export type ApiBruta = typeof api

contextBridge.exposeInMainWorld('api', api)
