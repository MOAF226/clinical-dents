import { linkEnvio, preencher } from '@shared/mensagens'
import { api } from './api'

/** Abre o WhatsApp com a confirmação de quem agendou pelo site e registra o envio. */
export async function confirmarPedidoNoWhatsApp(pedidoId: number, pacienteId: number, telefone: string | null | undefined): Promise<void> {
  const [cfg, dados] = await Promise.all([api.configuracoes(), api.dadosRespostaOnline(pedidoId)])
  const texto = preencher(cfg.mensagens.online_aceito, dados)
  const url = linkEnvio(cfg.whatsapp_modo, telefone, texto)
  if (!url) throw new Error('Este paciente não tem um WhatsApp válido no cadastro.')
  await api.abrirWhatsApp(url)
  await api.registrarMensagem(pacienteId, 'online_aceito', `pedido-${pedidoId}`, texto)
  await api.marcarPedidoVisto(pedidoId)
}
