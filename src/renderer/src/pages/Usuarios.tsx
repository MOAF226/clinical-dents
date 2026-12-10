import { useEffect, useState } from 'react'
import type { Perfil, UsuarioPublico } from '@shared/types'
import { ROTULO_PERFIL } from '@shared/types'
import { api } from '../lib/api'
import { useSessao } from '../lib/sessao'
import { Modal } from '../components/Modal'

const DESCRICAO: Record<Perfil, string> = {
  admin: 'Acesso a tudo: prontuário, financeiro, equipe, configurações e usuários.',
  secretaria: 'Agenda, pacientes (cadastro e anamnese), orçamentos, recebimentos e mensagens. Não vê prontuário clínico, equipe nem configurações.',
  desenvolvedor: 'Acesso a tudo, como o administrador. Para quem cuida do sistema.'
}

export function Usuarios() {
  const eu = useSessao()
  const [lista, setLista] = useState<UsuarioPublico[]>([])
  const [editando, setEditando] = useState<UsuarioPublico | 'novo' | null>(null)
  const [erro, setErro] = useState('')

  async function carregar(): Promise<void> {
    setLista(await api.usuarios.listar())
  }
  useEffect(() => {
    carregar()
  }, [])

  async function ativar(u: UsuarioPublico): Promise<void> {
    setErro('')
    try {
      await api.usuarios.alterar(u.id, { ativo: !u.ativo })
      carregar()
    } catch (e) {
      setErro((e as Error).message)
    }
  }

  return (
    <>
      <div className="cabecalho">
        <div>
          <h1>Usuários</h1>
          <div className="suave">Cada pessoa entra com o próprio usuário e senha. O sistema registra quem fez cada alteração.</div>
        </div>
        <button className="btn primario" onClick={() => setEditando('novo')}>
          + Novo usuário
        </button>
      </div>
      {erro && (
        <div className="erro" style={{ marginBottom: 12 }}>
          {erro}
        </div>
      )}
      <div className="cartao" style={{ padding: 0 }}>
        <table className="tabela">
          <thead>
            <tr>
              <th>Nome</th>
              <th>Usuário</th>
              <th>Perfil</th>
              <th>Situação</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {lista.map((u) => (
              <tr key={u.id} style={u.ativo ? {} : { opacity: 0.55 }}>
                <td>
                  <b>{u.nome}</b> {u.id === eu?.id && <span className="selo">você</span>}
                </td>
                <td>{u.usuario}</td>
                <td>{ROTULO_PERFIL[u.perfil]}</td>
                <td>{u.ativo ? <span className="selo verde">Ativo</span> : <span className="selo">Desativado</span>}</td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  <button className="btn pequeno" onClick={() => setEditando(u)}>
                    Editar
                  </button>{' '}
                  {u.id !== eu?.id && (
                    <button className="btn pequeno" onClick={() => ativar(u)}>
                      {u.ativo ? 'Desativar' : 'Reativar'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="cartao">
        <h3>O que cada perfil pode fazer</h3>
        {(Object.keys(DESCRICAO) as Perfil[]).map((p) => (
          <p key={p} className="pequeno" style={{ margin: '8px 0 0' }}>
            <b>{ROTULO_PERFIL[p]}:</b> {DESCRICAO[p]}
          </p>
        ))}
      </div>
      {editando && (
        <UsuarioForm
          usuario={editando === 'novo' ? null : editando}
          souEu={editando !== 'novo' && editando.id === eu?.id}
          aoFechar={() => setEditando(null)}
          aoSalvar={() => {
            setEditando(null)
            carregar()
          }}
        />
      )}
    </>
  )
}

function UsuarioForm(props: { usuario: UsuarioPublico | null; souEu: boolean; aoFechar: () => void; aoSalvar: () => void }) {
  const u = props.usuario
  const [nome, setNome] = useState(u?.nome ?? '')
  const [login, setLogin] = useState(u?.usuario ?? '')
  const [perfil, setPerfil] = useState<Perfil>(u?.perfil ?? 'secretaria')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')

  async function salvar(): Promise<void> {
    setErro('')
    try {
      if (!u) {
        await api.usuarios.criar({ nome, usuario: login, perfil, senha })
      } else {
        await api.usuarios.alterar(u.id, { nome, perfil })
        if (senha) await api.usuarios.definirSenha(u.id, senha)
      }
      props.aoSalvar()
    } catch (e) {
      setErro((e as Error).message)
    }
  }

  return (
    <Modal
      titulo={u ? `Editar ${u.nome}` : 'Novo usuário'}
      aoFechar={props.aoFechar}
      rodape={
        <>
          <button className="btn" onClick={props.aoFechar}>
            Cancelar
          </button>
          <button className="btn primario" onClick={salvar}>
            Salvar
          </button>
        </>
      }
    >
      <div className="grade">
        <label className="campo">
          Nome
          <input autoFocus value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Ana (recepção)" />
        </label>
        <div className="grade g2">
          <label className="campo">
            Usuário (para entrar)
            <input value={login} disabled={!!u} onChange={(e) => setLogin(e.target.value.toLowerCase().replace(/\s/g, ''))} placeholder="ana" />
          </label>
          <label className="campo">
            Perfil
            <select value={perfil} disabled={props.souEu} onChange={(e) => setPerfil(e.target.value as Perfil)}>
              {(Object.keys(ROTULO_PERFIL) as Perfil[]).map((p) => (
                <option key={p} value={p}>
                  {ROTULO_PERFIL[p]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="campo">
          {u ? 'Nova senha (deixe em branco para manter)' : 'Senha inicial'}
          <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} />
        </label>
        <p className="suave pequeno" style={{ margin: 0 }}>
          {u ? 'Use para quem esqueceu a senha. Depois a pessoa pode trocar em Configurações › Minha senha.' : 'Combine a senha com a pessoa. Ela pode trocar depois.'}
        </p>
        {erro && <div className="erro">{erro}</div>}
      </div>
    </Modal>
  )
}
