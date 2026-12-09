import type { DB } from './db'
import type {
  Agendamento,
  AgendamentoInput,
  Anamnese,
  AnamneseRespostas,
  Configuracoes,
  Paciente,
  PacienteInput,
  PacienteResumo
} from '@shared/types'
import { calcularAlertas } from '@shared/anamnese'

const CONFIG_PADRAO: Configuracoes = {
  consultorio_nome: 'Clinical Dents',
  dentista_nome: 'Dr. Marcelo Peres de Amorim Ferreira',
  cro: '',
  endereco: 'Av. Itacira, 2962, conjunto 804 - Planalto Paulista, São Paulo - SP, 04061-003',
  telefone: '',
  email: 'clinicaldents@gmail.com',
  duracao_padrao: 30,
  intervalo_agenda: 30,
  horarios: [
    { aberto: false, inicio: '08:00', fim: '12:00' }, // domingo
    { aberto: true, inicio: '08:00', fim: '20:00' },
    { aberto: true, inicio: '08:00', fim: '20:00' },
    { aberto: true, inicio: '08:00', fim: '20:00' },
    { aberto: true, inicio: '08:00', fim: '20:00' },
    { aberto: true, inicio: '08:00', fim: '20:00' },
    { aberto: true, inicio: '10:00', fim: '14:00' } // sábado
  ],
  backup_pasta_extra: '',
  backup_ultimo: ''
}

const CAMPOS_PACIENTE = [
  'nome',
  'cpf',
  'nascimento',
  'sexo',
  'telefone',
  'whatsapp',
  'whatsapp_optin',
  'email',
  'endereco',
  'responsavel_nome',
  'responsavel_cpf',
  'observacoes'
] as const

export class Repo {
  constructor(private db: DB) {}

  private auditar(acao: string, tabela: string, id: number | null, detalhe?: unknown): void {
    this.db
      .prepare('INSERT INTO auditoria (acao, tabela, registro_id, detalhe) VALUES (?, ?, ?, ?)')
      .run(acao, tabela, id, detalhe === undefined ? null : JSON.stringify(detalhe))
  }

  // ---------- Configurações ----------

  configuracoes(): Configuracoes {
    const linhas = this.db.prepare('SELECT chave, valor FROM configuracoes').all() as {
      chave: string
      valor: string
    }[]
    const cfg: Record<string, unknown> = { ...CONFIG_PADRAO }
    for (const l of linhas) {
      try {
        cfg[l.chave] = JSON.parse(l.valor)
      } catch {
        cfg[l.chave] = l.valor
      }
    }
    return cfg as unknown as Configuracoes
  }

  salvarConfiguracoes(parcial: Partial<Configuracoes>): Configuracoes {
    const stmt = this.db.prepare(
      'INSERT INTO configuracoes (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor'
    )
    this.db.transaction(() => {
      for (const [k, v] of Object.entries(parcial)) stmt.run(k, JSON.stringify(v))
    })()
    return this.configuracoes()
  }

  // ---------- Pacientes ----------

  listarPacientes(busca: string, incluirInativos: boolean): PacienteResumo[] {
    const termo = `%${busca.trim()}%`
    const digitos = busca.replace(/\D/g, '')
    const sql = `
      SELECT p.id, p.nome, p.cpf, p.nascimento, p.telefone, p.whatsapp, p.ativo,
        (SELECT a.alertas FROM anamneses a WHERE a.paciente_id = p.id ORDER BY a.id DESC LIMIT 1) AS alertas,
        (SELECT max(g.inicio) FROM agendamentos g WHERE g.paciente_id = p.id AND g.status = 'atendido') AS ultima_consulta,
        (SELECT min(g.inicio) FROM agendamentos g WHERE g.paciente_id = p.id
           AND g.status IN ('agendado','confirmado') AND g.inicio >= strftime('%Y-%m-%dT%H:%M','now','localtime')) AS proxima_consulta
      FROM pacientes p
      WHERE (? = 1 OR p.ativo = 1)
        AND (p.nome LIKE ? COLLATE NOCASE
             OR (? <> '' AND (replace(replace(p.cpf,'.',''),'-','') LIKE ?
                              OR replace(replace(replace(replace(p.telefone,'(',''),')',''),'-',''),' ','') LIKE ?
                              OR replace(replace(replace(replace(p.whatsapp,'(',''),')',''),'-',''),' ','') LIKE ?)))
      ORDER BY p.nome COLLATE NOCASE
      LIMIT 500`
    const d = `%${digitos}%`
    return this.db
      .prepare(sql)
      .all(incluirInativos ? 1 : 0, termo, digitos, d, d, d) as PacienteResumo[]
  }

