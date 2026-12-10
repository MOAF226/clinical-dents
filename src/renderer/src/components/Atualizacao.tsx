import { useEffect, useState } from 'react'
import type { EstadoAtualizacao } from '@shared/types'
import { api } from '../lib/api'

export function useAtualizacao(): EstadoAtualizacao | null {
  const [a, setA] = useState<EstadoAtualizacao | null>(null)
  useEffect(() => {
    api.atualizacao.estado().then(setA)
    return api.aoAviso('atualizacao', (d) => setA(d as EstadoAtualizacao))
  }, [])
  return a
}

/** Aviso no menu: baixando, ou pronta para instalar. */
export function AvisoAtualizacao() {
  const a = useAtualizacao()
  const [instalando, setInstalando] = useState(false)
  if (!a || (a.situacao !== 'baixando' && a.situacao !== 'pronta')) return null
  if (a.situacao === 'baixando') {
    return (
      <div className="atualizacao baixando" title="O sistema continua funcionando normalmente enquanto baixa.">
        <span>Baixando a versão {a.versao_nova}…</span>
        <div className="barra">
          <i style={{ width: `${a.progresso}%` }} />
        </div>
      </div>
    )
  }
  return (
    <button
      className="atualizacao pronta"
      disabled={instalando}
      onClick={async () => {
        if (!confirm(`Instalar a versão ${a.versao_nova} agora? O sistema fecha, atualiza e abre de novo em menos de um minuto.`)) return
        setInstalando(true)
        await api.atualizacao.instalar().catch(() => setInstalando(false))
      }}
      title="Se preferir, ela instala sozinha da próxima vez que o sistema for fechado."
    >
      <span className="seta">⬆</span>
      <span>
        {instalando ? 'Atualizando…' : `Versão ${a.versao_nova} pronta`}
        <small>Clique para reiniciar e atualizar</small>
      </span>
    </button>
  )
}

/** Cartão de Configurações: versão e "procurar agora". */
export function VersaoSistema() {
  const a = useAtualizacao()
  const [msg, setMsg] = useState('')
  if (!a) return null
  return (
    <div className="cartao">
      <h3>Versão do sistema</h3>
      <p style={{ marginTop: 0 }}>
        Você está usando a versão <b>{a.versao_atual}</b>.{' '}
        {a.situacao === 'pronta'
          ? `A versão ${a.versao_nova} já foi baixada: clique no aviso do menu para instalar.`
          : a.situacao === 'baixando'
            ? `Baixando a versão ${a.versao_nova} (${a.progresso}%).`
            : 'As atualizações chegam sozinhas pela internet: o sistema confere ao abrir e a cada 4 horas.'}
      </p>
      <div className="linha">
        <button
          className="btn"
          disabled={a.situacao === 'procurando' || a.situacao === 'baixando'}
          onClick={async () => {
            setMsg('')
            const r = await api.atualizacao.procurar()
            setMsg(r.erro ? `Não deu para conferir agora: ${r.erro}` : r.situacao === 'atual' ? 'Você já está na versão mais nova.' : '')
          }}
        >
          {a.situacao === 'procurando' ? 'Procurando…' : 'Procurar atualização agora'}
        </button>
        {msg && <span className="pequeno suave">{msg}</span>}
      </div>
    </div>
  )
}
