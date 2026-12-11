import { createHash, randomBytes } from 'crypto'
import type { DB } from './db'
import type {
  SolicitacaoOnline,
  Acordo,
  LinhaRepasse,
  Profissional,
  ProfissionalInput,
  CentralMensagens,
  ItemMensagem,
  AtestadoDados,
  Despesa,
  DespesaInput,
  Documento,
  LinhaCarneLeao,
  Orcamento,
  OrcamentoInput,
  OrcamentoItem,
  PlanoPagamento,
  ReceitaDados,
  Recebimento,
  RecebimentoInput,
  ResumoFinanceiro,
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
import { MODELOS_PADRAO, dataCard, digitosTelefone, primeiroNome, quando, tempoDesde } from '@shared/mensagens'
import { calcularTotal, centavos, dividirParcelas, somarMeses } from '@shared/financeiro'

const CONFIG_PADRAO: Configuracoes = {
  consultorio_nome: 'Clinical Dents',
  dentista_nome: 'Dr. Marcelo Peres de Amorim Ferreira',
  cro: 'CRO-SP 42944',
  endereco: 'Av. Itacira, 2962, conjunto 804 - Planalto Paulista, São Paulo - SP, 04061-003',
  telefone: '',
  email: 'clinicaldents@gmail.com',
  dentista_cpf: '',
  cidade: 'São Paulo',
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
  backup_ultimo: '',
  whatsapp_modo: 'web',
  retorno_meses: 6,
  mensagens: { ...MODELOS_PADRAO },
  agenda_online: { ativo: false, url: '', dias: 21, antecedencia_horas: 12 }
}

// Configurações que nunca saem do processo principal.
const CHAVES_INTERNAS = new Set(['chave_anexos', 'agenda_online_token'])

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
    this.semearTitular()
    this.preencherCro()
  }

  /** CRO do Dr. Marcelo (informado em 10/12/2026), só onde ainda está em branco. */
  private preencherCro(): void {
    const CRO = CONFIG_PADRAO.cro
    const c = this.db.prepare(`SELECT valor FROM configuracoes WHERE chave = 'cro'`).get() as { valor: string } | undefined
    if (c && !JSON.parse(c.valor)) this.salvarConfiguracoes({ cro: CRO })
    this.db.prepare(`UPDATE profissionais SET cro = ? WHERE acordo = 'titular' AND (cro IS NULL OR cro = '')`).run(CRO)
    // Azul antigo do titular passa para o azul da marca.
    this.db.prepare(`UPDATE profissionais SET cor = '#0F4C81' WHERE acordo = 'titular' AND lower(cor) = '#1d4d9f'`).run()
  }

  /** O dentista dono do consultório vira o primeiro profissional da equipe. */
  private semearTitular(): void {
    const n = (this.db.prepare('SELECT count(*) AS n FROM profissionais').get() as { n: number }).n
    if (n > 0) return
    const cfg = this.configuracoes()
    this.db
      .prepare(`INSERT INTO profissionais (nome, cro, cpf, acordo, cor) VALUES (?, ?, ?, 'titular', '#0F4C81')`)
      .run(cfg.dentista_nome, cfg.cro || null, cfg.dentista_cpf || null)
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

  /** Login de quem está usando o sistema; vai junto em cada registro da auditoria. */
  usuarioAtual: string | null = null

  private auditar(acao: string, tabela: string, id: number | null, detalhe?: unknown): void {
    this.db
      .prepare('INSERT INTO auditoria (acao, tabela, registro_id, detalhe, usuario) VALUES (?, ?, ?, ?, ?)')
      .run(acao, tabela, id, detalhe === undefined ? null : JSON.stringify(detalhe), this.usuarioAtual)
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
    // Modelos novos que ainda não foram personalizados vêm do padrão.
    cfg.mensagens = { ...MODELOS_PADRAO, ...((cfg.mensagens as object) ?? {}) }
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
        `SELECT g.*, p.nome AS paciente_nome, coalesce(p.whatsapp, p.telefone) AS paciente_telefone,
           (SELECT a.alertas FROM anamneses a WHERE a.paciente_id = g.paciente_id ORDER BY a.id DESC LIMIT 1) AS paciente_alertas,
           pr.nome AS profissional_nome, pr.cor AS profissional_cor,
           s.id AS online_id, s.visto AS online_visto,
           (SELECT max(m.enviado_em) FROM mensagens m WHERE m.tipo = 'online_aceito' AND m.referencia = 'pedido-' || s.id) AS online_avisado_em
         FROM agendamentos g LEFT JOIN pacientes p ON p.id = g.paciente_id
         LEFT JOIN profissionais pr ON pr.id = g.profissional_id
         LEFT JOIN solicitacoes_online s ON s.agendamento_id = g.id
         WHERE g.inicio < ? AND g.fim > ?
         ORDER BY g.inicio`
      )
      .all(ate, de) as Agendamento[]
  }

  agendamentosDoPaciente(pacienteId: number): Agendamento[] {
    return this.db
      .prepare(
        `SELECT g.*, pr.nome AS profissional_nome FROM agendamentos g LEFT JOIN profissionais pr ON pr.id = g.profissional_id
         WHERE g.paciente_id = ? ORDER BY g.inicio DESC`
      )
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
      normalizar(dados.observacao),
      dados.profissional_id ?? null
    ]
    let novoId = id
    if (id) {
      this.db
        .prepare(
          `UPDATE agendamentos SET paciente_id = ?, inicio = ?, fim = ?, tipo = ?, status = ?, observacao = ?, profissional_id = ?,
           atualizado_em = datetime('now','localtime') WHERE id = ?`
        )
        .run(...valores, id)
      this.auditar('atualizar', 'agendamentos', id, { status: dados.status })
    } else {
      const r = this.db
        .prepare(
          'INSERT INTO agendamentos (paciente_id, inicio, fim, tipo, status, observacao, profissional_id) VALUES (?, ?, ?, ?, ?, ?, ?)'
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

  // ---------- Orçamentos ----------

  orcamentos(pacienteId: number): Orcamento[] {
    const lista = this.db
      .prepare('SELECT * FROM orcamentos WHERE paciente_id = ? ORDER BY id DESC')
      .all(pacienteId) as Omit<Orcamento, 'itens' | 'subtotal' | 'total'>[]
    return lista.map((o) => this.completarOrcamento(o))
  }

  obterOrcamento(id: number): Orcamento {
    const o = this.db.prepare('SELECT * FROM orcamentos WHERE id = ?').get(id) as
      | Omit<Orcamento, 'itens' | 'subtotal' | 'total'>
      | undefined
    if (!o) throw new Error('Orçamento não encontrado.')
    return this.completarOrcamento(o)
  }

  private completarOrcamento(o: Omit<Orcamento, 'itens' | 'subtotal' | 'total'>): Orcamento {
    const itens = this.db
      .prepare('SELECT * FROM orcamento_itens WHERE orcamento_id = ? ORDER BY dente = 0, dente, id')
      .all(o.id) as OrcamentoItem[]
    const contam = o.status === 'aprovado' ? itens.filter((i) => i.aprovado) : itens
    const t = calcularTotal(contam, o.desconto_tipo, o.desconto)
    return { ...o, itens, subtotal: t.subtotal, total: t.total }
  }

  salvarOrcamento(pacienteId: number, d: OrcamentoInput, id?: number): Orcamento {
    if (!d.itens.length) throw new Error('Inclua pelo menos um item no orçamento.')
    if (!d.validade) throw new Error('Informe a validade do orçamento.')
    for (const i of d.itens) if (!i.descricao?.trim()) throw new Error('Todo item precisa de uma descrição.')
    let novoId = id
    this.db.transaction(() => {
      const valores = [
        d.validade,
        d.desconto_tipo === 'percentual' ? 'percentual' : 'valor',
        Math.max(0, Number(d.desconto) || 0),
        normalizar(d.forma_pagamento),
        normalizar(d.observacao),
        d.profissional_id ?? null
      ]
      if (id) {
        const atual = this.db.prepare('SELECT status FROM orcamentos WHERE id = ?').get(id) as { status: string } | undefined
        if (atual?.status !== 'aberto') throw new Error('Só orçamentos em aberto podem ser editados.')
        this.db
          .prepare(
            'UPDATE orcamentos SET validade = ?, desconto_tipo = ?, desconto = ?, forma_pagamento = ?, observacao = ?, profissional_id = ? WHERE id = ?'
          )
          .run(...valores, id)
        this.db.prepare('DELETE FROM orcamento_itens WHERE orcamento_id = ?').run(id)
        this.auditar('atualizar', 'orcamentos', id)
      } else {
        novoId = Number(
          this.db
            .prepare(
              'INSERT INTO orcamentos (paciente_id, validade, desconto_tipo, desconto, forma_pagamento, observacao, profissional_id) VALUES (?, ?, ?, ?, ?, ?, ?)'
            )
            .run(pacienteId, ...valores).lastInsertRowid
        )
        this.auditar('criar', 'orcamentos', novoId)
      }
      const stmt = this.db.prepare(
        `INSERT INTO orcamento_itens (orcamento_id, odontograma_item_id, procedimento_id, descricao, dente, faces, valor)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      for (const i of d.itens) {
        stmt.run(novoId, i.odontograma_item_id ?? null, i.procedimento_id ?? null, i.descricao.trim(), i.dente || 0, i.faces ?? '', centavos(i.valor))
      }
    })()
    return this.obterOrcamento(novoId!)
  }

  /**
   * Aprova o orçamento (todos ou só alguns itens) e já lança as parcelas a receber.
   */
  aprovarOrcamento(id: number, itensAprovados: number[], plano: PlanoPagamento): Orcamento {
    const o = this.obterOrcamento(id)
    if (o.status !== 'aberto') throw new Error('Este orçamento não está em aberto.')
    const aprovados = new Set(itensAprovados)
    if (!o.itens.some((i) => aprovados.has(i.id))) throw new Error('Marque pelo menos um item aprovado.')
    if (!plano.primeiro_vencimento) throw new Error('Informe a data do primeiro pagamento.')
    this.db.transaction(() => {
      const stmt = this.db.prepare('UPDATE orcamento_itens SET aprovado = ? WHERE id = ?')
      for (const i of o.itens) stmt.run(aprovados.has(i.id) ? 1 : 0, i.id)
      this.db
        .prepare(`UPDATE orcamentos SET status = 'aprovado', aprovado_em = datetime('now','localtime') WHERE id = ?`)
        .run(id)
      const total = this.obterOrcamento(id).total
      if (total > 0) {
        this.lancarParcelas({
          paciente_id: o.paciente_id,
          profissional_id: o.profissional_id,
          orcamento_id: id,
          descricao: `Orçamento nº ${id}`,
          valor: total,
          vencimento: plano.primeiro_vencimento,
          parcelas: plano.parcelas,
          pago: plano.entrada_paga,
          forma: plano.forma,
          observacao: null
        })
      }
      this.auditar('aprovar', 'orcamentos', id, { itens: itensAprovados, plano })
    })()
    return this.obterOrcamento(id)
  }

  mudarStatusOrcamento(id: number, status: 'recusado' | 'cancelado' | 'aberto'): Orcamento {
    const o = this.obterOrcamento(id)
    if (status === 'aberto' && o.status !== 'recusado') throw new Error('Só um orçamento recusado pode ser reaberto.')
    this.db.transaction(() => {
      this.db.prepare('UPDATE orcamentos SET status = ? WHERE id = ?').run(status, id)
      // Parcelas ainda não pagas deixam de ser cobradas; as pagas continuam no caixa.
      if (status === 'cancelado') {
        this.db.prepare('UPDATE recebimentos SET cancelado = 1 WHERE orcamento_id = ? AND pago_em IS NULL').run(id)
      }
      this.auditar(status, 'orcamentos', id)
    })()
    return this.obterOrcamento(id)
  }

  // ---------- Recebimentos ----------

  private lancarParcelas(
    d: RecebimentoInput & { orcamento_id?: number | null; natureza?: 'paciente' | 'aluguel'; referencia?: string }
  ): number[] {
    if (!d.descricao?.trim()) throw new Error('Informe a descrição.')
    if (!(Number(d.valor) > 0)) throw new Error('Informe um valor maior que zero.')
    if (!d.vencimento) throw new Error('Informe a data.')
    const n = Math.max(1, Math.min(48, Math.floor(Number(d.parcelas) || 1)))
    const valores = dividirParcelas(centavos(d.valor), n)
    const hoje = this.hoje()
    const stmt = this.db.prepare(
      `INSERT INTO recebimentos (paciente_id, orcamento_id, descricao, valor, vencimento, pago_em, forma, parcela, observacao,
         profissional_id, natureza, referencia)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    const ids: number[] = []
    valores.forEach((v, i) => {
      const pago = i === 0 && d.pago
      const r = stmt.run(
        d.paciente_id ?? null,
        d.orcamento_id ?? null,
        d.descricao.trim(),
        v,
        somarMeses(d.vencimento, i),
        pago ? hoje : null,
        normalizar(d.forma),
        n > 1 ? `${i + 1}/${n}` : null,
        normalizar(d.observacao),
        d.profissional_id ?? null,
        d.natureza ?? 'paciente',
        d.referencia ?? null
      )
      ids.push(Number(r.lastInsertRowid))
    })
    return ids
  }

  criarRecebimento(d: RecebimentoInput): Recebimento[] {
    if (d.profissional_id) {
      const p = this.obterProfissional(d.profissional_id)
      if (p.acordo.startsWith('aluguel')) {
        throw new Error(`${p.nome} aluga a sala e recebe direto do paciente: este valor não entra no caixa do consultório.`)
      }
    }
    let ids: number[] = []
    this.db.transaction(() => {
      ids = this.lancarParcelas(d)
      for (const id of ids) this.auditar('criar', 'recebimentos', id)
    })()
    return ids.map((id) => this.obterRecebimento(id))
  }

  obterRecebimento(id: number): Recebimento {
    const r = this.db
      .prepare(
        `SELECT r.*, coalesce(p.nome, pr.nome) AS paciente_nome, pr.nome AS profissional_nome FROM recebimentos r
         LEFT JOIN pacientes p ON p.id = r.paciente_id LEFT JOIN profissionais pr ON pr.id = r.profissional_id WHERE r.id = ?`
      )
      .get(id) as Recebimento | undefined
    if (!r) throw new Error('Lançamento não encontrado.')
    return r
  }

  /** Lançamentos pagos no período, ou que vencem nele e ainda não foram pagos. */
  listarRecebimentos(de: string, ate: string): Recebimento[] {
    return this.db
      .prepare(
        `SELECT r.*, coalesce(p.nome, pr.nome) AS paciente_nome, pr.nome AS profissional_nome FROM recebimentos r
         LEFT JOIN pacientes p ON p.id = r.paciente_id LEFT JOIN profissionais pr ON pr.id = r.profissional_id
         WHERE (r.pago_em BETWEEN ? AND ?) OR (r.pago_em IS NULL AND r.vencimento BETWEEN ? AND ?)
         ORDER BY coalesce(r.pago_em, r.vencimento), r.id`
      )
      .all(de, ate, de, ate) as Recebimento[]
  }

  recebimentosEmAtraso(): Recebimento[] {
    return this.db
      .prepare(
        `SELECT r.*, coalesce(p.nome, pr.nome) AS paciente_nome, pr.nome AS profissional_nome FROM recebimentos r
         LEFT JOIN pacientes p ON p.id = r.paciente_id LEFT JOIN profissionais pr ON pr.id = r.profissional_id
         WHERE r.pago_em IS NULL AND r.cancelado = 0 AND r.vencimento < ? ORDER BY r.vencimento`
      )
      .all(this.hoje()) as Recebimento[]
  }

  recebimentosDoPaciente(pacienteId: number): Recebimento[] {
    return this.db
      .prepare(
        `SELECT r.*, coalesce(p.nome, pr.nome) AS paciente_nome, pr.nome AS profissional_nome FROM recebimentos r
         LEFT JOIN pacientes p ON p.id = r.paciente_id LEFT JOIN profissionais pr ON pr.id = r.profissional_id
         WHERE r.paciente_id = ? ORDER BY r.vencimento DESC, r.id DESC`
      )
      .all(pacienteId) as Recebimento[]
  }

  receber(id: number, data: string, forma: string): Recebimento {
    const r = this.obterRecebimento(id)
    if (r.cancelado) throw new Error('Este lançamento está cancelado.')
    this.db.prepare('UPDATE recebimentos SET pago_em = ?, forma = ? WHERE id = ?').run(data || this.hoje(), normalizar(forma), id)
    this.auditar('receber', 'recebimentos', id, { data, forma })
    return this.obterRecebimento(id)
  }

  /** Desfaz um recebimento marcado por engano. */
  estornarRecebimento(id: number): Recebimento {
    this.db.prepare('UPDATE recebimentos SET pago_em = NULL WHERE id = ?').run(id)
    this.auditar('estornar', 'recebimentos', id)
    return this.obterRecebimento(id)
  }

  editarRecebimento(id: number, d: { descricao: string; valor: number; vencimento: string; observacao: string | null }): Recebimento {
    const r = this.obterRecebimento(id)
    if (r.pago_em) throw new Error('Lançamento já recebido: desfaça o recebimento antes de editar.')
    if (!(Number(d.valor) > 0)) throw new Error('Informe um valor maior que zero.')
    this.db
      .prepare('UPDATE recebimentos SET descricao = ?, valor = ?, vencimento = ?, observacao = ? WHERE id = ?')
      .run(d.descricao.trim() || r.descricao, centavos(d.valor), d.vencimento || r.vencimento, normalizar(d.observacao), id)
    this.auditar('atualizar', 'recebimentos', id)
    return this.obterRecebimento(id)
  }

  cancelarRecebimento(id: number, cancelado = true): Recebimento {
    const r = this.obterRecebimento(id)
    if (cancelado && r.pago_em) throw new Error('Lançamento já recebido: desfaça o recebimento antes de cancelar.')
    this.db.prepare('UPDATE recebimentos SET cancelado = ? WHERE id = ?').run(cancelado ? 1 : 0, id)
    this.auditar(cancelado ? 'cancelar' : 'reativar', 'recebimentos', id)
    return this.obterRecebimento(id)
  }

  // ---------- Despesas ----------

  listarDespesas(de: string, ate: string): Despesa[] {
    return this.db.prepare('SELECT * FROM despesas WHERE data BETWEEN ? AND ? ORDER BY data, id').all(de, ate) as Despesa[]
  }

  salvarDespesa(d: DespesaInput, id?: number): Despesa {
    if (!d.descricao?.trim()) throw new Error('Informe a descrição da despesa.')
    if (!(Number(d.valor) > 0)) throw new Error('Informe um valor maior que zero.')
    if (!d.data) throw new Error('Informe a data.')
    const valores = [d.data, d.descricao.trim(), d.categoria || 'Outros', centavos(d.valor), d.dedutivel ? 1 : 0, normalizar(d.observacao)]
    const extras = [d.profissional_id ?? null, d.referencia ?? null]
    let novoId = id
    if (id) {
      this.db
        .prepare('UPDATE despesas SET data = ?, descricao = ?, categoria = ?, valor = ?, dedutivel = ?, observacao = ? WHERE id = ?')
        .run(...valores, id)
      this.auditar('atualizar', 'despesas', id)
    } else {
      novoId = Number(
        this.db
          .prepare(
            'INSERT INTO despesas (data, descricao, categoria, valor, dedutivel, observacao, profissional_id, referencia) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
          )
          .run(...valores, ...extras).lastInsertRowid
      )
      this.auditar('criar', 'despesas', novoId)
    }
    return this.db.prepare('SELECT * FROM despesas WHERE id = ?').get(novoId) as Despesa
  }

  excluirDespesa(id: number): void {
    const d = this.db.prepare('SELECT * FROM despesas WHERE id = ?').get(id)
    this.db.prepare('DELETE FROM despesas WHERE id = ?').run(id)
    this.auditar('excluir', 'despesas', id, d)
  }

  // ---------- Resumo e Carnê-Leão ----------

  resumoFinanceiro(de: string, ate: string): ResumoFinanceiro {
    const um = (sql: string, ...a: unknown[]): number =>
      centavos((this.db.prepare(sql).get(...a) as { v: number | null }).v ?? 0)
    return {
      recebido: um('SELECT sum(valor) AS v FROM recebimentos WHERE cancelado = 0 AND pago_em BETWEEN ? AND ?', de, ate),
      a_receber: um(
        'SELECT sum(valor) AS v FROM recebimentos WHERE cancelado = 0 AND pago_em IS NULL AND vencimento BETWEEN ? AND ?',
        de,
        ate
      ),
      em_atraso: um('SELECT sum(valor) AS v FROM recebimentos WHERE cancelado = 0 AND pago_em IS NULL AND vencimento < ?', this.hoje()),
      despesas: um('SELECT sum(valor) AS v FROM despesas WHERE data BETWEEN ? AND ?', de, ate),
      despesas_dedutiveis: um('SELECT sum(valor) AS v FROM despesas WHERE dedutivel = 1 AND data BETWEEN ? AND ?', de, ate)
    }
  }

  /**
   * Rendimentos recebidos de pessoas físicas no período, por quem pagou.
   * Paciente com responsável cadastrado (menor de idade) → o responsável é o pagador.
   */
  carneLeao(de: string, ate: string): LinhaCarneLeao[] {
    const linhas = this.db
      .prepare(
        `SELECT p.nome, p.cpf, p.responsavel_nome, p.responsavel_cpf, r.paciente_id, r.descricao, r.valor,
           r.natureza, pr.nome AS prof_nome, pr.cpf AS prof_cpf
         FROM recebimentos r LEFT JOIN pacientes p ON p.id = r.paciente_id LEFT JOIN profissionais pr ON pr.id = r.profissional_id
         WHERE r.cancelado = 0 AND r.pago_em BETWEEN ? AND ?`
      )
      .all(de, ate) as {
      nome: string | null
      cpf: string | null
      responsavel_nome: string | null
      responsavel_cpf: string | null
      paciente_id: number | null
      descricao: string
      valor: number
      natureza: 'paciente' | 'aluguel'
      prof_nome: string | null
      prof_cpf: string | null
    }[]
    const grupos = new Map<string, LinhaCarneLeao>()
    for (const l of linhas) {
      // Uso da sala por outro dentista: quem paga é o dentista (rendimento de aluguel).
      if (l.natureza === 'aluguel') {
        const chave = `aluguel|${l.prof_cpf ?? l.prof_nome}`
        const g = grupos.get(chave) ?? {
          natureza: 'aluguel' as const,
          pagador_nome: l.prof_nome ?? l.descricao,
          pagador_cpf: l.prof_cpf,
          beneficiario_nome: l.prof_nome ?? l.descricao,
          beneficiario_cpf: l.prof_cpf,
          valor: 0,
          pagamentos: 0
        }
        g.valor = centavos(g.valor + l.valor)
        g.pagamentos++
        grupos.set(chave, g)
        continue
      }
      const temResp = !!(l.responsavel_nome && l.responsavel_nome.trim())
      const pagadorNome = temResp ? l.responsavel_nome! : (l.nome ?? l.descricao)
      const pagadorCpf = temResp ? l.responsavel_cpf : l.cpf
      const chave = `${pagadorCpf ?? pagadorNome}|${l.paciente_id ?? l.descricao}`
      const g = grupos.get(chave) ?? {
        natureza: 'paciente' as const,
        pagador_nome: pagadorNome,
        pagador_cpf: pagadorCpf,
        beneficiario_nome: l.nome ?? l.descricao,
        beneficiario_cpf: l.cpf,
        valor: 0,
        pagamentos: 0
      }
      g.valor = centavos(g.valor + l.valor)
      g.pagamentos++
      grupos.set(chave, g)
    }
    return [...grupos.values()].sort((a, b) => a.pagador_nome.localeCompare(b.pagador_nome, 'pt-BR'))
  }

  // ---------- Documentos (receitas e atestados) ----------

  documentos(pacienteId: number): Documento[] {
    const linhas = this.db
      .prepare('SELECT * FROM documentos WHERE paciente_id = ? ORDER BY id DESC')
      .all(pacienteId) as { id: number; paciente_id: number; tipo: string; dados: string; criado_em: string }[]
    return linhas.map((l) => ({ ...l, dados: JSON.parse(l.dados) }) as Documento)
  }

  obterDocumento(id: number): Documento {
    const l = this.db.prepare('SELECT * FROM documentos WHERE id = ?').get(id) as
      | { id: number; paciente_id: number; tipo: string; dados: string; criado_em: string }
      | undefined
    if (!l) throw new Error('Documento não encontrado.')
    return { ...l, dados: JSON.parse(l.dados) } as Documento
  }

  emitirDocumento(pacienteId: number, tipo: 'receita' | 'atestado', dados: ReceitaDados | AtestadoDados): Documento {
    if (tipo === 'receita') {
      const r = dados as ReceitaDados
      r.itens = r.itens.filter((i) => i.medicamento.trim())
      if (!r.itens.length) throw new Error('Inclua pelo menos um medicamento.')
    } else if (tipo === 'atestado') {
      if (!(dados as AtestadoDados).texto?.trim()) throw new Error('O texto do atestado está vazio.')
    } else throw new Error('Tipo de documento desconhecido.')
    const id = Number(
      this.db
        .prepare('INSERT INTO documentos (paciente_id, tipo, dados) VALUES (?, ?, ?)')
        .run(pacienteId, tipo, JSON.stringify(dados)).lastInsertRowid
    )
    this.auditar('emitir', 'documentos', id, { tipo })
    return this.obterDocumento(id)
  }



  // ---------- Equipe e repasses ----------

  listarProfissionais(incluirInativos = false): Profissional[] {
    return this.db
      .prepare(`SELECT * FROM profissionais WHERE (? = 1 OR ativo = 1) ORDER BY acordo <> 'titular', nome COLLATE NOCASE`)
      .all(incluirInativos ? 1 : 0) as Profissional[]
  }

  obterProfissional(id: number): Profissional {
    const p = this.db.prepare('SELECT * FROM profissionais WHERE id = ?').get(id) as Profissional | undefined
    if (!p) throw new Error('Profissional não encontrado.')
    return p
  }

  titular(): Profissional {
    return this.db.prepare(`SELECT * FROM profissionais WHERE acordo = 'titular' ORDER BY id LIMIT 1`).get() as Profissional
  }

  salvarProfissional(d: ProfissionalInput, id?: number): Profissional {
    if (!d.nome?.trim()) throw new Error('Informe o nome.')
    const acordos: Acordo[] = ['titular', 'comissao', 'aluguel_turno', 'aluguel_hora', 'aluguel_mensal']
    if (!acordos.includes(d.acordo)) throw new Error('Escolha o tipo de acordo.')
    if (d.acordo === 'comissao' && !(d.percentual > 0 && d.percentual <= 100)) throw new Error('Informe a porcentagem do dentista (entre 1 e 100).')
    if (d.acordo.startsWith('aluguel') && !(d.valor > 0)) throw new Error('Informe o valor do aluguel da sala.')
    if (id) {
      const atual = this.obterProfissional(id)
      if ((atual.acordo === 'titular') !== (d.acordo === 'titular')) throw new Error('O dentista titular não pode mudar de tipo de acordo.')
    } else if (d.acordo === 'titular') throw new Error('Já existe um dentista titular.')
    const valores = [
      d.nome.trim(),
      normalizar(d.cro),
      normalizar(d.especialidade),
      normalizar(d.cpf),
      normalizar(d.telefone),
      d.cor || '#0F4C81',
      d.acordo,
      Number(d.percentual) || 0,
      centavos(Number(d.valor) || 0),
      d.material === 'profissional' ? 'profissional' : 'consultorio',
      d.ativo ? 1 : 0,
      normalizar(d.observacao)
    ]
    let novoId = id
    if (id) {
      this.db
        .prepare(
          `UPDATE profissionais SET nome = ?, cro = ?, especialidade = ?, cpf = ?, telefone = ?, cor = ?, acordo = ?, percentual = ?,
           valor = ?, material = ?, ativo = ?, observacao = ? WHERE id = ?`
        )
        .run(...valores, id)
      this.auditar('atualizar', 'profissionais', id)
    } else {
      novoId = Number(
        this.db
          .prepare(
            `INSERT INTO profissionais (nome, cro, especialidade, cpf, telefone, cor, acordo, percentual, valor, material, ativo, observacao)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(...valores).lastInsertRowid
      )
      this.auditar('criar', 'profissionais', novoId)
    }
    return this.obterProfissional(novoId!)
  }

  /** Quanto cada dentista parceiro tem a receber (comissão) ou a pagar (uso da sala) no período. */
  repasses(de: string, ate: string): LinhaRepasse[] {
    const mes = de.slice(0, 7)
    return this.listarProfissionais(true)
      .filter((p) => p.acordo !== 'titular')
      .map((p) => {
        const recebido = centavos(
          (
            this.db
              .prepare(
                `SELECT sum(valor) AS v FROM recebimentos WHERE profissional_id = ? AND natureza = 'paciente'
                 AND cancelado = 0 AND pago_em BETWEEN ? AND ?`
              )
              .get(p.id, de, ate) as { v: number | null }
          ).v ?? 0
        )
        const ags = this.db
          .prepare(
            `SELECT inicio, fim FROM agendamentos WHERE profissional_id = ? AND status IN ('agendado','confirmado','atendido','faltou')
             AND substr(inicio, 1, 10) BETWEEN ? AND ?`
          )
          .all(p.id, de, ate) as { inicio: string; fim: string }[]
        const min = (s: string): number => Number(s.slice(11, 13)) * 60 + Number(s.slice(14, 16))
        const horas = Math.round((ags.reduce((s, a) => s + Math.max(0, min(a.fim) - min(a.inicio)), 0) / 60) * 100) / 100
        const turnos = new Set(
          ags.map((a) => {
            const h = Number(a.inicio.slice(11, 13))
            return `${a.inicio.slice(0, 10)}-${h < 12 ? 'manha' : h < 18 ? 'tarde' : 'noite'}`
          })
        ).size
        const parte = p.acordo === 'comissao' ? centavos((recebido * p.percentual) / 100) : 0
        const cobranca =
          p.acordo === 'aluguel_turno'
            ? centavos(turnos * p.valor)
            : p.acordo === 'aluguel_hora'
              ? centavos(horas * p.valor)
              : p.acordo === 'aluguel_mensal' && ags.length > 0
                ? p.valor
                : 0
        const ref = `repasse:${p.id}:${mes}`
        const lancado =
          !!this.db.prepare('SELECT 1 FROM despesas WHERE referencia = ?').get(ref) ||
          !!this.db.prepare('SELECT 1 FROM recebimentos WHERE referencia = ? AND cancelado = 0').get(ref)
        return { profissional: p, recebido, parte_profissional: parte, horas, turnos, atendimentos: ags.length, cobranca, lancado }
      })
  }

  /** Lança no financeiro o repasse (despesa) ou a cobrança da sala (a receber) do mês. */
  lancarRepasse(profissionalId: number, de: string, ate: string): void {
    const linha = this.repasses(de, ate).find((l) => l.profissional.id === profissionalId)
    if (!linha) throw new Error('Profissional não encontrado.')
    if (linha.lancado) throw new Error('Este mês já foi lançado no financeiro.')
    const p = linha.profissional
    const mes = de.slice(0, 7)
    const ref = `repasse:${p.id}:${mes}`
    const rotuloMes = `${mes.slice(5, 7)}/${mes.slice(0, 4)}`
    if (p.acordo === 'comissao') {
      if (!(linha.parte_profissional > 0)) throw new Error('Não há valor a repassar neste mês.')
      this.salvarDespesa({
        data: this.hoje() < ate ? this.hoje() : ate,
        descricao: `Repasse ${p.nome} (${p.percentual}% de ${linha.recebido.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}) · ${rotuloMes}`,
        categoria: 'Repasse a dentistas',
        valor: linha.parte_profissional,
        dedutivel: 0,
        observacao: null,
        profissional_id: p.id,
        referencia: ref
      })
    } else {
      if (!(linha.cobranca > 0)) throw new Error('Não há uso da sala neste mês.')
      const detalhe =
        p.acordo === 'aluguel_turno' ? `${linha.turnos} turno(s)` : p.acordo === 'aluguel_hora' ? `${linha.horas} h` : 'mensal'
      this.db.transaction(() => {
        const [id] = this.lancarParcelas({
          paciente_id: null,
          profissional_id: p.id,
          natureza: 'aluguel',
          referencia: ref,
          descricao: `Uso da sala por ${p.nome} · ${rotuloMes} (${detalhe})`,
          valor: linha.cobranca,
          vencimento: this.hoje() < ate ? ate : this.hoje(),
          parcelas: 1,
          pago: false,
          forma: 'Pix',
          observacao: null
        })
        this.auditar('criar', 'recebimentos', id, { ref })
      })()
    }
  }

  // ---------- WhatsApp: central de mensagens ----------

  /** Próximo dia com expediente depois de hoje (sexta → sábado ou segunda, conforme os horários). */
  proximoDiaUtil(): string {
    const cfg = this.configuracoes()
    const [a, m, d] = this.hoje().split('-').map(Number)
    for (let i = 1; i <= 7; i++) {
      const dt = new Date(a, m - 1, d + i)
      if (cfg.horarios[dt.getDay()]?.aberto) {
        return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
      }
    }
    return this.hoje()
  }

  private ultimaMensagem(tipo: string, referencia: string): string | null {
    const r = this.db
      .prepare('SELECT max(enviado_em) AS t FROM mensagens WHERE tipo = ? AND referencia = ?')
      .get(tipo, referencia) as { t: string | null }
    return r.t
  }

  centralMensagens(dataConfirmacao?: string): CentralMensagens {
    const cfg = this.configuracoes()
    const hoje = this.hoje()
    const alvo = dataConfirmacao || this.proximoDiaUtil()
    const consultorio = cfg.consultorio_nome
    type P = { id: number; nome: string; whatsapp: string | null; telefone: string | null; whatsapp_optin: number }
    const base = (tipo: ItemMensagem['tipo'], referencia: string, p: P, dados: Record<string, string>): ItemMensagem => ({
      tipo,
      referencia,
      paciente_id: p.id,
      paciente_nome: p.nome,
      telefone: p.whatsapp || p.telefone,
      optin: p.whatsapp_optin,
      enviada_em: this.ultimaMensagem(tipo, referencia),
      dados: { nome: primeiroNome(p.nome), consultorio, ...dados }
    })

    const ags = this.db
      .prepare(
        `SELECT g.id AS ag_id, g.inicio, g.status, p.id, p.nome, p.whatsapp, p.telefone, p.whatsapp_optin
         FROM agendamentos g JOIN pacientes p ON p.id = g.paciente_id
         WHERE substr(g.inicio, 1, 10) = ? AND g.status IN ('agendado','confirmado') ORDER BY g.inicio`
      )
      .all(alvo) as (P & { ag_id: number; inicio: string; status: ItemMensagem['status'] })[]
    const confirmacoes = ags.map((g) => ({
      ...base('confirmacao', `${g.ag_id}@${g.inicio}`, g, {
        quando: quando(alvo, hoje),
        data: `${alvo.slice(8, 10)}/${alvo.slice(5, 7)}`,
        hora: g.inicio.slice(11, 16),
        dia: dataCard(alvo)
      }),
      agendamento_id: g.ag_id,
      status: g.status,
      resposta_link: this.respostaConvite(g.ag_id)
    }))

    // Pós-consulta: quem foi atendido hoje ou ontem.
    const ontem = (this.db.prepare(`SELECT date(?, '-1 day') AS d`).get(hoje) as { d: string }).d
    const pos_consultas = (
      this.db
        .prepare(
          `SELECT g.id AS ag_id, g.inicio, p.id, p.nome, p.whatsapp, p.telefone, p.whatsapp_optin
           FROM agendamentos g JOIN pacientes p ON p.id = g.paciente_id
           WHERE substr(g.inicio, 1, 10) IN (?, ?) AND g.status = 'atendido' ORDER BY g.inicio DESC`
        )
        .all(hoje, ontem) as (P & { ag_id: number; inicio: string })[]
    ).map((g) => ({
      ...base('pos_consulta', `${g.ag_id}`, g, {
        quando: g.inicio.slice(0, 10) === hoje ? 'hoje' : 'ontem',
        data: `${g.inicio.slice(8, 10)}/${g.inicio.slice(5, 7)}`,
        hora: g.inicio.slice(11, 16)
      }),
      agendamento_id: g.ag_id
    }))

    const aniversarios = (
      this.db
        .prepare(
          `SELECT id, nome, whatsapp, telefone, whatsapp_optin FROM pacientes
           WHERE ativo = 1 AND nascimento IS NOT NULL AND substr(nascimento, 6, 5) = ? ORDER BY nome`
        )
        .all(hoje.slice(5, 10)) as P[]
    ).map((p) => base('aniversario', `${p.id}@${hoje.slice(0, 4)}`, p, {}))

    const meses = Math.max(1, Number(cfg.retorno_meses) || 6)
    const retornos = (
      this.db
        .prepare(
          `SELECT * FROM (
             SELECT p.id, p.nome, p.whatsapp, p.telefone, p.whatsapp_optin,
               (SELECT max(substr(g.inicio,1,10)) FROM agendamentos g WHERE g.paciente_id = p.id AND g.status = 'atendido') AS ultima,
               (SELECT count(*) FROM agendamentos g WHERE g.paciente_id = p.id AND g.status IN ('agendado','confirmado') AND g.inicio >= ?) AS futuras
             FROM pacientes p WHERE p.ativo = 1)
           WHERE ultima IS NOT NULL AND ultima <= date(?, ?) AND futuras = 0
           ORDER BY ultima LIMIT 100`
        )
        .all(hoje, hoje, `-${meses} months`) as (P & { ultima: string })[]
    ).map((p) =>
      base('retorno', `${p.id}@${p.ultima}`, p, {
        tempo: tempoDesde(p.ultima, hoje),
        ultima: `${p.ultima.slice(8, 10)}/${p.ultima.slice(5, 7)}/${p.ultima.slice(0, 4)}`
      })
    )

    const cobrancas = (
      this.db
        .prepare(
          `SELECT r.id AS rec_id, r.descricao, r.parcela, r.valor, r.vencimento, p.id, p.nome, p.whatsapp, p.telefone, p.whatsapp_optin
           FROM recebimentos r JOIN pacientes p ON p.id = r.paciente_id
           WHERE r.pago_em IS NULL AND r.cancelado = 0 AND r.vencimento < ? ORDER BY r.vencimento`
        )
        .all(hoje) as (P & { rec_id: number; descricao: string; parcela: string | null; valor: number; vencimento: string })[]
    ).map((r) =>
      base('cobranca', `${r.rec_id}`, r, {
        descricao: `${r.descricao}${r.parcela ? ` (parcela ${r.parcela})` : ''}`,
        valor: r.valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }),
        vencimento: `${r.vencimento.slice(8, 10)}/${r.vencimento.slice(5, 7)}/${r.vencimento.slice(0, 4)}`
      })
    )

    return { data_confirmacao: alvo, confirmacoes, aniversarios, retornos, cobrancas, pos_consultas }
  }

  registrarMensagem(pacienteId: number, tipo: string, referencia: string, texto: string, canal = 'manual'): void {
    this.db
      .prepare('INSERT INTO mensagens (paciente_id, tipo, referencia, texto, canal) VALUES (?, ?, ?, ?, ?)')
      .run(pacienteId, tipo, referencia, texto, canal)
  }

  mensagensDoPaciente(pacienteId: number): { tipo: string; texto: string; canal: string; enviado_em: string }[] {
    return this.db
      .prepare('SELECT tipo, texto, canal, enviado_em FROM mensagens WHERE paciente_id = ? ORDER BY id DESC LIMIT 100')
      .all(pacienteId) as { tipo: string; texto: string; canal: string; enviado_em: string }[]
  }

  // ---------- Agendamento online (link público) ----------

  /** Chave secreta que liga este computador à página. Nunca sai do processo principal. */
  tokenAgendaOnline(): string {
    const linha = this.db.prepare(`SELECT valor FROM configuracoes WHERE chave = 'agenda_online_token'`).get() as
      | { valor: string }
      | undefined
    if (linha) return JSON.parse(linha.valor)
    const token = randomBytes(32).toString('base64url')
    this.db
      .prepare(`INSERT INTO configuracoes (chave, valor) VALUES ('agenda_online_token', ?)`)
      .run(JSON.stringify(token))
    return token
  }

  /**
   * O que a página pública pode ver: horários de atendimento, dentistas e os horários ocupados.
   * Nenhum nome de paciente, tipo de consulta ou observação sai daqui.
   */
  estadoPublico(): Record<string, unknown> {
    const cfg = this.configuracoes()
    const ao = { ...CONFIG_PADRAO.agenda_online, ...cfg.agenda_online }
    const hoje = this.hoje()
    const ate = (this.db.prepare(`SELECT date(?, ?) AS d`).get(hoje, `+${ao.dias + 1} days`) as { d: string }).d
    const ocupados = this.db
      .prepare(
        `SELECT inicio, fim FROM agendamentos WHERE status <> 'cancelado' AND fim > ? AND inicio < ?
         UNION ALL
         SELECT inicio, fim FROM solicitacoes_online WHERE status = 'nova' AND fim > ? AND inicio < ?
         ORDER BY inicio`
      )
      .all(hoje, ate, hoje, ate) as { inicio: string; fim: string }[]
    const profissionais = this.listarProfissionais().map((p) => ({
      id: p.id,
      nome: p.nome,
      especialidade: p.especialidade || (p.acordo === 'titular' ? 'Clínico geral' : ''),
      cor: p.cor
    }))
    return {
      clinica: { nome: cfg.consultorio_nome, endereco: cfg.endereco, telefone: cfg.telefone },
      profissionais,
      horarios: cfg.horarios,
      duracao: cfg.duracao_padrao || 30,
      dias: ao.dias,
      antecedencia_horas: ao.antecedencia_horas,
      ocupados
    }
  }

  /**
   * Guarda os pedidos que chegaram da página e já os coloca na agenda (a página só oferece horários livres).
   * Se o horário foi ocupado no consultório nesse meio tempo, o pedido fica esperando decisão.
   * Devolve quantos são novos.
   */
  importarSolicitacoes(
    lista: { id: string; criado_em: string; profissional_id: number | null; inicio: string; fim: string; nome: string; telefone: string; observacao: string | null }[]
  ): number {
    const stmt = this.db.prepare(
      `INSERT OR IGNORE INTO solicitacoes_online (remoto_id, criado_em, nome, telefone, profissional_id, inicio, fim, observacao)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    const existe = this.db.prepare('SELECT 1 FROM profissionais WHERE id = ?')
    let novas = 0
    this.db.transaction(() => {
      for (const s of lista) {
        const prof = s.profissional_id && existe.get(s.profissional_id) ? s.profissional_id : null
        const r = stmt.run(
          String(s.id),
          String(s.criado_em),
          String(s.nome).slice(0, 120),
          digitosTelefone(s.telefone).slice(0, 13),
          prof,
          String(s.inicio).slice(0, 16),
          String(s.fim).slice(0, 16),
          s.observacao ? String(s.observacao).slice(0, 500) : null
        )
        novas += r.changes
      }
    })()
    const esperando = this.db.prepare(`SELECT id FROM solicitacoes_online WHERE status = 'nova' AND agendamento_id IS NULL`).all() as { id: number }[]
    for (const { id } of esperando) {
      try {
        this.aceitarSolicitacao(id)
      } catch {
        /* horário ocupado: fica em Pedidos do site para escolher outro */
      }
    }
    return novas
  }

  /** Tira a bolinha de novidade do agendamento que veio do site. */
  marcarPedidoVisto(id: number): void {
    this.db.prepare('UPDATE solicitacoes_online SET visto = 1 WHERE id = ?').run(id)
  }

  private pacientePorTelefone(telefone: string): { id: number; nome: string } | null {
    const alvo = digitosTelefone(telefone)
    if (alvo.length < 10) return null
    const candidatos = this.db
      .prepare(`SELECT id, nome, whatsapp, telefone FROM pacientes WHERE ativo = 1 AND (whatsapp IS NOT NULL OR telefone IS NOT NULL)`)
      .all() as { id: number; nome: string; whatsapp: string | null; telefone: string | null }[]
    const igual = (t: string | null): boolean => {
      const d = digitosTelefone(t)
      // Compara sem o 9 extra do celular, que às vezes falta em cadastros antigos.
      return d.length >= 10 && (d === alvo || d.slice(-8) === alvo.slice(-8) && d.slice(0, 2) === alvo.slice(0, 2))
    }
    const p = candidatos.find((c) => igual(c.whatsapp) || igual(c.telefone))
    return p ? { id: p.id, nome: p.nome } : null
  }

  /**
   * Pedidos do site. Com apenasPendentes: os que esperam decisão (horário ocupado) e os já agendados
   * cuja confirmação ainda não foi mandada no WhatsApp.
   */
  solicitacoesOnline(apenasPendentes = false): SolicitacaoOnline[] {
    const todas = this.db
      .prepare(
        `SELECT * FROM (
           SELECT s.*, pr.nome AS profissional_nome, g.status AS agendamento_status,
             (SELECT max(m.enviado_em) FROM mensagens m WHERE m.tipo = 'online_aceito' AND m.referencia = 'pedido-' || s.id) AS avisado_em
           FROM solicitacoes_online s
           LEFT JOIN profissionais pr ON pr.id = s.profissional_id
           LEFT JOIN agendamentos g ON g.id = s.agendamento_id)
         WHERE status = 'nova' OR recebida_em >= datetime('now','localtime','-30 days')
         ORDER BY status = 'nova' DESC, inicio`
      )
      .all() as SolicitacaoOnline[]
    const hoje = this.hoje()
    const lista = apenasPendentes
      ? todas.filter(
          (s) =>
            s.status === 'nova' ||
            (s.status === 'aceita' && !s.avisado_em && s.agendamento_status !== 'cancelado' && s.inicio.slice(0, 10) >= hoje)
        )
      : todas
    const conflito = this.db.prepare(
      `SELECT g.inicio, coalesce(p.nome, 'Horário bloqueado') AS nome FROM agendamentos g
       LEFT JOIN pacientes p ON p.id = g.paciente_id
       WHERE g.inicio < ? AND g.fim > ? AND g.status <> 'cancelado' LIMIT 1`
    )
    return lista.map((s) => {
      if (s.status !== 'nova') return s
      const c = conflito.get(s.fim, s.inicio) as { inicio: string; nome: string } | undefined
      return {
        ...s,
        paciente_existente: this.pacientePorTelefone(s.telefone),
        conflito: c ? `${c.nome} às ${c.inicio.slice(11, 16)}` : null
      }
    })
  }

  /**
   * Aceita o pedido: usa o paciente com o mesmo telefone (ou cria um cadastro simples)
   * e marca a avaliação na agenda.
   */
  aceitarSolicitacao(id: number): { solicitacao: SolicitacaoOnline; paciente_id: number; agendamento_id: number } {
    const s = this.db.prepare('SELECT * FROM solicitacoes_online WHERE id = ?').get(id) as SolicitacaoOnline | undefined
    if (!s) throw new Error('Pedido não encontrado.')
    if (s.status !== 'nova') throw new Error('Este pedido já foi respondido.')
    return this.db.transaction(() => {
      let pacienteId = this.pacientePorTelefone(s.telefone)?.id
      if (!pacienteId) {
        pacienteId = this.criarPaciente({
          nome: s.nome,
          whatsapp: telefoneBR(s.telefone),
          whatsapp_optin: 1,
          observacoes: 'Cadastro feito pelo agendamento online. Completar na primeira consulta.'
        } as PacienteInput).id
      }
      const ag = this.salvarAgendamento({
        paciente_id: pacienteId,
        inicio: s.inicio,
        fim: s.fim,
        tipo: 'avaliação',
        status: 'agendado',
        observacao: ['Pedido pelo link online.', s.observacao ? `Motivo: ${s.observacao}` : ''].filter(Boolean).join(' '),
        profissional_id: s.profissional_id
      })
      this.db
        .prepare(`UPDATE solicitacoes_online SET status = 'aceita', paciente_id = ?, agendamento_id = ?, visto = 0 WHERE id = ?`)
        .run(pacienteId, ag.id, id)
      this.auditar('aceitar', 'solicitacoes_online', id, { agendamento: ag.id })
      return { solicitacao: { ...s, status: 'aceita' as const }, paciente_id: pacienteId!, agendamento_id: ag.id }
    })()
  }

  recusarSolicitacao(id: number): void {
    const r = this.db.prepare(`UPDATE solicitacoes_online SET status = 'recusada' WHERE id = ? AND status = 'nova'`).run(id)
    if (!r.changes) throw new Error('Este pedido já foi respondido.')
    this.auditar('recusar', 'solicitacoes_online', id)
  }

  // ---------- Links de confirmação (Confirmar / Preciso remarcar) ----------

  /** Última resposta do paciente pelo link para esta consulta. */
  respostaConvite(agendamentoId: number): 'confirmar' | 'remarcar' | 'cancelar' | null {
    const r = this.db
      .prepare(`SELECT resposta FROM convites WHERE agendamento_id = ? AND resposta IS NOT NULL ORDER BY respondido_em DESC LIMIT 1`)
      .get(agendamentoId) as { resposta: 'confirmar' | 'remarcar' | 'cancelar' } | undefined
    return r?.resposta ?? null
  }

  /** Link ainda válido desta consulta (reenviar usa o mesmo). */
  conviteValido(agendamentoId: number, inicio: string): string | null {
    const r = this.db
      .prepare(`SELECT token FROM convites WHERE agendamento_id = ? AND expira_em >= ? ORDER BY criado_em DESC LIMIT 1`)
      .get(agendamentoId, inicio.slice(0, 10)) as { token: string } | undefined
    return r?.token ?? null
  }

  /** O mínimo que vai para a página do link: primeiro nome, dia, hora e dentista. */
  dadosConvite(agendamentoId: number): { inicio: string; nome: string; dentista: string | null; status: string } {
    const g = this.db
      .prepare(
        `SELECT g.inicio, g.status, p.nome, pr.nome AS dentista FROM agendamentos g
         JOIN pacientes p ON p.id = g.paciente_id LEFT JOIN profissionais pr ON pr.id = g.profissional_id
         WHERE g.id = ?`
      )
      .get(agendamentoId) as { inicio: string; status: string; nome: string; dentista: string | null } | undefined
    if (!g) throw new Error('Consulta não encontrada.')
    return { inicio: g.inicio, nome: primeiroNome(g.nome), dentista: g.dentista, status: g.status }
  }

  registrarConvite(token: string, agendamentoId: number, tipo: string, expira: string): void {
    this.db
      .prepare('INSERT INTO convites (token, agendamento_id, tipo, expira_em) VALUES (?, ?, ?, ?)')
      .run(token, agendamentoId, tipo, expira)
  }

  /**
   * Respostas que chegaram da página. "Confirmar" marca a consulta como confirmada.
   * Devolve o que mudou, para avisar a recepção.
   */
  aplicarRespostas(
    lista: { token: string; resposta: string; respondido_em: string }[]
  ): { nome: string; inicio: string; resposta: 'confirmar' | 'remarcar' | 'cancelar' }[] {
    const avisos: { nome: string; inicio: string; resposta: 'confirmar' | 'remarcar' | 'cancelar' }[] = []
    const antes = this.usuarioAtual
    this.usuarioAtual = 'link do WhatsApp'
    try {
      for (const r of lista) {
        if (r.resposta !== 'confirmar' && r.resposta !== 'remarcar' && r.resposta !== 'cancelar') continue
        const c = this.db.prepare('SELECT agendamento_id, resposta, respondido_em FROM convites WHERE token = ?').get(r.token) as
          | { agendamento_id: number; resposta: string | null; respondido_em: string | null }
          | undefined
        if (!c || (c.resposta === r.resposta && c.respondido_em === r.respondido_em)) continue
        this.db.prepare('UPDATE convites SET resposta = ?, respondido_em = ? WHERE token = ?').run(r.resposta, r.respondido_em, r.token)
        const g = this.dadosConvite(c.agendamento_id)
        if (r.resposta === 'confirmar' && g.status === 'agendado') this.mudarStatus(c.agendamento_id, 'confirmado')
        if (r.resposta === 'remarcar' && g.status === 'confirmado') this.mudarStatus(c.agendamento_id, 'agendado')
        if (r.resposta === 'cancelar' && (g.status === 'agendado' || g.status === 'confirmado')) this.mudarStatus(c.agendamento_id, 'cancelado')
        this.auditar(`${r.resposta}_pelo_link`, 'agendamentos', c.agendamento_id)
        avisos.push({ nome: g.nome, inicio: g.inicio, resposta: r.resposta })
      }
    } finally {
      this.usuarioAtual = antes
    }
    return avisos
  }

  /** Dados para o texto do WhatsApp de resposta ao pedido. */
  dadosRespostaOnline(id: number): Record<string, string> {
    const s = this.db
      .prepare(
        `SELECT s.nome, s.inicio, pr.nome AS dentista FROM solicitacoes_online s
         LEFT JOIN profissionais pr ON pr.id = s.profissional_id WHERE s.id = ?`
      )
      .get(id) as { nome: string; inicio: string; dentista: string | null } | undefined
    if (!s) throw new Error('Pedido não encontrado.')
    const data = s.inicio.slice(0, 10)
    return {
      nome: primeiroNome(s.nome),
      consultorio: this.configuracoes().consultorio_nome,
      quando: quando(data, this.hoje()),
      data: `${data.slice(8, 10)}/${data.slice(5, 7)}`,
      hora: s.inicio.slice(11, 16),
      dentista: s.dentista ? ` com ${s.dentista}` : '',
      dia: dataCard(data),
      nome_dentista: s.dentista ?? ''
    }
  }

  private hoje(): string {
    return (this.db.prepare(`SELECT date('now','localtime') AS d`).get() as { d: string }).d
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

function telefoneBR(d: string): string {
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return d
}

function normalizar<T>(v: T): T | null {
  if (v === undefined || v === null) return null
  if (typeof v === 'string') {
    const t = v.trim()
    return (t === '' ? null : t) as T | null
  }
  return v
}
