import { useEffect, useState } from 'react'
import type { CentralMensagens, Configuracoes, ItemMensagem } from '@shared/types'
import { ROTULOS_MENSAGEM, linkEnvio, preencher, type TipoMensagem } from '@shared/mensagens'
import { api } from '../lib/api'
import { dataBR, dataHoraBR } from '../lib/formato'

type Aba = TipoMensagem

export function Mensagens(props: { abrirPaciente: (id: number) => void }) {
  const [cfg, setCfg] = useState<Configuracoes | null>(null)
  const [central, setCentral] = useState<CentralMensagens | null>(null)
  const [data, setData] = useState<string | undefined>()
  const [aba, setAba] = useState<Aba>('confirmacao')
  const [erro, setErro] = useState('')

  async function carregar(d = data): Promise<void> {
    const [c, m] = await Promise.all([api.configuracoes(), api.centralMensagens(d)])
    setCfg(c)
    setCentral(m)
  }
  useEffect(() => {
    carregar()
  }, [data])

  if (!cfg || !central) return null

  const listas: Record<Aba, ItemMensagem[]> = {
    confirmacao: central.confirmacoes,
    aniversario: central.aniversarios,
    retorno: central.retornos,
    cobranca: central.cobrancas
  }
  const pendentes = (t: Aba): number => listas[t].filter((i) => !i.enviada_em).length

  async function enviar(i: ItemMensagem, texto: string): Promise<void> {
    setErro('')
    const url = linkEnvio(cfg!.whatsapp_modo, i.telefone, texto)
    if (!url) return setErro(`${i.paciente_nome} não tem WhatsApp ou telefone válido no cadastro.`)
    try {
      await api.abrirWhatsApp(url)
      await api.registrarMensagem(i.paciente_id, i.tipo, i.referencia, texto)
      carregar()
    } catch (e) {
      setErro((e as Error).message)
    }
  }

  async function confirmar(i: ItemMensagem): Promise<void> {
    if (!i.agendamento_id) return
    await api.mudarStatus(i.agendamento_id, i.status === 'confirmado' ? 'agendado' : 'confirmado')
    carregar()
  }

  return (
    <>
      <div className="cabecalho">
        <div>
          <h1>Mensagens</h1>
          <div className="suave">
            Cada mensagem abre no {cfg.whatsapp_modo === 'app' ? 'aplicativo do WhatsApp' : 'WhatsApp Web'} já escrita: é só conferir e apertar enviar.
          </div>
        </div>
      </div>

      <div className="abas">
        {(['confirmacao', 'aniversario', 'retorno', 'cobranca'] as Aba[]).map((t) => (
          <button key={t} className={aba === t ? 'ativo' : ''} onClick={() => setAba(t)}>
            {ROTULOS_MENSAGEM[t]} {pendentes(t) > 0 && <span className="selo">{pendentes(t)}</span>}
          </button>
        ))}
      </div>

      {erro && (
        <div className="erro" style={{ marginBottom: 12 }}>
          {erro}
        </div>
      )}

      {aba === 'confirmacao' && (
        <div className="linha" style={{ marginBottom: 12 }}>
          <span className="suave">Consultas de</span>
          <input type="date" value={central.data_confirmacao} onChange={(e) => setData(e.target.value || undefined)} />
          <span className="suave pequeno">(o padrão é o próximo dia de atendimento)</span>
        </div>
      )}
      {aba === 'retorno' && (
        <p className="suave pequeno" style={{ marginTop: 0 }}>
          Pacientes atendidos há mais de {cfg.retorno_meses} meses e sem consulta marcada. O prazo muda em Configurações.
        </p>
      )}

      <div className="cartao" style={{ padding: 0 }}>
        {listas[aba].map((i) => (
          <LinhaMensagem
            key={i.referencia}
            item={i}
            modelo={cfg.mensagens[i.tipo]}
            aoEnviar={(t) => enviar(i, t)}
            aoConfirmar={() => confirmar(i)}
            abrirPaciente={() => props.abrirPaciente(i.paciente_id)}
          />
        ))}
        {listas[aba].length === 0 && (
          <div className="vazio">
            {
              {
                confirmacao: `Nenhuma consulta marcada para ${dataBR(central.data_confirmacao)}.`,
                aniversario: 'Nenhum aniversariante hoje.',
                retorno: 'Ninguém precisando de retorno agora.',
                cobranca: 'Nenhuma parcela em atraso.'
              }[aba]
            }
          </div>
        )}
      </div>
    </>
  )
}

function LinhaMensagem(props: {
  item: ItemMensagem
  modelo: string
  aoEnviar: (texto: string) => void
  aoConfirmar: () => void
  abrirPaciente: () => void
}) {
  const i = props.item
  const [texto, setTexto] = useState(preencher(props.modelo, i.dados))
  const [editando, setEditando] = useState(false)
  useEffect(() => setTexto(preencher(props.modelo, i.dados)), [props.modelo, i.referencia])

  return (
    <div className={`msg-linha ${i.enviada_em ? 'enviada' : ''}`}>
      <div className="msg-quem">
        {i.dados.hora && <div className="msg-hora">{i.dados.hora}</div>}
        <div>
          <a href="#" onClick={(e) => (e.preventDefault(), props.abrirPaciente())}>
            <b>{i.paciente_nome}</b>
          </a>
          <div className="suave pequeno">
            {i.telefone || <span className="selo alerta">sem telefone</span>}
            {!i.optin && i.telefone && (
              <span className="selo alerta" style={{ marginLeft: 6 }} title="O paciente não marcou que aceita mensagens no cadastro">
                sem autorização
              </span>
            )}
          </div>
        </div>
      </div>
      <div className="msg-texto">
        {editando ? (
          <textarea autoFocus value={texto} onChange={(e) => setTexto(e.target.value)} onBlur={() => setEditando(false)} style={{ width: '100%' }} />
        ) : (
          <div className="balao" onClick={() => setEditando(true)} title="Clique para editar só esta mensagem">
            {texto}
          </div>
        )}
      </div>
      <div className="msg-acoes">
        {i.enviada_em && <span className="selo verde">Enviada {dataHoraBR(i.enviada_em.replace(' ', 'T')).slice(0, 16)}</span>}
        <button className={`btn pequeno ${i.enviada_em ? '' : 'primario'}`} disabled={!i.telefone} onClick={() => props.aoEnviar(texto)}>
          {i.enviada_em ? 'Reenviar' : 'Enviar no WhatsApp'}
        </button>
        {i.tipo === 'confirmacao' && (
          <button className={`btn pequeno ${i.status === 'confirmado' ? 'sel-verde' : ''}`} onClick={props.aoConfirmar} title="Marca a consulta como confirmada na agenda">
            {i.status === 'confirmado' ? '✓ Confirmada' : 'Paciente confirmou'}
          </button>
        )}
      </div>
    </div>
  )
}
