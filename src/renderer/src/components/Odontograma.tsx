import { useEffect, useMemo, useState } from 'react'
import type { Face, OdontogramaItem, Procedimento, SituacaoItem } from '@shared/types'
import {
  CONDICOES,
  DECIDUOS_INF,
  DECIDUOS_SUP,
  PERMANENTES_INF,
  PERMANENTES_SUP,
  ladoDireitoDoPaciente,
  nomeCondicao,
  rotuloFaces,
  superior
} from '@shared/odonto'
import { api } from '../lib/api'
import { dataBR } from '../lib/formato'

type Denticao = 'permanente' | 'decidua' | 'mista'

// Vermelho = a tratar (problema encontrado ou procedimento planejado). Azul = existente ou realizado.
const PROBLEMAS = new Set([
  'carie',
  'fratura',
  'restauracao_insatisfatoria',
  'extracao_indicada',
  'resto_radicular',
  'mobilidade',
  'incluso'
])
const VERMELHO = '#c2413a'
const AZUL = '#0F4C81'

function cor(i: OdontogramaItem): string {
  if (i.procedimento_id) return i.situacao === 'planejado' ? VERMELHO : AZUL
  return PROBLEMAS.has(i.condicao ?? '') ? VERMELHO : AZUL
}

function descricao(i: OdontogramaItem): string {
  return i.procedimento_id ? (i.procedimento_nome ?? 'Procedimento') : nomeCondicao(i.condicao)
}

const ABREV: Record<string, string> = {
  ausente: 'AUS',
  extracao_indicada: 'EXT',
  canal: 'CAN',
  coroa: 'COR',
  implante: 'IMP',
  protese: 'PRO',
  mobilidade: 'MOB',
  resto_radicular: 'RR',
  incluso: 'INC'
}

function abreviar(i: OdontogramaItem): string {
  if (i.condicao) return ABREV[i.condicao] ?? ''
  const n = (i.procedimento_nome ?? '').toLowerCase()
  const chaves: [string, string][] = [
    ['implante', 'IMP'],
    ['canal', 'CAN'],
    ['coroa', 'COR'],
    ['extra', 'EXT'],
    ['prótese', 'PRO'],
    ['núcleo', 'NUC'],
    ['pino', 'NUC'],
    ['faceta', 'FAC'],
    ['enxerto', 'ENX']
  ]
  return chaves.find(([k]) => n.includes(k))?.[1] ?? n.slice(0, 3).toUpperCase()
}

const SITUACOES: { v: SituacaoItem; r: string }[] = [
  { v: 'existente', r: 'Existente' },
  { v: 'planejado', r: 'Planejado' },
  { v: 'realizado', r: 'Realizado' }
]

const L = 34 // lado do desenho do dente
const C = 13 // lado do quadrado central
const PASSO = 46

type Selecao = Map<number, Set<Face> | 'inteiro'>

