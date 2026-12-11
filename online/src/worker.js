// Agendamento online da Clinical Dents (Cloudflare Worker + D1).
//
// O app do consultório publica aqui só os horários ocupados (sem nome de paciente) e puxa os
// pedidos de avaliação feitos pela página pública. Depois de importados, os pedidos são apagados.
import { paginaHtml } from './pagina.js'
import { paginaConvite } from './convite.js'
import { LOGO_AZUL } from './marca.js'

const FUSO = 'America/Sao_Paulo'
const MAX_POR_ORIGEM_DIA = 3
const MAX_PENDENTES = 100

export default {
  async fetch(req, env) {
    const url = new URL(req.url)
    try {
      if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/agendar')) {
        return new Response(paginaHtml(), {
          headers: {
            'content-type': 'text/html; charset=utf-8',
            'content-security-policy':
              "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:",
            'x-frame-options': 'SAMEORIGIN',
            'referrer-policy': 'no-referrer'
          }
        })
      }
      const mc = url.pathname.match(/^\/c\/([A-Za-z0-9_-]{16,40})$/)
      if (mc) return await rotaConvite(env, req, mc[1])
      if (url.pathname === '/logo.png' && req.method === 'GET') {
        const b64 = LOGO_AZUL.split(',')[1]
        return new Response(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), {
          headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' }
        })
      }
      if (url.pathname === '/api/horarios' && req.method === 'GET') return json(await horarios(env, url))
      if (url.pathname === '/api/solicitar' && req.method === 'POST') return json(await solicitar(env, req))
      if (url.pathname.startsWith('/api/app/')) return json(await rotaDoApp(env, req, url))
      return json({ erro: 'Não encontrado.' }, 404)
    } catch (e) {
      const status = e instanceof ErroHttp ? e.status : 500
      return json({ erro: e instanceof ErroHttp ? e.message : 'Erro interno. Tente de novo em instantes.' }, status)
    }
  }
}

class ErroHttp extends Error {
  constructor(status, msg) {
    super(msg)
    this.status = status
  }
}

function json(dados, status = 200) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  })
}

async function sha256(texto) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

async function lerEstado(env, k) {
  const r = await env.DB.prepare('SELECT v FROM estado WHERE k = ?').bind(k).first()
  return r ? r.v : null
}

