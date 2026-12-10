import { useEffect, useState, type FormEvent } from 'react'
import type { EstadoApp, Perfil, UsuarioPublico } from '@shared/types'
import { ROTULO_PERFIL } from '@shared/types'
import { LOGO_SIMBOLO } from '@shared/marca'
import { api } from '../lib/api'

const ULTIMO = 'ultimo-usuario'

export function Entrada(props: { estado: EstadoApp; aoEntrar: (e: EstadoApp) => void }) {
  const modo = props.estado as 'novo' | 'legado' | 'bloqueado'
  const [usuarios, setUsuarios] = useState<UsuarioPublico[]>([])
  const [login, setLogin] = useState(localStorage.getItem(ULTIMO) ?? '')
  const [nome, setNome] = useState('')
  const [perfil, setPerfil] = useState<Perfil>('admin')
  const [senha, setSenha] = useState('')
  const [confirma, setConfirma] = useState('')
  const [entendi, setEntendi] = useState(false)
  const [erro, setErro] = useState('')
  const [carregando, setCarregando] = useState(false)

  useEffect(() => {
    if (modo !== 'bloqueado') return
    api.usuariosEntrada().then((l) => {
      setUsuarios(l)
      if (!l.some((u) => u.usuario === login) && l[0]) setLogin(l[0].usuario)
    })
  }, [modo])

  async function enviar(e: FormEvent): Promise<void> {
    e.preventDefault()
    setErro('')
    if (modo !== 'bloqueado') {
      if (!nome.trim()) return setErro('Informe seu nome.')
      if (login.trim().length < 2) return setErro('Escolha um usuário (ex.: marcelo).')
    }
    if (modo === 'novo') {
      if (senha.length < 6) return setErro('A senha precisa ter pelo menos 6 caracteres.')
      if (senha !== confirma) return setErro('As senhas não conferem.')
      if (!entendi) return setErro('Confirme que guardou a senha em lugar seguro.')
    }
    setCarregando(true)
    try {
      const d = { nome, usuario: login, senha, perfil }
      const r = modo === 'novo' ? await api.criar(d) : modo === 'legado' ? await api.migrar(d) : await api.abrir(login, senha)
      localStorage.setItem(ULTIMO, login.trim().toLowerCase())
      props.aoEntrar(r)
    } catch (e) {
      setErro((e as Error).message)
      setCarregando(false)
    }
  }

  const camposNovoLogin = (
    <>
      <label className="campo">
        Seu nome
        <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Dr. Marcelo" autoFocus={modo === 'novo'} />
      </label>
      <div className="grade g2">
        <label className="campo">
          Usuário (para entrar)
          <input value={login} onChange={(e) => setLogin(e.target.value.toLowerCase().replace(/\s/g, ''))} placeholder="marcelo" />
        </label>
        <label className="campo">
          Perfil
          <select value={perfil} onChange={(e) => setPerfil(e.target.value as Perfil)}>
            <option value="admin">{ROTULO_PERFIL.admin}</option>
            <option value="desenvolvedor">{ROTULO_PERFIL.desenvolvedor}</option>
          </select>
        </label>
      </div>
    </>
  )

  return (
    <div className="entrada">
      <form className="cartao" onSubmit={enviar}>
        <div className="entrada-marca">
          <img src={LOGO_SIMBOLO} alt="" />
          <h1>Clinical Dents</h1>
        </div>

        {modo === 'bloqueado' && (
          <>
            <p className="suave" style={{ marginTop: 0 }}>Quem está entrando?</p>
            <div className="quem">
              {usuarios.map((u) => (
                <button type="button" key={u.id} className={`quem-item ${login === u.usuario ? 'sel' : ''}`} onClick={() => setLogin(u.usuario)}>
                  <span className="avatar">{u.nome.replace(/^(dr|dra)\.?\s+/i, '').charAt(0).toUpperCase()}</span>
                  <span>
                    {u.nome}
                    <small>{ROTULO_PERFIL[u.perfil]}</small>
                  </span>
                </button>
              ))}
            </div>
            <label className="campo" style={{ marginTop: 14 }}>
              Senha
              <input type="password" autoFocus value={senha} onChange={(e) => setSenha(e.target.value)} />
            </label>
          </>
        )}

        {modo === 'legado' && (
          <div className="grade" style={{ marginTop: 4 }}>
            <div className="aviso">
              <b>Novidade: agora cada pessoa tem o próprio login.</b> Crie o seu usando a senha que vocês já usavam. Depois, em
              Usuários, você cadastra a secretária e os outros.
            </div>
            <label className="campo">
              Senha atual do sistema
              <input type="password" autoFocus value={senha} onChange={(e) => setSenha(e.target.value)} />
            </label>
            {camposNovoLogin}
            <p className="suave pequeno" style={{ margin: 0 }}>A sua senha continua sendo essa mesma.</p>
          </div>
        )}

        {modo === 'novo' && (
          <div className="grade" style={{ marginTop: 4 }}>
            <p className="suave" style={{ margin: 0 }}>Primeiro acesso: crie o seu login. Os outros você cadastra depois, em Usuários.</p>
            {camposNovoLogin}
            <label className="campo">
              Senha
              <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} />
            </label>
            <label className="campo">
              Repita a senha
              <input type="password" value={confirma} onChange={(e) => setConfirma(e.target.value)} />
            </label>
            <div className="aviso">Anote a senha e guarde em lugar seguro. Sem ela, ninguém consegue abrir os dados, nem nós.</div>
            <label className="check">
              <input type="checkbox" checked={entendi} onChange={(e) => setEntendi(e.target.checked)} />
              Guardei a senha em lugar seguro
            </label>
          </div>
        )}

        {erro && (
          <div className="erro" style={{ marginTop: 12 }}>
            {erro}
          </div>
        )}
        <button className="btn primario" disabled={carregando} style={{ justifyContent: 'center', width: '100%', marginTop: 16 }}>
          {modo === 'bloqueado' ? 'Entrar' : 'Criar meu login e entrar'}
        </button>
      </form>
    </div>
  )
}
