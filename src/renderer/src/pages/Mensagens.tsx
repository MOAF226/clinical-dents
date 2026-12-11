import { useEffect, useState } from 'react'
import type { CentralMensagens, Configuracoes, EstadoAgendaOnline, ItemMensagem, SolicitacaoOnline } from '@shared/types'
import { ROTULOS_MENSAGEM, linkEnvio, preencher } from '@shared/mensagens'
import { api } from '../lib/api'
import { dataBR, dataHoraBR } from '../lib/formato'
import { confirmarPedidoNoWhatsApp, enviarNoWhatsApp } from '../lib/online'

type Tipo = ItemMensagem['tipo']
type Aba = Tipo | 'online'

export function Mensagens(props: { abrirPaciente: (id: number) => void }) {
  const [cfg, setCfg] = useState<Configuracoes | null>(null)
  const [central, setCentral] = useState<CentralMensagens | null>(null)
  const [data, setData] = useState<string | undefined>()
  const [aba, setAba] = useState<Aba | null>(null)
  const [erro, setErro] = useState('')
  const [dica, setDica] = useState('')
  const [pedidos, setPedidos] = useState<SolicitacaoOnline[]>([])

  async function carregar(d = data): Promise<void> {
    const [c, m, p] = await Promise.all([api.configuracoes(), api.centralMensagens(d), api.solicitacoesOnline()])
    setCfg(c)
    setCentral(m)
    setPedidos(p)
    setAba((a) => a ?? (p.some((x) => x.status === 'nova') ? 'online' : 'confirmacao'))
  }
  useEffect(() => {
    carregar()
  }, [data])
  useEffect(() => api.aoAviso('agenda-online:novas', () => void carregar()), [data])

  if (!cfg || !central || !aba) return null

  const listas: Record<Tipo, ItemMensagem[]> = {
    confirmacao: central.confirmacoes,
    aniversario: central.aniversarios,
    retorno: central.retornos,
    cobranca: central.cobrancas,
    pos_consulta: central.pos_consultas
  }
  const pendentes = (t: Aba): number =>
    t === 'online' ? pedidos.filter((p) => p.status === 'nova').length : listas[t].filter((i) => !i.enviada_em).length

  async function enviar(i: ItemMensagem, texto: string): Promise<void> {
    setErro('')
    setDica('')
    if (!linkEnvio(cfg!.whatsapp_modo, i.telefone, 'x')) return setErro(`${i.paciente_nome} não tem WhatsApp ou telefone válido no cadastro.`)
    try {
      const r = await enviarNoWhatsApp({
        modo: cfg!.whatsapp_modo,
        telefone: i.telefone,
        tipo: i.tipo,
        texto,
        dados: i.dados,
        agendamentoId: i.agendamento_id
      })
      setDica(r.aviso)
      await api.registrarMensagem(i.paciente_id, i.tipo, i.referencia, r.texto)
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
        {(['online', 'confirmacao', 'pos_consulta', 'aniversario', 'retorno', 'cobranca'] as Aba[]).map((t) => (
          <button key={t} className={aba === t ? 'ativo' : ''} onClick={() => setAba(t)}>
            {t === 'online' ? 'Pedidos do site' : ROTULOS_MENSAGEM[t]} {pendentes(t) > 0 && <span className="selo">{pendentes(t)}</span>}
          </button>
        ))}
      </div>

      {erro && (
        <div className="erro" style={{ marginBottom: 12 }}>
          {erro}
        </div>
      )}
      {dica && (
        <div className="dica-card" style={{ marginBottom: 12 }}>
          {dica}
        </div>
      )}

      {aba === 'confirmacao' && (
        <div className="linha" style={{ marginBottom: 12 }}>
          <span className="suave">Consultas de</span>
          <input type="date" value={central.data_confirmacao} onChange={(e) => setData(e.target.value || undefined)} />
          <span className="suave pequeno">(o padrão é o próximo dia de atendimento)</span>
        </div>
      )}
      {aba === 'pos_consulta' && (
        <p className="suave pequeno" style={{ marginTop: 0 }}>
          Pacientes atendidos hoje e ontem (consulta marcada como atendida na agenda).
        </p>
      )}
      {aba === 'retorno' && (
        <p className="suave pequeno" style={{ marginTop: 0 }}>
          Pacientes atendidos há mais de {cfg.retorno_meses} meses e sem consulta marcada. O prazo muda em Configurações.
        </p>
      )}

      {aba === 'online' && (
        <PedidosOnline cfg={cfg} pedidos={pedidos} recarregar={() => carregar()} setErro={setErro} setDica={setDica} abrirPaciente={props.abrirPaciente} />
      )}

      {aba !== 'online' && (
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
                pos_consulta: 'Ninguém atendido hoje ou ontem.',
                cobranca: 'Nenhuma parcela em atraso.'
              }[aba]
            }
          </div>
        )}
      </div>
      )}
    </>
  )
}

