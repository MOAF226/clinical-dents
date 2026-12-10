import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { LOGO_SIMBOLO_BRANCO } from '@shared/marca'
import type { Tela } from '../App'
import { useSessao } from '../lib/sessao'
import { ARTIGOS, buscarArtigos, SUGESTOES, TOURS, type Alvo, type Artigo, type Tour } from '../lib/ajuda'

// ---------- Chat de ajuda ----------

interface Fala {
  de: 'eu' | 'ajuda'
  texto: string
  artigo?: Artigo
  opcoes?: Artigo[]
  convite?: boolean
}

const primeiroNome = (nome: string): string => {
  const [a, b] = nome.split(' ')
  return /^(dr|dra)\.?$/i.test(a) && b ? `${a} ${b}` : a
}

export function Ajuda(props: { irPara: (t: Tela) => void; tourPedido: string | null; aoIniciarTour: () => void }) {
  const sessao = useSessao()!
  const gestor = sessao.perfil !== 'secretaria'
  const chaveVisto = `ajuda-vista-${sessao.usuario}`
  const [aberto, setAberto] = useState(false)
  const [falas, setFalas] = useState<Fala[]>([])
  const [texto, setTexto] = useState('')
  const [digitando, setDigitando] = useState(false)
  const [tour, setTour] = useState<Tour | null>(null)
  const fim = useRef<HTMLDivElement>(null)

  const sugestoes = SUGESTOES.map((id) => ARTIGOS.find((a) => a.id === id)!).filter((a) => gestor || !a.gestor)

  const ola = useCallback(
    (primeiraVez: boolean): Fala => ({
      de: 'ajuda',
      texto: primeiraVez
        ? `Oi, ${primeiroNome(sessao.nome)}! Eu sou a ajuda do Clinical Dents. Quer que eu te mostre o sistema? Leva um minuto. Ou pergunte o que quiser, do seu jeito.`
        : `Oi, ${primeiroNome(sessao.nome)}! Em que posso ajudar? Pergunte do seu jeito, por exemplo: "como faço uma receita?"`,
      convite: primeiraVez
    }),
    [sessao.nome]
  )

  // Na primeira entrada de cada pessoa, a ajuda se apresenta sozinha.
  useEffect(() => {
    if (localStorage.getItem(chaveVisto)) return
    const t = window.setTimeout(() => {
      localStorage.setItem(chaveVisto, '1')
      setFalas([ola(true)])
      setAberto(true)
    }, 1500)
    return () => window.clearTimeout(t)
  }, [chaveVisto, ola])

  // Tour pedido de fora (janela de novidades).
  useEffect(() => {
    if (!props.tourPedido || !TOURS[props.tourPedido]) return
    setAberto(false)
    setTour(TOURS[props.tourPedido])
    props.aoIniciarTour()
  }, [props.tourPedido])

  useEffect(() => {
    fim.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [falas, digitando])

  function abrir(): void {
    if (aberto) return setAberto(false)
    if (falas.length === 0) setFalas([ola(false)])
    setAberto(true)
  }

  function responder(pergunta: string, escolhido?: Artigo): void {
    setFalas((f) => [...f, { de: 'eu', texto: pergunta }])
    setDigitando(true)
    window.setTimeout(
      () => {
        setDigitando(false)
        const achados = escolhido ? [escolhido] : buscarArtigos(pergunta, gestor)
        if (achados.length === 0) {
          setFalas((f) => [
            ...f,
            {
              de: 'ajuda',
              texto: 'Hmm, não achei nada sobre isso. Tente com outras palavras, ou veja se é um destes assuntos:',
              opcoes: sugestoes
            }
          ])
        } else {
          setFalas((f) => [
            ...f,
            { de: 'ajuda', texto: achados[0].resposta, artigo: achados[0] },
            ...(achados.length > 1 ? [{ de: 'ajuda' as const, texto: 'Talvez você queira saber também:', opcoes: achados.slice(1, 4) }] : [])
          ])
        }
      },
      500 + Math.min(900, pergunta.length * 15)
    )
  }

  function enviar(e: FormEvent): void {
    e.preventDefault()
    const p = texto.trim()
    if (!p) return
    setTexto('')
    responder(p)
  }

  function mostrar(id: string): void {
    setAberto(false)
    setTour(TOURS[id])
  }

  return (
    <>
      <button className={`ajuda-botao ${aberto ? 'aberto' : ''}`} onClick={abrir} aria-label="Ajuda" title="Dúvidas? Clique aqui">
        {aberto ? '×' : '?'}
      </button>

      {aberto && (
        <div className="ajuda-painel" role="dialog" aria-label="Ajuda">
          <div className="ajuda-topo">
            <span className="ajuda-avatar">
              <img src={LOGO_SIMBOLO_BRANCO} alt="" />
            </span>
            <div>
              <b>Ajuda</b>
              <small>Respostas na hora, sem internet</small>
            </div>
            <button className="fechar" onClick={() => setAberto(false)} aria-label="Fechar">
              ×
            </button>
          </div>
          <div className="ajuda-falas">
            {falas.map((f, i) => (
              <div key={i} className={`fala ${f.de}`}>
                <div className="bolha">{f.texto}</div>
                {f.convite && (
                  <button className="btn primario pequeno mostra" onClick={() => mostrar('geral')}>
                    ✨ Sim, me mostra o sistema
                  </button>
                )}
                {f.artigo?.tour && (
                  <button className="btn pequeno mostra" onClick={() => mostrar(f.artigo!.tour!)}>
                    👉 Me mostra na tela
                  </button>
                )}
                {f.opcoes && (
                  <div className="ajuda-opcoes">
                    {f.opcoes.map((a) => (
                      <button key={a.id} className="chip" onClick={() => (a.id === 'tour' ? mostrar('geral') : responder(a.pergunta, a))}>
                        {a.pergunta}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {digitando && (
              <div className="fala ajuda">
                <div className="bolha digitando">
                  <i />
                  <i />
                  <i />
                </div>
              </div>
            )}
            {falas.length <= 1 && !digitando && (
              <div className="ajuda-opcoes">
                {sugestoes.filter((a) => !(falas[0]?.convite && a.id === 'tour')).map((a) => (
                  <button key={a.id} className="chip" onClick={() => (a.id === 'tour' ? mostrar('geral') : responder(a.pergunta, a))}>
                    {a.pergunta}
                  </button>
                ))}
              </div>
            )}
            <div ref={fim} />
          </div>
          <form className="ajuda-escrever" onSubmit={enviar}>
            <input autoFocus placeholder="Escreva sua dúvida…" value={texto} onChange={(e) => setTexto(e.target.value)} />
            <button className="btn primario" disabled={!texto.trim()}>
              Enviar
            </button>
          </form>
        </div>
      )}

      {tour && <TourGuiado tour={tour} irPara={props.irPara} aoFim={() => setTour(null)} />}
    </>
  )
}

// ---------- Tour guiado ----------

function acharAlvo(a: Alvo): HTMLElement | null {
  const lista = [...document.querySelectorAll<HTMLElement>(a.sel)].filter((el) => el.offsetParent !== null || el.getClientRects().length > 0)
  if (!a.texto) return lista[0] ?? null
  return lista.find((el) => (el.textContent ?? '').includes(a.texto!)) ?? null
}

async function esperarAlvo(a: Alvo, ms = 2500): Promise<HTMLElement | null> {
  const ate = Date.now() + ms
  while (Date.now() < ate) {
    const el = acharAlvo(a)
    if (el) return el
    await new Promise((r) => setTimeout(r, 100))
  }
  return null
}

const espera = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

interface Caixa {
  top: number
  left: number
  width: number
  height: number
}

function TourGuiado(props: { tour: Tour; irPara: (t: Tela) => void; aoFim: () => void }) {
  const [i, setI] = useState(0)
  const [caixa, setCaixa] = useState<Caixa | null>(null)
  const [cursor, setCursor] = useState<{ x: number; y: number; clique: number } | null>(null)
  const [pronto, setPronto] = useState(false)
  const alvoAtual = useRef<HTMLElement | null>(null)
  const balao = useRef<HTMLDivElement>(null)
  const [posBalao, setPosBalao] = useState<{ top: number; left: number }>({ top: 0, left: 0 })
  const passos = props.tour.passos
  const passo = passos[i]

  const medir = useCallback(() => {
    const el = alvoAtual.current
    if (!el) return setCaixa(null)
    const r = el.getBoundingClientRect()
    const m = 6
    setCaixa({ top: r.top - m, left: r.left - m, width: r.width + 2 * m, height: r.height + 2 * m })
  }, [])

  // Prepara o passo: troca de tela, clica no que for preciso, acha o alvo.
  useEffect(() => {
    let vivo = true
    setPronto(false)
    ;(async () => {
      if (passo.tela) {
        props.irPara({ nome: passo.tela } as Tela)
        await espera(250)
      }
      if (passo.antes) {
        const el = await esperarAlvo(passo.antes)
        if (!vivo) return
        if (el) {
          el.scrollIntoView({ block: 'center', behavior: 'smooth' })
          await espera(300)
          const r = el.getBoundingClientRect()
          setCursor((c) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2, clique: c?.clique ?? 0 }))
          await espera(650)
          if (!vivo) return
          setCursor((c) => (c ? { ...c, clique: c.clique + 1 } : c))
          await espera(200)
          el.click()
          await espera(350)
        }
      }
      let el: HTMLElement | null = null
      if (passo.alvo) {
        // Só espera mais quando a tela acabou de mudar.
        el = await esperarAlvo(passo.alvo, passo.tela || passo.antes ? 2500 : 400)
        if (!vivo) return
        // Sem o elemento (o perfil não vê essa parte, ou a lista está vazia): pula o passo.
        if (!el) {
          if (i < passos.length - 1) setI(i + 1)
          else props.aoFim()
          return
        }
        el.scrollIntoView({ block: 'center', behavior: 'smooth' })
        await espera(350)
      }
      if (!vivo) return
      alvoAtual.current = el
      medir()
      if (el) {
        const r = el.getBoundingClientRect()
        setCursor((c) => ({ x: r.left + Math.min(r.width / 2, 60), y: r.top + r.height / 2, clique: c?.clique ?? 0 }))
      } else setCursor(null)
      setPronto(true)
    })()
    return () => {
      vivo = false
    }
  }, [i])

  useEffect(() => {
    const f = (): void => medir()
    window.addEventListener('resize', f)
    window.addEventListener('scroll', f, true)
    return () => {
      window.removeEventListener('resize', f)
      window.removeEventListener('scroll', f, true)
    }
  }, [medir])

  // Balão abaixo do destaque, ou acima se não couber; nunca fora da janela.
  useLayoutEffect(() => {
    const b = balao.current
    if (!b) return
    const w = b.offsetWidth
    const h = b.offsetHeight
    const W = window.innerWidth
    const H = window.innerHeight
    if (!caixa) return setPosBalao({ top: (H - h) / 2, left: (W - w) / 2 })
    let top = caixa.top + caixa.height + 14
    if (top + h > H - 12) top = caixa.top - h - 14
    if (top < 12) {
      // Elemento alto (menu, agenda): balão ao lado.
      top = Math.min(Math.max(12, caixa.top), H - h - 12)
      const direita = caixa.left + caixa.width + 14
      return setPosBalao({ top, left: direita + w < W - 12 ? direita : Math.max(12, caixa.left - w - 14) })
    }
    const left = Math.min(Math.max(12, caixa.left + caixa.width / 2 - w / 2), W - w - 12)
    setPosBalao({ top, left })
  }, [caixa, pronto, i])

  useEffect(() => {
    const tecla = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') props.aoFim()
      if (e.key === 'ArrowRight' || e.key === 'Enter') proximo()
      if (e.key === 'ArrowLeft' && i > 0) setI(i - 1)
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  })

  function proximo(): void {
    if (i < passos.length - 1) setI(i + 1)
    else props.aoFim()
  }

  return createPortal(
    <div className="tour">
      <div className="tour-bloqueio" onClick={(e) => e.stopPropagation()} />
      <div
        className={`tour-foco ${caixa ? '' : 'sem-alvo'}`}
        style={caixa ? { top: caixa.top, left: caixa.left, width: caixa.width, height: caixa.height } : undefined}
      />
      {cursor && (
        <div className="tour-cursor" style={{ transform: `translate(${cursor.x}px, ${cursor.y}px)` }}>
          <span key={cursor.clique} className="tour-clique" />
          <svg width="26" height="30" viewBox="0 0 26 30" aria-hidden>
            <path d="M3 2 L3 24 L9 18.5 L13.5 28 L17.5 26 L13 16.8 L21 16.5 Z" fill="#fff" stroke="#0F4C81" strokeWidth="2" strokeLinejoin="round" />
          </svg>
        </div>
      )}
      <div ref={balao} className={`tour-balao ${pronto ? 'visivel' : ''}`} style={{ top: posBalao.top, left: posBalao.left }} key={i}>
        <div className="tour-progresso">
          {passos.map((_, k) => (
            <span key={k} className={k <= i ? 'feito' : ''} />
          ))}
        </div>
        <div className="tour-titulo">{passo.titulo}</div>
        <p>{passo.texto}</p>
        <div className="tour-acoes">
          <button className="btn pequeno" onClick={props.aoFim}>
            Sair
          </button>
          <span className="pequeno suave">
            {i + 1} de {passos.length}
          </span>
          <div style={{ display: 'flex', gap: 6 }}>
            {i > 0 && (
              <button className="btn pequeno" onClick={() => setI(i - 1)}>
                Voltar
              </button>
            )}
            <button className="btn primario pequeno" onClick={proximo} autoFocus>
              {i < passos.length - 1 ? 'Próximo' : 'Concluir'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
