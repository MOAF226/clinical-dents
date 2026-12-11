import { COM_LINK, aplicarLink, cardPara, linkEnvio, preencher, type ModoWhatsApp } from '@shared/mensagens'
import { api } from './api'

export const DICA_CARD = 'O card já está copiado: na conversa, aperte Ctrl+V para colar a imagem e depois Enter.'

/**
 * Abre o WhatsApp com a mensagem pronta. Antes, pede o link de Confirmar / Remarcar / Cancelar
 * (confirmações) e copia o card da mensagem para colar na conversa.
 * Devolve o texto enviado e um aviso para mostrar na tela (dica do Ctrl+V ou problema com o link).
 */
export async function enviarNoWhatsApp(o: {
  modo: ModoWhatsApp
  telefone: string | null | undefined
  tipo: string
  texto: string
  dados: Record<string, string>
  agendamentoId?: number | null
}): Promise<{ texto: string; aviso: string }> {
  if (!linkEnvio(o.modo, o.telefone, 'x')) throw new Error('Este paciente não tem um WhatsApp válido no cadastro.')
  let link: string | null = null
  let avisoLink = ''
  if (COM_LINK.has(o.tipo) && o.agendamentoId) {
    const r = await api.linkConfirmacao(o.agendamentoId, o.tipo)
    link = r.link
    avisoLink = r.aviso ?? ''
  }
  const texto = aplicarLink(o.texto, link)
  const card = cardPara(o.tipo, o.dados, !!link)
  let copiado = false
  if (card) {
    try {
      copiado = await api.copiarCard(card)
    } catch {
      copiado = false
    }
  }
  await api.abrirWhatsApp(linkEnvio(o.modo, o.telefone, texto)!)
  return { texto, aviso: [copiado ? DICA_CARD : '', avisoLink].filter(Boolean).join(' ') }
}

/** Abre o WhatsApp com a confirmação de quem agendou pelo site e registra o envio. */
export async function confirmarPedidoNoWhatsApp(
  pedidoId: number,
  pacienteId: number,
  telefone: string | null | undefined,
  agendamentoId: number | null | undefined
): Promise<string> {
  const [cfg, dados] = await Promise.all([api.configuracoes(), api.dadosRespostaOnline(pedidoId)])
  const r = await enviarNoWhatsApp({
    modo: cfg.whatsapp_modo,
    telefone,
    tipo: 'online_aceito',
    texto: preencher(cfg.mensagens.online_aceito, dados),
    dados,
    agendamentoId
  })
  await api.registrarMensagem(pacienteId, 'online_aceito', `pedido-${pedidoId}`, r.texto)
  await api.marcarPedidoVisto(pedidoId)
  return r.aviso
}
