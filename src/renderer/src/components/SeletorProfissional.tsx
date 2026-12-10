import { useEffect, useState } from 'react'
import type { Profissional } from '@shared/types'
import { api } from '../lib/api'

let cache: Promise<Profissional[]> | null = null
/** Lista de dentistas ativos (recarrega quando a equipe muda). */
export function carregarProfissionais(recarregar = false): Promise<Profissional[]> {
  if (!cache || recarregar) cache = api.listarProfissionais()
  return cache
}

export function useProfissionais(): Profissional[] {
  const [lista, setLista] = useState<Profissional[]>([])
  useEffect(() => {
    carregarProfissionais().then(setLista)
  }, [])
  return lista
}

/** Escolha do dentista em botões coloridos (formulário da agenda). */
export function ChipsProfissional(props: { valor: number | null | undefined; aoMudar: (id: number | null) => void; rotulo: string }) {
  const todos = useProfissionais()
  if (todos.length < 2) return null
  const titular = todos.find((p) => p.acordo === 'titular')
  const atual = props.valor ?? titular?.id
  return (
    <div className="chips-dentista">
      <span className="suave pequeno">{props.rotulo}</span>
      <div className="linha" style={{ flexWrap: 'wrap' }}>
        {todos.map((p) => (
          <button
            key={p.id}
            type="button"
            className={`chip ${atual === p.id ? 'sel' : ''}`}
            style={{ ['--cor' as string]: p.cor }}
            onClick={() => props.aoMudar(p.id === titular?.id ? null : p.id)}
          >
            <span className="bolinha" style={{ background: p.cor }} />
            {p.nome}
          </button>
        ))}
      </div>
    </div>
  )
}

/**
 * Escolha do dentista. Só aparece quando há mais de um na equipe.
 * `valor` null = titular. `filtro` limita a lista (ex.: só quem recebe pelo consultório).
 */
export function SeletorProfissional(props: {
  valor: number | null | undefined
  aoMudar: (id: number | null) => void
  rotulo?: string
  filtro?: (p: Profissional) => boolean
  className?: string
}) {
  const todos = useProfissionais()
  const lista = props.filtro ? todos.filter(props.filtro) : todos
  if (lista.length < 2) return null
  const titular = todos.find((p) => p.acordo === 'titular')
  const atual = props.valor ?? titular?.id ?? ''
  return (
    <label className={props.className ?? 'campo'}>
      {props.rotulo ?? 'Dentista'}
      <select
        value={atual}
        onChange={(e) => {
          const id = Number(e.target.value)
          props.aoMudar(id === titular?.id ? null : id)
        }}
      >
        {lista.map((p) => (
          <option key={p.id} value={p.id}>
            {p.nome}
            {p.especialidade ? ` · ${p.especialidade}` : ''}
          </option>
        ))}
      </select>
    </label>
  )
}
