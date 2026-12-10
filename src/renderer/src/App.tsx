import { useEffect, useState } from 'react'
import type { EstadoApp } from '@shared/types'
import { api } from './lib/api'
import { Entrada } from './pages/Entrada'
import { Agenda } from './pages/Agenda'
import { Pacientes } from './pages/Pacientes'
import { PacienteDetalhe } from './pages/PacienteDetalhe'
import { Backup } from './pages/Backup'
import { Financeiro } from './pages/Financeiro'
import { Mensagens } from './pages/Mensagens'
import { Configuracoes } from './pages/Configuracoes'

export type Tela =
  | { nome: 'agenda' }
  | { nome: 'pacientes' }
  | { nome: 'paciente'; id: number }
  | { nome: 'financeiro' }
  | { nome: 'mensagens' }
  | { nome: 'backup' }
  | { nome: 'configuracoes' }

const MINUTOS_BLOQUEIO = 15

export default function App() {
  const [estado, setEstado] = useState<EstadoApp | null>(null)
  const [tela, setTela] = useState<Tela>({ nome: 'agenda' })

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

  async function bloquear(): Promise<void> {
    setEstado(await api.bloquear())
  }

  if (!estado) return null
  if (estado !== 'aberto') return <Entrada estado={estado} aoEntrar={setEstado} />

  const item = (nome: Tela['nome'], rotulo: string, icone: string) => (
    <button
      className={`item ${tela.nome === nome || (nome === 'pacientes' && tela.nome === 'paciente') ? 'ativo' : ''}`}
      onClick={() => setTela({ nome } as Tela)}
    >
      <span aria-hidden>{icone}</span>
      {rotulo}
    </button>
  )

  return (
    <div className="app">
      <nav className="lateral">
        <div className="marca">
          Clinical Dents
          <small>Gestão do consultório</small>
        </div>
        {item('agenda', 'Agenda', '📅')}
        {item('pacientes', 'Pacientes', '👤')}
        {item('mensagens', 'Mensagens', '💬')}
        {item('financeiro', 'Financeiro', '💰')}
        {item('backup', 'Backup', '💾')}
        {item('configuracoes', 'Configurações', '⚙️')}
        <div className="rodape">
          <button className="item" onClick={bloquear}>
            <span aria-hidden>🔒</span>
            Bloquear
          </button>
        </div>
      </nav>
      <main className="conteudo">
        {tela.nome === 'agenda' && <Agenda abrirPaciente={(id) => setTela({ nome: 'paciente', id })} />}
        {tela.nome === 'pacientes' && <Pacientes abrirPaciente={(id) => setTela({ nome: 'paciente', id })} />}
        {tela.nome === 'paciente' && (
          <PacienteDetalhe id={tela.id} voltar={() => setTela({ nome: 'pacientes' })} />
        )}
        {tela.nome === 'mensagens' && <Mensagens abrirPaciente={(id) => setTela({ nome: 'paciente', id })} />}
        {tela.nome === 'financeiro' && <Financeiro abrirPaciente={(id) => setTela({ nome: 'paciente', id })} />}
        {tela.nome === 'backup' && <Backup aoRestaurar={setEstado} />}
        {tela.nome === 'configuracoes' && <Configuracoes />}
      </main>
    </div>
  )
}
