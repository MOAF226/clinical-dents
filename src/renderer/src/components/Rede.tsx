import { useEffect, useState } from 'react'
import type { CentralAchada, EstadoApp, EstadoRede } from '@shared/types'
import { api } from '../lib/api'
import { Modal } from './Modal'

/** Cartão de Configurações: este computador sozinho, como central ou usando a central. */
export function RedeConsultorio(props: { aoMudarRede: (r: EstadoRede) => void; aoSairDaRede: (e: EstadoApp) => void }) {
  const [rede, setRede] = useState<EstadoRede | null>(null)
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [pareando, setPareando] = useState(false)

  useEffect(() => {
    api.rede.estado().then(setRede)
  }, [])
  // Atualiza quantos computadores estão conectados.
  useEffect(() => {
    if (rede?.modo !== 'servidor') return
    const t = window.setInterval(() => api.rede.estado().then(setRede), 10_000)
    return () => window.clearInterval(t)
  }, [rede?.modo])
  if (!rede) return null

  async function fazer(f: () => Promise<EstadoRede>): Promise<void> {
    setErro('')
    setOcupado(true)
    try {
      const r = await f()
      setRede(r)
      props.aoMudarRede(r)
    } catch (e) {
      setErro((e as Error).message)
    } finally {
      setOcupado(false)
    }
  }

  return (
    <div className="cartao">
      <h3>Rede do consultório</h3>
      {rede.modo === 'local' && (
        <>
          <p className="suave pequeno">
            Hoje os dados ficam só neste computador. Para o notebook do consultório usar os mesmos pacientes e a mesma agenda, ligue a central
            no computador da recepção. Ele precisa ficar ligado, com o Clinical Dents aberto, enquanto os outros trabalham.
          </p>
          <div className="linha" style={{ flexWrap: 'wrap' }}>
            <button className="btn primario" disabled={ocupado} onClick={() => fazer(api.rede.ligarCentral)}>
              {ocupado ? 'Ligando…' : 'Este é o computador da recepção: ligar a central'}
            </button>
            <button className="btn" onClick={() => setPareando(true)}>
              Usar os dados de outro computador
            </button>
          </div>
        </>
      )}
      {rede.modo === 'servidor' && (
        <>
          {rede.servidor.ativo ? (
            <p className="ok" style={{ marginTop: 0 }}>
              Central ligada.{' '}
              {rede.servidor.conectados === 0
                ? 'Nenhum outro computador conectado agora.'
                : `${rede.servidor.conectados} ${rede.servidor.conectados === 1 ? 'pessoa conectada' : 'pessoas conectadas'} de outro computador.`}
            </p>
          ) : (
            <p className="erro" style={{ marginTop: 0 }}>
              A central não conseguiu ligar{rede.servidor.erro ? `: ${rede.servidor.erro}` : '.'}
            </p>
          )}
          <div className="grade g3">
            <div>
              <div className="pequeno suave">Código para conectar</div>
              <div className="valor-grande codigo-rede">{rede.servidor.codigo}</div>
            </div>
            <div>
              <div className="pequeno suave">Endereço deste computador</div>
              <div className="valor-grande" style={{ fontSize: 18 }}>
                {rede.servidor.enderecos[0] ?? 'sem rede'}
              </div>
              {rede.servidor.enderecos.length > 1 && <div className="pequeno suave">também {rede.servidor.enderecos.slice(1).join(', ')}</div>}
            </div>
            <div>
              <div className="pequeno suave">Nome</div>
              <div className="valor-grande" style={{ fontSize: 18 }}>
                {rede.servidor.nome}
              </div>
            </div>
          </div>
          <p className="suave pequeno">
            No notebook: Configurações › Rede do consultório › Usar os dados de outro computador, e digite o código acima. Se o Windows perguntar
            sobre o Firewall, clique em Permitir (redes privadas). Fechar a janela não desliga a central: o Clinical Dents fica no ícone perto
            do relógio e abre sozinho quando o Windows liga.
          </p>
          <button
            className="btn"
            disabled={ocupado}
            onClick={() => {
              if (confirm('Desligar a central? Os outros computadores perdem o acesso aos dados até ela ser ligada de novo.')) void fazer(api.rede.desligarCentral)
            }}
          >
            Desligar a central
          </button>
        </>
      )}
      {rede.modo === 'cliente' && (
        <>
          <p className="ok" style={{ marginTop: 0 }}>
            Este computador usa os dados da recepção ({rede.central.nome}, {rede.central.endereco}).
          </p>
          <p className="suave pequeno">
            Nada de paciente fica gravado aqui: tudo é lido e salvo no computador da recepção, pela rede do consultório, com conexão cifrada. O
            backup também é feito lá.
          </p>
          <button
            className="btn"
            onClick={async () => {
              if (!confirm('Parar de usar os dados da recepção neste computador?')) return
              props.aoSairDaRede(await api.rede.desconectar())
            }}
          >
            Desconectar deste computador
          </button>
        </>
      )}
      {erro && <div className="erro">{erro}</div>}
      {pareando && (
        <ParearCentral
          aviso="Os dados que estão neste computador continuam guardados aqui, mas o sistema passa a usar os da recepção."
          aoFechar={() => setPareando(false)}
          aoParear={props.aoSairDaRede}
        />
      )}
    </div>
  )
}