  obterPaciente(id: number): Paciente | undefined {
    return this.db.prepare('SELECT * FROM pacientes WHERE id = ?').get(id) as Paciente | undefined
  }

  criarPaciente(dados: PacienteInput): Paciente {
    this.validarPaciente(dados)
    const valores = CAMPOS_PACIENTE.map((c) => normalizar(dados[c]))
    const r = this.db
      .prepare(
        `INSERT INTO pacientes (${CAMPOS_PACIENTE.join(', ')}) VALUES (${CAMPOS_PACIENTE.map(() => '?').join(', ')})`
      )
      .run(...valores)
    const id = Number(r.lastInsertRowid)
    this.auditar('criar', 'pacientes', id)
    return this.obterPaciente(id)!
  }

  atualizarPaciente(id: number, dados: PacienteInput): Paciente {
    this.validarPaciente(dados, id)
    const valores = CAMPOS_PACIENTE.map((c) => normalizar(dados[c]))
    this.db
      .prepare(
        `UPDATE pacientes SET ${CAMPOS_PACIENTE.map((c) => `${c} = ?`).join(', ')},
         atualizado_em = datetime('now','localtime') WHERE id = ?`
      )
      .run(...valores, id)
    this.auditar('atualizar', 'pacientes', id)
    return this.obterPaciente(id)!
  }

  /** Pacientes nunca são apagados (guarda do prontuário por 20+ anos): só inativados. */
  definirAtivo(id: number, ativo: boolean): void {
    this.db
      .prepare(`UPDATE pacientes SET ativo = ?, atualizado_em = datetime('now','localtime') WHERE id = ?`)
      .run(ativo ? 1 : 0, id)
    this.auditar(ativo ? 'reativar' : 'inativar', 'pacientes', id)
  }

  private validarPaciente(dados: PacienteInput, id?: number): void {
    if (!dados.nome || !dados.nome.trim()) throw new Error('Informe o nome do paciente.')
    const cpf = normalizar(dados.cpf)
    if (cpf) {
      const outro = this.db
        .prepare('SELECT id, nome FROM pacientes WHERE cpf = ? AND id <> ?')
        .get(cpf, id ?? -1) as { id: number; nome: string } | undefined
      if (outro) throw new Error(`Este CPF já está cadastrado para ${outro.nome}.`)
    }
  }

  // ---------- Anamnese ----------

  ultimaAnamnese(pacienteId: number): Anamnese | null {
    const linha = this.db
      .prepare('SELECT * FROM anamneses WHERE paciente_id = ? ORDER BY id DESC LIMIT 1')
      .get(pacienteId) as (Omit<Anamnese, 'respostas'> & { respostas: string }) | undefined
    if (!linha) return null
    return { ...linha, respostas: JSON.parse(linha.respostas) }
  }

  /** Cada atualização gera uma nova versão; as anteriores ficam guardadas. */
  salvarAnamnese(pacienteId: number, respostas: AnamneseRespostas): Anamnese {
    const alertas = calcularAlertas(respostas)
    const r = this.db
      .prepare('INSERT INTO anamneses (paciente_id, respostas, alertas) VALUES (?, ?, ?)')
      .run(pacienteId, JSON.stringify(respostas), alertas)
    this.auditar('criar', 'anamneses', Number(r.lastInsertRowid), { paciente_id: pacienteId })
    return this.ultimaAnamnese(pacienteId)!
  }

  // ---------- Agenda ----------

