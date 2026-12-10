// Rede do consultório: o PC da recepção guarda os dados (central) e os outros computadores
// (o notebook do Dr. Marcelo) usam esses dados pela rede local, com conexão cifrada (HTTPS).
//
// - A central gera um certificado próprio na primeira vez. O código de pareamento de 6 dígitos
//   sai da impressão digital desse certificado: quem conecta confere o código e passa a aceitar
//   só aquele certificado (ninguém na rede consegue se passar pela central).
// - Cada computador entra com o login e a senha da pessoa; a central devolve um token que vale
//   enquanto o computador estiver em uso (some ao bloquear ou após 12 horas parado).
// - Os computadores acham a central sozinhos por um aviso na rede (UDP), mesmo se o IP mudar.

import { createServer, request, type Server } from 'https'
import { createSocket, type Socket } from 'dgram'
import { createHash, randomBytes, X509Certificate } from 'crypto'
import { networkInterfaces, hostname } from 'os'
import type { TLSSocket } from 'tls'

export const PORTA_CENTRAL = 47321
const PORTA_DESCOBERTA = 47322
const PERGUNTA = 'CLINICAL-DENTS-CENTRAL?'
const LIMITE_CORPO = 80 * 1024 * 1024 // anexos vêm em base64

export interface CertificadoCentral {
  chave: string
  cert: string
}

export interface ConfigCliente {
  endereco: string
  porta: number
  /** Certificado da central (PEM), guardado no pareamento. */
  cert: string
  nome: string
}

export interface CentralAchada {
  endereco: string
  porta: number
  nome: string
}

export function impressaoDigital(certPem: string): string {
  return createHash('sha256').update(new X509Certificate(certPem).raw).digest('hex')
}

/** 6 dígitos que a pessoa confere na tela da central, como "482 913". */
export function codigoPareamento(certPem: string): string {
  const n = parseInt(impressaoDigital(certPem).slice(0, 12), 16) % 1_000_000
  const s = String(n).padStart(6, '0')
  return `${s.slice(0, 3)} ${s.slice(3)}`
}

export async function gerarCertificado(): Promise<CertificadoCentral> {
  const { generate } = await import('selfsigned')
  const agora = new Date()
  const fim = new Date(agora)
  fim.setFullYear(fim.getFullYear() + 20)
  const r = await generate([{ name: 'commonName', value: 'Clinical Dents central' }], {
    keyType: 'ec',
    curve: 'P-256',
    algorithm: 'sha256',
    notBeforeDate: agora,
    notAfterDate: fim
  } as never)
  return { chave: r.private, cert: r.cert }
}

/** Endereços IPv4 desta máquina na rede local (para mostrar na tela da central). */
export function enderecosLocais(): string[] {
  const lista: string[] = []
  for (const ifs of Object.values(networkInterfaces())) {
    for (const i of ifs ?? []) if (i.family === 'IPv4' && !i.internal) lista.push(i.address)
  }
  return lista
}

function enderecoPermitido(ip: string): boolean {
  const v4 = ip.replace(/^::ffff:/, '')
  return (
    v4 === '127.0.0.1' ||
    v4 === '::1' ||
    /^10\./.test(v4) ||
    /^192\.168\./.test(v4) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(v4) ||
    /^169\.254\./.test(v4) ||
    /^f[cd]/i.test(v4) ||
    /^fe80:/i.test(v4)
  )
}

// ---------- Servidor (PC da recepção) ----------

export type Executor = (acao: string, args: unknown[], token: string | null, ip: string) => Promise<unknown>

export class ServidorCentral {
  private https: Server | null = null
  private udp: Socket | null = null

  constructor(
    private readonly executor: Executor,
    readonly nome = hostname()
  ) {}

  get ativo(): boolean {
    return !!this.https?.listening
  }

