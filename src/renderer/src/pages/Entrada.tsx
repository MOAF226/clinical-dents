import { useState, type FormEvent } from 'react'
import type { EstadoApp } from '@shared/types'
import { api } from '../lib/api'

export function Entrada(props: { estado: EstadoApp; aoEntrar: (e: EstadoApp) => void }) {
  const novo = props.estado === 'novo'
  const [senha, setSenha] = useState('')
  const [confirma, setConfirma] = useState('')
  const [entendi, setEntendi] = useState(false)
  const [erro, setErro] = useState('')
  const [carregando, setCarregando] = useState(false)

  async function enviar(e: FormEvent): Promise<void> {
    e.preventDefault()
    setErro('')
    if (novo) {
      if (senha.length < 6) return setErro('A senha precisa ter pelo menos 6 caracteres.')
      if (senha !== confirma) return setErro('As senhas não conferem.')
      if (!entendi) return setErro('Confirme que guardou a senha em lugar seguro.')
    }
    setCarregando(true)
    try {
      props.aoEntrar(novo ? await api.criar(senha) : await api.abrir(senha))
    } catch (e) {
      setErro((e as Error).message)
      setCarregando(false)
    }
  }

  return (
    <div className="entrada">
      <form className="cartao" onSubmit={enviar}>
        <h1>Clinical Dents</h1>
        <p className="suave" style={{ marginTop: 0 }}>
          {novo ? 'Primeiro acesso: crie a senha do sistema.' : 'Digite a senha para entrar.'}
        </p>
        <div className="grade" style={{ marginTop: 16 }}>
          <label className="campo">
            Senha
            <input type="password" autoFocus value={senha} onChange={(e) => setSenha(e.target.value)} />
          </label>
          {novo && (
            <>
              <label className="campo">
                Repita a senha
                <input type="password" value={confirma} onChange={(e) => setConfirma(e.target.value)} />
              </label>
              <div className="aviso">
                Esta senha criptografa todos os dados e os backups. Sem ela, ninguém consegue abrir os dados,
                nem nós. Anote e guarde em lugar seguro.
              </div>
              <label className="check">
                <input type="checkbox" checked={entendi} onChange={(e) => setEntendi(e.target.checked)} />
                Guardei a senha em lugar seguro
              </label>
            </>
          )}
          {erro && <div className="erro">{erro}</div>}
          <button className="btn primario" disabled={carregando} style={{ justifyContent: 'center' }}>
            {novo ? 'Criar e entrar' : 'Entrar'}
          </button>
        </div>
      </form>
    </div>
  )
}
