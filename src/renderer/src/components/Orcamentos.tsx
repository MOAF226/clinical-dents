import { useEffect, useMemo, useState } from 'react'
import type { Orcamento, OrcamentoItemInput, Paciente, PlanoPagamento, Procedimento, Recebimento, TipoDesconto } from '@shared/types'
import { FORMAS_PAGAMENTO, brl, calcularTotal, dividirParcelas } from '@shared/financeiro'
import { rotuloFaces } from '@shared/odonto'
import { api } from '../lib/api'
import { dataBR, dataISO, somarDias } from '../lib/formato'
import { Modal } from './Modal'
import { BotoesPdf, NovoRecebimentoModal, TabelaRecebimentos } from './Recebimentos'
import { SeletorProfissional, useProfissionais } from './SeletorProfissional'

const STATUS: Record<Orcamento['status'], { rotulo: string; classe: string }> = {
  aberto: { rotulo: 'Em aberto', classe: '' },
  aprovado: { rotulo: 'Aprovado', classe: 'verde' },
  recusado: { rotulo: 'Recusado', classe: 'alerta' },
  cancelado: { rotulo: 'Cancelado', classe: 'cinza' }
}

const onde = (dente: number, faces: string): string =>
  dente ? `${dente}${faces ? ` (${rotuloFaces(dente, faces)})` : ''}` : 'Geral'

