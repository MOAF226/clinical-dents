import { useEffect, useState } from 'react'
import type { PacienteResumo, Recebimento } from '@shared/types'
import { FORMAS_PAGAMENTO, brl, dividirParcelas } from '@shared/financeiro'
import { api, type TipoPdf } from '../lib/api'
import { dataBR, dataISO } from '../lib/formato'
import { Modal } from './Modal'
import { SeletorProfissional } from './SeletorProfissional'

export function situacaoRecebimento(r: Recebimento): { rotulo: string; classe: string } {
  if (r.cancelado) return { rotulo: 'Cancelado', classe: 'cinza' }
  if (r.pago_em) return { rotulo: 'Recebido', classe: 'verde' }
  if (r.vencimento < dataISO(new Date())) return { rotulo: 'Em atraso', classe: 'alerta' }
  return { rotulo: 'A receber', classe: '' }
}

/** Botões "Abrir PDF" e "Salvar PDF" com mensagem de erro própria. */
export function BotoesPdf(props: { tipo: TipoPdf; id: number; rotulo?: string }) {
  const [ocupado, setOcupado] = useState(false)
  async function fazer(acao: 'abrir' | 'salvar'): Promise<void> {
    setOcupado(true)
    try {
      await api.pdf[acao](props.tipo, props.id)
    } catch (e) {
      window.alert((e as Error).message)
    } finally {
      setOcupado(false)
    }
  }
  return (
    <span className="btn-grupo">
      <button className="btn pequeno" disabled={ocupado} onClick={() => fazer('abrir')} title="Abre o PDF para imprimir">
        {ocupado ? 'Gerando…' : (props.rotulo ?? 'Imprimir')}
      </button>
      <button className="btn pequeno" disabled={ocupado} onClick={() => fazer('salvar')} title="Salvar o PDF numa pasta (para enviar por e-mail ou WhatsApp)">
        Salvar PDF
      </button>
    </span>
  )
}