  async iniciar(cert: CertificadoCentral, porta = PORTA_CENTRAL): Promise<void> {
    await this.parar()
    const srv = createServer({ key: cert.chave, cert: cert.cert, minVersion: 'TLSv1.2' }, (req, res) => {
      const ip = req.socket.remoteAddress ?? ''
      const responder = (status: number, corpo: unknown): void => {
        const txt = JSON.stringify(corpo)
        res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(txt) })
        res.end(txt)
      }
      if (!enderecoPermitido(ip)) return responder(403, { erro: 'Só computadores da rede do consultório.' })
      if (req.method === 'GET' && req.url === '/central') return responder(200, { app: 'clinical-dents', nome: this.nome })
      if (req.method !== 'POST' || req.url !== '/api') return responder(404, { erro: 'Não encontrado.' })
      const partes: Buffer[] = []
      let tamanho = 0
      req.on('data', (c: Buffer) => {
        tamanho += c.length
        if (tamanho > LIMITE_CORPO) {
          responder(413, { erro: 'Arquivo grande demais.' })
          req.destroy()
          return
        }
        partes.push(c)
      })
      req.on('end', async () => {
        if (res.headersSent) return
        try {
          const { acao, args, token } = JSON.parse(Buffer.concat(partes).toString('utf8')) as {
            acao: string
            args?: unknown[]
            token?: string
          }
          if (typeof acao !== 'string') throw new Error('Pedido inválido.')
          const valor = await this.executor(acao, Array.isArray(args) ? args : [], token ?? null, ip)
          responder(200, { valor: valor === undefined ? null : valor })
        } catch (e) {
          responder(200, { erro: (e as Error).message || 'Erro na central.' })
        }
      })
    })
    await new Promise<void>((ok, falha) => {
      srv.once('error', falha)
      srv.listen(porta, '0.0.0.0', () => {
        srv.off('error', falha)
        ok()
      })
    })
    this.https = srv

    // Responde a "quem é a central?" de outros computadores da rede.
    const udp = createSocket({ type: 'udp4', reuseAddr: true })
    udp.on('message', (msg, de) => {
      if (msg.toString() !== PERGUNTA || !enderecoPermitido(de.address)) return
      udp.send(JSON.stringify({ app: 'clinical-dents', nome: this.nome, porta }), de.port, de.address)
    })
    udp.on('error', () => udp.close())
    udp.bind(PORTA_DESCOBERTA)
    this.udp = udp
  }

  async parar(): Promise<void> {
    try {
      this.udp?.close()
    } catch {
      /* já fechado */
    }
    this.udp = null
    const s = this.https
    this.https = null
    if (s) {
      s.closeAllConnections?.()
      await new Promise<void>((ok) => s.close(() => ok()))
    }
  }
}

/** Tokens de quem entrou por outro computador. */
export class Fichas<T> {
  private mapa = new Map<string, { dono: T; ate: number }>()
  constructor(private readonly validadeMs = 12 * 3600_000) {}

  criar(dono: T): string {
    const t = randomBytes(32).toString('base64url')
    this.mapa.set(t, { dono, ate: Date.now() + this.validadeMs })
    return t
  }

  obter(token: string | null): T | null {
    if (!token) return null
    const f = this.mapa.get(token)
    if (!f) return null
    if (f.ate < Date.now()) {
      this.mapa.delete(token)
      return null
    }
    f.ate = Date.now() + this.validadeMs
    return f.dono
  }

  remover(token: string | null): void {
    if (token) this.mapa.delete(token)
  }

  /** Remove as fichas de quem não puder mais entrar (login desativado, perfil mudou). */
  filtrar(manter: (dono: T) => boolean): void {
    for (const [t, f] of this.mapa) if (!manter(f.dono)) this.mapa.delete(t)
  }

  limpar(): void {
    this.mapa.clear()
  }

  get quantidade(): number {
    const agora = Date.now()
    return [...this.mapa.values()].filter((f) => f.ate >= agora).length
  }
}

/** Limite de tentativas de senha por computador (10 erradas em 5 minutos). */
export class LimiteTentativas {
  private erros = new Map<string, number[]>()
  verificar(ip: string): void {
    const agora = Date.now()
    const lista = (this.erros.get(ip) ?? []).filter((t) => agora - t < 5 * 60_000)
    this.erros.set(ip, lista)
    if (lista.length >= 10) throw new Error('Muitas tentativas de senha. Espere 5 minutos.')
  }
  falhou(ip: string): void {
    this.erros.set(ip, [...(this.erros.get(ip) ?? []), Date.now()])
  }
}

// ---------- Cliente (notebook) ----------

export class CentralForaDoAr extends Error {
  constructor() {
    super('Não foi possível falar com o computador da recepção. Ele precisa estar ligado, com o Clinical Dents aberto, na mesma rede.')
  }
}

