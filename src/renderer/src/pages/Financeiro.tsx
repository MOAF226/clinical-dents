import { useEffect, useState } from 'react'
import type { Despesa, DespesaInput, LinhaCarneLeao, LinhaRepasse, Recebimento, ResumoFinanceiro } from '@shared/types'
import { rotuloAcordo } from './Equipe'
import { CATEGORIAS_DESPESA, brl } from '@shared/financeiro'
import { api } from '../lib/api'
import { MESES, dataBR, dataISO } from '../lib/formato'
import { Modal } from '../components/Modal'
import { useGestor } from '../lib/sessao'
import { NovoRecebimentoModal, TabelaRecebimentos } from '../components/Recebimentos'

type Aba = 'recebimentos' | 'atraso' | 'despesas' | 'repasses' | 'carne'

function limitesDoMes(ano: number, mes: number): [string, string] {
  const ultimo = new Date(ano, mes + 1, 0).getDate()
  const m = String(mes + 1).padStart(2, '0')
  return [`${ano}-${m}-01`, `${ano}-${m}-${String(ultimo).padStart(2, '0')}`]
}

export function Financeiro(props: { abrirPaciente: (id: number) => void }) {
  const hoje = new Date()
  const [ano, setAno] = useState(hoje.getFullYear())
  const [mes, setMes] = useState(hoje.getMonth())
  const [aba, setAba] = useState<Aba>('recebimentos')
  const gestor = useGestor()
  const [resumo, setResumo] = useState<ResumoFinanceiro | null>(null)
  const [recebimentos, setRecebimentos] = useState<Recebimento[]>([])
  const [atraso, setAtraso] = useState<Recebimento[]>([])
  const [despesas, setDespesas] = useState<Despesa[]>([])
  const [carne, setCarne] = useState<LinhaCarneLeao[]>([])
  const [repasses, setRepasses] = useState<LinhaRepasse[]>([])
  const [novoRec, setNovoRec] = useState(false)
  const [despesa, setDespesa] = useState<Despesa | 'nova' | null>(null)
  const [msg, setMsg] = useState('')

  const [de, ate] = limitesDoMes(ano, mes)

  async function carregar(): Promise<void> {
    const [r, l, a, d, c, rp] = await Promise.all([
      api.resumoFinanceiro(de, ate),
      api.listarRecebimentos(de, ate),
      api.recebimentosEmAtraso(),
      api.listarDespesas(de, ate),
      gestor ? api.carneLeao(de, ate) : Promise.resolve([]),
      gestor ? api.repasses(de, ate) : Promise.resolve([])
    ])
    setRepasses(rp)
    setResumo(r)
    setRecebimentos(l)
    setAtraso(a)
    setDespesas(d)
    setCarne(c)
  }
  useEffect(() => {
    setMsg('')
    carregar()
  }, [ano, mes])

  function mudarMes(delta: number): void {
    const d = new Date(ano, mes + delta, 1)
    setAno(d.getFullYear())
    setMes(d.getMonth())
  }

  async function excluirDespesa(d: Despesa): Promise<void> {
    if (!window.confirm(`Excluir a despesa "${d.descricao}" de ${brl(d.valor)}?`)) return
    await api.excluirDespesa(d.id)
    carregar()
  }

  const semCpf = carne.filter((l) => !l.pagador_cpf)
  const totalCarne = carne.reduce((s, l) => s + l.valor, 0)

  return (
    <>
      <div className="cabecalho">
        <h1>Financeiro</h1>
        <div className="acoes">
          <button className="btn" onClick={() => mudarMes(-1)}>
            ‹
          </button>
          <b style={{ minWidth: 150, textAlign: 'center' }}>
            {MESES[mes][0].toUpperCase() + MESES[mes].slice(1)} de {ano}
          </b>
          <button className="btn" onClick={() => mudarMes(1)}>
            ›
          </button>
          <button
            className="btn"
            onClick={() => {
              setAno(hoje.getFullYear())
              setMes(hoje.getMonth())
            }}
          >
            Este mês
          </button>
          <button className="btn primario" onClick={() => setNovoRec(true)}>
            + Recebimento
          </button>
          <button className="btn primario" onClick={() => setDespesa('nova')}>
            + Despesa
          </button>
        </div>
      </div>

      {resumo && (
        <div className="indicadores">
          <div className="cartao">
            <div className="suave pequeno">Recebido no mês</div>
            <div className="valor-grande verde">{brl(resumo.recebido)}</div>
          </div>
          <div className="cartao">
            <div className="suave pequeno">A receber no mês</div>
            <div className="valor-grande">{brl(resumo.a_receber)}</div>
          </div>
          <div className="cartao">
            <div className="suave pequeno">Despesas do mês</div>
            <div className="valor-grande vermelho">{brl(resumo.despesas)}</div>
          </div>
          <div className="cartao">
            <div className="suave pequeno">Resultado (recebido − despesas)</div>
            <div className={`valor-grande ${resumo.recebido - resumo.despesas < 0 ? 'vermelho' : ''}`}>
              {brl(resumo.recebido - resumo.despesas)}
            </div>
          </div>
          <div className="cartao">
            <div className="suave pequeno">Em atraso (todos os meses)</div>
            <div className={`valor-grande ${resumo.em_atraso ? 'vermelho' : ''}`}>{brl(resumo.em_atraso)}</div>
          </div>
        </div>
      )}

      <div className="abas" style={{ marginTop: 18 }}>
        <button className={aba === 'recebimentos' ? 'ativo' : ''} onClick={() => setAba('recebimentos')}>
          Recebimentos ({recebimentos.length})
        </button>
        <button className={aba === 'atraso' ? 'ativo' : ''} onClick={() => setAba('atraso')}>
          Em atraso {atraso.length > 0 && <span className="selo alerta">{atraso.length}</span>}
        </button>
        <button className={aba === 'despesas' ? 'ativo' : ''} onClick={() => setAba('despesas')}>
          Despesas ({despesas.length})
        </button>
        {repasses.length > 0 && (
          <button className={aba === 'repasses' ? 'ativo' : ''} onClick={() => setAba('repasses')}>
            Repasses e sala
          </button>
        )}
        {gestor && (
          <button className={aba === 'carne' ? 'ativo' : ''} onClick={() => setAba('carne')}>
            Carnê-Leão
          </button>
        )}
      </div>

      {aba === 'recebimentos' && (
        <div className="cartao" style={{ padding: 0 }}>
          <TabelaRecebimentos
            lista={recebimentos}
            mostrarPaciente
            abrirPaciente={props.abrirPaciente}
            aoMudar={carregar}
            vazio="Nada recebido nem a receber neste mês."
          />
        </div>
      )}

      {aba === 'atraso' && (
        <div className="cartao" style={{ padding: 0 }}>
          <TabelaRecebimentos
            lista={atraso}
            mostrarPaciente
            abrirPaciente={props.abrirPaciente}
            aoMudar={carregar}
            vazio="Nenhuma parcela em atraso."
          />
        </div>
      )}

      {aba === 'despesas' && (
        <div className="cartao" style={{ padding: 0 }}>
          <table className="tabela">
            <thead>
              <tr>
                <th>Data</th>
                <th>Descrição</th>
                <th>Categoria</th>
                <th>Livro-caixa</th>
                <th style={{ textAlign: 'right' }}>Valor</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {despesas.map((d) => (
                <tr key={d.id}>
                  <td>{dataBR(d.data)}</td>
                  <td>
                    {d.descricao}
                    {d.observacao && <div className="suave pequeno">{d.observacao}</div>}
                  </td>
                  <td>{d.categoria}</td>
                  <td>{d.dedutivel ? <span className="selo verde">dedutível</span> : <span className="suave pequeno">não</span>}</td>
                  <td style={{ textAlign: 'right' }}>{brl(d.valor)}</td>
                  <td style={{ textAlign: 'right' }}>
                    <div className="linha" style={{ justifyContent: 'flex-end' }}>
                      <button className="btn pequeno" onClick={() => setDespesa(d)}>
                        Editar
                      </button>
                      <button className="btn pequeno perigo" onClick={() => excluirDespesa(d)}>
                        Excluir
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {despesas.length === 0 && <div className="vazio">Nenhuma despesa lançada neste mês.</div>}
        </div>
      )}

      {aba === 'repasses' && (
        <div className="cartao" style={{ padding: 0 }}>
          <table className="tabela">
            <thead>
              <tr>
                <th>Dentista</th>
                <th>Acordo</th>
                <th>Uso no mês</th>
                <th style={{ textAlign: 'right' }}>Consultório paga</th>
                <th style={{ textAlign: 'right' }}>Consultório recebe</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {repasses.map((l) => {
                const p = l.profissional
                const comissao = p.acordo === 'comissao'
                const valor = comissao ? l.parte_profissional : l.cobranca
                return (
                  <tr key={p.id}>
                    <td>
                      <span className="bolinha" style={{ background: p.cor }} />
                      <b>{p.nome}</b>
                    </td>
                    <td>{rotuloAcordo(p)}</td>
                    <td className="pequeno">
                      {l.atendimentos} horário(s) · {l.horas} h · {l.turnos} turno(s)
                      {comissao && <div className="suave">recebido dos pacientes desse dentista: {brl(l.recebido)}</div>}
                    </td>
                    <td style={{ textAlign: 'right' }}>{comissao ? brl(valor) : '—'}</td>
                    <td style={{ textAlign: 'right' }}>{comissao ? '—' : brl(valor)}</td>
                    <td style={{ textAlign: 'right' }}>
                      {l.lancado ? (
                        <span className="selo verde">lançado</span>
                      ) : (
                        <button
                          className="btn pequeno primario"
                          disabled={!(valor > 0)}
                          onClick={async () => {
                            const msgc = comissao
                              ? `Lançar o repasse de ${brl(valor)} para ${p.nome} nas despesas?`
                              : `Lançar a cobrança de ${brl(valor)} pelo uso da sala em "a receber"?`
                            if (!window.confirm(msgc)) return
                            try {
                              await api.lancarRepasse(p.id, de, ate)
                              carregar()
                            } catch (e) {
                              window.alert((e as Error).message)
                            }
                          }}
                        >
                          {comissao ? 'Lançar repasse' : 'Lançar cobrança'}
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <p className="suave pequeno" style={{ padding: '0 16px 12px' }}>
            Comissão: porcentagem do que os pacientes desse dentista pagaram no mês (pago de verdade, não o orçado). Aluguel: contado pelos horários desse dentista
            na agenda (consultas e reservas, menos as canceladas).
          </p>
        </div>
      )}

      {aba === 'carne' && (
        <div className="cartao">
          <div className="linha entre">
            <div>
              <h3>Rendimentos de pessoa física · {MESES[mes]}</h3>
              <div className="suave pequeno">
                O que foi efetivamente recebido no mês, por quem pagou, para lançar no Carnê-Leão Web (e-CAC) até o último dia útil do mês seguinte.
              </div>
            </div>
            <div className="linha">
              {msg && <span className="ok">{msg}</span>}
              <button
                className="btn"
                onClick={async () => {
                  if (await api.exportarCarneLeao(de, ate)) setMsg('Planilha salva.')
                }}
              >
                Exportar planilha (Excel)
              </button>
            </div>
          </div>
          {semCpf.length > 0 && (
            <div className="aviso" style={{ marginTop: 12 }}>
              {semCpf.length} pagador(es) sem CPF cadastrado. O Carnê-Leão pede o CPF de quem pagou: complete o cadastro do paciente
              (ou do responsável, para menores).
            </div>
          )}
          <table className="tabela" style={{ marginTop: 12 }}>
            <thead>
              <tr>
                <th>Pagador (titular)</th>
                <th>CPF do pagador</th>
                <th>Beneficiário</th>
                <th style={{ textAlign: 'right' }}>Valor</th>
              </tr>
            </thead>
            <tbody>
              {carne.map((l, i) => (
                <tr key={i}>
                  <td>
                    {l.pagador_nome}
                    {l.natureza === 'aluguel' && <span className="selo" style={{ marginLeft: 6 }}>aluguel de sala</span>}
                  </td>
                  <td>{l.pagador_cpf ?? <span className="selo alerta">sem CPF</span>}</td>
                  <td>{l.beneficiario_nome === l.pagador_nome ? <span className="suave">o próprio</span> : l.beneficiario_nome}</td>
                  <td style={{ textAlign: 'right' }}>{brl(l.valor)}</td>
                </tr>
              ))}
            </tbody>
            {carne.length > 0 && (
              <tfoot>
                <tr>
                  <td colSpan={3}>
                    <b>Total de rendimentos</b>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <b>{brl(totalCarne)}</b>
                  </td>
                </tr>
                <tr>
                  <td colSpan={3}>Despesas dedutíveis do livro-caixa</td>
                  <td style={{ textAlign: 'right' }}>{brl(resumo?.despesas_dedutiveis)}</td>
                </tr>
              </tfoot>
            )}
          </table>
          {carne.length === 0 && <div className="vazio">Nenhum recebimento neste mês.</div>}
          <p className="suave pequeno" style={{ marginBottom: 0 }}>
            Esta tela ajuda a preencher o Carnê-Leão, mas não substitui o contador: ele confirma o que é dedutível e o imposto devido.
          </p>
        </div>
      )}

      {novoRec && (
        <NovoRecebimentoModal
          aoFechar={() => setNovoRec(false)}
          aoSalvar={() => {
            setNovoRec(false)
            carregar()
          }}
        />
      )}
      {despesa && (
        <DespesaForm
          despesa={despesa === 'nova' ? undefined : despesa}
          dataPadrao={dataISO(hoje) >= de && dataISO(hoje) <= ate ? dataISO(hoje) : de}
          aoFechar={() => setDespesa(null)}
          aoSalvar={() => {
            setDespesa(null)
            carregar()
          }}
        />
      )}
    </>
  )
}

function DespesaForm(props: { despesa?: Despesa; dataPadrao: string; aoFechar: () => void; aoSalvar: () => void }) {
  const [d, setD] = useState<DespesaInput>(
    props.despesa ?? {
      data: props.dataPadrao,
      descricao: '',
      categoria: CATEGORIAS_DESPESA[1].nome,
      valor: 0,
      dedutivel: 1,
      observacao: ''
    }
  )
  const [erro, setErro] = useState('')

  return (
    <Modal
      titulo={props.despesa ? 'Editar despesa' : 'Nova despesa'}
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
                await api.salvarDespesa(d, props.despesa?.id)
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
          <input autoFocus placeholder="Ex.: Resina Z350, aluguel de dezembro" value={d.descricao} onChange={(e) => setD({ ...d, descricao: e.target.value })} />
        </label>
        <label className="campo">
          Categoria
          <select
            value={d.categoria}
            onChange={(e) => {
              const c = CATEGORIAS_DESPESA.find((x) => x.nome === e.target.value)
              setD({ ...d, categoria: e.target.value, dedutivel: c?.dedutivel ? 1 : 0 })
            }}
          >
            {CATEGORIAS_DESPESA.map((c) => (
              <option key={c.nome}>{c.nome}</option>
            ))}
          </select>
        </label>
        <label className="campo">
          Valor (R$)
          <input type="number" min="0" step="0.01" value={d.valor || ''} onChange={(e) => setD({ ...d, valor: Number(e.target.value) })} />
        </label>
        <label className="campo">
          Data do pagamento
          <input type="date" value={d.data} onChange={(e) => setD({ ...d, data: e.target.value })} />
        </label>
        <label className="check" style={{ alignSelf: 'end', paddingBottom: 8 }}>
          <input type="checkbox" checked={!!d.dedutivel} onChange={(e) => setD({ ...d, dedutivel: e.target.checked ? 1 : 0 })} />
          Dedutível no livro-caixa
        </label>
        <label className="campo span2">
          Observação
          <input value={d.observacao ?? ''} onChange={(e) => setD({ ...d, observacao: e.target.value })} />
        </label>
      </div>
    </Modal>
  )
}