export function Orcamentos(props: { paciente: Paciente }) {
  const [lista, setLista] = useState<Orcamento[]>([])
  const [pagamentos, setPagamentos] = useState<Recebimento[]>([])
  const [editando, setEditando] = useState<Orcamento | 'novo' | null>(null)
  const [aprovando, setAprovando] = useState<Orcamento | null>(null)
  const [novoRecebimento, setNovoRecebimento] = useState(false)
  const profissionais = useProfissionais()

  async function carregar(): Promise<void> {
    const [o, r] = await Promise.all([api.orcamentos(props.paciente.id), api.recebimentosDoPaciente(props.paciente.id)])
    setLista(o)
    setPagamentos(r)
  }
  useEffect(() => {
    carregar()
  }, [props.paciente.id])

  async function status(o: Orcamento, s: 'recusado' | 'cancelado' | 'aberto', msg?: string): Promise<void> {
    if (msg && !window.confirm(msg)) return
    try {
      await api.mudarStatusOrcamento(o.id, s)
      carregar()
    } catch (e) {
      window.alert((e as Error).message)
    }
  }

  const ativos = pagamentos.filter((p) => !p.cancelado)
  const pago = ativos.filter((p) => p.pago_em).reduce((s, p) => s + p.valor, 0)
  const aberto = ativos.filter((p) => !p.pago_em).reduce((s, p) => s + p.valor, 0)

  return (
    <>
      <div className="cartao">
        <div className="linha entre">
          <h3>Orçamentos</h3>
          <button className="btn primario" onClick={() => setEditando('novo')}>
            + Novo orçamento
          </button>
        </div>
        {lista.length === 0 && (
          <div className="vazio">
            Nenhum orçamento. Marque os procedimentos como “a tratar” no odontograma e crie o orçamento a partir deles.
          </div>
        )}
        {lista.map((o) => (
          <div key={o.id} className="orcamento">
            <div className="linha entre">
              <div>
                <b>Orçamento nº {o.id}</b> <span className={`selo ${STATUS[o.status].classe}`}>{STATUS[o.status].rotulo}</span>
                <div className="suave pequeno">
                  {dataBR(o.criado_em)} · válido até {dataBR(o.validade)}
                  {o.aprovado_em && ` · aprovado em ${dataBR(o.aprovado_em)}`}
                  {o.profissional_id && ` · ${profissionais.find((p) => p.id === o.profissional_id)?.nome ?? ''}`}
                  {o.status === 'aberto' && o.validade < dataISO(new Date()) && <span className="selo alerta" style={{ marginLeft: 6 }}>vencido</span>}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div className="valor-grande">{brl(o.total)}</div>
                {o.total !== o.subtotal && <div className="suave pequeno">de {brl(o.subtotal)}</div>}
              </div>
            </div>
            <ul className="itens-orc">
              {o.itens.map((i) => (
                <li key={i.id} className={o.status === 'aprovado' && !i.aprovado ? 'nao' : ''}>
                  <span>
                    {i.descricao} <span className="suave">· {onde(i.dente, i.faces)}</span>
                  </span>
                  <span>{brl(i.valor)}</span>
                </li>
              ))}
            </ul>
            <div className="linha" style={{ justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <BotoesPdf tipo="orcamento" id={o.id} />
              {o.status === 'aberto' && (
                <>
                  <button className="btn pequeno" onClick={() => setEditando(o)}>
                    Editar
                  </button>
                  <button className="btn pequeno perigo" onClick={() => status(o, 'recusado', 'Marcar como recusado pelo paciente?')}>
                    Recusado
                  </button>
                  <button className="btn pequeno primario" onClick={() => setAprovando(o)}>
                    Aprovar…
                  </button>
                </>
              )}
              {o.status === 'recusado' && (
                <button className="btn pequeno" onClick={() => status(o, 'aberto')}>
                  Reabrir
                </button>
              )}
              {o.status === 'aprovado' && (
                <button
                  className="btn pequeno perigo"
                  onClick={() =>
                    status(o, 'cancelado', 'Cancelar o tratamento? As parcelas ainda não pagas deixam de ser cobradas; as pagas continuam no caixa.')
                  }
                >
                  Cancelar tratamento
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="cartao" style={{ padding: 0 }}>
        <div className="linha entre" style={{ padding: '16px 20px 8px' }}>
          <div>
            <h3>Pagamentos</h3>
            <div className="suave pequeno">
              Recebido {brl(pago)} · a receber {brl(aberto)}
            </div>
          </div>
          <button className="btn" onClick={() => setNovoRecebimento(true)}>
            + Lançar pagamento avulso
          </button>
        </div>
        <TabelaRecebimentos lista={pagamentos} aoMudar={carregar} vazio="Nenhum pagamento lançado." />
      </div>

      {editando && (
        <OrcamentoForm
          paciente={props.paciente}
          orcamento={editando === 'novo' ? undefined : editando}
          aoFechar={() => setEditando(null)}
          aoSalvar={() => {
            setEditando(null)
            carregar()
          }}
        />
      )}
      {aprovando && (
        <AprovarModal
          orcamento={aprovando}
          aoFechar={() => setAprovando(null)}
          aoSalvar={() => {
            setAprovando(null)
            carregar()
          }}
        />
      )}
      {novoRecebimento && (
        <NovoRecebimentoModal
          paciente={{ id: props.paciente.id, nome: props.paciente.nome }}
          aoFechar={() => setNovoRecebimento(false)}
          aoSalvar={() => {
            setNovoRecebimento(false)
            carregar()
          }}
        />
      )}
    </>
  )
}

type Linha = OrcamentoItemInput & { chave: string; incluir: boolean }

function OrcamentoForm(props: { paciente: Paciente; orcamento?: Orcamento; aoFechar: () => void; aoSalvar: () => void }) {
  const o = props.orcamento
  const [linhas, setLinhas] = useState<Linha[]>([])
  const [procs, setProcs] = useState<Procedimento[]>([])
  const [validade, setValidade] = useState(o?.validade ?? dataISO(somarDias(new Date(), 30)))
  const [descTipo, setDescTipo] = useState<TipoDesconto>(o?.desconto_tipo ?? 'valor')
  const [desconto, setDesconto] = useState(o?.desconto ?? 0)
  const [forma, setForma] = useState(o?.forma_pagamento ?? 'À vista no Pix ou dinheiro, ou parcelado no cartão.')
  const [obs, setObs] = useState(o?.observacao ?? '')
  const [profissional, setProfissional] = useState<number | null>(o?.profissional_id ?? null)
  const [novoProc, setNovoProc] = useState('')
  const [erro, setErro] = useState('')

  useEffect(() => {
    ;(async () => {
      const [ps, od] = await Promise.all([api.listarProcedimentos(), api.odontograma(props.paciente.id)])
      setProcs(ps)
      if (o) {
        setLinhas(o.itens.map((i) => ({ ...i, chave: `i${i.id}`, incluir: true })))
        return
      }
      // Novo: traz tudo o que está "a tratar" no odontograma, com o preço da tabela.
      const preco = new Map(ps.map((p) => [p.id, p.preco]))
      setLinhas(
        od
          .filter((i) => i.situacao === 'planejado' && i.procedimento_id)
          .map((i) => ({
            chave: `o${i.id}`,
            incluir: true,
            odontograma_item_id: i.id,
            procedimento_id: i.procedimento_id,
            descricao: i.procedimento_nome ?? '',
            dente: i.dente,
            faces: i.faces,
            valor: preco.get(i.procedimento_id!) ?? 0
          }))
      )
    })()
  }, [])

  const incluidas = linhas.filter((l) => l.incluir)
  const t = useMemo(() => calcularTotal(incluidas, descTipo, desconto), [linhas, descTipo, desconto])

  const alterar = (chave: string, parte: Partial<Linha>): void =>
    setLinhas((ls) => ls.map((l) => (l.chave === chave ? { ...l, ...parte } : l)))

  function adicionarProcedimento(id: string): void {
    const p = procs.find((x) => String(x.id) === id)
    if (!p) return
    setLinhas((ls) => [
      ...ls,
      { chave: `n${Date.now()}`, incluir: true, odontograma_item_id: null, procedimento_id: p.id, descricao: p.nome, dente: 0, faces: '', valor: p.preco }
    ])
    setNovoProc('')
  }

  async function salvar(): Promise<void> {
    setErro('')
    try {
      await api.salvarOrcamento(
        props.paciente.id,
        {
          validade,
          desconto_tipo: descTipo,
          desconto,
          forma_pagamento: forma,
          observacao: obs,
          profissional_id: profissional,
          itens: incluidas.map(({ chave: _c, incluir: _i, ...resto }) => resto)
        },
        o?.id
      )
      props.aoSalvar()
    } catch (e) {
      setErro((e as Error).message)
    }
  }

  return (
    <Modal
      largo
      titulo={o ? `Editar orçamento nº ${o.id}` : 'Novo orçamento'}
      aoFechar={props.aoFechar}
      rodape={
        <>
          {erro && <span className="erro">{erro}</span>}
          <button className="btn" onClick={props.aoFechar}>
            Cancelar
          </button>
          <button className="btn primario" onClick={salvar}>
            Salvar orçamento
          </button>
        </>
      }
    >
      {linhas.length === 0 && (
        <div className="aviso" style={{ marginBottom: 10 }}>
          Nenhum procedimento “a tratar” no odontograma. Adicione itens abaixo ou marque-os no odontograma primeiro.
        </div>
      )}
      <table className="tabela">
        <thead>
          <tr>
            <th style={{ width: 28 }} />
            <th>Procedimento</th>
            <th>Dente</th>
            <th style={{ width: 130 }}>Valor (R$)</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.chave} style={l.incluir ? undefined : { opacity: 0.45 }}>
              <td>
                <input type="checkbox" checked={l.incluir} onChange={(e) => alterar(l.chave, { incluir: e.target.checked })} />
              </td>
              <td>
                <input className="celula" style={{ width: '100%' }} value={l.descricao} onChange={(e) => alterar(l.chave, { descricao: e.target.value })} />
              </td>
              <td>
                {l.odontograma_item_id ? (
                  onde(l.dente, l.faces)
                ) : (
                  <input
                    className="celula"
                    style={{ width: 70 }}
                    placeholder="Geral"
                    value={l.dente || ''}
                    onChange={(e) => alterar(l.chave, { dente: Number(e.target.value.replace(/\D/g, '')) || 0 })}
                  />
                )}
              </td>
              <td>
                <input
                  className="celula"
                  type="number"
                  min="0"
                  step="0.01"
                  style={{ width: '100%', textAlign: 'right' }}
                  value={l.valor}
                  onChange={(e) => alterar(l.chave, { valor: Number(e.target.value) })}
                />
              </td>
            </tr>
          ))}
          <tr>
            <td />
            <td colSpan={3}>
              <select className="celula" value={novoProc} onChange={(e) => adicionarProcedimento(e.target.value)}>
                <option value="">+ Adicionar procedimento da tabela…</option>
                {procs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome} · {brl(p.preco)}
                  </option>
                ))}
              </select>
            </td>
          </tr>
        </tbody>
      </table>
      {linhas.some((l) => l.incluir && !l.valor) && (
        <div className="aviso" style={{ marginTop: 8 }}>
          Há itens sem preço. Dica: cadastre os preços em Configurações › Procedimentos para virem preenchidos.
        </div>
      )}

      <div className="grade g4" style={{ marginTop: 16, alignItems: 'end' }}>
        <label className="campo">
          Desconto
          <div className="linha">
            <input type="number" min="0" step="0.01" style={{ width: '100%' }} value={desconto || ''} onChange={(e) => setDesconto(Number(e.target.value))} />
            <select value={descTipo} onChange={(e) => setDescTipo(e.target.value as TipoDesconto)}>
              <option value="valor">R$</option>
              <option value="percentual">%</option>
            </select>
          </div>
        </label>
        <label className="campo">
          Válido até
          <input type="date" value={validade} onChange={(e) => setValidade(e.target.value)} />
        </label>
        <div className="span2" style={{ textAlign: 'right' }}>
          <div className="suave pequeno">
            Subtotal {brl(t.subtotal)}
            {t.desconto > 0 && ` · desconto ${brl(t.desconto)}`}
          </div>
          <div className="valor-grande">{brl(t.total)}</div>
        </div>
        <SeletorProfissional
          className="campo span2"
          valor={profissional}
          aoMudar={setProfissional}
          rotulo="Dentista que vai fazer o tratamento"
          filtro={(p) => !p.acordo.startsWith('aluguel')}
        />
        <label className="campo span2">
          Forma de pagamento (aparece no PDF)
          <input value={forma} onChange={(e) => setForma(e.target.value)} />
        </label>
        <label className="campo span2">
          Observações
          <input value={obs} onChange={(e) => setObs(e.target.value)} />
        </label>
      </div>
    </Modal>
  )
}

