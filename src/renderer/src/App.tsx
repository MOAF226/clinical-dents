import { useEffect, useState } from 'react'
import type { EstadoApp, EstadoRede, UsuarioPublico } from '@shared/types'
import { ROTULO_PERFIL } from '@shared/types'
import { SessaoContexto } from './lib/sessao'
import { Usuarios } from './pages/Usuarios'
import { MinhaSenha } from './components/MinhaSenha'
import { Ajuda } from './components/Ajuda'
import { Novidades } from './components/Novidades'
import { AvisoAtualizacao } from './components/Atualizacao'
import { api } from './lib/api'
import { LOGO_SIMBOLO_BRANCO } from '@shared/marca'
import { Entrada } from './pages/Entrada'
import { Agenda } from './pages/Agenda'
import { Pacientes } from './pages/Pacientes'
import { PacienteDetalhe } from './pages/PacienteDetalhe'
import { Backup } from './pages/Backup'
import { Financeiro } from './pages/Financeiro'
import { Mensagens } from './pages/Mensagens'
import { Equipe } from './pages/Equipe'
import { Configuracoes } from './pages/Configuracoes'

export type Tela =
  | { nome: 'agenda' }
  | { nome: 'pacientes' }
  | { nome: 'paciente'; id: number }
  | { nome: 'financeiro' }
  | { nome: 'mensagens' }
  | { nome: 'equipe' }
  | { nome: 'backup' }
  | { nome: 'configuracoes' }
  | { nome: 'usuarios' }

const MINUTOS_BLOQUEIO = 15

