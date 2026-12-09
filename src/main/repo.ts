import { createHash, randomBytes } from 'crypto'
import type { DB } from './db'
import type {
  Anexo,
  Evolucao,
  OdontogramaItem,
  OdontogramaItemInput,
  Procedimento,
  ProcedimentoInput,
  SituacaoItem,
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
import { PROCEDIMENTOS_PADRAO } from '@shared/odonto'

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

// Configurações que nunca saem do processo principal.
const CHAVES_INTERNAS = new Set(['chave_anexos'])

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
  constructor(private db: DB) {
    this.semearProcedimentos()
  }

  private semearProcedimentos(): void {
    const n = (this.db.prepare('SELECT count(*) AS n FROM procedimentos').get() as { n: number }).n
    if (n > 0) return
    const stmt = this.db.prepare(
      'INSERT INTO procedimentos (nome, categoria, preco, duracao, ativo) VALUES (?, ?, ?, ?, ?)'
    )
    this.db.transaction(() => {
      for (const p of PROCEDIMENTOS_PADRAO) stmt.run(p.nome, p.categoria, p.preco, p.duracao, p.ativo)
    })()
  }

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
      if (CHAVES_INTERNAS.has(l.chave)) continue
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
      for (const [k, v] of Object.entries(parcial)) if (!CHAVES_INTERNAS.has(k)) stmt.run(k, JSON.stringify(v))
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
  // ---------- Procedimentos ----------

  listarProcedimentos(incluirInativos = false): Procedimento[] {
    return this.db
      .prepare(`SELECT * FROM procedimentos WHERE (? = 1 OR ativo = 1) ORDER BY categoria, nome`)
      .all(incluirInativos ? 1 : 0) as Procedimento[]
  }

  salvarProcedimento(d: ProcedimentoInput, id?: number): Procedimento {
    if (!d.nome?.trim()) throw new Error('Informe o nome do procedimento.')
    const valores = [d.nome.trim(), (d.categoria ?? '').trim(), Number(d.preco) || 0, Number(d.duracao) || 30, d.ativo ? 1 : 0]
    let novoId = id
    if (id) {
      this.db
        .prepare('UPDATE procedimentos SET nome = ?, categoria = ?, preco = ?, duracao = ?, ativo = ? WHERE id = ?')
        .run(...valores, id)
      this.auditar('atualizar', 'procedimentos', id)
    } else {
      novoId = Number(
        this.db
          .prepare('INSERT INTO procedimentos (nome, categoria, preco, duracao, ativo) VALUES (?, ?, ?, ?, ?)')
          .run(...valores).lastInsertRowid
      )
      this.auditar('criar', 'procedimentos', novoId)
    }
    return this.db.prepare('SELECT * FROM procedimentos WHERE id = ?').get(novoId) as Procedimento
  }

  // ---------- Odontograma ----------

  odontograma(pacienteId: number): OdontogramaItem[] {
    return this.db
      .prepare(
        `SELECT o.*, p.nome AS procedimento_nome FROM odontograma_itens o
         LEFT JOIN procedimentos p ON p.id = o.procedimento_id
         WHERE o.paciente_id = ? AND o.removido = 0 ORDER BY o.dente, o.id`
      )
      .all(pacienteId) as OdontogramaItem[]
  }

  adicionarItens(pacienteId: number, itens: OdontogramaItemInput[]): OdontogramaItem[] {
    const stmt = this.db.prepare(
      `INSERT INTO odontograma_itens (paciente_id, dente, faces, condicao, procedimento_id, situacao, observacao, realizado_em)
       VALUES (?, ?, ?, ?, ?, ?, ?, CASE WHEN ? = 'realizado' THEN datetime('now','localtime') END)`
    )
    this.db.transaction(() => {
      for (const i of itens) {
        if (!i.condicao && !i.procedimento_id) throw new Error('Escolha uma condição ou um procedimento.')
        const r = stmt.run(
          pacienteId,
          i.dente,
          i.faces ?? '',
          i.condicao ?? null,
          i.procedimento_id ?? null,
          i.situacao,
          normalizar(i.observacao),
          i.situacao
        )
        this.auditar('criar', 'odontograma_itens', Number(r.lastInsertRowid))
      }
    })()
    return this.odontograma(pacienteId)
  }

  mudarSituacaoItem(id: number, situacao: SituacaoItem): void {
    this.db
      .prepare(
        `UPDATE odontograma_itens SET situacao = ?,
         realizado_em = CASE WHEN ? = 'realizado' THEN datetime('now','localtime') ELSE NULL END WHERE id = ?`
      )
      .run(situacao, situacao, id)
    this.auditar('situacao', 'odontograma_itens', id, { situacao })
  }

  /** Itens não são apagados de verdade: ficam marcados como removidos (auditoria). */
  removerItem(id: number): void {
    this.db.prepare('UPDATE odontograma_itens SET removido = 1 WHERE id = ?').run(id)
    this.auditar('remover', 'odontograma_itens', id)
  }

  // ---------- Evolução clínica ----------

  evolucoes(pacienteId: number): Evolucao[] {
    return this.db
      .prepare('SELECT * FROM evolucoes WHERE paciente_id = ? ORDER BY coalesce(finalizada_em, criada_em) DESC, id DESC')
      .all(pacienteId) as Evolucao[]
  }

  salvarRascunho(pacienteId: number, texto: string, id?: number): Evolucao {
    let novoId = id
    if (id) {
      this.db.prepare('UPDATE evolucoes SET texto = ? WHERE id = ? AND finalizada_em IS NULL').run(texto, id)
    } else {
      novoId = Number(
        this.db.prepare('INSERT INTO evolucoes (paciente_id, texto) VALUES (?, ?)').run(pacienteId, texto).lastInsertRowid
      )
    }
    return this.db.prepare('SELECT * FROM evolucoes WHERE id = ?').get(novoId) as Evolucao
  }

  excluirRascunho(id: number): void {
    this.db.prepare('DELETE FROM evolucoes WHERE id = ? AND finalizada_em IS NULL').run(id)
  }

  finalizarEvolucao(id: number): Evolucao {
    const e = this.db.prepare('SELECT * FROM evolucoes WHERE id = ?').get(id) as Evolucao | undefined
    if (!e) throw new Error('Registro não encontrado.')
    if (e.finalizada_em) return e
    if (!e.texto.trim()) throw new Error('A evolução está vazia.')
    const agora = (this.db.prepare(`SELECT datetime('now','localtime') AS t`).get() as { t: string }).t
    const hash = hashEvolucao({ ...e, finalizada_em: agora })
    this.db.prepare('UPDATE evolucoes SET finalizada_em = ?, hash = ? WHERE id = ?').run(agora, hash, id)
    this.auditar('finalizar', 'evolucoes', id)
    return this.db.prepare('SELECT * FROM evolucoes WHERE id = ?').get(id) as Evolucao
  }

  criarAdendo(id: number, texto: string): Evolucao {
    const e = this.db.prepare('SELECT * FROM evolucoes WHERE id = ?').get(id) as Evolucao | undefined
    if (!e?.finalizada_em) throw new Error('Só é possível fazer adendo de uma evolução finalizada.')
    if (!texto.trim()) throw new Error('O adendo está vazio.')
    const novo = Number(
      this.db
        .prepare('INSERT INTO evolucoes (paciente_id, texto, adendo_de) VALUES (?, ?, ?)')
        .run(e.paciente_id, texto, id).lastInsertRowid
    )
    return this.finalizarEvolucao(novo)
  }

  /** Confere se as evoluções finalizadas não foram adulteradas fora do sistema. */
  verificarEvolucoes(pacienteId: number): number[] {
    return this.evolucoes(pacienteId)
      .filter((e) => e.finalizada_em && e.hash !== hashEvolucao(e))
      .map((e) => e.id)
  }

  // ---------- Anexos (metadados; o arquivo cifrado fica em disco) ----------

  listarAnexos(pacienteId: number): Anexo[] {
    return this.db
      .prepare(
        `SELECT id, paciente_id, nome, tipo, tamanho, descricao, criado_em FROM anexos
         WHERE paciente_id = ? AND removido = 0 ORDER BY id DESC`
      )
      .all(pacienteId) as Anexo[]
  }

  registrarAnexo(a: { paciente_id: number; nome: string; tipo: string; tamanho: number; arquivo: string; hash: string }): Anexo {
    const id = Number(
      this.db
        .prepare('INSERT INTO anexos (paciente_id, nome, tipo, tamanho, arquivo, hash) VALUES (?, ?, ?, ?, ?, ?)')
        .run(a.paciente_id, a.nome, a.tipo, a.tamanho, a.arquivo, a.hash).lastInsertRowid
    )
    this.auditar('criar', 'anexos', id)
    return this.listarAnexos(a.paciente_id).find((x) => x.id === id)!
  }

  arquivoDoAnexo(id: number): { arquivo: string; nome: string; tipo: string; hash: string } {
    const a = this.db.prepare('SELECT arquivo, nome, tipo, hash FROM anexos WHERE id = ?').get(id) as
      | { arquivo: string; nome: string; tipo: string; hash: string }
      | undefined
    if (!a) throw new Error('Anexo não encontrado.')
    return a
  }

  descreverAnexo(id: number, descricao: string): void {
    this.db.prepare('UPDATE anexos SET descricao = ? WHERE id = ?').run(normalizar(descricao), id)
  }

  /** O arquivo cifrado continua guardado; o anexo só some da lista. */
  removerAnexo(id: number): void {
    this.db.prepare('UPDATE anexos SET removido = 1 WHERE id = ?').run(id)
    this.auditar('remover', 'anexos', id)
  }

  /** Chave aleatória dos anexos, guardada dentro do banco (que já é cifrado pela senha). */
  chaveAnexos(): Buffer {
    const linha = this.db.prepare(`SELECT valor FROM configuracoes WHERE chave = 'chave_anexos'`).get() as
      | { valor: string }
      | undefined
    if (linha) return Buffer.from(JSON.parse(linha.valor), 'hex')
    const chave = randomBytes(32)
    this.db
      .prepare(`INSERT INTO configuracoes (chave, valor) VALUES ('chave_anexos', ?)`)
      .run(JSON.stringify(chave.toString('hex')))
    return chave
  }
}

function hashEvolucao(e: Pick<Evolucao, 'paciente_id' | 'criada_em' | 'finalizada_em' | 'texto' | 'adendo_de'>): string {
  return createHash('sha256')
    .update([e.paciente_id, e.criada_em, e.finalizada_em, e.adendo_de ?? '', e.texto].join('\u0001'))
    .digest('hex')
}

function normalizar<T>(v: T): T | null {
  if (v === undefined || v === null) return null
  if (typeof v === 'string') {
    const t = v.trim()
    return (t === '' ? null : t) as T | null
  }
  return v
}
