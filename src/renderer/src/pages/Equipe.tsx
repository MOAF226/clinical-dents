import { useEffect, useState } from 'react'
import type { Acordo, Configuracoes, Profissional, ProfissionalInput } from '@shared/types'
import { brl } from '@shared/financeiro'
import { api } from '../lib/api'
import { dataISO, mascararCPF, mascararTelefone, minutos } from '../lib/formato'
import { Modal } from '../components/Modal'
import { carregarProfissionais } from '../components/SeletorProfissional'

export const ACORDOS: Record<Acordo, { rotulo: string; explica: string }> = {
  titular: { rotulo: 'Titular do consultório', explica: 'Dono do consultório: tudo o que entra é dele, sem repasse.' },
  comissao: {
    rotulo: 'Atende pacientes do consultório (porcentagem)',
    explica:
      'O paciente paga ao consultório, que repassa ao dentista uma porcentagem do que foi efetivamente recebido no mês. O recibo sai em nome do titular.'
  },
  aluguel_turno: {
    rotulo: 'Aluga a sala por turno',
    explica: 'O dentista traz o próprio paciente, recebe dele direto (recibo no nome dele) e paga ao consultório por turno usado na agenda.'
  },
  aluguel_hora: {
    rotulo: 'Aluga a sala por hora',
    explica: 'Igual ao aluguel por turno, mas cobra pelas horas marcadas na agenda.'
  },
  aluguel_mensal: {
    rotulo: 'Aluga a sala por mês (valor fixo)',
    explica: 'Valor fixo por mês, cobrado nos meses em que o dentista tiver pelo menos um horário na agenda.'
  }
}

const CORES = ['#1d4d9f', '#0f8b8d', '#7b4bb7', '#c2413a', '#d98a1e', '#2f855a', '#b83280', '#4a5568']

export function rotuloAcordo(p: Profissional): string {
  if (p.acordo === 'titular') return 'Titular'
  if (p.acordo === 'comissao') return `${p.percentual}% para o dentista`
  const unidade = { aluguel_turno: 'turno', aluguel_hora: 'hora', aluguel_mensal: 'mês' }[p.acordo]
  return `${brl(p.valor)} por ${unidade}`
}