async function gravarEstado(env, k, v) {
  await env.DB.prepare('INSERT INTO estado (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind(k, v).run()
}

// ---------- Datas no fuso de São Paulo ----------

/** "AAAA-MM-DDTHH:MM" de agora em São Paulo. */
export function agoraSP(d = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: FUSO,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    })
      .formatToParts(d)
      .map((x) => [x.type, x.value])
  )
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`
}

const min = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

function somarDias(dataISO, n) {
  const [a, m, d] = dataISO.split('-').map(Number)
  const dt = new Date(Date.UTC(a, m - 1, d + n))
  return dt.toISOString().slice(0, 10)
}

function diaSemana(dataISO) {
  const [a, m, d] = dataISO.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d)).getUTCDay()
}

/** Horários livres por dia, dentro do expediente, sem sobrepor ocupados nem pedidos pendentes. */
export function calcularLivres(pub, pendentes, agora) {
  const duracao = Math.max(15, Number(pub.duracao) || 30)
  const dias = Math.min(60, Math.max(1, Number(pub.dias) || 21))
  const antecedencia = Math.max(0, Number(pub.antecedencia_horas) || 12) * 60
  const bloqueios = [...(pub.ocupados || []), ...pendentes]
  const hoje = agora.slice(0, 10)
  const agoraMin = min(agora.slice(11, 16))
  const resultado = []
  for (let i = 0; i <= dias; i++) {
    const data = somarDias(hoje, i)
    const h = (pub.horarios || [])[diaSemana(data)]
    if (!h || !h.aberto) continue
    const livres = []
    for (let m = min(h.inicio); m + duracao <= min(h.fim); m += duracao) {
      // Antecedência mínima contada em minutos desde agora.
      if (i * 1440 + m - agoraMin < antecedencia) continue
      const ini = `${data}T${hhmm(m)}`
      const fim = `${data}T${hhmm(m + duracao)}`
      if (bloqueios.some((b) => b.inicio < fim && b.fim > ini)) continue
      livres.push(hhmm(m))
    }
    if (livres.length) resultado.push({ data, horarios: livres })
  }
  return resultado
}

// Se o consultório pausou, ou se o computador ficou mais de 3 dias sem atualizar a agenda,
// a página deixa de oferecer horários (eles podem estar desatualizados).
const VALIDADE_MS = 3 * 24 * 3600_000

async function publicado(env) {
  const v = await lerEstado(env, 'publico')
  if (!v) return null
  const pub = JSON.parse(v)
  if (pub.pausado) return null
  if (pub.atualizado_em && Date.now() - Date.parse(pub.atualizado_em) > VALIDADE_MS) return null
  return pub
}

async function pendentes(env) {
  const r = await env.DB.prepare('SELECT inicio, fim FROM solicitacoes').all()
  return r.results || []
}

// ---------- Rotas públicas ----------

async function horarios(env) {
  const pub = await publicado(env)
  if (!pub) return { disponivel: false }
  return {
    disponivel: true,
    clinica: pub.clinica,
    profissionais: pub.profissionais || [],
    duracao: pub.duracao,
    dias: calcularLivres(pub, await pendentes(env), agoraSP())
  }
}

async function solicitar(env, req) {
  const pub = await publicado(env)
  if (!pub) throw new ErroHttp(503, 'O agendamento online está fora do ar. Chame a clínica no WhatsApp.')
  let d
  try {
    d = await req.json()
  } catch {
    throw new ErroHttp(400, 'Pedido inválido.')
  }
  const nome = String(d.nome || '').trim().slice(0, 120)
  const telefone = String(d.telefone || '').replace(/\D/g, '').slice(0, 13)
  const observacao = String(d.observacao || '').trim().slice(0, 500)
  const data = String(d.data || '')
  const hora = String(d.hora || '')
  if (nome.length < 3) throw new ErroHttp(400, 'Informe seu nome completo.')
  if (telefone.length < 10) throw new ErroHttp(400, 'Informe um WhatsApp com DDD.')
  if (!d.consentimento) throw new ErroHttp(400, 'É preciso autorizar o contato para confirmar o agendamento.')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || !/^\d{2}:\d{2}$/.test(hora)) throw new ErroHttp(400, 'Escolha um horário.')
  const profissionais = pub.profissionais || []
  const profissional = d.profissional_id == null ? null : Number(d.profissional_id)
  if (profissional !== null && !profissionais.some((p) => p.id === profissional)) throw new ErroHttp(400, 'Dentista inválido.')

  // O horário precisa continuar livre agora.
  const livres = calcularLivres(pub, await pendentes(env), agoraSP())
  if (!livres.some((x) => x.data === data && x.horarios.includes(hora))) {
    throw new ErroHttp(409, 'Esse horário acabou de ser ocupado. Escolha outro, por favor.')
  }

  // Limites contra abuso; a origem é guardada só como hash (sem IP em texto).
  const origem = await sha256(`${req.headers.get("cf-connecting-ip") || "x"}|${agoraSP().slice(0, 10)}|clinical-dents`)
  const total = await env.DB.prepare('SELECT count(*) AS n FROM solicitacoes').first()
  if (total.n >= MAX_PENDENTES) throw new ErroHttp(429, 'Muitos pedidos no momento. Chame a clínica no WhatsApp.')
  const daOrigem = await env.DB.prepare('SELECT count(*) AS n FROM solicitacoes WHERE origem = ?').bind(origem).first()
  if (daOrigem.n >= MAX_POR_ORIGEM_DIA) throw new ErroHttp(429, 'Você já fez pedidos demais. Aguarde nosso contato.')

  const duracao = Math.max(15, Number(pub.duracao) || 30)
  const id = crypto.randomUUID()
  await env.DB.prepare(
    `INSERT INTO solicitacoes (id, criado_em, profissional_id, inicio, fim, nome, telefone, observacao, origem)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(id, new Date().toISOString(), profissional, `${data}T${hora}`, `${data}T${hhmm(min(hora) + duracao)}`, nome, telefone, observacao || null, origem)
    .run()
  return { ok: true }
}

// ---------- Rotas do app do consultório (com chave) ----------

