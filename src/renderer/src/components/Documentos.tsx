import { useEffect, useState } from 'react'
import type { AtestadoDados, Documento, ItemReceita, Paciente } from '@shared/types'
import { MODELOS_RECEITA, ehAntimicrobiano, numeroPorExtenso } from '@shared/financeiro'
import { api } from '../lib/api'
import { dataBR, dataISO } from '../lib/formato'
import { Modal } from './Modal'
import { BotoesPdf } from './Recebimentos'
import { SeletorProfissional } from './SeletorProfissional'

export function Documentos(props: { paciente: Paciente; alergias: string | null }) {
  const [lista, setLista] = useState<Documento[]>([])
  const [novo, setNovo] = useState<'receita' | 'atestado' | null>(null)

  const carregar = (): void => {
    api.documentos(props.paciente.id).then(setLista)
  }
  useEffect(carregar, [props.paciente.id])

  async function emitido(d: Documento): Promise<void> {
    setNovo(null)
    carregar()
    try {
      await api.pdf.abrir('documento', d.id)
    } catch (e) {
      window.alert((e as Error).message)
    }
  }

  return (
    <>
      <div className="cartao">
        <div className="linha entre">
          <h3>Receitas e atestados</h3>
          <div className="linha">
            <button className="btn primario" onClick={() => setNovo('receita')}>
              + Receita
            </button>
            <button className="btn primario" onClick={() => setNovo('atestado')}>
              + Atestado
            </button>
          </div>
        </div>
        <p className="suave pequeno">
          Cada documento emitido fica guardado no prontuário como foi impresso. Imprima e assine à mão.
        </p>
        <table className="tabela">
          <tbody>
            {lista.map((d) => (
              <tr key={d.id}>
                <td style={{ width: 110 }}>{dataBR(d.dados.data)}</td>
                <td>
                  <span className="selo">{d.tipo === 'receita' ? 'Receita' : 'Atestado'}</span>{' '}
                  {d.tipo === 'receita'
                    ? d.dados.itens.map((i) => i.medicamento).join(', ')
                    : d.dados.modelo === 'comparecimento'
                      ? 'Comparecimento'
                      : 'Afastamento'}
                  {d.tipo === 'receita' && d.dados.duas_vias && <span className="suave pequeno"> · 2 vias</span>}
                </td>
                <td style={{ textAlign: 'right' }}>
                  <BotoesPdf tipo="documento" id={d.id} rotulo="Reimprimir" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {lista.length === 0 && <div className="vazio">Nenhum documento emitido.</div>}
      </div>
      {novo === 'receita' && (
        <ReceitaForm paciente={props.paciente} alergias={props.alergias} aoFechar={() => setNovo(null)} aoEmitir={emitido} />
      )}
      {novo === 'atestado' && <AtestadoForm paciente={props.paciente} aoFechar={() => setNovo(null)} aoEmitir={emitido} />}
    </>
  )
}

const VAZIO: ItemReceita = { medicamento: '', quantidade: '', posologia: '', uso: 'interno' }

function ReceitaForm(props: {
  paciente: Paciente
  alergias: string | null
  aoFechar: () => void
  aoEmitir: (d: Documento) => void
}) {
  const [itens, setItens] = useState<ItemReceita[]>([])
  const [data, setData] = useState(dataISO(new Date()))
  const [duasVias, setDuasVias] = useState(false)
  const [duasViasManual, setDuasViasManual] = useState(false)
  const [profissional, setProfissional] = useState<number | null>(null)
  const [erro, setErro] = useState('')

  // Antibiótico exige receita em 2 vias (a farmácia retém uma): marca sozinho, mas pode desmarcar.
  const temAntimicrobiano = itens.some((i) => ehAntimicrobiano(i.medicamento))
  useEffect(() => {
    if (!duasViasManual) setDuasVias(temAntimicrobiano)
  }, [temAntimicrobiano])

  // Alergia a penicilina na anamnese + amoxicilina/ampicilina na receita = alerta forte.
  const alergiaPenicilina = /penicilin/i.test(props.alergias ?? '')
  const conflito = alergiaPenicilina ? itens.filter((i) => /cilina/i.test(i.medicamento)).map((i) => i.medicamento) : []

  const alterar = (n: number, parte: Partial<ItemReceita>): void =>
    setItens((l) => l.map((i, j) => (j === n ? { ...i, ...parte } : i)))

  async function emitir(): Promise<void> {
    setErro('')
    if (conflito.length && !window.confirm('O paciente tem alergia a penicilina. Emitir a receita mesmo assim?')) return
    try {
      props.aoEmitir(await api.emitirDocumento(props.paciente.id, 'receita', { itens, duas_vias: duasVias, data, profissional_id: profissional }))
    } catch (e) {
      setErro((e as Error).message)
    }
  }

  return (
    <Modal
      largo
      titulo={`Receita · ${props.paciente.nome}`}
      aoFechar={props.aoFechar}
      rodape={
        <>
          {erro && <span className="erro">{erro}</span>}
          <button className="btn" onClick={props.aoFechar}>
            Cancelar
          </button>
          <button className="btn primario" onClick={emitir}>
            Emitir e imprimir
          </button>
        </>
      }
    >
      {props.alergias && (
        <div className="erro" style={{ marginBottom: 12 }}>
          <b>Anamnese:</b> {props.alergias}
        </div>
      )}
      {conflito.length > 0 && (
        <div className="erro" style={{ marginBottom: 12, fontSize: 14 }}>
          ⚠️ <b>Paciente com alergia a penicilina</b> e a receita tem {conflito.join(', ')}, que é da família das penicilinas.
        </div>
      )}
      <div className="linha" style={{ flexWrap: 'wrap', marginBottom: 12 }}>
        <span className="suave pequeno">Modelos:</span>
        {MODELOS_RECEITA.map((m) => (
          <button
            key={m.medicamento}
            className="btn pequeno"
            onClick={() => setItens((l) => [...l, { medicamento: m.medicamento, quantidade: m.quantidade, posologia: m.posologia, uso: m.uso }])}
          >
            {m.medicamento.split(' + ')[0]}
          </button>
        ))}
      </div>
      {itens.map((i, n) => (
        <div key={n} className="item-receita">
          <div className="grade" style={{ gridTemplateColumns: '1fr 150px 130px auto' }}>
            <input placeholder="Medicamento e concentração" value={i.medicamento} onChange={(e) => alterar(n, { medicamento: e.target.value })} />
            <input placeholder="Quantidade" value={i.quantidade} onChange={(e) => alterar(n, { quantidade: e.target.value })} />
            <select value={i.uso} onChange={(e) => alterar(n, { uso: e.target.value as ItemReceita['uso'] })}>
              <option value="interno">Uso interno</option>
              <option value="externo">Uso externo</option>
            </select>
            <button className="btn pequeno perigo" onClick={() => setItens((l) => l.filter((_, j) => j !== n))} title="Remover">
              ×
            </button>
            <input
              style={{ gridColumn: '1 / -1' }}
              placeholder="Posologia: como tomar"
              value={i.posologia}
              onChange={(e) => alterar(n, { posologia: e.target.value })}
            />
          </div>
        </div>
      ))}
      <button className="btn pequeno" onClick={() => setItens((l) => [...l, { ...VAZIO }])}>
        + Medicamento em branco
      </button>
      <div className="linha" style={{ marginTop: 16, gap: 20 }}>
        <label className="campo">
          Data
          <input type="date" value={data} onChange={(e) => setData(e.target.value)} />
        </label>
        <SeletorProfissional valor={profissional} aoMudar={setProfissional} rotulo="Assinada por" />
        <label className="check" style={{ marginTop: 18 }}>
          <input
            type="checkbox"
            checked={duasVias}
            onChange={(e) => {
              setDuasViasManual(true)
              setDuasVias(e.target.checked)
            }}
          />
          Duas vias (antibiótico: uma fica retida na farmácia)
        </label>
      </div>
      <p className="suave pequeno" style={{ marginBottom: 0 }}>
        Os modelos são um ponto de partida: confira dose e quantidade para cada paciente.
      </p>
    </Modal>
  )
}

function textoAtestado(p: Paciente, modelo: AtestadoDados['modelo'], data: string, inicio: string, fim: string, dias: number): string {
  const quem = `${p.nome}${p.cpf ? `, CPF ${p.cpf},` : ''}`
  if (modelo === 'comparecimento') {
    return `Atesto, para os devidos fins, que ${quem} esteve sob atendimento odontológico neste consultório no dia ${dataBR(data)}, das ${inicio || '__:__'} às ${fim || '__:__'}.`
  }
  return `Atesto, para os devidos fins, que ${quem} esteve sob atendimento odontológico neste consultório no dia ${dataBR(data)}, devendo permanecer afastado(a) de suas atividades por ${dias} (${numeroPorExtenso(dias)}) dia${dias > 1 ? 's' : ''} a partir desta data.`
}

function AtestadoForm(props: { paciente: Paciente; aoFechar: () => void; aoEmitir: (d: Documento) => void }) {
  const [modelo, setModelo] = useState<AtestadoDados['modelo']>('comparecimento')
  const [data, setData] = useState(dataISO(new Date()))
  const agora = new Date()
  const hh = (d: Date): string => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  const [inicio, setInicio] = useState(hh(new Date(agora.getTime() - 60 * 60_000)))
  const [fim, setFim] = useState(hh(agora))
  const [dias, setDias] = useState(1)
  const [cid, setCid] = useState('')
  const [profissional, setProfissional] = useState<number | null>(null)
  const [texto, setTexto] = useState('')
  const [editado, setEditado] = useState(false)
  const [erro, setErro] = useState('')

  // O texto acompanha os campos até ser editado à mão.
  useEffect(() => {
    if (!editado) setTexto(textoAtestado(props.paciente, modelo, data, inicio, fim, dias))
  }, [modelo, data, inicio, fim, dias, editado])

  async function emitir(): Promise<void> {
    setErro('')
    try {
      props.aoEmitir(await api.emitirDocumento(props.paciente.id, 'atestado', { modelo, data, texto, cid: cid.trim(), profissional_id: profissional }))
    } catch (e) {
      setErro((e as Error).message)
    }
  }

  return (
    <Modal
      titulo={`Atestado · ${props.paciente.nome}`}
      aoFechar={props.aoFechar}
      rodape={
        <>
          {erro && <span className="erro">{erro}</span>}
          <button className="btn" onClick={props.aoFechar}>
            Cancelar
          </button>
          <button className="btn primario" onClick={emitir}>
            Emitir e imprimir
          </button>
        </>
      }
    >
      <div className="btn-grupo" style={{ marginBottom: 14 }}>
        <button className={`btn ${modelo === 'comparecimento' ? 'sel' : ''}`} onClick={() => setModelo('comparecimento')}>
          Comparecimento
        </button>
        <button className={`btn ${modelo === 'afastamento' ? 'sel' : ''}`} onClick={() => setModelo('afastamento')}>
          Afastamento (dias)
        </button>
      </div>
      <div className="grade g3">
        <label className="campo">
          Data
          <input type="date" value={data} onChange={(e) => setData(e.target.value)} />
        </label>
        {modelo === 'comparecimento' ? (
          <>
            <label className="campo">
              Das
              <input type="time" value={inicio} onChange={(e) => setInicio(e.target.value)} />
            </label>
            <label className="campo">
              Às
              <input type="time" value={fim} onChange={(e) => setFim(e.target.value)} />
            </label>
          </>
        ) : (
          <label className="campo">
            Dias de afastamento
            <input type="number" min={1} max={60} value={dias} onChange={(e) => setDias(Math.max(1, Number(e.target.value) || 1))} />
          </label>
        )}
        <label className="campo span3">
          Texto {editado && <a href="#" onClick={(e) => (e.preventDefault(), setEditado(false))}>(refazer a partir dos campos)</a>}
          <textarea
            style={{ minHeight: 110 }}
            value={texto}
            onChange={(e) => {
              setEditado(true)
              setTexto(e.target.value)
            }}
          />
        </label>
        <SeletorProfissional className="campo span3" valor={profissional} aoMudar={setProfissional} rotulo="Assinado por" />
        <label className="campo span3">
          CID (opcional, só com autorização do paciente)
          <input placeholder="Ex.: K04.0" value={cid} onChange={(e) => setCid(e.target.value)} />
        </label>
      </div>
    </Modal>
  )
}
