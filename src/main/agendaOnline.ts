// Sincronização com a página pública de agendamento (Cloudflare).
// Sobe: horários de atendimento, dentistas e intervalos ocupados (sem nomes).
// Desce: pedidos de avaliação, que ficam guardados aqui e são apagados lá.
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

/** Uma rodada completa. Devolve quantos pedidos novos chegaram. */
export async function sincronizarAgenda(repo: Repo, buscar: Buscar): Promise<number> {
  const ao = repo.configuracoes().agenda_online
  if (!ao?.url) return 0
  const base = urlBase(ao.url)
  const token = repo.tokenAgendaOnline()
  await chamar(buscar, base, token, 'POST', '/api/app/vincular')
  if (!ao.ativo) {
    await chamar(buscar, base, token, 'PUT', '/api/app/estado', { pausado: true })
    return 0
  }
  // Primeiro desce os pedidos (para que contem como ocupados no que sobe em seguida).
  const { solicitacoes } = await chamar(buscar, base, token, 'GET', '/api/app/solicitacoes')
  let novas = 0
  if (Array.isArray(solicitacoes) && solicitacoes.length) {
    novas = repo.importarSolicitacoes(solicitacoes)
    await chamar(buscar, base, token, 'POST', '/api/app/recebidas', { ids: solicitacoes.map((s: { id: string }) => s.id) })
  }
  await chamar(buscar, base, token, 'PUT', '/api/app/estado', repo.estadoPublico())
  return novas
}

/** Enquanto o sistema está bloqueado, só conta os pedidos que esperam (sem ler nomes). */
export async function contarPendentesRemotos(url: string, token: string, buscar: Buscar): Promise<number> {
  const { solicitacoes } = await chamar(buscar, urlBase(url), token, 'GET', '/api/app/solicitacoes')
  return Array.isArray(solicitacoes) ? solicitacoes.length : 0
}