function PedidosOnline(props: {
  cfg: Configuracoes
  pedidos: SolicitacaoOnline[]
  recarregar: () => void
  setErro: (e: string) => void
  setDica: (e: string) => void
  abrirPaciente: (id: number) => void
}) {
  const [estado, setEstado] = useState<EstadoAgendaOnline | null>(null)
  const [ocupado, setOcupado] = useState<number | null>(null)
  const [atualizando, setAtualizando] = useState(false)
  useEffect(() => {
    api.agendaOnline.estado().then(setEstado)
  }, [props.pedidos])

  async function atualizar(): Promise<void> {
    setAtualizando(true)
    try {
      setEstado(await api.agendaOnline.sincronizar())
      props.recarregar()
    } finally {
      setAtualizando(false)
    }
  }

  async function confirmar(p: SolicitacaoOnline): Promise<void> {
    props.setErro('')
    setOcupado(p.id)
    try {
      props.setDica(await confirmarPedidoNoWhatsApp(p.id, p.paciente_id!, p.telefone, p.agendamento_id))
      props.recarregar()
    } catch (e) {
      props.setErro((e as Error).message)
    } finally {
      setOcupado(null)
    }
  }

  async function responder(p: SolicitacaoOnline, aceitar: boolean): Promise<void> {
    props.setErro('')
    setOcupado(p.id)
    try {
      const dados = await api.dadosRespostaOnline(p.id)
      const texto = preencher(props.cfg.mensagens[aceitar ? 'online_aceito' : 'online_recusado'], dados)
      if (aceitar) {
        const r = await api.aceitarSolicitacao(p.id)
        const env = await enviarNoWhatsApp({
          modo: props.cfg.whatsapp_modo,
          telefone: p.telefone,
          tipo: 'online_aceito',
          texto,
          dados,
          agendamentoId: r.agendamento_id
        })
        props.setDica(env.aviso)
        await api.registrarMensagem(r.paciente_id, 'online_aceito', `pedido-${p.id}`, env.texto)
        await api.marcarPedidoVisto(p.id)
      } else {
        await api.recusarSolicitacao(p.id)
        const url = linkEnvio(props.cfg.whatsapp_modo, p.telefone, texto)
        if (url) await api.abrirWhatsApp(url)
      }
      props.recarregar()
    } catch (e) {
      props.setErro((e as Error).message)
    } finally {
      setOcupado(null)
    }
  }

  const fmtTel = (d: string): string =>
    d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : d
  const diaSemana = (iso: string): string =>
    ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][new Date(`${iso.slice(0, 10)}T12:00`).getDay()]

  return (
    <>
      <div className="linha" style={{ marginBottom: 12, justifyContent: 'space-between' }}>
        <span className="suave pequeno">
          {!estado?.url
            ? 'O link de agendamento ainda não foi configurado (Configurações › Agendamento online).'
            : !estado.ativo
              ? 'O link está pausado: a página não mostra horários. Ative em Configurações.'
              : estado.erro
                ? <span style={{ color: 'var(--vermelho, #c2413a)' }}>Não foi possível falar com a página: {estado.erro}</span>
                : estado.ultima_sincronizacao
                  ? `Página atualizada às ${new Date(estado.ultima_sincronizacao).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}. Confere pedidos novos a cada 2 minutos.`
                  : 'Conectando à página…'}
        </span>
        {estado?.url && (
          <button className="btn pequeno" disabled={atualizando} onClick={atualizar}>
            {atualizando ? 'Atualizando…' : 'Atualizar agora'}
          </button>
        )}
      </div>
      <div className="cartao" style={{ padding: 0 }}>
        {props.pedidos.map((p) => (
          <div key={p.id} className={`msg-linha ${p.status === 'recusada' || p.avisado_em || p.agendamento_status === 'cancelado' ? 'enviada' : ''}`}>
            <div className="msg-quem">
              <div className="msg-hora" style={{ textAlign: 'center', lineHeight: 1.2 }}>
                {p.inicio.slice(11, 16)}
                <div className="pequeno suave">
                  {diaSemana(p.inicio)} {p.inicio.slice(8, 10)}/{p.inicio.slice(5, 7)}
                </div>
              </div>
              <div>
                <b>{p.nome}</b>
                {p.status === 'aceita' && !p.visto && <span className="ponto-novo" title="Novo: ainda não aberto" />}
                <div className="suave pequeno">{fmtTel(p.telefone)}</div>
              </div>
            </div>
            <div className="msg-texto">
              <div className="pequeno">
                Avaliação{p.profissional_nome ? ` com ${p.profissional_nome}` : ' · sem preferência de dentista'}
              </div>
              {p.observacao && <div className="pequeno suave">“{p.observacao}”</div>}
              <div style={{ marginTop: 4, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {p.status === 'nova' &&
                  (p.paciente_existente ? (
                    <span className="selo verde" title="Mesmo telefone de um paciente cadastrado">
                      Já é paciente: {p.paciente_existente.nome}
                    </span>
                  ) : (
                    <span className="selo">Paciente novo (cadastro simples ao aceitar)</span>
                  ))}
                {p.conflito && <span className="selo alerta">Horário ocupado antes de chegar: {p.conflito}</span>}
                {p.status === 'nova' && !p.conflito && <span className="selo alerta">Ainda não está na agenda</span>}
                <span className="pequeno suave">pedido em {new Date(p.criado_em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
              </div>
            </div>
            <div className="msg-acoes">
              {p.status === 'nova' ? (
                <>
                  <button className="btn pequeno primario" disabled={!!p.conflito || ocupado === p.id} onClick={() => responder(p, true)}
                    title="Marca a avaliação na agenda e abre o WhatsApp com a confirmação">
                    Marcar e avisar
                  </button>
                  <button className="btn pequeno" disabled={ocupado === p.id} onClick={() => responder(p, false)}
                    title="Abre o WhatsApp perguntando outro horário">
                    Pedir outro horário
                  </button>
                </>
              ) : p.status === 'aceita' ? (
                <>
                  {p.agendamento_status === 'cancelado' ? (
                    <span className="selo">Consulta cancelada</span>
                  ) : p.avisado_em ? (
                    <span className="selo verde">Confirmação enviada {dataHoraBR(p.avisado_em.replace(' ', 'T')).slice(0, 16)}</span>
                  ) : (
                    <span className="selo verde">Já está na agenda</span>
                  )}
                  {p.agendamento_status !== 'cancelado' && (
                    <button className={`btn pequeno ${p.avisado_em ? '' : 'primario'}`} disabled={ocupado === p.id} onClick={() => confirmar(p)}
                      title="Abre o WhatsApp com a mensagem de confirmação">
                      {p.avisado_em ? 'Reenviar' : 'Confirmar no WhatsApp'}
                    </button>
                  )}
                  {p.paciente_id && (
                    <button className="btn pequeno" onClick={() => props.abrirPaciente(p.paciente_id!)}>
                      Ver paciente
                    </button>
                  )}
                </>
              ) : (
                <span className="selo">Outro horário pedido</span>
              )}
            </div>
          </div>
        ))}
        {props.pedidos.length === 0 && <div className="vazio">Nenhum pedido pelo site nos últimos 30 dias.</div>}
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
        {i.resposta_link === 'remarcar' && <span className="selo alerta">Pediu para remarcar pelo link</span>}
        {i.resposta_link === 'confirmar' && i.status === 'confirmado' && <span className="selo verde">Confirmou pelo link</span>}
        {i.tipo === 'confirmacao' && (
          <button className={`btn pequeno ${i.status === 'confirmado' ? 'sel-verde' : ''}`} onClick={props.aoConfirmar} title="Marca a consulta como confirmada na agenda">
            {i.status === 'confirmado' ? '✓ Confirmada' : 'Paciente confirmou'}
          </button>
        )}
      </div>
    </div>
  )
}
