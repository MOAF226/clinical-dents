import { useEffect, useState } from 'react'
import type { EstadoApp, EstadoBackup } from '@shared/types'
import { api } from '../lib/api'
import { tamanhoArquivo } from '../lib/formato'
import { Modal } from '../components/Modal'

function quando(iso: string): string {
  if (!iso) return 'nunca'
  const d = new Date(iso)
  return d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

export function Backup(props: { aoRestaurar: (e: EstadoApp) => void }) {
  const [e, setE] = useState<EstadoBackup | null>(null)
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null)
  const [restaurar, setRestaurar] = useState<string | null>(null)
  const [senha, setSenha] = useState('')
  const [ocupado, setOcupado] = useState(false)

  const carregar = (): Promise<void> => api.backup.estado().then(setE)
  useEffect(() => {
    carregar()
  }, [])

  async function agir(f: () => Promise<unknown>, ok: string): Promise<void> {
    setMsg(null)
    setOcupado(true)
    try {
      await f()
      setMsg({ tipo: 'ok', texto: ok })
      await carregar()
    } catch (err) {
      setMsg({ tipo: 'erro', texto: (err as Error).message })
    }
    setOcupado(false)
  }

  if (!e) return null
  const horas = e.ultimo ? (Date.now() - new Date(e.ultimo).getTime()) / 3600_000 : Infinity

  return (
    <>
      <div className="cabecalho">
        <h1>Backup</h1>
        <div className="acoes">
          <button className="btn primario" disabled={ocupado} onClick={() => agir(api.backup.agora, 'Backup feito.')}>
            Fazer backup agora
          </button>
        </div>
      </div>

      {horas > 48 && <div className="aviso" style={{ marginBottom: 16 }}>O último backup tem mais de 2 dias.</div>}
      {msg && <div className={msg.tipo} style={{ marginBottom: 16 }}>{msg.texto}</div>}

      <div className="cartao">
        <h3>Como funciona</h3>
        <p className="suave" style={{ marginBottom: 0 }}>
          O sistema faz um backup sozinho ao abrir, a cada 24 horas de uso e ao fechar. Os arquivos ficam
          criptografados com a senha do sistema. São guardados os backups dos últimos 30 dias e um por mês dos
          últimos 12 meses. Último backup: <b>{quando(e.ultimo)}</b>.
        </p>
      </div>

      <div className="cartao">
        <h3>Onde os backups ficam</h3>
        <div className="grade" style={{ marginTop: 12 }}>
          <div className="linha entre">
            <div>
              <div>Neste computador</div>
              <div className="suave pequeno">{e.pasta_local}</div>
            </div>
            <button className="btn pequeno" onClick={() => api.abrirPasta(e.pasta_local)}>
              Abrir pasta
            </button>
          </div>
          <div className="linha entre">
            <div>
              <div>Na nuvem (pasta do OneDrive ou Google Drive)</div>
              <div className="suave pequeno">
                {e.pasta_extra || 'Não configurada. Escolha uma pasta sincronizada para ter uma cópia fora do computador.'}
              </div>
            </div>
            <div className="linha">
              {e.pasta_extra && (
                <button className="btn pequeno" onClick={() => agir(api.backup.removerPastaExtra, 'Pasta removida.')}>
                  Remover
                </button>
              )}
              <button
                className="btn pequeno"
                onClick={() => agir(api.backup.escolherPasta, 'Pasta da nuvem configurada e primeiro backup feito.')}
              >
                {e.pasta_extra ? 'Trocar pasta' : 'Escolher pasta'}
              </button>
            </div>
          </div>
          <div className="suave pequeno">
            Uma vez por semana, copie a pasta deste computador para um HD externo ou pendrive.
          </div>
        </div>
      </div>

      <div className="cartao" style={{ padding: 0 }}>
        <div className="linha entre" style={{ padding: '16px 20px 8px' }}>
          <h3>Backups disponíveis</h3>
          <button
            className="btn pequeno"
            onClick={async () => {
              const f = await api.backup.escolherArquivo()
              if (f) setRestaurar(f)
            }}
          >
            Restaurar de outro arquivo…
          </button>
        </div>
        <table className="tabela">
          <thead>
            <tr>
              <th>Data</th>
              <th>Local</th>
              <th>Tamanho</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {e.arquivos.slice(0, 60).map((b) => (
              <tr key={b.arquivo}>
                <td>{quando(b.criado_em)}</td>
                <td className="suave pequeno">{b.pasta === e.pasta_local ? 'Este computador' : 'Nuvem'}</td>
                <td>{tamanhoArquivo(b.tamanho)}</td>
                <td style={{ textAlign: 'right' }}>
                  <button className="btn pequeno" onClick={() => setRestaurar(b.arquivo)}>
                    Restaurar
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {e.arquivos.length === 0 && <div className="vazio">Nenhum backup ainda.</div>}
      </div>

      {restaurar && (
        <Modal
          titulo="Restaurar backup"
          aoFechar={() => setRestaurar(null)}
          rodape={
            <>
              <button className="btn" onClick={() => setRestaurar(null)}>
                Cancelar
              </button>
              <button
                className="btn primario"
                disabled={ocupado || !senha}
                onClick={async () => {
                  setOcupado(true)
                  try {
                    const est = await api.backup.restaurar(restaurar, senha)
                    setRestaurar(null)
                    setSenha('')
                    setMsg({ tipo: 'ok', texto: 'Backup restaurado.' })
                    props.aoRestaurar(est)
                    await carregar()
                  } catch (err) {
                    setMsg({ tipo: 'erro', texto: (err as Error).message })
                    setRestaurar(null)
                  }
                  setOcupado(false)
                }}
              >
                Restaurar
              </button>
            </>
          }
        >
          <p style={{ marginTop: 0 }}>
            Os dados atuais serão substituídos pelos do backup. Antes disso, o sistema guarda uma cópia do estado
            atual, para o caso de você querer voltar.
          </p>
          <p className="suave pequeno">{restaurar}</p>
          <label className="campo">
            Senha usada quando este backup foi feito
            <input type="password" autoFocus value={senha} onChange={(ev) => setSenha(ev.target.value)} />
          </label>
        </Modal>
      )}
    </>
  )
}