export function TabelaRecebimentos(props: {
  lista: Recebimento[]
  mostrarPaciente?: boolean
  aoMudar: () => void
  abrirPaciente?: (id: number) => void
  vazio?: string
}) {
  const [receber, setReceber] = useState<Recebimento | null>(null)
  const [editar, setEditar] = useState<Recebimento | null>(null)

  async function acao(f: () => Promise<unknown>, confirmar?: string): Promise<void> {
    if (confirmar && !window.confirm(confirmar)) return
    try {
      await f()
      props.aoMudar()
    } catch (e) {
      window.alert((e as Error).message)
    }
  }

  return (
    <>
      <table className="tabela">
        <thead>
          <tr>
            <th>{props.lista.some((r) => r.pago_em) ? 'Vencimento / pago em' : 'Vencimento'}</th>
            {props.mostrarPaciente && <th>Paciente</th>}
            <th>Descrição</th>
            <th style={{ textAlign: 'right' }}>Valor</th>
            <th>Situação</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {props.lista.map((r) => {
            const s = situacaoRecebimento(r)
            return (
              <tr key={r.id} style={r.cancelado ? { color: 'var(--cinza)', textDecoration: 'line-through' } : undefined}>
                <td>
                  {dataBR(r.vencimento)}
                  {r.pago_em && r.pago_em !== r.vencimento && <div className="suave pequeno">pago {dataBR(r.pago_em)}</div>}
                </td>
                {props.mostrarPaciente && (
                  <td>
                    {r.paciente_id && props.abrirPaciente ? (
                      <a href="#" onClick={(e) => (e.preventDefault(), props.abrirPaciente!(r.paciente_id!))}>
                        {r.paciente_nome}
                      </a>
                    ) : (
                      (r.paciente_nome ?? '—')
                    )}
                  </td>
                )}
                <td>
                  {r.descricao}
                  {r.parcela && <span className="suave"> · parcela {r.parcela}</span>}
                  {r.pago_em && r.forma && <div className="suave pequeno">{r.forma}</div>}
                </td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{brl(r.valor)}</td>
                <td>
                  <span className={`selo ${s.classe}`}>{s.rotulo}</span>
                </td>
                <td style={{ textAlign: 'right' }}>
                  <div className="linha" style={{ justifyContent: 'flex-end' }}>
                    {!r.cancelado && !r.pago_em && (
                      <>
                        <button className="btn pequeno primario" onClick={() => setReceber(r)}>
                          Receber
                        </button>
                        <button className="btn pequeno" onClick={() => setEditar(r)}>
                          Editar
                        </button>
                        <button
                          className="btn pequeno perigo"
                          onClick={() => acao(() => api.cancelarRecebimento(r.id), 'Cancelar esta cobrança?')}
                        >
                          Cancelar
                        </button>
                      </>
                    )}
                    {r.pago_em && !r.cancelado && (
                      <>
                        <BotoesPdf tipo="recibo" id={r.id} rotulo="Recibo" />
                        <button
                          className="btn pequeno"
                          title="Desfazer (marcado por engano)"
                          onClick={() => acao(() => api.estornarRecebimento(r.id), 'Desfazer este recebimento? Ele volta a ficar "a receber".')}
                        >
                          Desfazer
                        </button>
                      </>
                    )}
                    {r.cancelado ? (
                      <button className="btn pequeno" onClick={() => acao(() => api.cancelarRecebimento(r.id, false))}>
                        Reativar
                      </button>
                    ) : null}
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {props.lista.length === 0 && <div className="vazio">{props.vazio ?? 'Nenhum lançamento.'}</div>}
      {receber && (
        <ReceberModal
          r={receber}
          aoFechar={() => setReceber(null)}
          aoSalvar={() => {
            setReceber(null)
            props.aoMudar()
          }}
        />
      )}
      {editar && (
        <EditarRecebimentoModal
          r={editar}
          aoFechar={() => setEditar(null)}
          aoSalvar={() => {
            setEditar(null)
            props.aoMudar()
          }}
        />
      )}
    </>
  )
}

function ReceberModal(props: { r: Recebimento; aoFechar: () => void; aoSalvar: () => void }) {
  const [data, setData] = useState(dataISO(new Date()))
  const [forma, setForma] = useState(props.r.forma ?? 'Pix')
  const [erro, setErro] = useState('')
  return (
    <Modal
      titulo="Registrar recebimento"
      aoFechar={props.aoFechar}
      rodape={
        <>
          {erro && <span className="erro">{erro}</span>}
          <button className="btn" onClick={props.aoFechar}>
            Voltar
          </button>
          <button
            className="btn primario"
            onClick={async () => {
              try {
                await api.receber(props.r.id, data, forma)
                props.aoSalvar()
              } catch (e) {
                setErro((e as Error).message)
              }
            }}
          >
            Confirmar {brl(props.r.valor)}
          </button>
        </>
      }
    >
      <p style={{ marginTop: 0 }}>
        {props.r.paciente_nome ? <b>{props.r.paciente_nome}: </b> : null}
        {props.r.descricao}
        {props.r.parcela && ` · parcela ${props.r.parcela}`}
      </p>
      <div className="grade g2">
        <label className="campo">
          Recebido em
          <input type="date" value={data} onChange={(e) => setData(e.target.value)} />
        </label>
        <label className="campo">
          Forma de pagamento
          <select value={forma} onChange={(e) => setForma(e.target.value)}>
            {FORMAS_PAGAMENTO.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </label>
      </div>
    </Modal>
  )
}

function EditarRecebimentoModal(props: { r: Recebimento; aoFechar: () => void; aoSalvar: () => void }) {
  const [d, setD] = useState({
    descricao: props.r.descricao,
    valor: props.r.valor,
    vencimento: props.r.vencimento,
    observacao: props.r.observacao ?? ''
  })
  const [erro, setErro] = useState('')
  return (
    <Modal
      titulo="Editar cobrança"
      aoFechar={props.aoFechar}
      rodape={
        <>
          {erro && <span className="erro">{erro}</span>}
          <button className="btn" onClick={props.aoFechar}>
            Voltar
          </button>
          <button
            className="btn primario"
            onClick={async () => {
              try {
                await api.editarRecebimento(props.r.id, d)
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
      <div className="grade g2">
        <label className="campo span2">
          Descrição
          <input value={d.descricao} onChange={(e) => setD({ ...d, descricao: e.target.value })} />
        </label>
        <label className="campo">
          Valor (R$)
          <input type="number" min="0" step="0.01" value={d.valor} onChange={(e) => setD({ ...d, valor: Number(e.target.value) })} />
        </label>
        <label className="campo">
          Vencimento
          <input type="date" value={d.vencimento} onChange={(e) => setD({ ...d, vencimento: e.target.value })} />
        </label>
        <label className="campo span2">
          Observação
          <input value={d.observacao} onChange={(e) => setD({ ...d, observacao: e.target.value })} />
        </label>
      </div>
    </Modal>
  )
}

/** Lançamento avulso: consulta paga na hora, urgência, manutenção mensal de aparelho etc. */
export function NovoRecebimentoModal(props: {
  paciente?: { id: number; nome: string }
  aoFechar: () => void
  aoSalvar: () => void
}) {
  const [paciente, setPaciente] = useState(props.paciente ?? null)
  const [profissional, setProfissional] = useState<number | null>(null)
  const [busca, setBusca] = useState('')
  const [sugestoes, setSugestoes] = useState<PacienteResumo[]>([])
  const [d, setD] = useState({
    descricao: 'Consulta',
    valor: 0,
    vencimento: dataISO(new Date()),
    parcelas: 1,
    pago: true,
    forma: 'Pix',
    observacao: ''
  })
  const [erro, setErro] = useState('')

  useEffect(() => {
    if (!busca.trim()) return setSugestoes([])
    const t = setTimeout(() => api.listarPacientes(busca).then((l) => setSugestoes(l.slice(0, 6))), 120)
    return () => clearTimeout(t)
  }, [busca])

  const valores = d.valor > 0 && d.parcelas > 1 ? dividirParcelas(d.valor, d.parcelas) : []

  return (
    <Modal
      titulo="Novo recebimento"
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
              setErro('')
              try {
                await api.criarRecebimento({ ...d, paciente_id: paciente?.id ?? null, profissional_id: profissional })
                props.aoSalvar()
              } catch (e) {
                setErro((e as Error).message)
              }
            }}
          >
            Lançar
          </button>
        </>
      }
    >
      <div className="grade g2">
        <div className="campo span2" style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: 'var(--texto-2)' }}>
          Paciente
          {paciente ? (
            <div className="linha">
              <b style={{ color: 'var(--texto)' }}>{paciente.nome}</b>
              {!props.paciente && (
                <button className="btn pequeno" onClick={() => setPaciente(null)}>
                  Trocar
                </button>
              )}
            </div>
          ) : (
            <>
              <input placeholder="Buscar por nome, CPF ou telefone" value={busca} onChange={(e) => setBusca(e.target.value)} />
              {sugestoes.length > 0 && (
                <div className="sugestoes">
                  {sugestoes.map((s) => (
                    <button
                      key={s.id}
                      onClick={() => {
                        setPaciente({ id: s.id, nome: s.nome })
                        setBusca('')
                      }}
                    >
                      {s.nome}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
        <label className="campo span2">
          Descrição
          <input value={d.descricao} onChange={(e) => setD({ ...d, descricao: e.target.value })} />
        </label>
        <label className="campo">
          Valor total (R$)
          <input type="number" min="0" step="0.01" value={d.valor || ''} onChange={(e) => setD({ ...d, valor: Number(e.target.value) })} />
        </label>
        <label className="campo">
          Parcelas
          <select value={d.parcelas} onChange={(e) => setD({ ...d, parcelas: Number(e.target.value) })}>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n === 1 ? 'À vista' : `${n}x`}
              </option>
            ))}
          </select>
        </label>
        <label className="campo">
          {d.parcelas > 1 ? 'Vencimento da 1ª parcela' : 'Data'}
          <input type="date" value={d.vencimento} onChange={(e) => setD({ ...d, vencimento: e.target.value })} />
        </label>
        <label className="campo">
          Forma de pagamento
          <select value={d.forma} onChange={(e) => setD({ ...d, forma: e.target.value })}>
            {FORMAS_PAGAMENTO.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </label>
        <SeletorProfissional
          className="campo span2"
          valor={profissional}
          aoMudar={setProfissional}
          rotulo="Quem atendeu"
          filtro={(p) => !p.acordo.startsWith('aluguel')}
        />
        <label className="check span2">
          <input type="checkbox" checked={d.pago} onChange={(e) => setD({ ...d, pago: e.target.checked })} />
          {d.parcelas > 1 ? 'A 1ª parcela já foi paga hoje' : 'Já foi pago hoje'}
        </label>
        {valores.length > 0 && (
          <div className="suave pequeno span2">
            {valores.length} parcelas mensais de {brl(valores[valores.length - 1])}
            {valores[0] !== valores[valores.length - 1] && ` (a 1ª de ${brl(valores[0])})`}.
          </div>
        )}
        {!paciente && (
          <div className="aviso span2">Sem paciente, o lançamento não entra no recibo nem no Carnê-Leão com CPF.</div>
        )}
      </div>
    </Modal>
  )
}
