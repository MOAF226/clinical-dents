import { useEffect, useState } from 'react'
import { NOVIDADES, VERSAO_ATUAL, versaoMaior } from '@shared/novidades'
import { useSessao } from '../lib/sessao'
import { Modal } from './Modal'

/**
 * Depois de uma atualização, cada pessoa vê uma vez o que mudou desde a última versão que ela viu.
 * Quem nunca entrou antes não vê (para isso existe o tour da ajuda).
 */
export function Novidades(props: { aoMostrarTour: (id: string) => void }) {
  const sessao = useSessao()!
  const chave = `novidades-vistas-${sessao.usuario}`
  const [desde, setDesde] = useState<string | null>(null)

  useEffect(() => {
    const vista = localStorage.getItem(chave)
    // Primeira entrada da pessoa neste computador: só registra a versão.
    if (!vista) {
      if (localStorage.getItem(`ajuda-vista-${sessao.usuario}`)) setDesde('0.0.0')
      else localStorage.setItem(chave, VERSAO_ATUAL)
      return
    }
    if (versaoMaior(VERSAO_ATUAL, vista)) setDesde(vista)
  }, [chave])

  if (!desde) return null
  const gestor = sessao.perfil !== 'secretaria'
  const versoes = NOVIDADES.filter((n) => versaoMaior(n.versao, desde)).slice(0, 3)
  const itens = versoes.flatMap((n) => n.itens).filter((i) => gestor || !i.gestor)
  const fechar = (): void => {
    localStorage.setItem(chave, VERSAO_ATUAL)
    setDesde(null)
  }
  if (itens.length === 0) {
    fechar()
    return null
  }

  return (
    <Modal
      titulo={`Novidades da versão ${VERSAO_ATUAL} 🎉`}
      aoFechar={fechar}
      rodape={
        <button className="btn primario" onClick={fechar} autoFocus>
          Entendi
        </button>
      }
    >
      <p className="suave" style={{ marginTop: 0 }}>
        O Clinical Dents foi atualizado. Veja o que chegou:
      </p>
      <ul className="novidades">
        {itens.map((i, k) => (
          <li key={k} style={{ animationDelay: `${k * 90}ms` }}>
            <b>{i.titulo}</b>
            <span>{i.texto}</span>
            {i.tour && (
              <button
                className="btn pequeno"
                onClick={() => {
                  fechar()
                  props.aoMostrarTour(i.tour!)
                }}
              >
                👉 Me mostra
              </button>
            )}
          </li>
        ))}
      </ul>
    </Modal>
  )
}