async function rotaDoApp(env, req, url) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  if (token.length < 32) throw new ErroHttp(401, 'Chave ausente.')
  const hash = await sha256(token)
  const salvo = await lerEstado(env, 'token_hash')

  // Vínculo: a primeira chave usada fica sendo a do consultório.
  if (url.pathname === '/api/app/vincular' && req.method === 'POST') {
    if (!salvo) await gravarEstado(env, 'token_hash', hash)
    else if (salvo !== hash) throw new ErroHttp(403, 'Esta página já está ligada a outro computador.')
    return { ok: true }
  }
  if (!salvo || salvo !== hash) throw new ErroHttp(403, 'Chave inválida.')

  if (url.pathname === '/api/app/estado' && req.method === 'PUT') {
    const texto = await req.text()
    if (texto.length > 300_000) throw new ErroHttp(413, 'Dados grandes demais.')
    const pub = JSON.parse(texto)
    // Nunca guardar dados de paciente: só intervalos de horário.
    pub.ocupados = (pub.ocupados || []).map((o) => ({ inicio: String(o.inicio).slice(0, 16), fim: String(o.fim).slice(0, 16) }))
    pub.atualizado_em = new Date().toISOString()
    await gravarEstado(env, 'publico', JSON.stringify(pub))
    return { ok: true }
  }
  if (url.pathname === '/api/app/solicitacoes' && req.method === 'GET') {
    const r = await env.DB.prepare(
      'SELECT id, criado_em, profissional_id, inicio, fim, nome, telefone, observacao FROM solicitacoes ORDER BY criado_em'
    ).all()
    return { solicitacoes: r.results || [] }
  }
  if (url.pathname === '/api/app/recebidas' && req.method === 'POST') {
    const { ids } = await req.json()
    for (const id of (ids || []).slice(0, 200)) await env.DB.prepare('DELETE FROM solicitacoes WHERE id = ?').bind(String(id)).run()
    return { ok: true }
  }
  if (url.pathname === '/api/app/convite' && req.method === 'PUT') {
    const d = await req.json()
    const token = String(d.token || '')
    if (!/^[A-Za-z0-9_-]{16,40}$/.test(token)) throw new ErroHttp(400, 'Link inválido.')
    const inicio = String(d.inicio || '').slice(0, 16)
    const expira = String(d.expira_em || '').slice(0, 10)
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(inicio) || !/^\d{4}-\d{2}-\d{2}$/.test(expira)) throw new ErroHttp(400, 'Data inválida.')
    const nome = String(d.nome || '').trim().split(/\s+/)[0].slice(0, 40)
    const dentista = d.dentista ? String(d.dentista).slice(0, 80) : null
    await limparConvites(env)
    // Reenviar (consulta remarcada no consultório) atualiza dia e hora e zera a resposta antiga.
    await env.DB.prepare(
      `INSERT INTO convites (token, inicio, nome, dentista, expira_em) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(token) DO UPDATE SET
         resposta = CASE WHEN convites.inicio = excluded.inicio THEN convites.resposta ELSE NULL END,
         respondido_em = CASE WHEN convites.inicio = excluded.inicio THEN convites.respondido_em ELSE NULL END,
         inicio = excluded.inicio, nome = excluded.nome, dentista = excluded.dentista, expira_em = excluded.expira_em`
    )
      .bind(token, inicio, nome, dentista, expira)
      .run()
    return { ok: true }
  }
  if (url.pathname === '/api/app/respostas' && req.method === 'GET') {
    await limparConvites(env)
    const r = await env.DB.prepare(
      'SELECT token, resposta, respondido_em FROM convites WHERE resposta IS NOT NULL AND recebido = 0 ORDER BY respondido_em'
    ).all()
    return { respostas: r.results || [] }
  }
  if (url.pathname === '/api/app/respostas-recebidas' && req.method === 'POST') {
    const { itens } = await req.json()
    for (const it of (itens || []).slice(0, 200)) {
      // Só marca se o paciente não mudou de ideia nesse meio tempo.
      await env.DB.prepare('UPDATE convites SET recebido = 1 WHERE token = ? AND respondido_em = ?')
        .bind(String(it.token), String(it.respondido_em))
        .run()
    }
    return { ok: true }
  }
  throw new ErroHttp(404, 'Não encontrado.')
}

// ---------- Link de confirmação (Confirmar / Remarcar / Cancelar) ----------

async function limparConvites(env) {
  await env.DB.prepare('DELETE FROM convites WHERE expira_em < ?').bind(agoraSP().slice(0, 10)).run()
}

const CABECALHOS_CONVITE = {
  'content-type': 'text/html; charset=utf-8',
  'cache-control': 'no-store',
  'content-security-policy':
    "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:",
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'x-robots-tag': 'noindex'
}

async function rotaConvite(env, req, token) {
  const c = await env.DB.prepare('SELECT token, inicio, nome, dentista, expira_em, resposta FROM convites WHERE token = ?').bind(token).first()
  const valido = c && c.expira_em >= agoraSP().slice(0, 10)
  const pubTxt = await lerEstado(env, 'publico')
  const clinica = pubTxt ? JSON.parse(pubTxt).clinica || {} : {}
  const origem = new URL(req.url).origin
  if (req.method === 'GET') {
    return new Response(paginaConvite(valido ? c : null, clinica, origem), { headers: CABECALHOS_CONVITE })
  }
  if (req.method === 'POST') {
    if (!valido) return json({ erro: 'Este link expirou. Fale com a clínica pelo WhatsApp.' }, 410)
    // Depois do horário da consulta não dá mais para responder.
    if (c.inicio <= agoraSP()) return json({ erro: 'O horário desta consulta já passou.' }, 409)
    let d
    try {
      d = await req.json()
    } catch {
      return json({ erro: 'Pedido inválido.' }, 400)
    }
    const acao = String(d.acao || '')
    if (!['confirmar', 'remarcar', 'cancelar'].includes(acao)) return json({ erro: 'Opção inválida.' }, 400)
    await env.DB.prepare('UPDATE convites SET resposta = ?, respondido_em = ?, recebido = 0 WHERE token = ?')
      .bind(acao, new Date().toISOString(), token)
      .run()
    return json({ ok: true, resposta: acao })
  }
  return json({ erro: 'Não encontrado.' }, 404)
}
