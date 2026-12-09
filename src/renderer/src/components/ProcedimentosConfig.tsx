import { useEffect, useState } from 'react'
import type { Procedimento } from '@shared/types'
import { api } from '../lib/api'

export function ProcedimentosConfig() {
  const [lista, setLista] = useState<Procedimento[]>([])
  const [inativos, setInativos] = useState(false)
  const [novo, setNovo] = useState({ nome: '', categoria: '', preco: '', duracao: '30' })
  const [erro, setErro] = useState('')

  const carregar = async (): Promise<void> => setLista(await api.listarProcedimentos(true))
  useEffect(() => {
    carregar()
  }, [])

  async function salvar(p: Procedimento, parte: Partial<Procedimento>): Promise<void> {
    setErro('')
    try {
      const { id, ...resto } = { ...p, ...parte }
      const salvo = await api.salvarProcedimento(resto, id)
      setLista((l) => l.map((x) => (x.id === id ? salvo : x)))
    } catch (e) {
      setErro((e as Error).message)
    }
  }

  async function adicionar(): Promise<void> {
    setErro('')
    try {
      await api.salvarProcedimento({
        nome: novo.nome,
        categoria: novo.categoria,
        preco: Number(novo.preco.replace(',', '.')) || 0,
        duracao: Number(novo.duracao) || 30,
        ativo: 1
      })
      setNovo({ nome: '', categoria: novo.categoria, preco: '', duracao: '30' })
      carregar()
    } catch (e) {
      setErro((e as Error).message)
    }
  }

  const categorias = [...new Set(lista.map((p) => p.categoria))].sort()
  const visiveis = lista.filter((p) => inativos || p.ativo)

  return (
    <div className="cartao" style={{ padding: 0 }}>
      <div className="linha entre" style={{ padding: '16px 20px 6px' }}>
        <div>
          <h3>Procedimentos e preços</h3>
          <div className="suave pequeno">Usados no odontograma e, na próxima fase, nos orçamentos. As alterações são salvas na hora.</div>
        </div>
        <label className="check">
          <input type="checkbox" checked={inativos} onChange={(e) => setInativos(e.target.checked)} />
          Mostrar desativados
        </label>
      </div>
      {erro && <div className="erro" style={{ margin: '0 20px 8px' }}>{erro}</div>}
      <table className="tabela">
        <thead>
          <tr>
            <th>Procedimento</th>
            <th>Categoria</th>
            <th style={{ width: 130 }}>Preço (R$)</th>
            <th style={{ width: 110 }}>Duração (min)</th>
            <th style={{ width: 80 }}>Ativo</th>
          </tr>
        </thead>
        <tbody>
          {visiveis.map((p) => (
            <tr key={p.id} style={{ opacity: p.ativo ? 1 : 0.55 }}>
              <td>
                <input className="celula" style={{ width: '100%' }} defaultValue={p.nome} onBlur={(e) => e.target.value !== p.nome && salvar(p, { nome: e.target.value })} />
              </td>
              <td>
                <input className="celula" list="categorias" defaultValue={p.categoria} onBlur={(e) => e.target.value !== p.categoria && salvar(p, { categoria: e.target.value })} />
              </td>
              <td>
                <input
                  className="celula"
                  style={{ width: 110 }}
                  defaultValue={p.preco ? p.preco.toFixed(2).replace('.', ',') : ''}
                  placeholder="0,00"
                  onBlur={(e) => {
                    const v = Number(e.target.value.replace(/\./g, '').replace(',', '.')) || 0
                    if (v !== p.preco) salvar(p, { preco: v })
                  }}
                />
              </td>
              <td>
                <input className="celula" type="number" style={{ width: 80 }} defaultValue={p.duracao} onBlur={(e) => Number(e.target.value) !== p.duracao && salvar(p, { duracao: Number(e.target.value) })} />
              </td>
              <td>
                <input type="checkbox" checked={!!p.ativo} onChange={(e) => salvar(p, { ativo: e.target.checked ? 1 : 0 })} />
              </td>
            </tr>
          ))}
          <tr>
            <td>
              <input className="celula" style={{ width: '100%' }} placeholder="Novo procedimento" value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} />
            </td>
            <td>
              <input className="celula" list="categorias" placeholder="Categoria" value={novo.categoria} onChange={(e) => setNovo({ ...novo, categoria: e.target.value })} />
            </td>
            <td>
              <input className="celula" style={{ width: 110 }} placeholder="0,00" value={novo.preco} onChange={(e) => setNovo({ ...novo, preco: e.target.value })} />
            </td>
            <td>
              <input className="celula" type="number" style={{ width: 80 }} value={novo.duracao} onChange={(e) => setNovo({ ...novo, duracao: e.target.value })} />
            </td>
            <td>
              <button className="btn pequeno primario" onClick={adicionar} disabled={!novo.nome.trim()}>
                Adicionar
              </button>
            </td>
          </tr>
        </tbody>
      </table>
      <datalist id="categorias">
        {categorias.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
    </div>
  )
}
