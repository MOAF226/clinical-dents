import { useEffect, type ReactNode } from 'react'

export function Modal(props: {
  titulo: string
  aoFechar: () => void
  children: ReactNode
  rodape?: ReactNode
  largo?: boolean
}) {
  useEffect(() => {
    const tecla = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') props.aoFechar()
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [props.aoFechar])
  return (
    <div className="fundo-modal" onMouseDown={(e) => e.target === e.currentTarget && props.aoFechar()}>
      <div className={`modal ${props.largo ? 'largo' : ''}`} role="dialog" aria-label={props.titulo}>
        <header>
          <h2>{props.titulo}</h2>
          <button className="fechar" onClick={props.aoFechar} aria-label="Fechar">
            ×
          </button>
        </header>
        <div className="corpo">{props.children}</div>
        {props.rodape && <footer>{props.rodape}</footer>}
      </div>
    </div>
  )
}
