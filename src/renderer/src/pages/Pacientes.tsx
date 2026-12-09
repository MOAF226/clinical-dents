import { useEffect, useState } from 'react'
import type { PacienteResumo } from '@shared/types'
import { api } from '../lib/api'
import { dataBR, dataHoraBR, idade } from '../lib/formato'
import { PacienteForm } from '../components/PacienteForm'

export function Pacientes(props: { abrirPaciente: (id: number) => void }) {
  const [busca, setBusca] = useState('')
  const [inativos, setInativos] = useState(false)
  const [lista, setLista] = useState<PacienteResumo[]>([])
  const [novo, setNovo] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => api.listarPacientes(busca, inativos).then(setLista), 150)
    return () => clearTimeout(t)
  }, [busca, inativos])

  return (
    <>
      <div className="cabecalho">
        <h1>Pacientes</h1>
        <div className="acoes">
          <input
            placeholder="Buscar por nome, CPF ou telefone"
            value={busca}
            autoFocus
            onChange={(e) => setBusca(e.target.value)}
            style={{ width: 300 }}
          />
          <label className="check">
            <input type="checkbox" checked={inativos} onChange={(e) => setInativos(e.target.checked)} />
            Mostrar inativos
          </label>
          <button className="btn primario" onClick={() => setNovo(true)}>
            + Novo paciente
          </button>
        </div>
      </div>
      <div className="cartao" style={{ padding: 0 }}>
        <table className="tabela">
          <thead>
            <tr>
              <th>Nome</th>
              <th>Nascimento</th>
              <th>Telefone</th>
              <th>Última consulta</th>
              <th>Próxima consulta</th>
              <th>Alertas</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((p) => (
              <tr key={p.id} className="clicavel" onClick={() => props.abrirPaciente(p.id)}>
                <td>
                  <b style={{ fontWeight: 500 }}>{p.nome}</b>
                  {!p.ativo && <span className="selo" style={{ marginLeft: 6 }}>inativo</span>}
                </td>
                <td>
                  {dataBR(p.nascimento)} <span className="suave pequeno">{idade(p.nascimento)}</span>
                </td>
                <td>{p.whatsapp || p.telefone}</td>
                <td>{dataBR(p.ultima_consulta)}</td>
                <td>{dataHoraBR(p.proxima_consulta)}</td>
                <td>{p.alertas && <span className="selo alerta">{p.alertas}</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {lista.length === 0 && (
          <div className="vazio">
            {busca ? 'Nenhum paciente encontrado.' : 'Nenhum paciente cadastrado ainda.'}
          </div>
        )}
      </div>
      {novo && (
        <PacienteForm
          nomeInicial={/\d/.test(busca) ? '' : busca}
          aoFechar={() => setNovo(false)}
          aoSalvar={(p) => {
            setNovo(false)
            props.abrirPaciente(p.id)
          }}
        />
      )}
    </>
  )
}
