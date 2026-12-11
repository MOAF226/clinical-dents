// Sincronização com a página pública de agendamento (Cloudflare).
// Sobe: horários de atendimento, dentistas e intervalos ocupados (sem nomes).
// Desce: pedidos de avaliação, que ficam guardados aqui e são apagados lá.
import { randomBytes } from 'crypto'
import type { Repo } from './repo'

export type Buscar = (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => Promise<{
  ok: boolean
  status: number
  json(): Promise<unknown>
}>

export function urlBase(url: string): string {
  const u = url.trim().replace(/\/+$/, '').replace(/\/agendar$/, '')
  if (!/^https:\/\/[a-z0-9.-]+(\.[a-z]{2,})(:\d+)?$/i.test(u) && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(u)) {
    throw new Error('Endereço da página inválido. Ele começa com https://')
  }
  return u
}

async function chamar(buscar: Buscar, base: string, token: string, metodo: string, caminho: string, corpo?: unknown): Promise<any> {
  let r
  try {
    r = await buscar(base + caminho, {
      method: metodo,
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: corpo === undefined ? undefined : JSON.stringify(corpo)
    })
  } catch {
    throw new Error('Sem internet ou página fora do ar.')
  }
  const j = (await r.json().catch(() => ({}))) as { erro?: string }
  if (!r.ok) throw new Error(j.erro || `A página respondeu com erro ${r.status}.`)
  return j
}

export type AvisoResposta = { nome: string; inicio: string; resposta: 'confirmar' | 'remarcar' | 'cancelar' }

/** Uma rodada completa. Devolve os pedidos novos e as respostas dos links de confirmação. */
export async function sincronizarAgenda(repo: Repo, buscar: Buscar): Promise<{ novas: number; respostas: AvisoResposta[] }> {
  const ao = repo.configuracoes().agenda_online
  if (!ao?.url) return { novas: 0, respostas: [] }
  const base = urlBase(ao.url)
  const token = repo.tokenAgendaOnline()
  await chamar(buscar, base, token, 'POST', '/api/app/vincular')

  // Respostas dos links (Confirmar / Preciso remarcar), mesmo com o agendamento pausado.
  let respostas: AvisoResposta[] = []
  const r = await chamar(buscar, base, token, 'GET', '/api/app/respostas')
  if (Array.isArray(r.respostas) && r.respostas.length) {
    respostas = repo.aplicarRespostas(r.respostas)
    await chamar(buscar, base, token, 'POST', '/api/app/respostas-recebidas', {
      itens: r.respostas.map((x: { token: string; respondido_em: string }) => ({ token: x.token, respondido_em: x.respondido_em }))
    })
  }

  if (!ao.ativo) {
    await chamar(buscar, base, token, 'PUT', '/api/app/estado', { pausado: true })
    return { novas: 0, respostas }
  }
  // Primeiro desce os pedidos (para que contem como ocupados no que sobe em seguida).
  const { solicitacoes } = await chamar(buscar, base, token, 'GET', '/api/app/solicitacoes')
  let novas = 0
  if (Array.isArray(solicitacoes) && solicitacoes.length) {
    novas = repo.importarSolicitacoes(solicitacoes)
    await chamar(buscar, base, token, 'POST', '/api/app/recebidas', { ids: solicitacoes.map((s: { id: string }) => s.id) })
  }
  await chamar(buscar, base, token, 'PUT', '/api/app/estado', repo.estadoPublico())
  return { novas, respostas }
}

/**
 * Link de Confirmar / Preciso remarcar para uma consulta. Sobe para a página só o primeiro nome,
 * o dia, a hora e o dentista; tudo é apagado lá no dia seguinte ao da consulta.
 * Devolve null se a página online não estiver configurada.
 */
export async function linkConfirmacao(repo: Repo, buscar: Buscar, agendamentoId: number, tipo: string): Promise<string | null> {
  const ao = repo.configuracoes().agenda_online
  if (!ao?.url) return null
  const base = urlBase(ao.url)
  const g = repo.dadosConvite(agendamentoId)
  const existente = repo.conviteValido(agendamentoId, g.inicio)
  const tokenConvite = existente ?? randomBytes(16).toString('base64url')
  // expira no dia seguinte ao da consulta
  const [a, m, d] = g.inicio.slice(0, 10).split('-').map(Number)
  const amanha = new Date(Date.UTC(a, m - 1, d + 1)).toISOString().slice(0, 10)
  await chamar(buscar, base, repo.tokenAgendaOnline(), 'POST', '/api/app/vincular')
  await chamar(buscar, base, repo.tokenAgendaOnline(), 'PUT', '/api/app/convite', {
    token: tokenConvite,
    inicio: g.inicio.slice(0, 16),
    nome: g.nome,
    dentista: g.dentista,
    expira_em: amanha
  })
  if (!existente) repo.registrarConvite(tokenConvite, agendamentoId, tipo, amanha)
  return `${base}/c/${tokenConvite}`
}

/** Enquanto o sistema está bloqueado, só conta os pedidos que esperam (sem ler nomes). */
export async function contarPendentesRemotos(url: string, token: string, buscar: Buscar): Promise<number> {
  const { solicitacoes } = await chamar(buscar, urlBase(url), token, 'GET', '/api/app/solicitacoes')
  return Array.isArray(solicitacoes) ? solicitacoes.length : 0
}