function postar(cfg: { endereco: string; porta: number; cert: string | null }, corpo: unknown, tempoMs: number): Promise<unknown> {
  const txt = JSON.stringify(corpo)
  const esperada = cfg.cert ? impressaoDigital(cfg.cert) : null
  return new Promise((ok, falha) => {
    const req = request(
      {
        host: cfg.endereco,
        port: cfg.porta,
        method: 'POST',
        path: '/api',
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(txt) },
        // Só aceita o certificado guardado no pareamento.
        ca: cfg.cert ?? undefined,
        rejectUnauthorized: !!cfg.cert,
        checkServerIdentity: (_h, c) =>
          esperada && createHash('sha256').update(c.raw).digest('hex') !== esperada ? new Error('Certificado diferente do pareado.') : undefined,
        timeout: tempoMs,
        agent: false
      },
      (res) => {
        const partes: Buffer[] = []
        res.on('data', (c: Buffer) => partes.push(c))
        res.on('end', () => {
          try {
            const r = JSON.parse(Buffer.concat(partes).toString('utf8')) as { valor?: unknown; erro?: string }
            if (r.erro) falha(new Error(r.erro))
            else ok(r.valor ?? null)
          } catch {
            falha(new Error('Resposta inválida da central.'))
          }
        })
      }
    )
    req.on('timeout', () => req.destroy(new CentralForaDoAr()))
    req.on('error', (e) => falha(e instanceof CentralForaDoAr || (e as Error).message.includes('Certificado') ? e : new CentralForaDoAr()))
    req.end(txt)
  })
}

export function chamarCentral(cfg: ConfigCliente, acao: string, args: unknown[], token: string | null, tempoMs = 30_000): Promise<unknown> {
  return postar({ endereco: cfg.endereco, porta: cfg.porta, cert: cfg.cert }, { acao, args, token }, tempoMs)
}

/** Primeiro contato: pega o certificado da central e confere com o código mostrado na tela dela. */
export function buscarCertificado(endereco: string, porta = PORTA_CENTRAL): Promise<{ cert: string; nome: string }> {
  return new Promise((ok, falha) => {
    const req = request(
      { host: endereco, port: porta, method: 'GET', path: '/central', rejectUnauthorized: false, timeout: 5000, agent: false },
      (res) => {
        const c = (res.socket as TLSSocket).getPeerCertificate(false)
        const partes: Buffer[] = []
        res.on('data', (d: Buffer) => partes.push(d))
        res.on('end', () => {
          try {
            const info = JSON.parse(Buffer.concat(partes).toString('utf8')) as { app?: string; nome?: string }
            if (info.app !== 'clinical-dents' || !c?.raw) throw new Error()
            const pem = `-----BEGIN CERTIFICATE-----\n${c.raw.toString('base64').replace(/(.{64})/g, '$1\n').trim()}\n-----END CERTIFICATE-----\n`
            ok({ cert: pem, nome: info.nome ?? 'Recepção' })
          } catch {
            falha(new Error('Esse endereço não é uma central do Clinical Dents.'))
          }
        })
      }
    )
    req.on('timeout', () => req.destroy(new CentralForaDoAr()))
    req.on('error', () => falha(new CentralForaDoAr()))
    req.end()
  })
}

/** Procura centrais na rede local (espera até 2 segundos pelas respostas). */
export function procurarCentrais(esperaMs = 2000): Promise<CentralAchada[]> {
  return new Promise((ok) => {
    const achadas = new Map<string, CentralAchada>()
    const udp = createSocket('udp4')
    const fim = (): void => {
      try {
        udp.close()
      } catch {
        /* já fechado */
      }
      ok([...achadas.values()])
    }
    udp.on('message', (msg, de) => {
      try {
        const r = JSON.parse(msg.toString()) as { app?: string; nome?: string; porta?: number }
        if (r.app === 'clinical-dents') achadas.set(de.address, { endereco: de.address, porta: r.porta ?? PORTA_CENTRAL, nome: r.nome ?? de.address })
      } catch {
        /* resposta de outro programa */
      }
    })
    udp.on('error', fim)
    udp.bind(0, () => {
      udp.setBroadcast(true)
      const msg = Buffer.from(PERGUNTA)
      const alvos = new Set(['255.255.255.255'])
      // Broadcast de cada rede (ex.: 192.168.0.255), que alguns roteadores exigem.
      for (const ifs of Object.values(networkInterfaces())) {
        for (const i of ifs ?? []) {
          if (i.family !== 'IPv4' || i.internal) continue
          const ip = i.address.split('.').map(Number)
          const mask = i.netmask.split('.').map(Number)
          alvos.add(ip.map((p, k) => (p & mask[k]) | (~mask[k] & 255)).join('.'))
        }
      }
      for (const a of alvos) udp.send(msg, PORTA_DESCOBERTA, a)
      setTimeout(fim, esperaMs)
    })
  })
}
