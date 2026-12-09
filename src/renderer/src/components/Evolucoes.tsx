import { useEffect, useState } from 'react'
import type { Evolucao } from '@shared/types'
import { rotuloFaces } from '@shared/odonto'
import { api } from '../lib/api'
import { dataBR, dataHoraBR, dataISO } from '../lib/formato'

export function Evolucoes(props: { pacienteId: number }) {
  const [lista, setLista] = useState<Evolucao[]>([])
  const [alteradas, setAlteradas] = useState<number[]>([])
  const [texto, setTexto] = useState('')
  const [rascunhoId, setRascunhoId] = useState<number | undefined>()
  const [adendo, setAdendo] = useState<{ id: number; texto: string } | null>(null)
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null)

  async function carregar(): Promise<void> {
    const [l, alt] = await Promise.all([api.evolucoes(props.pacienteId), api.verificarEvolucoes(props.pacienteId)])
    setLista(l)
    setAlteradas(alt)
    const r = l.find((e) => !e.finalizada_em)
    setRascunhoId(r?.id)
    setTexto(r?.texto ?? '')
  }
  useEffect(() => {
    carregar()
  }, [props.pacienteId])

  async function salvar(): Promise<number | undefined> {
    if (!texto.trim()) return undefined
    const e = await api.salvarRascunho(props.pacienteId, texto, rascunhoId)
    setRascunhoId(e.id)
    return e.id
  }

  async function finalizar(): Promise<void> {
    setMsg(null)
    if (!texto.trim()) return setMsg({ tipo: 'erro', texto: 'Escreva a evolução antes de finalizar.' })
    if (!window.confirm('Depois de finalizada, a evolução não pode mais ser alterada (só com adendo). Finalizar?')) return
    try {
      const id = await salvar()
      if (id) await api.finalizarEvolucao(id)
      setMsg({ tipo: 'ok', texto: 'Evolução finalizada.' })
      await carregar()
    } catch (e) {
      setMsg({ tipo: 'erro', texto: (e as Error).message })
    }
  }

  async function inserirRealizadosHoje(): Promise<void> {
    const hoje = dataISO(new Date())
    const itens = (await api.odontograma(props.pacienteId)).filter(
      (i) => i.situacao === 'realizado' && i.realizado_em?.startsWith(hoje)
    )
    if (!itens.length) return setMsg({ tipo: 'erro', texto: 'Nenhum procedimento marcado como realizado hoje no odontograma.' })
    const linhas = itens.map((i) => {
      const onde = i.dente ? `dente ${i.dente}${i.faces ? ` (${rotuloFaces(i.dente, i.faces)})` : ''}` : 'geral'
      return `- ${i.procedimento_nome ?? i.condicao}: ${onde}${i.observacao ? `. ${i.observacao}` : ''}`
    })
    setTexto((t) => (t.trim() ? `${t.trimEnd()}\n` : '') + linhas.join('\n'))
  }

  const original = (id: number | null): Evolucao | undefined => lista.find((e) => e.id === id)
  // Cada evolução aparece com seus adendos logo abaixo, em ordem.
  const finalizadas = lista
    .filter((e) => e.finalizada_em && !e.adendo_de)
    .flatMap((e) => [
      e,
      ...lista.filter((a) => a.adendo_de === e.id).sort((a, b) => a.id - b.id)
    ])

  return (
    <>
      <div className="cartao">
        <div className="linha entre">
          <h3>Nova evolução · {dataBR(dataISO(new Date()))}</h3>
          <button className="btn pequeno" onClick={inserirRealizadosHoje}>
            Inserir procedimentos realizados hoje
          </button>
        </div>
        <textarea
          style={{ width: '100%', minHeight: 140, marginTop: 10 }}
          placeholder="Descreva o atendimento: queixa, procedimentos, materiais, orientações, próximo passo…"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onBlur={salvar}
        />
        <div className="linha" style={{ justifyContent: 'flex-end', marginTop: 8 }}>
          {msg && <span className={msg.tipo}>{msg.texto}</span>}
          {rascunhoId && <span className="suave pequeno">Rascunho salvo</span>}
          <button
            className="btn"
            onClick={async () => {
              await salvar()
              setMsg({ tipo: 'ok', texto: 'Rascunho salvo.' })
            }}
          >
            Salvar rascunho
          </button>
          <button className="btn primario" onClick={finalizar}>
            Finalizar
          </button>
        </div>
      </div>

      {alteradas.length > 0 && (
        <div className="erro" style={{ marginTop: 16 }}>
          Atenção: {alteradas.length} registro(s) foram alterados fora do sistema (a assinatura digital não confere).
        </div>
      )}

      <div className="cartao">
        <h3>Histórico</h3>
        {finalizadas.length === 0 && <div className="vazio">Nenhuma evolução finalizada.</div>}
        {finalizadas.map((e) => (
          <div key={e.id} style={{ borderTop: '1px solid var(--borda)', padding: '12px 0', marginLeft: e.adendo_de ? 24 : 0 }}>
            <div className="linha entre">
              <div className="suave pequeno">
                {e.adendo_de ? (
                  <span className="selo" style={{ marginRight: 6 }}>
                    Adendo à evolução de {dataBR(original(e.adendo_de)?.finalizada_em)}
                  </span>
                ) : null}
                {dataHoraBR(e.finalizada_em!.replace(' ', 'T'))}
                {alteradas.includes(e.id) && <span className="selo alerta" style={{ marginLeft: 6 }}>alterado</span>}
              </div>
              {!e.adendo_de && (
                <button className="btn pequeno" onClick={() => setAdendo({ id: e.id, texto: '' })}>
                  Adendo
                </button>
              )}
            </div>
            <div style={{ whiteSpace: 'pre-wrap', marginTop: 6 }}>{e.texto}</div>
            {adendo?.id === e.id && (
              <div style={{ marginTop: 8 }}>
                <textarea
                  autoFocus
                  style={{ width: '100%' }}
                  placeholder="Correção ou complemento (o registro original continua igual)"
                  value={adendo.texto}
                  onChange={(ev) => setAdendo({ ...adendo, texto: ev.target.value })}
                />
                <div className="linha" style={{ justifyContent: 'flex-end', marginTop: 6 }}>
                  <button className="btn pequeno" onClick={() => setAdendo(null)}>
                    Cancelar
                  </button>
                  <button
                    className="btn pequeno primario"
                    onClick={async () => {
                      try {
                        await api.criarAdendo(adendo.id, adendo.texto)
                        setAdendo(null)
                        carregar()
                      } catch (err) {
                        setMsg({ tipo: 'erro', texto: (err as Error).message })
                      }
                    }}
                  >
                    Salvar adendo
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </>
  )
}
