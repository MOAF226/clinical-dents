import { useEffect, useState } from 'react'
import type { Agendamento, PacienteResumo, StatusAgendamento } from '@shared/types'
import { STATUS_AGENDAMENTO } from '@shared/types'
import { api } from '../lib/api'
import { DIAS_SEMANA, dataBR, deISO, linkWhatsApp, minutos, somarMinutos } from '../lib/formato'
import { Modal } from './Modal'
import { PacienteForm } from './PacienteForm'
import { ChipsProfissional } from './SeletorProfissional'
import { confirmarPedidoNoWhatsApp } from '../lib/online'

const TIPOS = ['consulta', 'avaliação', 'retorno', 'urgência', 'bloqueio']
const DURACOES = [15, 30, 45, 60, 90, 120, 180, 240]

export function AgendamentoForm(props: {
  agendamento?: Agendamento
  inicio?: string // AAAA-MM-DDTHH:MM para um novo
  profissionalPadrao?: number | null // dentista já escolhido no filtro da agenda
  duracaoPadrao: number
  consultorio: string
  aoSalvar: () => void
  aoFechar: () => void
  abrirPaciente: (id: number) => void
}) {
  const a = props.agendamento
  const inicial = a?.inicio ?? props.inicio ?? ''
  const [data, setData] = useState(inicial.slice(0, 10))
  const [hora, setHora] = useState(inicial.slice(11, 16))
  const [duracao, setDuracao] = useState(
    a ? minutos(a.fim.slice(11, 16)) - minutos(a.inicio.slice(11, 16)) : props.duracaoPadrao
  )
  const [tipo, setTipo] = useState(a?.tipo ?? 'consulta')
  const [status, setStatus] = useState<StatusAgendamento>(a?.status ?? 'agendado')
  const [obs, setObs] = useState(a?.observacao ?? '')
  const [profissional, setProfissional] = useState<number | null>(a ? (a.profissional_id ?? null) : (props.profissionalPadrao ?? null))
  const [paciente, setPaciente] = useState<{ id: number; nome: string; tel: string | null } | null>(
    a?.paciente_id ? { id: a.paciente_id, nome: a.paciente_nome ?? '', tel: a.paciente_telefone ?? null } : null
  )
  const [busca, setBusca] = useState('')
  const [sugestoes, setSugestoes] = useState<PacienteResumo[]>([])
  const [novoPaciente, setNovoPaciente] = useState(false)
  const [erro, setErro] = useState('')
  const [dica, setDica] = useState('')
  const [avisadoEm, setAvisadoEm] = useState(a?.online_avisado_em ?? null)

  async function confirmarSite(): Promise<void> {
    if (!a?.online_id || !a.paciente_id) return
    setErro('')
    try {
      setDica(await confirmarPedidoNoWhatsApp(a.online_id, a.paciente_id, paciente?.tel, a.id))
      setAvisadoEm(new Date().toISOString())
    } catch (e) {
      setErro((e as Error).message)
    }
  }

  const bloqueio = tipo === 'bloqueio'

  useEffect(() => {
    if (!busca.trim()) return setSugestoes([])
    const t = setTimeout(() => api.listarPacientes(busca).then((l) => setSugestoes(l.slice(0, 8))), 120)
    return () => clearTimeout(t)
  }, [busca])

  async function salvar(): Promise<void> {
    setErro('')
    if (!data || !hora) return setErro('Informe data e hora.')
    const inicio = `${data}T${hora}`
    try {
      await api.salvarAgendamento(
        {
          paciente_id: bloqueio ? null : (paciente?.id ?? null),
          inicio,
          fim: somarMinutos(inicio, duracao),
          tipo,
          status,
          observacao: obs,
          profissional_id: profissional
        },
        a?.id
      )
      props.aoSalvar()
    } catch (e) {
      setErro((e as Error).message)
    }
  }

  async function mudar(s: StatusAgendamento): Promise<void> {
    if (!a) return
    await api.mudarStatus(a.id, s)
    props.aoSalvar()
  }

  async function excluir(): Promise<void> {
    if (!a || !window.confirm('Liberar este horário bloqueado?')) return
    await api.excluirBloqueio(a.id)
    props.aoSalvar()
  }

  const dt = data && hora ? deISO(`${data}T${hora}`) : null
  const msgConfirmacao =
    paciente && dt
      ? `Olá, ${paciente.nome.split(' ')[0]}! Sua consulta na ${props.consultorio} está marcada para ${DIAS_SEMANA[
          dt.getDay()
        ].toLowerCase()}, ${dataBR(data)}, às ${hora}. Podemos confirmar?`
      : ''
  const wa = a && paciente ? linkWhatsApp(paciente.tel, msgConfirmacao) : null

  return (
    <>
      <Modal
        titulo={a ? (bloqueio ? 'Horário bloqueado' : 'Consulta') : 'Novo agendamento'}
        aoFechar={props.aoFechar}
        rodape={
          <>
            {a && bloqueio && (
              <button className="btn perigo" onClick={excluir} style={{ marginRight: 'auto' }}>
                Liberar horário
              </button>
            )}
            {a?.paciente_id && (
              <button className="btn" onClick={() => props.abrirPaciente(a.paciente_id!)} style={{ marginRight: 'auto' }}>
                Abrir paciente
              </button>
            )}
            <button className="btn" onClick={props.aoFechar}>
              Fechar
            </button>
            <button className="btn primario" onClick={salvar}>
              Salvar
            </button>
          </>
        }
      >
        {a?.online_id && (
          <div className="aviso-site">
            <span>
              🌐 <b>Agendado pelo link do site.</b>{' '}
              {avisadoEm ? 'Confirmação já enviada no WhatsApp.' : 'Mande a confirmação para o paciente.'}
            </span>
            {a.status !== 'cancelado' && (
              <button className={`btn pequeno ${avisadoEm ? '' : 'primario'}`} onClick={confirmarSite}>
                {avisadoEm ? 'Reenviar' : 'Confirmar pelo WhatsApp'}
              </button>
            )}
          </div>
        )}
        <ChipsProfissional valor={profissional} aoMudar={setProfissional} rotulo={bloqueio ? 'Sala reservada para' : 'Quem vai atender'} />
        <div className="grade g3">
          <label className="campo">
            Tipo
            <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
              {TIPOS.map((t) => (
                <option key={t} value={t}>
                  {t === 'bloqueio' ? 'Bloquear horário' : t[0].toUpperCase() + t.slice(1)}
                </option>
              ))}
            </select>
          </label>
          {!bloqueio && (
            <label className="campo">
              Situação
              <select value={status} onChange={(e) => setStatus(e.target.value as StatusAgendamento)}>
                {STATUS_AGENDAMENTO.map((s) => (
                  <option key={s.valor} value={s.valor}>
                    {s.rotulo}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div />
          {!bloqueio && (
            <div style={{ gridColumn: '1 / -1' }}>
              <label className="campo">Paciente</label>
              {paciente ? (
                <div className="linha" style={{ marginTop: 4 }}>
                  <b style={{ fontWeight: 500 }}>{paciente.nome}</b>
                  {!a && (
                    <button className="btn pequeno" onClick={() => setPaciente(null)}>
                      trocar
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <input
                    autoFocus
                    style={{ width: '100%', marginTop: 4 }}
                    placeholder="Digite o nome, CPF ou telefone"
                    value={busca}
                    onChange={(e) => setBusca(e.target.value)}
                  />
                  {busca.trim() && (
                    <div className="sugestoes">
                      {sugestoes.map((s) => (
                        <button
                          key={s.id}
                          onClick={() => setPaciente({ id: s.id, nome: s.nome, tel: s.whatsapp || s.telefone })}
                        >
                          {s.nome} <span className="suave pequeno">{s.whatsapp || s.telefone}</span>
                          {s.alertas && <span className="selo alerta" style={{ marginLeft: 6 }}>{s.alertas}</span>}
                        </button>
                      ))}
                      <button onClick={() => setNovoPaciente(true)}>
                        <b style={{ color: 'var(--azul)' }}>+ Cadastrar "{busca}" como novo paciente</b>
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
          <label className="campo">
            Data
            <input type="date" value={data} onChange={(e) => setData(e.target.value)} />
          </label>
          <label className="campo">
            Início
            <input type="time" step={300} value={hora} onChange={(e) => setHora(e.target.value)} />
          </label>
          <label className="campo">
            Duração
            <select value={duracao} onChange={(e) => setDuracao(Number(e.target.value))}>
              {[...new Set([...DURACOES, duracao])].sort((x, y) => x - y).map((d) => (
                <option key={d} value={d}>
                  {d < 60 ? `${d} min` : `${Math.floor(d / 60)}h${d % 60 ? ` ${d % 60}min` : ''}`}
                </option>
              ))}
            </select>
          </label>
          <label className="campo" style={{ gridColumn: '1 / -1' }}>
            Observação
            <textarea value={obs} onChange={(e) => setObs(e.target.value)} />
          </label>
        </div>

        {a && !bloqueio && (
          <div className="linha" style={{ marginTop: 14, flexWrap: 'wrap' }}>
            <span className="suave pequeno">Marcar como:</span>
            {STATUS_AGENDAMENTO.filter((s) => s.valor !== a.status).map((s) => (
              <button key={s.valor} className="btn pequeno" onClick={() => mudar(s.valor)}>
                {s.rotulo}
              </button>
            ))}
            {wa && !a.online_id && (
              <a className="btn pequeno" href={wa} target="_blank" rel="noreferrer" style={{ marginLeft: 'auto', textDecoration: 'none' }}>
                Pedir confirmação no WhatsApp
              </a>
            )}
          </div>
        )}
        {dica && (
          <div className="dica-card" style={{ marginTop: 12 }}>
            {dica}
          </div>
        )}
        {erro && (
          <div className="erro" style={{ marginTop: 12 }}>
            {erro}
          </div>
        )}
      </Modal>
      {novoPaciente && (
        <PacienteForm
          nomeInicial={/\d/.test(busca) ? '' : busca}
          aoFechar={() => setNovoPaciente(false)}
          aoSalvar={(p) => {
            setPaciente({ id: p.id, nome: p.nome, tel: p.whatsapp || p.telefone })
            setNovoPaciente(false)
          }}
        />
      )}
    </>
  )
}
