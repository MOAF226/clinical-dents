import { useEffect, useState } from 'react'
import type { AgendaOnlineConfig, Configuracoes as Cfg, EstadoAgendaOnline, HorarioDia } from '@shared/types'
import { api } from '../lib/api'
import { DIAS_SEMANA, mascararCPF } from '../lib/formato'
import { ProcedimentosConfig } from '../components/ProcedimentosConfig'
import { MODELOS_PADRAO, ROTULOS_MENSAGEM, VARIAVEIS, type TipoMensagem } from '@shared/mensagens'

export function Configuracoes() {
  const [c, setC] = useState<Cfg | null>(null)
  const [msg, setMsg] = useState('')
  const [senhas, setSenhas] = useState({ atual: '', nova: '', repete: '' })
  const [msgSenha, setMsgSenha] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null)
  const [online, setOnline] = useState<EstadoAgendaOnline | null>(null)
  const [copiado, setCopiado] = useState(false)

  useEffect(() => {
    api.configuracoes().then(setC)
    api.agendaOnline.estado().then(setOnline)
  }, [])
  if (!c) return null

  const campo = <K extends keyof Cfg>(k: K, v: Cfg[K]): void => {
    setMsg('')
    setC({ ...c, [k]: v })
  }
  const horario = (i: number, parte: Partial<HorarioDia>): void =>
    campo(
      'horarios',
      c.horarios.map((h, j) => (j === i ? { ...h, ...parte } : h))
    )

  async function salvar(): Promise<void> {
    if (!c) return
    const { backup_ultimo: _u, backup_pasta_extra: _p, ...resto } = c
    setC(await api.salvarConfiguracoes(resto))
    setMsg('Configurações salvas.')
    // Horários, dentistas ou o próprio link podem ter mudado: atualiza a página pública já.
    if (resto.agenda_online?.url) setOnline(await api.agendaOnline.sincronizar())
  }

  const ao = (parte: Partial<AgendaOnlineConfig>): void => campo('agenda_online', { ...c.agenda_online, ...parte })
  async function copiarLink(): Promise<void> {
    await navigator.clipboard.writeText(c!.agenda_online.url.trim())
    setCopiado(true)
    window.setTimeout(() => setCopiado(false), 2000)
  }

  async function trocarSenha(): Promise<void> {
    setMsgSenha(null)
    if (senhas.nova !== senhas.repete) return setMsgSenha({ tipo: 'erro', texto: 'As senhas novas não conferem.' })
    try {
      await api.trocarSenha(senhas.atual, senhas.nova)
      setSenhas({ atual: '', nova: '', repete: '' })
      setMsgSenha({
        tipo: 'ok',
        texto: 'Senha trocada. Backups antigos continuam abrindo só com a senha antiga.'
      })
    } catch (e) {
      setMsgSenha({ tipo: 'erro', texto: (e as Error).message })
    }
  }

  return (
    <>
      <div className="cabecalho">
        <h1>Configurações</h1>
        <div className="acoes">
          {msg && <span className="ok">{msg}</span>}
          <button className="btn primario" onClick={salvar}>
            Salvar
          </button>
        </div>
      </div>

      <div className="cartao">
        <h3>Consultório</h3>
        <p className="suave pequeno">Estes dados aparecem no cabeçalho de receitas, atestados, orçamentos e recibos.</p>
        <div className="grade g3">
          <label className="campo">
            Nome do consultório
            <input value={c.consultorio_nome} onChange={(e) => campo('consultorio_nome', e.target.value)} />
          </label>
          <label className="campo">
            Dentista responsável
            <input value={c.dentista_nome} onChange={(e) => campo('dentista_nome', e.target.value)} />
          </label>
          <label className="campo">
            CRO
            <input value={c.cro} placeholder="CRO-SP 00000" onChange={(e) => campo('cro', e.target.value)} />
          </label>
          <label className="campo">
            CPF do dentista (vai no recibo)
            <input value={c.dentista_cpf ?? ''} placeholder="000.000.000-00" onChange={(e) => campo('dentista_cpf', mascararCPF(e.target.value))} />
          </label>
          <label className="campo">
            Cidade (data dos documentos)
            <input value={c.cidade ?? ''} onChange={(e) => campo('cidade', e.target.value)} />
          </label>
          <label className="campo span2">
            Endereço
            <input value={c.endereco} onChange={(e) => campo('endereco', e.target.value)} />
          </label>
          <label className="campo">
            Telefone
            <input value={c.telefone} onChange={(e) => campo('telefone', e.target.value)} />
          </label>
          <label className="campo">
            E-mail
            <input value={c.email} onChange={(e) => campo('email', e.target.value)} />
          </label>
        </div>
      </div>

      <div className="cartao">
        <h3>WhatsApp</h3>
        <div className="grade g3" style={{ marginTop: 12 }}>
          <label className="campo">
            Abrir as conversas no
            <select value={c.whatsapp_modo} onChange={(e) => campo('whatsapp_modo', e.target.value as Cfg['whatsapp_modo'])}>
              <option value="web">WhatsApp Web (navegador)</option>
              <option value="app">Aplicativo do WhatsApp para Windows</option>
            </select>
          </label>
          <label className="campo">
            Lembrar retorno após
            <select value={c.retorno_meses} onChange={(e) => campo('retorno_meses', Number(e.target.value))}>
              {[3, 4, 6, 9, 12].map((m) => (
                <option key={m} value={m}>
                  {m} meses
                </option>
              ))}
            </select>
          </label>
        </div>
        {(Object.keys(ROTULOS_MENSAGEM) as TipoMensagem[]).map((t) => (
          <label className="campo" key={t} style={{ marginTop: 14 }}>
            <span className="linha entre">
              <span>
                {ROTULOS_MENSAGEM[t]} <span className="pequeno">· use {VARIAVEIS[t].join(' ')}</span>
              </span>
              {c.mensagens[t] !== MODELOS_PADRAO[t] && (
                <a href="#" onClick={(e) => (e.preventDefault(), campo('mensagens', { ...c.mensagens, [t]: MODELOS_PADRAO[t] }))}>
                  voltar ao texto original
                </a>
              )}
            </span>
            <textarea value={c.mensagens[t]} onChange={(e) => campo('mensagens', { ...c.mensagens, [t]: e.target.value })} />
          </label>
        ))}
      </div>

      <div className="cartao">
        <h3>Agenda</h3>
        <div className="grade g3" style={{ marginTop: 12 }}>
          <label className="campo">
            Duração padrão da consulta
            <select value={c.duracao_padrao} onChange={(e) => campo('duracao_padrao', Number(e.target.value))}>
              {[15, 20, 30, 40, 45, 60, 90].map((m) => (
                <option key={m} value={m}>
                  {m} min
                </option>
              ))}
            </select>
          </label>
          <label className="campo">
            Linhas da agenda a cada
            <select value={c.intervalo_agenda} onChange={(e) => campo('intervalo_agenda', Number(e.target.value))}>
              {[10, 15, 20, 30, 60].map((m) => (
                <option key={m} value={m}>
                  {m} min
                </option>
              ))}
            </select>
          </label>
        </div>
        <table className="tabela" style={{ marginTop: 16, maxWidth: 560 }}>
          <thead>
            <tr>
              <th>Dia</th>
              <th>Atende</th>
              <th>Início</th>
              <th>Fim</th>
            </tr>
          </thead>
          <tbody>
            {c.horarios.map((h, i) => (
              <tr key={i}>
                <td>{DIAS_SEMANA[i]}</td>
                <td>
                  <input type="checkbox" checked={h.aberto} onChange={(e) => horario(i, { aberto: e.target.checked })} />
                </td>
                <td>
                  <input type="time" disabled={!h.aberto} value={h.inicio} onChange={(e) => horario(i, { inicio: e.target.value })} />
                </td>
                <td>
                  <input type="time" disabled={!h.aberto} value={h.fim} onChange={(e) => horario(i, { fim: e.target.value })} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="cartao">
        <h3>Agendamento online (link público)</h3>
        <p className="suave pequeno">
          Uma página onde qualquer pessoa vê os horários livres e pede uma avaliação. Ela só recebe os horários ocupados, sem nome de paciente. Os
          pedidos chegam em Mensagens › Pedidos do site, e saem da internet assim que chegam aqui.
        </p>
        <div className="grade g3" style={{ marginTop: 12 }}>
          <label className="campo" style={{ gridColumn: 'span 2' }}>
            Endereço da página
            <input
              placeholder="https://clinical-dents-agenda.….workers.dev"
              value={c.agenda_online.url}
              onChange={(e) => ao({ url: e.target.value })}
            />
          </label>
          <label className="campo">
            Situação
            <select value={c.agenda_online.ativo ? '1' : '0'} onChange={(e) => ao({ ativo: e.target.value === '1' })}>
              <option value="1">Ativo: aceitando pedidos</option>
              <option value="0">Pausado: a página não mostra horários</option>
            </select>
          </label>
          <label className="campo">
            Mostrar horários dos próximos
            <select value={c.agenda_online.dias} onChange={(e) => ao({ dias: Number(e.target.value) })}>
              {[7, 14, 21, 30, 45, 60].map((d) => (
                <option key={d} value={d}>
                  {d} dias
                </option>
              ))}
            </select>
          </label>
          <label className="campo">
            Antecedência mínima
            <select value={c.agenda_online.antecedencia_horas} onChange={(e) => ao({ antecedencia_horas: Number(e.target.value) })}>
              {[2, 4, 12, 24, 48].map((h) => (
                <option key={h} value={h}>
                  {h} horas
                </option>
              ))}
            </select>
          </label>
        </div>
        {c.agenda_online.url && (
          <div className="linha" style={{ marginTop: 12, flexWrap: 'wrap' }}>
            <button className="btn pequeno" onClick={copiarLink}>
              {copiado ? '✓ Link copiado' : 'Copiar link'}
            </button>
            <button className="btn pequeno" onClick={() => window.open(c.agenda_online.url.trim(), '_blank')}>
              Abrir a página
            </button>
            <span className="pequeno suave">
              {online?.erro
                ? `Última tentativa falhou: ${online.erro}`
                : online?.ultima_sincronizacao
                  ? `Atualizada às ${new Date(online.ultima_sincronizacao).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
                  : 'Salve para conectar.'}
            </span>
          </div>
        )}
        <p className="suave pequeno" style={{ marginBottom: 0 }}>
          A duração de cada horário é a duração padrão da consulta, e os dias e horas de atendimento são os da tabela acima. Se o computador
          ficar mais de 3 dias desligado, a página para de mostrar horários até ele voltar.
        </p>
      </div>

      <ProcedimentosConfig />

      <div className="cartao">
        <h3>Senha do sistema</h3>
        <p className="suave pequeno">
          A senha criptografa os dados. O sistema se bloqueia sozinho após 15 minutos sem uso.
        </p>
        <div className="grade g3">
          <label className="campo">
            Senha atual
            <input type="password" value={senhas.atual} onChange={(e) => setSenhas({ ...senhas, atual: e.target.value })} />
          </label>
          <label className="campo">
            Nova senha
            <input type="password" value={senhas.nova} onChange={(e) => setSenhas({ ...senhas, nova: e.target.value })} />
          </label>
          <label className="campo">
            Repita a nova senha
            <input type="password" value={senhas.repete} onChange={(e) => setSenhas({ ...senhas, repete: e.target.value })} />
          </label>
        </div>
        <div className="linha" style={{ marginTop: 12 }}>
          <button className="btn" onClick={trocarSenha} disabled={!senhas.atual || !senhas.nova}>
            Trocar senha
          </button>
          {msgSenha && <span className={msgSenha.tipo}>{msgSenha.texto}</span>}
        </div>
      </div>
    </>
  )
}
