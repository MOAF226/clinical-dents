import { useEffect, useMemo, useState } from 'react'
import type { Agendamento, Configuracoes } from '@shared/types'
import { api } from '../lib/api'
import {
  DIAS_CURTOS,
  MESES,
  dataHoraISO,
  dataISO,
  deISO,
  hhmm,
  inicioDaSemana,
  minutos,
  somarDias
} from '../lib/formato'
import { AgendamentoForm } from '../components/AgendamentoForm'
import { useProfissionais } from '../components/SeletorProfissional'

const ALTURA_LINHA = 30 // px por intervalo da agenda

type Visao = 'dia' | 'semana'

export function Agenda(props: { abrirPaciente: (id: number) => void }) {
  const [cfg, setCfg] = useState<Configuracoes | null>(null)
  const [visao, setVisao] = useState<Visao>('semana')
  const [ref, setRef] = useState(() => new Date())
  const [itens, setItens] = useState<Agendamento[]>([])
  const [mostrarCancelados, setMostrarCancelados] = useState(false)
  const [filtroDentista, setFiltroDentista] = useState<number | 'todos'>('todos')
  const profissionais = useProfissionais()
  const [editar, setEditar] = useState<{ agendamento?: Agendamento; inicio?: string } | null>(null)
  const [agora, setAgora] = useState(() => new Date())

  useEffect(() => {
    api.configuracoes().then(setCfg)
    const t = setInterval(() => setAgora(new Date()), 60_000)
    return () => clearInterval(t)
  }, [])

  const dias = useMemo(() => {
    if (!cfg) return []
    if (visao === 'dia') return [new Date(ref.getFullYear(), ref.getMonth(), ref.getDate())]
    const ini = inicioDaSemana(ref)
    return Array.from({ length: 7 }, (_, i) => somarDias(ini, i)).filter(
      (d) => cfg.horarios[d.getDay()]?.aberto || d.getDay() === ref.getDay()
    )
  }, [cfg, visao, ref])

  // Janela de horas: do primeiro horário de abertura ao último fechamento dos dias visíveis.
  const [gradeIni, gradeFim] = useMemo(() => {
    if (!cfg || !dias.length) return [8 * 60, 18 * 60]
    const abertos = dias.map((d) => cfg.horarios[d.getDay()]).filter((h) => h.aberto)
    const ini = abertos.length ? Math.min(...abertos.map((h) => minutos(h.inicio))) : 8 * 60
    const fim = abertos.length ? Math.max(...abertos.map((h) => minutos(h.fim))) : 18 * 60
    // Estende se houver consulta fora do horário.
    const foraIni = itens.map((i) => minutos(i.inicio.slice(11, 16)))
    const foraFim = itens.map((i) => minutos(i.fim.slice(11, 16)))
    return [Math.min(ini, ...foraIni), Math.max(fim, ...foraFim)]
  }, [cfg, dias, itens])

  async function carregar(): Promise<void> {
    if (!dias.length) return
    const de = `${dataISO(dias[0])}T00:00`
    const ate = `${dataISO(somarDias(dias[dias.length - 1], 1))}T00:00`
    setItens(await api.listarAgendamentos(de, ate))
  }

  useEffect(() => {
    carregar()
  }, [dias])

  if (!cfg) return null
  const intervalo = cfg.intervalo_agenda
  const passo = Math.max(5, intervalo)
  const inicioGrade = Math.floor(gradeIni / passo) * passo
  const linhas = Math.ceil((gradeFim - inicioGrade) / passo)

  function mover(n: number): void {
    setRef(somarDias(ref, visao === 'dia' ? n : n * 7))
  }

  const titulo =
    visao === 'dia'
      ? `${DIAS_CURTOS[ref.getDay()]}, ${ref.getDate()} de ${MESES[ref.getMonth()]} de ${ref.getFullYear()}`
      : (() => {
          const a = dias[0]
          const b = dias[dias.length - 1]
          if (!a || !b) return ''
          return a.getMonth() === b.getMonth()
            ? `${a.getDate()} a ${b.getDate()} de ${MESES[a.getMonth()]} de ${a.getFullYear()}`
            : `${a.getDate()} de ${MESES[a.getMonth()]} a ${b.getDate()} de ${MESES[b.getMonth()]}`
        })()

  const hoje = dataISO(agora)
  const colunas = `64px repeat(${dias.length}, 1fr)`
  const titularId = profissionais.find((p) => p.acordo === 'titular')?.id
  const profDe = (ag: Agendamento) => profissionais.find((p) => p.id === (ag.profissional_id ?? titularId))
  const corDe = (ag: Agendamento): string => profDe(ag)?.cor ?? '#0F4C81'
  const nomeDe = (ag: Agendamento): string => (profDe(ag)?.nome ?? '').split(' ').slice(0, 2).join(' ')
  const visiveis = itens.filter(
    (i) =>
      (mostrarCancelados || i.status !== 'cancelado') &&
      (filtroDentista === 'todos' || (i.profissional_id ?? titularId) === filtroDentista)
  )
  const contagem = (d: Date): number =>
    itens.filter((i) => i.inicio.startsWith(dataISO(d)) && i.tipo !== 'bloqueio' && i.status !== 'cancelado').length

  return (
    <>
      <div className="cabecalho">
        <div>
          <h1>Agenda</h1>
          <div className="suave" style={{ textTransform: 'none' }}>
            {titulo}
          </div>
        </div>
        <div className="acoes">
          <div className="btn-grupo">
            <button className="btn" onClick={() => mover(-1)} aria-label="Anterior">
              ‹
            </button>
            <button className="btn" onClick={() => setRef(new Date())}>
              Hoje
            </button>
            <button className="btn" onClick={() => mover(1)} aria-label="Próximo">
              ›
            </button>
          </div>
          <input
            type="date"
            value={dataISO(ref)}
            onChange={(e) => e.target.value && setRef(deISO(e.target.value))}
          />
          <div className="btn-grupo">
            <button className={`btn ${visao === 'dia' ? 'sel' : ''}`} onClick={() => setVisao('dia')}>
              Dia
            </button>
            <button className={`btn ${visao === 'semana' ? 'sel' : ''}`} onClick={() => setVisao('semana')}>
              Semana
            </button>
          </div>
          <button
            className="btn primario"
            onClick={() => {
              const base = new Date(ref)
              base.setHours(Math.floor(inicioGrade / 60), inicioGrade % 60, 0, 0)
              setEditar({ inicio: dataHoraISO(base) })
            }}
          >
            + Agendar
          </button>
        </div>
      </div>

      <div className="agenda" style={{ ['--linha' as string]: `${ALTURA_LINHA}px` }}>
        <div className="agenda-topo" style={{ gridTemplateColumns: colunas }}>
          <div />
          {dias.map((d) => (
            <div key={d.toISOString()} className={dataISO(d) === hoje ? 'hoje' : ''}>
              {DIAS_CURTOS[d.getDay()]}
              <b>{d.getDate()}</b>
              <span className="pequeno">{contagem(d) ? `${contagem(d)} pac.` : ' '}</span>
            </div>
          ))}
        </div>
        <div className="agenda-corpo" style={{ gridTemplateColumns: colunas }}>
          <div className="agenda-horas">
            {Array.from({ length: linhas }, (_, i) => (
              <div key={i}>{(inicioGrade + i * passo) % 60 === 0 ? hhmm(inicioGrade + i * passo) : ''}</div>
            ))}
          </div>
          {dias.map((d) => {
            const h = cfg.horarios[d.getDay()]
            const iso = dataISO(d)
            const doDia = visiveis.filter((i) => i.inicio.startsWith(iso))
            const minAgora = agora.getHours() * 60 + agora.getMinutes()
            return (
              <div className="agenda-dia" key={iso}>
                {Array.from({ length: linhas }, (_, i) => {
                  const m = inicioGrade + i * passo
                  const fechado = !h.aberto || m < minutos(h.inicio) || m >= minutos(h.fim)
                  return (
                    <div
                      key={i}
                      className={`agenda-slot ${fechado ? 'fechado' : ''}`}
                      title={fechado ? 'Fora do horário de atendimento (clique duas vezes para agendar mesmo assim)' : hhmm(m)}
                      onClick={() => !fechado && setEditar({ inicio: `${iso}T${hhmm(m)}` })}
                      onDoubleClick={() => fechado && setEditar({ inicio: `${iso}T${hhmm(m)}` })}
                    />
                  )
                })}
                {iso === hoje && minAgora >= inicioGrade && minAgora <= inicioGrade + linhas * passo && (
                  <div className="agora" style={{ top: ((minAgora - inicioGrade) / passo) * ALTURA_LINHA }} />
                )}
                {doDia.map((ag) => {
                  const ini = minutos(ag.inicio.slice(11, 16))
                  const fim = minutos(ag.fim.slice(11, 16))
                  const top = ((ini - inicioGrade) / passo) * ALTURA_LINHA
                  const altura = Math.max(((fim - ini) / passo) * ALTURA_LINHA - 2, 18)
                  const classe = ag.tipo === 'bloqueio' ? 'bloqueio' : ag.status
                  return (
                    <div
                      key={ag.id}
                      className={`ag ${classe}`}
                      style={{
                        top: top + 1,
                        height: altura,
                        ...(profissionais.length > 1 && ag.status !== 'cancelado' && !(ag.tipo === 'bloqueio' && !ag.profissional_id)
                          ? { borderLeftColor: corDe(ag), borderLeftWidth: 5 }
                          : {})
                      }}
                      title={[ag.paciente_nome, profissionais.length > 1 ? nomeDe(ag) : '', ag.paciente_alertas, ag.observacao].filter(Boolean).join('\n')}
                      onClick={() => {
                        if (ag.online_id && !ag.online_visto) void api.marcarPedidoVisto(ag.online_id)
                        setEditar({ agendamento: ag })
                      }}
                    >
                      {ag.online_id && !ag.online_visto && ag.status !== 'cancelado' && (
                        <span className="ponto-novo" title="Novo: agendado pelo site" />
                      )}
                      {profissionais.length > 1 && altura <= 34 && !(ag.tipo === 'bloqueio' && !ag.profissional_id) && (
                        <span className="bolinha" style={{ background: corDe(ag), width: 7, height: 7, marginRight: 4 }} title={nomeDe(ag)} />
                      )}
                      <b>{ag.inicio.slice(11, 16)}</b>{' '}
                      {ag.tipo === 'bloqueio' ? ag.observacao || 'Bloqueado' : ag.paciente_nome}

                      {ag.paciente_alertas && <span className="alerta-ponto" title={ag.paciente_alertas}> ⚠</span>}
                      {ag.online_id && altura > 34 && (
                        <span className="selo-site" title={ag.online_avisado_em ? 'Agendado pelo site · confirmação enviada' : 'Agendado pelo site · falta confirmar no WhatsApp'}>
                          site{ag.online_avisado_em ? ' ✓' : ''}
                        </span>
                      )}
                      {profissionais.length > 1 && altura > 34 && !(ag.tipo === 'bloqueio' && !ag.profissional_id) && (
                        <div className="ag-dentista">
                          <span className="bolinha" style={{ background: corDe(ag) }} />
                          {nomeDe(ag)}
                        </div>
                      )}
                      {altura > 34 && ag.tipo !== 'bloqueio' && (
                        <div className="suave" style={{ textTransform: 'capitalize' }}>
                          {ag.tipo}
                          {ag.observacao ? ` · ${ag.observacao}` : ''}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
      </div>
      <div className="linha entre">
        <div className="legenda">
          <span style={{ ['--c' as string]: 'var(--azul-claro-2)' }}>Agendado</span>
          <span style={{ ['--c' as string]: 'var(--verde)' }}>Confirmado</span>
          <span style={{ ['--c' as string]: 'var(--cinza)' }}>Atendido</span>
          <span style={{ ['--c' as string]: 'var(--vermelho)' }}>Faltou</span>
          <span style={{ ['--c' as string]: '#b8c0cc' }}>Cancelado</span>
        </div>
        {profissionais.length > 1 && (
          <div className="legenda">
            {profissionais.map((p) => (
              <span key={p.id} style={{ ['--c' as string]: p.cor }}>
                {p.nome}
              </span>
            ))}
            <select value={filtroDentista} onChange={(e) => setFiltroDentista(e.target.value === 'todos' ? 'todos' : Number(e.target.value))}>
              <option value="todos">Todos os dentistas</option>
              {profissionais.map((p) => (
                <option key={p.id} value={p.id}>
                  Só {p.nome}
                </option>
              ))}
            </select>
          </div>
        )}
        <label className="check" style={{ marginTop: 10 }}>
          <input type="checkbox" checked={mostrarCancelados} onChange={(e) => setMostrarCancelados(e.target.checked)} />
          Mostrar cancelados
        </label>
      </div>

      {editar && (
        <AgendamentoForm
          agendamento={editar.agendamento}
          inicio={editar.inicio}
          profissionalPadrao={filtroDentista === 'todos' || filtroDentista === titularId ? null : filtroDentista}
          duracaoPadrao={cfg.duracao_padrao}
          consultorio={cfg.consultorio_nome}
          aoFechar={() => {
            const veioDoSite = editar.agendamento?.online_id
            setEditar(null)
            if (veioDoSite) carregar()
          }}
          aoSalvar={() => {
            setEditar(null)
            carregar()
          }}
          abrirPaciente={(id) => {
            setEditar(null)
            props.abrirPaciente(id)
          }}
        />
      )}
    </>
  )
}
