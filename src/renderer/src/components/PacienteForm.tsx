import { useState } from 'react'
import type { Paciente, PacienteInput } from '@shared/types'
import { api } from '../lib/api'
import { cpfValido, idade, mascararCPF, mascararTelefone } from '../lib/formato'
import { Modal } from './Modal'

const VAZIO: PacienteInput = {
  nome: '',
  cpf: '',
  nascimento: '',
  sexo: '',
  telefone: '',
  whatsapp: '',
  whatsapp_optin: 0,
  email: '',
  endereco: '',
  responsavel_nome: '',
  responsavel_cpf: '',
  observacoes: ''
}

export function PacienteForm(props: {
  paciente?: Paciente
  nomeInicial?: string
  aoSalvar: (p: Paciente) => void
  aoFechar: () => void
}) {
  const [d, setD] = useState<PacienteInput>(() =>
    props.paciente ? { ...VAZIO, ...props.paciente } : { ...VAZIO, nome: props.nomeInicial ?? '' }
  )
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  const campo = <K extends keyof PacienteInput>(k: K, v: PacienteInput[K]): void => setD({ ...d, [k]: v })
  const menor = d.nascimento ? Number(idade(d.nascimento).split(' ')[0]) < 18 : false

  async function salvar(): Promise<void> {
    setErro('')
    if (!d.nome.trim()) return setErro('Informe o nome.')
    if (d.cpf && !cpfValido(d.cpf)) return setErro('CPF inválido.')
    if (d.responsavel_cpf && !cpfValido(d.responsavel_cpf)) return setErro('CPF do responsável inválido.')
    setSalvando(true)
    try {
      const p = props.paciente
        ? await api.atualizarPaciente(props.paciente.id, d)
        : await api.criarPaciente(d)
      props.aoSalvar(p)
    } catch (e) {
      setErro((e as Error).message)
      setSalvando(false)
    }
  }

  return (
    <Modal
      titulo={props.paciente ? 'Editar paciente' : 'Novo paciente'}
      aoFechar={props.aoFechar}
      largo
      rodape={
        <>
          <button className="btn" onClick={props.aoFechar}>
            Cancelar
          </button>
          <button className="btn primario" onClick={salvar} disabled={salvando}>
            Salvar
          </button>
        </>
      }
    >
      <div className="grade g4">
        <label className="campo span2">
          Nome completo *
          <input autoFocus value={d.nome} onChange={(e) => campo('nome', e.target.value)} />
        </label>
        <label className="campo">
          CPF
          <input value={d.cpf ?? ''} onChange={(e) => campo('cpf', mascararCPF(e.target.value))} />
        </label>
        <label className="campo">
          Nascimento {d.nascimento && <span>({idade(d.nascimento)})</span>}
          <input type="date" value={d.nascimento ?? ''} onChange={(e) => campo('nascimento', e.target.value)} />
        </label>
        <label className="campo">
          Sexo
          <select value={d.sexo ?? ''} onChange={(e) => campo('sexo', e.target.value)}>
            <option value=""></option>
            <option value="F">Feminino</option>
            <option value="M">Masculino</option>
            <option value="O">Outro</option>
          </select>
        </label>
        <label className="campo">
          Telefone
          <input
            value={d.telefone ?? ''}
            onChange={(e) => campo('telefone', mascararTelefone(e.target.value))}
          />
        </label>
        <label className="campo">
          WhatsApp
          <input
            value={d.whatsapp ?? ''}
            placeholder="Se diferente do telefone"
            onChange={(e) => campo('whatsapp', mascararTelefone(e.target.value))}
          />
        </label>
        <label className="campo">
          E-mail
          <input value={d.email ?? ''} onChange={(e) => campo('email', e.target.value)} />
        </label>
        <label className="campo span4" style={{ gridColumn: '1 / -1' }}>
          Endereço
          <input value={d.endereco ?? ''} onChange={(e) => campo('endereco', e.target.value)} />
        </label>
        {(menor || d.responsavel_nome) && (
          <>
            <label className="campo span2">
              Responsável {menor && '(paciente menor de idade)'}
              <input
                value={d.responsavel_nome ?? ''}
                onChange={(e) => campo('responsavel_nome', e.target.value)}
              />
            </label>
            <label className="campo">
              CPF do responsável
              <input
                value={d.responsavel_cpf ?? ''}
                onChange={(e) => campo('responsavel_cpf', mascararCPF(e.target.value))}
              />
            </label>
          </>
        )}
        <label className="campo" style={{ gridColumn: '1 / -1' }}>
          Observações
          <textarea value={d.observacoes ?? ''} onChange={(e) => campo('observacoes', e.target.value)} />
        </label>
        <label className="check" style={{ gridColumn: '1 / -1' }}>
          <input
            type="checkbox"
            checked={!!d.whatsapp_optin}
            onChange={(e) => campo('whatsapp_optin', e.target.checked ? 1 : 0)}
          />
          Aceita receber lembretes e mensagens pelo WhatsApp
        </label>
      </div>
      {erro && (
        <div className="erro" style={{ marginTop: 12 }}>
          {erro}
        </div>
      )}
    </Modal>
  )
}