function AprovarModal(props: { orcamento: Orcamento; aoFechar: () => void; aoSalvar: () => void }) {
  const o = props.orcamento
  const [aprovados, setAprovados] = useState<Set<number>>(new Set(o.itens.map((i) => i.id)))
  const [plano, setPlano] = useState<PlanoPagamento>({
    parcelas: 1,
    primeiro_vencimento: dataISO(new Date()),
    forma: 'Pix',
    entrada_paga: false
  })
  const [erro, setErro] = useState('')
  const t = calcularTotal(
    o.itens.filter((i) => aprovados.has(i.id)),
    o.desconto_tipo,
    o.desconto
  )
  const parcelas = t.total > 0 ? dividirParcelas(t.total, plano.parcelas) : []

  function alternar(id: number): void {
    const s = new Set(aprovados)
    if (s.has(id)) s.delete(id)
    else s.add(id)
    setAprovados(s)
  }

  return (
    <Modal
      titulo={`Aprovar orçamento nº ${o.id}`}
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
                await api.aprovarOrcamento(o.id, [...aprovados], plano)
                props.aoSalvar()
              } catch (e) {
                setErro((e as Error).message)
              }
            }}
          >
            Aprovar {brl(t.total)}
          </button>
        </>
      }
    >
      <p className="suave pequeno" style={{ marginTop: 0 }}>
        Desmarque o que o paciente não aprovou agora (aprovação parcial).
      </p>
      {o.itens.map((i) => (
        <label key={i.id} className="check" style={{ justifyContent: 'space-between', padding: '4px 0' }}>
          <span className="linha">
            <input type="checkbox" checked={aprovados.has(i.id)} onChange={() => alternar(i.id)} />
            {i.descricao} <span className="suave">· {onde(i.dente, i.faces)}</span>
          </span>
          <span>{brl(i.valor)}</span>
        </label>
      ))}
      <div className="grade g2" style={{ marginTop: 14 }}>
        <label className="campo">
          Parcelas
          <select value={plano.parcelas} onChange={(e) => setPlano({ ...plano, parcelas: Number(e.target.value) })}>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n === 1 ? 'À vista' : `${n}x`}
              </option>
            ))}
          </select>
        </label>
        <label className="campo">
          {plano.parcelas > 1 ? '1º vencimento' : 'Vencimento'}
          <input type="date" value={plano.primeiro_vencimento} onChange={(e) => setPlano({ ...plano, primeiro_vencimento: e.target.value })} />
        </label>
        <label className="campo">
          Forma de pagamento
          <select value={plano.forma} onChange={(e) => setPlano({ ...plano, forma: e.target.value })}>
            {FORMAS_PAGAMENTO.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </label>
        <label className="check" style={{ alignSelf: 'end', paddingBottom: 8 }}>
          <input type="checkbox" checked={plano.entrada_paga} onChange={(e) => setPlano({ ...plano, entrada_paga: e.target.checked })} />
          {plano.parcelas > 1 ? '1ª parcela paga hoje' : 'Já foi pago hoje'}
        </label>
      </div>
      {parcelas.length > 1 && (
        <div className="suave pequeno" style={{ marginTop: 8 }}>
          {parcelas.length}x de {brl(parcelas[parcelas.length - 1])}
          {parcelas[0] !== parcelas[parcelas.length - 1] && ` (a 1ª de ${brl(parcelas[0])})`}, todo mês no mesmo dia.
        </div>
      )}
    </Modal>
  )
}