/** Liga este computador à central da recepção: acha na rede e confere o código de 6 dígitos. */
export function ParearCentral(props: { aviso?: string; aoFechar: () => void; aoParear: (e: EstadoApp) => void }) {
  const [achadas, setAchadas] = useState<CentralAchada[] | null>(null)
  const [endereco, setEndereco] = useState('')
  const [codigo, setCodigo] = useState('')
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)

  async function procurar(): Promise<void> {
    setAchadas(null)
    const l = await api.rede.procurar().catch(() => [])
    setAchadas(l)
    if (l.length === 1) setEndereco(`${l[0].endereco}`)
  }
  useEffect(() => {
    void procurar()
  }, [])

  async function conectar(): Promise<void> {
    setErro('')
    setOcupado(true)
    try {
      props.aoParear(await api.rede.parear(endereco, codigo))
    } catch (e) {
      setErro((e as Error).message)
    } finally {
      setOcupado(false)
    }
  }

  return (
    <Modal
      titulo="Usar os dados do computador da recepção"
      aoFechar={props.aoFechar}
      rodape={
        <>
          <button className="btn" onClick={props.aoFechar}>
            Cancelar
          </button>
          <button className="btn primario" disabled={!endereco || codigo.replace(/\D/g, '').length !== 6 || ocupado} onClick={conectar}>
            {ocupado ? 'Conectando…' : 'Conectar'}
          </button>
        </>
      }
    >
      <div className="grade">
        <p className="suave pequeno" style={{ margin: 0 }}>
          No computador da recepção, abra Configurações › Rede do consultório e ligue a central. Lá aparece um código de 6 dígitos.
        </p>
        <div>
          <div className="pequeno suave" style={{ marginBottom: 6 }}>
            Centrais encontradas na rede
          </div>
          {achadas === null ? (
            <div className="pequeno">Procurando…</div>
          ) : achadas.length === 0 ? (
            <div className="pequeno">
              Nenhuma encontrada. Confira se os dois estão no mesmo Wi-Fi, ou digite o endereço mostrado na recepção.{' '}
              <button className="btn pequeno" onClick={procurar}>
                Procurar de novo
              </button>
            </div>
          ) : (
            <div className="quem">
              {achadas.map((a) => (
                <button key={a.endereco} type="button" className={`quem-item ${endereco === a.endereco ? 'sel' : ''}`} onClick={() => setEndereco(a.endereco)}>
                  <span className="avatar">🖥️</span>
                  <span>
                    {a.nome}
                    <small>{a.endereco}</small>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="grade g2">
          <label className="campo">
            Endereço
            <input placeholder="192.168.0.10" value={endereco} onChange={(e) => setEndereco(e.target.value)} />
          </label>
          <label className="campo">
            Código de 6 dígitos
            <input
              inputMode="numeric"
              placeholder="000 000"
              value={codigo}
              autoFocus
              onChange={(e) => setCodigo(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void conectar()}
            />
          </label>
        </div>
        {props.aviso && <p className="suave pequeno" style={{ margin: 0 }}>{props.aviso}</p>}
        {erro && <div className="erro">{erro}</div>}
      </div>
    </Modal>
  )
}
