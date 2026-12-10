import { useEffect, useState } from 'react'
import type { Agendamento, Anamnese, AnamneseRespostas, Paciente } from '@shared/types'
import { STATUS_AGENDAMENTO } from '@shared/types'
import { PERGUNTAS_ANAMNESE, calcularAlertas } from '@shared/anamnese'
import { api } from '../lib/api'
import { dataBR, dataHoraBR, idade } from '../lib/formato'
import { PacienteForm } from '../components/PacienteForm'
import { Odontograma } from '../components/Odontograma'
import { Evolucoes } from '../components/Evolucoes'
import { Anexos } from '../components/Anexos'
import { Orcamentos } from '../components/Orcamentos'
import { Documentos } from '../components/Documentos'
import { useGestor } from '../lib/sessao'

type Aba = 'dados' | 'anamnese' | 'odontograma' | 'evolucao' | 'orcamentos' | 'documentos' | 'anexos' | 'consultas'

export function PacienteDetalhe(props: { id: number; voltar: () => void }) {
  const gestor = useGestor()
  const [p, setP] = useState<Paciente | null>(null)
  const [anamnese, setAnamnese] = useState<Anamnese | null>(null)
  const [consultas, setConsultas] = useState<Agendamento[]>([])
  const [aba, setAba] = useState<Aba>('dados')
  const [editando, setEditando] = useState(false)

  async function carregar(): Promise<void> {
    const [pac, an, cs] = await Promise.all([
      api.obterPaciente(props.id),
      api.ultimaAnamnese(props.id),
      api.agendamentosDoPaciente(props.id)
    ])
    setP(pac ?? null)
    setAnamnese(an)
    setConsultas(cs)
  }

  useEffect(() => {
    carregar()
  }, [props.id])

  if (!p) return null

  async function alternarAtivo(): Promise<void> {
    if (!p) return
    const msg = p.ativo
      ? 'Inativar este paciente? Ele some das buscas, mas o prontuário continua guardado.'
      : 'Reativar este paciente?'
    if (!window.confirm(msg)) return
    await api.definirAtivo(p.id, !p.ativo)
    carregar()
  }

  const linha = (rotulo: string, valor: string | null | undefined) => (
    <div>
      <div className="suave pequeno">{rotulo}</div>
      <div>{valor || '—'}</div>
    </div>
  )

  return (
    <>
      <div className="cabecalho">
        <div>
          <button className="btn pequeno" onClick={props.voltar} style={{ marginBottom: 8 }}>
            ← Pacientes
          </button>
          <h1>
            {p.nome} {!p.ativo && <span className="selo">inativo</span>}
          </h1>
          <div className="suave">
            {[idade(p.nascimento), p.whatsapp || p.telefone].filter(Boolean).join(' · ')}
          </div>
        </div>
        <div className="acoes">
          <button className="btn" onClick={() => setEditando(true)}>
            Editar dados
          </button>
          <button className="btn perigo" onClick={alternarAtivo}>
            {p.ativo ? 'Inativar' : 'Reativar'}
          </button>
        </div>
      </div>

      {anamnese?.alertas && (
        <div className="erro" style={{ marginBottom: 16 }}>
          <b>Atenção:</b> {anamnese.alertas}
        </div>
      )}

      <div className="abas">
        <button className={aba === 'dados' ? 'ativo' : ''} onClick={() => setAba('dados')}>
          Dados
        </button>
        <button className={aba === 'anamnese' ? 'ativo' : ''} onClick={() => setAba('anamnese')}>
          Anamnese {!anamnese && <span className="selo alerta">pendente</span>}
        </button>
        {gestor && (
          <>
            <button className={aba === 'odontograma' ? 'ativo' : ''} onClick={() => setAba('odontograma')}>
              Odontograma
            </button>
            <button className={aba === 'evolucao' ? 'ativo' : ''} onClick={() => setAba('evolucao')}>
              Evolução
            </button>
          </>
        )}
        <button className={aba === 'orcamentos' ? 'ativo' : ''} onClick={() => setAba('orcamentos')}>
          Orçamentos e pagamentos
        </button>
        {gestor && (
          <>
            <button className={aba === 'documentos' ? 'ativo' : ''} onClick={() => setAba('documentos')}>
              Receitas e atestados
            </button>
            <button className={aba === 'anexos' ? 'ativo' : ''} onClick={() => setAba('anexos')}>
              Anexos
            </button>
          </>
        )}
        <button className={aba === 'consultas' ? 'ativo' : ''} onClick={() => setAba('consultas')}>
          Consultas ({consultas.length})
        </button>
      </div>

      {aba === 'dados' && (
        <div className="cartao">
          <div className="grade g3">
            {linha('CPF', p.cpf)}
            {linha('Nascimento', dataBR(p.nascimento))}
            {linha('Sexo', { F: 'Feminino', M: 'Masculino', O: 'Outro' }[p.sexo ?? ''] ?? '')}
            {linha('Telefone', p.telefone)}
            {linha('WhatsApp', p.whatsapp)}
            {linha('Aceita WhatsApp', p.whatsapp_optin ? 'Sim' : 'Não')}
            {linha('E-mail', p.email)}
            <div className="span2">{linha('Endereço', p.endereco)}</div>
            {p.responsavel_nome && linha('Responsável', `${p.responsavel_nome} ${p.responsavel_cpf ?? ''}`)}
            <div style={{ gridColumn: '1 / -1' }}>{linha('Observações', p.observacoes)}</div>
            <div className="suave pequeno" style={{ gridColumn: '1 / -1' }}>
              Cadastrado em {dataHoraBR(p.criado_em.replace(' ', 'T'))} · atualizado em{' '}
              {dataHoraBR(p.atualizado_em.replace(' ', 'T'))}
            </div>
          </div>
        </div>
      )}

      {aba === 'anamnese' && (
        <AnamneseForm
          anterior={anamnese}
          aoSalvar={async (r) => {
            setAnamnese(await api.salvarAnamnese(p.id, r))
          }}
        />
      )}

      {aba === 'odontograma' && (
        <Odontograma pacienteId={p.id} idade={p.nascimento ? Number(idade(p.nascimento).split(' ')[0]) : null} />
      )}
      {aba === 'evolucao' && <Evolucoes pacienteId={p.id} />}
      {aba === 'orcamentos' && <Orcamentos paciente={p} />}
      {aba === 'documentos' && <Documentos paciente={p} alergias={anamnese?.alertas ?? null} />}
      {aba === 'anexos' && <Anexos pacienteId={p.id} />}

      {aba === 'consultas' && (
        <div className="cartao" style={{ padding: 0 }}>
          <table className="tabela">
            <thead>
              <tr>
                <th>Data</th>
                <th>Tipo</th>
                <th>Situação</th>
                <th>Observação</th>
              </tr>
            </thead>
            <tbody>
              {consultas.map((c) => (
                <tr key={c.id}>
                  <td>{dataHoraBR(c.inicio)}</td>
                  <td style={{ textTransform: 'capitalize' }}>{c.tipo}</td>
                  <td>{STATUS_AGENDAMENTO.find((s) => s.valor === c.status)?.rotulo}</td>
                  <td>{c.observacao}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {consultas.length === 0 && <div className="vazio">Nenhuma consulta registrada.</div>}
        </div>
      )}

      {editando && (
        <PacienteForm
          paciente={p}
          aoFechar={() => setEditando(false)}
          aoSalvar={(novo) => {
            setP(novo)
            setEditando(false)
          }}
        />
      )}
    </>
  )
}

function AnamneseForm(props: { anterior: Anamnese | null; aoSalvar: (r: AnamneseRespostas) => Promise<void> }) {
  const [r, setR] = useState<AnamneseRespostas>(props.anterior?.respostas ?? {})
  const [msg, setMsg] = useState('')

  useEffect(() => setR(props.anterior?.respostas ?? {}), [props.anterior?.id])

  const alterar = (id: string, parte: Partial<AnamneseRespostas[string]>): void => {
    setMsg('')
    setR({ ...r, [id]: { ...(r[id] ?? { resposta: '' }), ...parte } })
  }
  const alertas = calcularAlertas(r)

  return (
    <div className="cartao">
      <div className="linha entre">
        <div className="suave pequeno">
          {props.anterior
            ? `Última atualização: ${dataHoraBR(props.anterior.criada_em.replace(' ', 'T'))}. Cada atualização fica guardada no histórico.`
            : 'Anamnese ainda não preenchida.'}
        </div>
        {alertas && <span className="selo alerta">{alertas}</span>}
      </div>
      {PERGUNTAS_ANAMNESE.map((q) => {
        const resp = r[q.id]?.resposta ?? ''
        return (
          <div className="pergunta" key={q.id}>
            <div>{q.texto}</div>
            <div className="btn-grupo">
              <button className={`btn pequeno ${resp === 'sim' ? 'sel' : ''}`} onClick={() => alterar(q.id, { resposta: 'sim' })}>
                Sim
              </button>
              <button className={`btn pequeno ${resp === 'nao' ? 'sel' : ''}`} onClick={() => alterar(q.id, { resposta: 'nao' })}>
                Não
              </button>
            </div>
            {q.pedeDetalhe && (resp === 'sim' || q.id === 'outros') && (
              <input
                className="detalhe"
                placeholder="Detalhe"
                value={r[q.id]?.detalhe ?? ''}
                onChange={(e) => alterar(q.id, { detalhe: e.target.value })}
              />
            )}
          </div>
        )
      })}
      <div className="linha" style={{ marginTop: 16, justifyContent: 'flex-end' }}>
        {msg && <span className="ok">{msg}</span>}
        <button
          className="btn primario"
          onClick={async () => {
            await props.aoSalvar(r)
            setMsg('Anamnese salva.')
          }}
        >
          Salvar anamnese
        </button>
      </div>
      <p className="suave pequeno" style={{ marginBottom: 0 }}>
        Imprima e peça a assinatura do paciente: o app ainda não tem certificação para dispensar o papel.
      </p>
    </div>
  )
}