  listarAgendamentos(de: string, ate: string): Agendamento[] {
    return this.db
      .prepare(
        `SELECT g.*, p.nome AS paciente_nome, p.telefone AS paciente_telefone,
           (SELECT a.alertas FROM anamneses a WHERE a.paciente_id = g.paciente_id ORDER BY a.id DESC LIMIT 1) AS paciente_alertas
         FROM agendamentos g LEFT JOIN pacientes p ON p.id = g.paciente_id
         WHERE g.inicio < ? AND g.fim > ?
         ORDER BY g.inicio`
      )
      .all(ate, de) as Agendamento[]
  }

  agendamentosDoPaciente(pacienteId: number): Agendamento[] {
    return this.db
      .prepare('SELECT * FROM agendamentos WHERE paciente_id = ? ORDER BY inicio DESC')
      .all(pacienteId) as Agendamento[]
  }

  salvarAgendamento(dados: AgendamentoInput, id?: number): Agendamento {
    if (dados.fim <= dados.inicio) throw new Error('O horário de término deve ser depois do início.')
    if (dados.tipo !== 'bloqueio' && !dados.paciente_id) throw new Error('Escolha o paciente.')
    const conflito = this.db
      .prepare(
        `SELECT g.inicio, coalesce(p.nome, 'Horário bloqueado') AS nome FROM agendamentos g
         LEFT JOIN pacientes p ON p.id = g.paciente_id
         WHERE g.inicio < ? AND g.fim > ? AND g.status <> 'cancelado' AND g.id <> ? LIMIT 1`
      )
      .get(dados.fim, dados.inicio, id ?? -1) as { inicio: string; nome: string } | undefined
    if (conflito && dados.status !== 'cancelado') {
      throw new Error(`Conflito com ${conflito.nome} às ${conflito.inicio.slice(11, 16)}.`)
    }
    const valores = [
      dados.paciente_id,
      dados.inicio,
      dados.fim,
      dados.tipo,
      dados.status,
      normalizar(dados.observacao)
    ]
    let novoId = id
    if (id) {
      this.db
        .prepare(
          `UPDATE agendamentos SET paciente_id = ?, inicio = ?, fim = ?, tipo = ?, status = ?, observacao = ?,
           atualizado_em = datetime('now','localtime') WHERE id = ?`
        )
        .run(...valores, id)
      this.auditar('atualizar', 'agendamentos', id, { status: dados.status })
    } else {
      const r = this.db
        .prepare(
          'INSERT INTO agendamentos (paciente_id, inicio, fim, tipo, status, observacao) VALUES (?, ?, ?, ?, ?, ?)'
        )
        .run(...valores)
      novoId = Number(r.lastInsertRowid)
      this.auditar('criar', 'agendamentos', novoId)
    }
    return this.db.prepare('SELECT * FROM agendamentos WHERE id = ?').get(novoId) as Agendamento
  }

  mudarStatus(id: number, status: Agendamento['status']): void {
    this.db
      .prepare(`UPDATE agendamentos SET status = ?, atualizado_em = datetime('now','localtime') WHERE id = ?`)
      .run(status, id)
    this.auditar('status', 'agendamentos', id, { status })
  }

  /** Só horários bloqueados podem ser apagados; consultas são canceladas (ficam no histórico). */
  excluirBloqueio(id: number): void {
    const g = this.db.prepare('SELECT tipo FROM agendamentos WHERE id = ?').get(id) as
      | { tipo: string }
      | undefined
    if (!g || g.tipo !== 'bloqueio') throw new Error('Consultas não são apagadas: use "Cancelado".')
    this.db.prepare('DELETE FROM agendamentos WHERE id = ?').run(id)
    this.auditar('excluir', 'agendamentos', id)
  }

  aniversariantes(mes: number): { id: number; nome: string; nascimento: string; whatsapp: string | null }[] {
    return this.db
      .prepare(
        `SELECT id, nome, nascimento, whatsapp FROM pacientes
         WHERE ativo = 1 AND nascimento IS NOT NULL AND cast(substr(nascimento, 6, 2) AS INTEGER) = ?
         ORDER BY substr(nascimento, 9, 2)`
      )
      .all(mes) as { id: number; nome: string; nascimento: string; whatsapp: string | null }[]
  }
}

function normalizar<T>(v: T): T | null {
  if (v === undefined || v === null) return null
  if (typeof v === 'string') {
    const t = v.trim()
    return (t === '' ? null : t) as T | null
  }
  return v
}