export function Equipe() {
  const [lista, setLista] = useState<Profissional[]>([])
  const [editar, setEditar] = useState<Profissional | 'novo' | null>(null)

  async function carregar(): Promise<void> {
    setLista(await api.listarProfissionais(true))
    carregarProfissionais(true)
  }
  useEffect(() => {
    carregar()
  }, [])

  return (
    <>
      <div className="cabecalho">
        <div>
          <h1>Equipe</h1>
          <div className="suave">Dentistas que atendem no consultório e o acordo de cada um.</div>
        </div>
        <button className="btn primario" onClick={() => setEditar('novo')}>
          + Dentista
        </button>
      </div>

      <div className="cartao" style={{ padding: 0 }}>
        <table className="tabela">
          <thead>
            <tr>
              <th>Dentista</th>
              <th>Especialidade</th>
              <th>Acordo</th>
              <th>Material</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {lista.map((p) => (
              <tr key={p.id} style={p.ativo ? undefined : { opacity: 0.5 }}>
                <td>
                  <span className="bolinha" style={{ background: p.cor }} />
                  <b>{p.nome}</b>
                  {p.cro && <div className="suave pequeno">{p.cro}</div>}
                </td>
                <td>{p.especialidade}</td>
                <td>
                  {rotuloAcordo(p)}
                  {p.acordo !== 'titular' && <div className="suave pequeno">{ACORDOS[p.acordo].rotulo}</div>}
                </td>
                <td>{p.acordo === 'titular' ? '—' : p.material === 'consultorio' ? 'do consultório' : 'traz o próprio'}</td>
                <td style={{ textAlign: 'right' }}>
                  {!p.ativo && <span className="selo cinza" style={{ marginRight: 8 }}>inativo</span>}
                  <button className="btn pequeno" onClick={() => setEditar(p)}>
                    Editar
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <CalculadoraSala />

      {editar && (
        <ProfissionalForm
          profissional={editar === 'novo' ? undefined : editar}
          aoFechar={() => setEditar(null)}
          aoSalvar={() => {
            setEditar(null)
            carregar()
          }}
        />
      )}
    </>
  )
}

function ProfissionalForm(props: { profissional?: Profissional; aoFechar: () => void; aoSalvar: () => void }) {
  const [d, setD] = useState<ProfissionalInput>(
    props.profissional ?? {
      nome: '',
      cro: '',
      especialidade: '',
      cpf: '',
      telefone: '',
      cor: CORES[1],
      acordo: 'comissao',
      percentual: 30,
      valor: 0,
      material: 'consultorio',
      ativo: 1,
      observacao: ''
    }
  )
  const [erro, setErro] = useState('')
  const titular = d.acordo === 'titular'
  const set = (parte: Partial<ProfissionalInput>): void => setD({ ...d, ...parte })

  return (
    <Modal
      largo
      titulo={props.profissional ? props.profissional.nome : 'Novo dentista'}
      aoFechar={props.aoFechar}
      rodape={
        <>
          {erro && <span className="erro">{erro}</span>}
          <button className="btn" onClick={props.aoFechar}>
            Cancelar
          </button>
          <button
            className="btn primario"
            onClick={async () => {
              try {
                await api.salvarProfissional(d, props.profissional?.id)
                props.aoSalvar()
              } catch (e) {
                setErro((e as Error).message)
              }
            }}
          >
            Salvar
          </button>
        </>
      }
    >
      <div className="grade g3">
        <label className="campo span2">
          Nome
          <input autoFocus value={d.nome} placeholder="Dra. Fulana de Tal" onChange={(e) => set({ nome: e.target.value })} />
        </label>
        <label className="campo">
          CRO
          <input value={d.cro ?? ''} placeholder="CRO-SP 00000" onChange={(e) => set({ cro: e.target.value })} />
        </label>
        <label className="campo">
          Especialidade
          <input value={d.especialidade ?? ''} placeholder="Ortodontia" onChange={(e) => set({ especialidade: e.target.value })} />
        </label>
        <label className="campo">
          CPF
          <input value={d.cpf ?? ''} onChange={(e) => set({ cpf: mascararCPF(e.target.value) })} />
        </label>
        <label className="campo">
          Telefone
          <input value={d.telefone ?? ''} onChange={(e) => set({ telefone: mascararTelefone(e.target.value) })} />
        </label>
        <div className="campo span3" style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: 'var(--texto-2)' }}>
          Cor na agenda
          <div className="linha">
            {CORES.map((c) => (
              <button
                key={c}
                className="cor"
                style={{ background: c, outline: d.cor === c ? `3px solid ${c}55` : 'none' }}
                onClick={() => set({ cor: c })}
                aria-label={c}
              />
            ))}
          </div>
        </div>
      </div>

      {!titular && (
        <>
          <h3 style={{ marginTop: 18 }}>Acordo</h3>
          <div className="acordos">
            {(['comissao', 'aluguel_turno', 'aluguel_hora', 'aluguel_mensal'] as Acordo[]).map((a) => (
              <label key={a} className={`acordo ${d.acordo === a ? 'sel' : ''}`}>
                <input type="radio" checked={d.acordo === a} onChange={() => set({ acordo: a })} />
                <div>
                  <b>{ACORDOS[a].rotulo}</b>
                  <div className="suave pequeno">{ACORDOS[a].explica}</div>
                </div>
              </label>
            ))}
          </div>
          <div className="grade g3" style={{ marginTop: 12 }}>
            {d.acordo === 'comissao' ? (
              <label className="campo">
                % do recebido que fica com o dentista
                <input type="number" min={1} max={100} value={d.percentual || ''} onChange={(e) => set({ percentual: Number(e.target.value) })} />
              </label>
            ) : (
              <label className="campo">
                Valor por {{ aluguel_turno: 'turno', aluguel_hora: 'hora', aluguel_mensal: 'mês' }[d.acordo as 'aluguel_turno']} (R$)
                <input type="number" min={0} step="0.01" value={d.valor || ''} onChange={(e) => set({ valor: Number(e.target.value) })} />
              </label>
            )}
            <label className="campo">
              Material de consumo
              <select value={d.material} onChange={(e) => set({ material: e.target.value as ProfissionalInput['material'] })}>
                <option value="consultorio">Do consultório</option>
                <option value="profissional">O dentista traz o próprio</option>
              </select>
            </label>
            <label className="check" style={{ alignSelf: 'end', paddingBottom: 8 }}>
              <input type="checkbox" checked={!!d.ativo} onChange={(e) => set({ ativo: e.target.checked ? 1 : 0 })} />
              Ativo
            </label>
            <label className="campo span3">
              Combinado (laboratório, prótese, horários fixos…)
              <input value={d.observacao ?? ''} onChange={(e) => set({ observacao: e.target.value })} />
            </label>
          </div>
        </>
      )}
    </Modal>
  )
}

/** Quanto cobrar pela sala: custo da hora clínica + material + margem. */
function CalculadoraSala() {
  const [custoFixo, setCustoFixo] = useState(0)
  const [horasMes, setHorasMes] = useState(0)
  const [material, setMaterial] = useState(25)
  const [margem, setMargem] = useState(20)
  const [base, setBase] = useState('')

  useEffect(() => {
    ;(async () => {
      const cfg: Configuracoes = await api.configuracoes()
      const semana = cfg.horarios.reduce((s, h) => s + (h.aberto ? (minutos(h.fim) - minutos(h.inicio)) / 60 : 0), 0)
      setHorasMes(Math.round(semana * 4.33))
      // Média das despesas fixas dos últimos 3 meses (sem compra de equipamento, material e repasses).
      const hoje = new Date()
      const de = dataISO(new Date(hoje.getFullYear(), hoje.getMonth() - 3, 1))
      const ate = dataISO(new Date(hoje.getFullYear(), hoje.getMonth(), 0))
      const desp = await api.listarDespesas(de, ate)
      const fixas = desp.filter((x) => !['Compra de equipamentos', 'Material odontológico', 'Repasse a dentistas', 'Laboratório / prótese'].includes(x.categoria))
      const meses = new Set(fixas.map((x) => x.data.slice(0, 7))).size
      if (meses) {
        setCustoFixo(Math.round(fixas.reduce((s, x) => s + x.valor, 0) / meses))
        setBase(`média de ${meses} ${meses === 1 ? 'mês' : 'meses'} de despesas lançadas`)
      }
    })()
  }, [])

  const hora = horasMes > 0 ? custoFixo / horasMes : 0
  const comMargem = (v: number): number => v * (1 + margem / 100)
  const semMat = comMargem(hora)
  const comMat = comMargem(hora + material)

  return (
    <div className="cartao">
      <h3>Quanto cobrar pela sala</h3>
      <p className="suave pequeno" style={{ marginTop: 4 }}>
        A conta usada no mercado: custo da hora clínica (despesas fixas ÷ horas de atendimento) + material, se for do consultório, + uma margem.
      </p>
      <div className="grade g4">
        <label className="campo">
          Despesas fixas por mês (R$)
          <input type="number" min={0} value={custoFixo || ''} onChange={(e) => setCustoFixo(Number(e.target.value))} />
          {base && <span className="pequeno">{base}</span>}
        </label>
        <label className="campo">
          Horas de atendimento por mês
          <input type="number" min={1} value={horasMes || ''} onChange={(e) => setHorasMes(Number(e.target.value))} />
          <span className="pequeno">pelos horários da agenda</span>
        </label>
        <label className="campo">
          Material por hora (R$)
          <input type="number" min={0} value={material} onChange={(e) => setMaterial(Number(e.target.value))} />
          <span className="pequeno">luvas, anestésico, resina…</span>
        </label>
        <label className="campo">
          Margem (%)
          <input type="number" min={0} value={margem} onChange={(e) => setMargem(Number(e.target.value))} />
        </label>
      </div>
      <table className="tabela" style={{ marginTop: 14 }}>
        <thead>
          <tr>
            <th />
            <th style={{ textAlign: 'right' }}>Por hora</th>
            <th style={{ textAlign: 'right' }}>Turno de 4 h</th>
            <th style={{ textAlign: 'right' }}>Mês (1 turno por semana)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Custo da hora clínica (sem margem)</td>
            <td style={{ textAlign: 'right' }}>{brl(hora)}</td>
            <td style={{ textAlign: 'right' }}>{brl(hora * 4)}</td>
            <td style={{ textAlign: 'right' }}>{brl(hora * 4 * 4.33)}</td>
          </tr>
          <tr>
            <td>
              <b>Dentista traz o próprio material</b>
            </td>
            <td style={{ textAlign: 'right' }}>
              <b>{brl(semMat)}</b>
            </td>
            <td style={{ textAlign: 'right' }}>
              <b>{brl(semMat * 4)}</b>
            </td>
            <td style={{ textAlign: 'right' }}>{brl(semMat * 4 * 4.33)}</td>
          </tr>
          <tr>
            <td>
              <b>Usa o material do consultório</b>
            </td>
            <td style={{ textAlign: 'right' }}>
              <b>{brl(comMat)}</b>
            </td>
            <td style={{ textAlign: 'right' }}>
              <b>{brl(comMat * 4)}</b>
            </td>
            <td style={{ textAlign: 'right' }}>{brl(comMat * 4 * 4.33)}</td>
          </tr>
        </tbody>
      </table>
      <p className="suave pequeno" style={{ marginBottom: 0 }}>
        Laboratório e prótese costumam ser pagos por quem faz o tratamento. Combine por escrito e confirme com o contador como declarar.
      </p>
    </div>
  )
}