export function Odontograma(props: { pacienteId: number; idade: number | null; aoMudar?: () => void }) {
  const [itens, setItens] = useState<OdontogramaItem[]>([])
  const [procs, setProcs] = useState<Procedimento[]>([])
  const [denticao, setDenticao] = useState<Denticao>(() =>
    props.idade === null ? 'permanente' : props.idade < 6 ? 'decidua' : props.idade <= 12 ? 'mista' : 'permanente'
  )
  const [sel, setSel] = useState<Selecao>(new Map())
  const [modo, setModo] = useState<'condicao' | 'procedimento'>('condicao')
  const [condicao, setCondicao] = useState('carie')
  const [procId, setProcId] = useState<number | ''>('')
  const [situacao, setSituacao] = useState<SituacaoItem>('existente')
  const [obs, setObs] = useState('')
  const [filtro, setFiltro] = useState<'todos' | 'tratar'>('todos')
  const [erro, setErro] = useState('')

  const carregar = async (): Promise<void> => setItens(await api.odontograma(props.pacienteId))
  useEffect(() => {
    carregar()
    api.listarProcedimentos().then(setProcs)
  }, [props.pacienteId])

  useEffect(() => setSituacao(modo === 'condicao' ? 'existente' : 'planejado'), [modo])

  const porDente = useMemo(() => {
    const m = new Map<number, OdontogramaItem[]>()
    for (const i of itens) m.set(i.dente, [...(m.get(i.dente) ?? []), i])
    return m
  }, [itens])

  function alternarFace(dente: number, face: Face): void {
    const n = new Map(sel)
    const atual = n.get(dente)
    const faces = atual instanceof Set ? new Set(atual) : new Set<Face>()
    faces.has(face) ? faces.delete(face) : faces.add(face)
    faces.size ? n.set(dente, faces) : n.delete(dente)
    setSel(n)
  }

  function alternarDente(dente: number): void {
    const n = new Map(sel)
    n.get(dente) === 'inteiro' ? n.delete(dente) : n.set(dente, 'inteiro')
    setSel(n)
  }

  async function adicionar(geral = false): Promise<void> {
    setErro('')
    if (modo === 'procedimento' && !procId) return setErro('Escolha o procedimento.')
    const alvos: [number, string][] = geral
      ? [[0, '']]
      : [...sel.entries()].map(([d, f]) => [d, f === 'inteiro' ? '' : ['V', 'L', 'M', 'D', 'O'].filter((x) => f.has(x as Face)).join('')])
    if (!alvos.length) return setErro('Clique nos dentes ou nas faces primeiro.')
    try {
      setItens(
        await api.adicionarItens(
          props.pacienteId,
          alvos.map(([dente, faces]) => ({
            dente,
            faces,
            condicao: modo === 'condicao' ? condicao : null,
            procedimento_id: modo === 'procedimento' ? Number(procId) : null,
            situacao,
            observacao: obs
          }))
        )
      )
      setSel(new Map())
      setObs('')
      props.aoMudar?.()
    } catch (e) {
      setErro((e as Error).message)
    }
  }

  async function mudarSituacao(i: OdontogramaItem, s: SituacaoItem): Promise<void> {
    await api.mudarSituacaoItem(i.id, s)
    await carregar()
    props.aoMudar?.()
  }

  async function remover(i: OdontogramaItem): Promise<void> {
    if (!window.confirm(`Remover "${descricao(i)}" do dente ${i.dente || 'geral'}?`)) return
    await api.removerItem(i.id)
    carregar()
  }

  // ---------- Desenho ----------

  function dente(n: number, x: number, y: number) {
    const lista = porDente.get(n) ?? []
    const s = sel.get(n)
    const corFace = (f: Face): string | null => {
      // O item mais recente que cobre a face define a cor.
      const it = [...lista].reverse().find((i) => i.faces.includes(f))
      return it ? cor(it) : null
    }
    const inteiros = lista.filter((i) => !i.faces)
    const ausente = inteiros.find((i) => i.condicao === 'ausente' || i.condicao === 'extracao_indicada')
    const sup = superior(n)
    const dir = ladoDireitoDoPaciente(n)
    // Posição de cada face no desenho
    const faceCima: Face = sup ? 'V' : 'L'
    const faceBaixo: Face = sup ? 'L' : 'V'
    const faceEsq: Face = dir ? 'D' : 'M'
    const faceDir: Face = dir ? 'M' : 'D'
    const a = (L - C) / 2
    const b = a + C
    const pol: [Face, string][] = [
      [faceCima, `0,0 ${L},0 ${b},${a} ${a},${a}`],
      [faceBaixo, `0,${L} ${L},${L} ${b},${b} ${a},${b}`],
      [faceEsq, `0,0 ${a},${a} ${a},${b} 0,${L}`],
      [faceDir, `${L},0 ${b},${a} ${b},${b} ${L},${L}`]
    ]
    const selecionada = (f: Face): boolean => s instanceof Set && s.has(f)
    const yNum = sup ? -6 : L + 14
    const yBadge = sup ? L + 12 : -4
    const titulo = lista.map((i) => `${rotuloFaces(n, i.faces) || 'dente'}: ${descricao(i)} (${i.situacao})`).join('\n')
    return (
      <g key={n} transform={`translate(${x},${y})`}>
        <title>{titulo || `Dente ${n}`}</title>
        <text
          x={L / 2}
          y={yNum}
          textAnchor="middle"
          fontSize="11.5"
          fontWeight={s === 'inteiro' ? 700 : 500}
          fill={s === 'inteiro' ? '#b7791f' : '#5b6b80'}
          style={{ cursor: 'pointer' }}
          onClick={() => alternarDente(n)}
        >
          {n}
        </text>
        {s === 'inteiro' && (
          <rect x={-3} y={-3} width={L + 6} height={L + 6} rx="5" fill="none" stroke="#e0a43a" strokeWidth="2" />
        )}
        {pol.map(([f, pts]) => (
          <polygon
            key={f}
            points={pts}
            fill={selecionada(f) ? '#fbe3a8' : (corFace(f) ?? '#fff')}
            stroke="#9aa6b6"
            strokeWidth="1"
            style={{ cursor: 'pointer' }}
            onClick={() => alternarFace(n, f)}
          />
        ))}
        <rect
          x={a}
          y={a}
          width={C}
          height={C}
          fill={selecionada('O') ? '#fbe3a8' : (corFace('O') ?? '#fff')}
          stroke="#9aa6b6"
          strokeWidth="1"
          style={{ cursor: 'pointer' }}
          onClick={() => alternarFace(n, 'O')}
        />
        {ausente && (
          <g stroke={cor(ausente)} strokeWidth="3" pointerEvents="none">
            <line x1="2" y1="2" x2={L - 2} y2={L - 2} />
            <line x1={L - 2} y1="2" x2="2" y2={L - 2} />
          </g>
        )}
        {inteiros.find((i) => i.condicao === 'coroa' || i.procedimento_nome?.toLowerCase().includes('coroa')) && (
          <circle cx={L / 2} cy={L / 2} r={L / 2 + 2} fill="none" stroke={AZUL} strokeWidth="2" pointerEvents="none" />
        )}
        {inteiros.length > 0 && (
          <text x={L / 2} y={yBadge} textAnchor="middle" fontSize="9" fontWeight="600">
            {inteiros
              .filter((i) => i.condicao !== 'ausente')
              .slice(-2)
              .map((i) => (
                <tspan key={i.id} fill={cor(i)} dx="2">
                  {abreviar(i)}
                </tspan>
              ))}
          </text>
        )}
      </g>
    )
  }

  function arcada(dentes: number[], y: number) {
    const metade = dentes.length / 2
    const larguraTotal = dentes.length * PASSO + 24
    const x0 = (800 - larguraTotal) / 2
    return dentes.map((n, i) => dente(n, x0 + i * PASSO + (i >= metade ? 24 : 0) + (PASSO - L) / 2, y))
  }

  const linhas: { dentes: number[]; sup: boolean }[] = []
  if (denticao !== 'decidua') linhas.push({ dentes: PERMANENTES_SUP, sup: true })
  if (denticao !== 'permanente') linhas.push({ dentes: DECIDUOS_SUP, sup: true })
  if (denticao !== 'permanente') linhas.push({ dentes: DECIDUOS_INF, sup: false })
  if (denticao !== 'decidua') linhas.push({ dentes: PERMANENTES_INF, sup: false })
  const ALT_LINHA = 78
  const altura = linhas.length * ALT_LINHA + 30
  const meio = (linhas.filter((l) => l.sup).length * ALT_LINHA) + 8

  const visiveis = itens.filter(
    (i) => filtro === 'todos' || (i.procedimento_id ? i.situacao === 'planejado' : PROBLEMAS.has(i.condicao ?? ''))
  )
  const planejados = itens.filter((i) => i.procedimento_id && i.situacao === 'planejado')
  const totalPlanejado = planejados.reduce((s, i) => s + (procs.find((p) => p.id === i.procedimento_id)?.preco ?? 0), 0)
  const categorias = [...new Set(procs.map((p) => p.categoria))]
  const resumoSel = [...sel.entries()]
    .map(([d, f]) => (f === 'inteiro' ? `${d}` : `${d} ${rotuloFaces(d, ['V', 'L', 'M', 'D', 'O'].filter((x) => f.has(x as Face)).join(''))}`))
    .join(', ')

  return (
    <>
      <div className="cartao">
        <div className="linha entre" style={{ marginBottom: 8 }}>
          <div className="btn-grupo">
            {(['permanente', 'mista', 'decidua'] as Denticao[]).map((d) => (
              <button key={d} className={`btn pequeno ${denticao === d ? 'sel' : ''}`} onClick={() => setDenticao(d)}>
                {d === 'permanente' ? 'Permanente' : d === 'mista' ? 'Mista' : 'Decídua'}
              </button>
            ))}
          </div>
          <div className="legenda" style={{ marginTop: 0 }}>
            <span style={{ ['--c' as string]: VERMELHO }}>A tratar</span>
            <span style={{ ['--c' as string]: AZUL }}>Existente ou realizado</span>
            <span style={{ ['--c' as string]: '#fbe3a8' }}>Selecionado</span>
          </div>
        </div>
        <svg viewBox={`0 0 800 ${altura}`} style={{ width: '100%', maxWidth: 980, display: 'block', margin: '0 auto' }}>
          <line x1="400" y1="6" x2="400" y2={altura - 6} stroke="#e1e6ee" strokeDasharray="4 4" />
          <line x1="20" y1={meio} x2="780" y2={meio} stroke="#e1e6ee" strokeDasharray="4 4" />
          <text x="20" y="14" fontSize="10" fill="#98a2b0">Direita do paciente</text>
          <text x="780" y="14" fontSize="10" fill="#98a2b0" textAnchor="end">Esquerda do paciente</text>
          {linhas.map((l, i) => (
            <g key={i}>{arcada(l.dentes, 34 + i * ALT_LINHA + (l.sup ? 0 : 8))}</g>
          ))}
        </svg>
        <p className="suave pequeno" style={{ margin: '4px 0 0', textAlign: 'center' }}>
          Clique nas faces do dente para marcar, ou no número para marcar o dente inteiro.
        </p>
      </div>

      <div className="cartao">
        <div className="linha entre">
          <h3>Registrar {resumoSel && <span className="selo">{resumoSel}</span>}</h3>
          {sel.size > 0 && (
            <button className="btn pequeno" onClick={() => setSel(new Map())}>
              Limpar seleção
            </button>
          )}
        </div>
        <div className="grade g4" style={{ marginTop: 12, alignItems: 'end' }}>
          <label className="campo">
            Tipo
            <div className="btn-grupo">
              <button className={`btn ${modo === 'condicao' ? 'sel' : ''}`} onClick={() => setModo('condicao')}>
                Condição
              </button>
              <button className={`btn ${modo === 'procedimento' ? 'sel' : ''}`} onClick={() => setModo('procedimento')}>
                Procedimento
              </button>
            </div>
          </label>
          {modo === 'condicao' ? (
            <label className="campo">
              Condição
              <select value={condicao} onChange={(e) => setCondicao(e.target.value)}>
                {CONDICOES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label className="campo">
              Procedimento
              <select value={procId} onChange={(e) => setProcId(e.target.value ? Number(e.target.value) : '')}>
                <option value="">Escolha…</option>
                {categorias.map((c) => (
                  <optgroup key={c} label={c}>
                    {procs
                      .filter((p) => p.categoria === c)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nome}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </label>
          )}
          <label className="campo">
            Situação
            <select value={situacao} onChange={(e) => setSituacao(e.target.value as SituacaoItem)}>
              {SITUACOES.map((s) => (
                <option key={s.v} value={s.v}>
                  {s.r}
                </option>
              ))}
            </select>
          </label>
          <label className="campo">
            Observação
            <input value={obs} onChange={(e) => setObs(e.target.value)} />
          </label>
        </div>
        <div className="linha" style={{ marginTop: 12, justifyContent: 'flex-end' }}>
          {erro && <span className="erro">{erro}</span>}
          {modo === 'procedimento' && (
            <button className="btn" onClick={() => adicionar(true)} title="Ex.: profilaxia, clareamento, prótese total">
              Adicionar sem dente (boca toda)
            </button>
          )}
          <button className="btn primario" onClick={() => adicionar()}>
            Adicionar aos selecionados
          </button>
        </div>
      </div>

      <div className="cartao" style={{ padding: 0 }}>
        <div className="linha entre" style={{ padding: '14px 20px 6px' }}>
          <h3>Registros do odontograma</h3>
          <div className="linha">
            {planejados.length > 0 && (
              <span className="suave pequeno">
                Plano de tratamento: {planejados.length} procedimento(s)
                {totalPlanejado > 0 && ` · ${totalPlanejado.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}`}
              </span>
            )}
            <div className="btn-grupo">
              <button className={`btn pequeno ${filtro === 'todos' ? 'sel' : ''}`} onClick={() => setFiltro('todos')}>
                Todos
              </button>
              <button className={`btn pequeno ${filtro === 'tratar' ? 'sel' : ''}`} onClick={() => setFiltro('tratar')}>
                A tratar
              </button>
            </div>
          </div>
        </div>
        <table className="tabela">
          <thead>
            <tr>
              <th>Dente</th>
              <th>Faces</th>
              <th>Descrição</th>
              <th>Situação</th>
              <th>Registrado</th>
              <th>Realizado</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {visiveis.map((i) => (
              <tr key={i.id}>
                <td>{i.dente || 'Geral'}</td>
                <td>{rotuloFaces(i.dente, i.faces) || (i.dente ? 'Inteiro' : '')}</td>
                <td>
                  <span style={{ color: cor(i), fontWeight: 500 }}>{descricao(i)}</span>
                  {i.observacao && <span className="suave pequeno"> · {i.observacao}</span>}
                </td>
                <td>
                  <select value={i.situacao} onChange={(e) => mudarSituacao(i, e.target.value as SituacaoItem)}>
                    {SITUACOES.map((s) => (
                      <option key={s.v} value={s.v}>
                        {s.r}
                      </option>
                    ))}
                  </select>
                </td>
                <td>{dataBR(i.criado_em)}</td>
                <td>{dataBR(i.realizado_em)}</td>
                <td style={{ textAlign: 'right' }}>
                  <button className="btn pequeno perigo" onClick={() => remover(i)}>
                    Remover
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {visiveis.length === 0 && <div className="vazio">Nenhum registro.</div>}
      </div>
    </>
  )
}
