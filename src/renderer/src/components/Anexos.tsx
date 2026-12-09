import { useEffect, useState } from 'react'
import type { Anexo } from '@shared/types'
import { api } from '../lib/api'
import { dataBR, tamanhoArquivo } from '../lib/formato'

export function Anexos(props: { pacienteId: number }) {
  const [lista, setLista] = useState<Anexo[]>([])
  const [miniaturas, setMiniaturas] = useState<Record<number, string | null>>({})
  const [erro, setErro] = useState('')

  async function carregar(): Promise<void> {
    const l = await api.listarAnexos(props.pacienteId)
    setLista(l)
    for (const a of l.filter((x) => x.tipo.startsWith('image/'))) {
      if (miniaturas[a.id] !== undefined) continue
      api.anexos
        .miniatura(a.id)
        .then((m) => setMiniaturas((atual) => ({ ...atual, [a.id]: m })))
        .catch(() => setMiniaturas((atual) => ({ ...atual, [a.id]: null })))
    }
  }
  useEffect(() => {
    carregar()
  }, [props.pacienteId])

  async function agir(f: () => Promise<unknown>): Promise<void> {
    setErro('')
    try {
      await f()
    } catch (e) {
      setErro((e as Error).message)
    }
  }

  return (
    <div className="cartao">
      <div className="linha entre">
        <div>
          <h3>Anexos</h3>
          <div className="suave pequeno">Radiografias, fotos e documentos. Ficam criptografados e entram no backup.</div>
        </div>
        <button className="btn primario" onClick={() => agir(async () => (await api.anexos.adicionar(props.pacienteId), carregar()))}>
          + Adicionar arquivos
        </button>
      </div>
      {erro && <div className="erro" style={{ marginTop: 12 }}>{erro}</div>}
      {lista.length === 0 && <div className="vazio">Nenhum anexo.</div>}
      <div className="anexos">
        {lista.map((a) => (
          <div key={a.id} className="anexo">
            <button className="anexo-previa" onClick={() => agir(() => api.anexos.abrir(a.id))} title="Abrir">
              {miniaturas[a.id] ? <img src={miniaturas[a.id]!} alt={a.nome} /> : <span>{a.tipo === 'application/pdf' ? 'PDF' : 'Arquivo'}</span>}
            </button>
            <div className="anexo-nome" title={a.nome}>
              {a.nome}
            </div>
            <input
              className="anexo-desc"
              placeholder="Descrição (ex.: RX periapical 36)"
              defaultValue={a.descricao ?? ''}
              onBlur={(e) => api.descreverAnexo(a.id, e.target.value)}
            />
            <div className="linha entre">
              <span className="suave pequeno">
                {dataBR(a.criado_em)} · {tamanhoArquivo(a.tamanho)}
              </span>
              <span className="linha" style={{ gap: 4 }}>
                <button className="btn pequeno" onClick={() => agir(() => api.anexos.exportar(a.id))} title="Salvar uma cópia">
                  Salvar
                </button>
                <button
                  className="btn pequeno perigo"
                  onClick={() =>
                    window.confirm(`Tirar "${a.nome}" da lista? O arquivo continua guardado no backup.`) &&
                    agir(async () => (await api.removerAnexo(a.id), carregar()))
                  }
                >
                  Remover
                </button>
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
