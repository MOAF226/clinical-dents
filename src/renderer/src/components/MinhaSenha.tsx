import { useState } from 'react'
import { api } from '../lib/api'
import { Modal } from './Modal'

/** Cada pessoa troca a própria senha (os dados não mudam). */
export function MinhaSenha(props: { aoFechar: () => void }) {
  const [s, setS] = useState({ atual: '', nova: '', repete: '' })
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null)

  async function trocar(): Promise<void> {
    setMsg(null)
    if (s.nova !== s.repete) return setMsg({ tipo: 'erro', texto: 'As senhas novas não conferem.' })
    try {
      await api.trocarSenha(s.atual, s.nova)
      setS({ atual: '', nova: '', repete: '' })
      setMsg({ tipo: 'ok', texto: 'Senha trocada. Use a nova na próxima entrada.' })
    } catch (e) {
      setMsg({ tipo: 'erro', texto: (e as Error).message })
    }
  }

  return (
    <Modal
      titulo="Minha senha"
      aoFechar={props.aoFechar}
      rodape={
        <>
          <button className="btn" onClick={props.aoFechar}>
            Fechar
          </button>
          <button className="btn primario" onClick={trocar} disabled={!s.atual || !s.nova}>
            Trocar senha
          </button>
        </>
      }
    >
      <div className="grade">
        <label className="campo">
          Senha atual
          <input type="password" autoFocus value={s.atual} onChange={(e) => setS({ ...s, atual: e.target.value })} />
        </label>
        <label className="campo">
          Nova senha
          <input type="password" value={s.nova} onChange={(e) => setS({ ...s, nova: e.target.value })} />
        </label>
        <label className="campo">
          Repita a nova senha
          <input type="password" value={s.repete} onChange={(e) => setS({ ...s, repete: e.target.value })} />
        </label>
        <p className="suave pequeno" style={{ margin: 0 }}>O sistema se bloqueia sozinho após 15 minutos sem uso.</p>
        {msg && <div className={msg.tipo === 'ok' ? 'ok' : 'erro'}>{msg.texto}</div>}
      </div>
    </Modal>
  )
}