export default function App() {
  const [estado, setEstado] = useState<EstadoApp | null>(null)
  const [tela, setTela] = useState<Tela>({ nome: 'agenda' })
  const [pendentes, setPendentes] = useState<{ total: number; resumo: string }>({ total: 0, resumo: '' })
  const [sessao, setSessao] = useState<UsuarioPublico | null>(null)
  const [trocandoSenha, setTrocandoSenha] = useState(false)
  const [rede, setRede] = useState<EstadoRede>({ modo: 'local' })
  const [tourPedido, setTourPedido] = useState<string | null>(null)

  useEffect(() => {
    if (estado !== 'aberto') return setSessao(null)
    api.sessao().then(setSessao)
    api.rede.estado().then(setRede)
    setTela({ nome: 'agenda' })
  }, [estado])

  useEffect(() => {
    api.estado().then(setEstado)
  }, [])

  // Bloqueio automático após 15 minutos sem uso (LGPD: proteger o prontuário).
  useEffect(() => {
    if (estado !== 'aberto') return
    let timer = window.setTimeout(bloquear, MINUTOS_BLOQUEIO * 60_000)
    const reiniciar = (): void => {
      window.clearTimeout(timer)
      timer = window.setTimeout(bloquear, MINUTOS_BLOQUEIO * 60_000)
    }
    const eventos = ['mousemove', 'keydown', 'mousedown', 'wheel']
    eventos.forEach((ev) => window.addEventListener(ev, reiniciar))
    return () => {
      window.clearTimeout(timer)
      eventos.forEach((ev) => window.removeEventListener(ev, reiniciar))
    }
  }, [estado])

  // Aviso de mensagens pendentes: atualiza ao abrir, ao trocar de tela e a cada 5 minutos.
  useEffect(() => {
    if (estado !== 'aberto') return
    let vivo = true
    const atualizar = async (): Promise<void> => {
      try {
        const [c, pedidos] = await Promise.all([api.centralMensagens(), api.solicitacoesOnline(true)])
        const n = (l: { enviada_em: string | null }[]): number => l.filter((i) => !i.enviada_em).length
        const partes: [number, string, string][] = [
          [pedidos.length, 'agendamento pelo site para confirmar', 'agendamentos pelo site para confirmar'],
          [n(c.confirmacoes), 'confirmação', 'confirmações'],
          [n(c.aniversarios), 'aniversariante', 'aniversariantes'],
          [n(c.retornos), 'retorno', 'retornos'],
          [n(c.cobrancas), 'parcela em atraso', 'parcelas em atraso']
        ]
        const resumo = partes
          .filter(([q]) => q > 0)
          .map(([q, um, varios]) => `${q} ${q === 1 ? um : varios}`)
          .join(', ')
        if (!vivo) return
        setPendentes({ total: partes.reduce((s, [q]) => s + q, 0), resumo })
        avisarWindows(n(c.aniversarios), n(c.confirmacoes))
      } catch {
        /* bloqueado no meio da consulta */
      }
    }
    atualizar()
    const t = window.setInterval(atualizar, 5 * 60_000)
    const sairNovas = api.aoAviso('agenda-online:novas', () => void atualizar())
    return () => {
      vivo = false
      window.clearInterval(t)
      sairNovas()
    }
  }, [estado, tela.nome])

  // Clique na notificação do Windows leva para a tela indicada.
  // 'bloquear': a central encerrou a entrada deste computador, ou a janela da central foi escondida.
  useEffect(
    () =>
      api.aoAviso('navegar', (nome) => {
        if (nome === 'bloquear') void api.estado().then(setEstado)
        else setTela({ nome } as Tela)
      }),
    []
  )

  async function bloquear(): Promise<void> {
    setEstado(await api.bloquear())
  }

  if (!estado) return null
  if (estado !== 'aberto') return <Entrada estado={estado} aoEntrar={setEstado} />
  if (!sessao) return null
  const gestor = sessao.perfil !== 'secretaria'

  const item = (nome: Tela['nome'], rotulo: string, icone: string) => (
    <button
      className={`item ${tela.nome === nome || (nome === 'pacientes' && tela.nome === 'paciente') ? 'ativo' : ''}`}
      onClick={() => setTela({ nome } as Tela)}
    >
      <span aria-hidden>{icone}</span>
      {rotulo}
      {nome === 'mensagens' && pendentes.total > 0 && (
        <span className="badge" title={`Para enviar: ${pendentes.resumo}`}>
          {pendentes.total > 99 ? '99+' : pendentes.total}
        </span>
      )}
    </button>
  )

  return (
    <SessaoContexto.Provider value={sessao}>
    <div className="app">
      <nav className="lateral">
        <div className="marca">
          <img src={LOGO_SIMBOLO_BRANCO} alt="" />
          <div>
            Clinical Dents
            <small>Gestão do consultório</small>
          </div>
        </div>
        {item('agenda', 'Agenda', '📅')}
        {item('pacientes', 'Pacientes', '👤')}
        {item('mensagens', 'Mensagens', '💬')}
        {item('financeiro', 'Financeiro', '💰')}
        {gestor && item('equipe', 'Equipe', '🩺')}
        {gestor && rede.modo !== 'cliente' && item('backup', 'Backup', '💾')}
        {gestor && item('usuarios', 'Usuários', '👥')}
        {gestor && item('configuracoes', 'Configurações', '⚙️')}
        <div className="rodape">
          <AvisoAtualizacao />
          {rede.modo === 'cliente' && (
            <div className="selo-rede" title={`Os dados ficam no computador ${rede.central.nome} (${rede.central.endereco}).`}>
              <span className="luz" /> Usando os dados da recepção
            </div>
          )}
          {rede.modo === 'servidor' && (
            <div className="selo-rede" title="Os outros computadores do consultório usam os dados deste.">
              <span className={`luz ${rede.servidor.ativo ? '' : 'apagada'}`} /> Central do consultório
            </div>
          )}
          <button className="item usuario-atual" onClick={() => setTrocandoSenha(true)} title="Trocar minha senha">
            <span className="avatar">{sessao.nome.replace(/^(dr|dra)\.?\s+/i, '').charAt(0).toUpperCase()}</span>
            <span>
              {sessao.nome}
              <small>{ROTULO_PERFIL[sessao.perfil]}</small>
            </span>
          </button>
          <button className="item" onClick={bloquear}>
            <span aria-hidden>🔒</span>
            Sair / bloquear
          </button>
        </div>
      </nav>
      <main className="conteudo">
        {pendentes.total > 0 && tela.nome !== 'mensagens' && (
          <button className="barra-aviso" onClick={() => setTela({ nome: 'mensagens' })}>
            <span aria-hidden>🔔</span> Para responder hoje: {pendentes.resumo}. <u>Abrir</u>
          </button>
        )}
        {tela.nome === 'agenda' && <Agenda abrirPaciente={(id) => setTela({ nome: 'paciente', id })} />}
        {tela.nome === 'pacientes' && <Pacientes abrirPaciente={(id) => setTela({ nome: 'paciente', id })} />}
        {tela.nome === 'paciente' && (
          <PacienteDetalhe id={tela.id} voltar={() => setTela({ nome: 'pacientes' })} />
        )}
        {tela.nome === 'mensagens' && <Mensagens abrirPaciente={(id) => setTela({ nome: 'paciente', id })} />}
        {tela.nome === 'financeiro' && <Financeiro abrirPaciente={(id) => setTela({ nome: 'paciente', id })} />}
        {tela.nome === 'equipe' && gestor && <Equipe />}
        {tela.nome === 'backup' && gestor && rede.modo !== 'cliente' && <Backup aoRestaurar={setEstado} />}
        {tela.nome === 'configuracoes' && gestor && <Configuracoes aoMudarRede={setRede} aoSairDaRede={setEstado} />}
        {tela.nome === 'usuarios' && gestor && <Usuarios />}
      </main>
      {trocandoSenha && <MinhaSenha aoFechar={() => setTrocandoSenha(false)} />}
      <Ajuda key={sessao.id} irPara={setTela} tourPedido={tourPedido} aoIniciarTour={() => setTourPedido(null)} />
      <Novidades key={`n${sessao.id}`} aoMostrarTour={setTourPedido} />
    </div>
    </SessaoContexto.Provider>
  )
}

/** Notificação do Windows uma vez por dia, ao abrir o sistema, se houver aniversariante ou confirmação pendente. */
function avisarWindows(aniversarios: number, confirmacoes: number): void {
  const hoje = new Date().toDateString()
  if (localStorage.getItem('aviso-dia') === hoje || (!aniversarios && !confirmacoes)) return
  localStorage.setItem('aviso-dia', hoje)
  const partes = [
    aniversarios && `${aniversarios} aniversariante${aniversarios > 1 ? 's' : ''} hoje`,
    confirmacoes && `${confirmacoes} consulta${confirmacoes > 1 ? 's' : ''} para confirmar`
  ].filter(Boolean)
  try {
    new Notification('Clinical Dents', { body: partes.join(' · '), silent: true })
  } catch {
    /* notificações desativadas no Windows */
  }
}
