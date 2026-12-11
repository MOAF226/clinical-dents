import Database from 'better-sqlite3-multiple-ciphers'
import { existsSync } from 'fs'

export type DB = Database.Database

// Cada migração roda uma única vez, em ordem. Nunca altere uma migração já
// publicada: crie uma nova no fim da lista.
const MIGRACOES: string[] = [
  `
  CREATE TABLE pacientes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL,
    cpf TEXT,
    nascimento TEXT,
    sexo TEXT,
    telefone TEXT,
    whatsapp TEXT,
    whatsapp_optin INTEGER NOT NULL DEFAULT 0,
    email TEXT,
    endereco TEXT,
    responsavel_nome TEXT,
    responsavel_cpf TEXT,
    observacoes TEXT,
    ativo INTEGER NOT NULL DEFAULT 1,
    criado_em TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    atualizado_em TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  );
  CREATE INDEX idx_pacientes_nome ON pacientes(nome COLLATE NOCASE);
  CREATE UNIQUE INDEX idx_pacientes_cpf ON pacientes(cpf) WHERE cpf IS NOT NULL AND cpf <> '';

  CREATE TABLE anamneses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    paciente_id INTEGER NOT NULL REFERENCES pacientes(id),
    respostas TEXT NOT NULL,
    alertas TEXT,
    criada_em TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  );
  CREATE INDEX idx_anamneses_paciente ON anamneses(paciente_id, id);

  CREATE TABLE agendamentos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    paciente_id INTEGER REFERENCES pacientes(id),
    inicio TEXT NOT NULL,
    fim TEXT NOT NULL,
    tipo TEXT NOT NULL DEFAULT 'consulta',
    status TEXT NOT NULL DEFAULT 'agendado',
    observacao TEXT,
    criado_em TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    atualizado_em TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  );
  CREATE INDEX idx_agendamentos_inicio ON agendamentos(inicio);
  CREATE INDEX idx_agendamentos_paciente ON agendamentos(paciente_id);

  CREATE TABLE configuracoes (
    chave TEXT PRIMARY KEY,
    valor TEXT NOT NULL
  );

  CREATE TABLE auditoria (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    quando TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    acao TEXT NOT NULL,
    tabela TEXT NOT NULL,
    registro_id INTEGER,
    detalhe TEXT
  );
  `,
  // Fase 2: prontuário
  `
  CREATE TABLE procedimentos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL,
    categoria TEXT NOT NULL DEFAULT '',
    preco REAL NOT NULL DEFAULT 0,
    duracao INTEGER NOT NULL DEFAULT 30,
    ativo INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE odontograma_itens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    paciente_id INTEGER NOT NULL REFERENCES pacientes(id),
    dente INTEGER NOT NULL,
    faces TEXT NOT NULL DEFAULT '',
    condicao TEXT,
    procedimento_id INTEGER REFERENCES procedimentos(id),
    situacao TEXT NOT NULL,
    observacao TEXT,
    criado_em TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    realizado_em TEXT,
    removido INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX idx_odonto_paciente ON odontograma_itens(paciente_id);

  CREATE TABLE evolucoes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    paciente_id INTEGER NOT NULL REFERENCES pacientes(id),
    texto TEXT NOT NULL,
    criada_em TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    finalizada_em TEXT,
    hash TEXT,
    adendo_de INTEGER REFERENCES evolucoes(id)
  );
  CREATE INDEX idx_evolucoes_paciente ON evolucoes(paciente_id, id);

  -- Um registro finalizado nunca muda: correções viram adendos.
  CREATE TRIGGER evolucao_imutavel BEFORE UPDATE ON evolucoes
  WHEN OLD.finalizada_em IS NOT NULL
  BEGIN SELECT RAISE(ABORT, 'Evolução finalizada não pode ser alterada.'); END;
  CREATE TRIGGER evolucao_sem_exclusao BEFORE DELETE ON evolucoes
  WHEN OLD.finalizada_em IS NOT NULL
  BEGIN SELECT RAISE(ABORT, 'Evolução finalizada não pode ser apagada.'); END;

  CREATE TABLE anexos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    paciente_id INTEGER NOT NULL REFERENCES pacientes(id),
    nome TEXT NOT NULL,
    tipo TEXT NOT NULL,
    tamanho INTEGER NOT NULL,
    arquivo TEXT NOT NULL,
    hash TEXT NOT NULL,
    descricao TEXT,
    criado_em TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    removido INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX idx_anexos_paciente ON anexos(paciente_id);
  `,
  // 3: orçamentos, financeiro e documentos
  `
  CREATE TABLE orcamentos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    paciente_id INTEGER NOT NULL REFERENCES pacientes(id),
    criado_em TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    validade TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'aberto',
    desconto_tipo TEXT NOT NULL DEFAULT 'valor',
    desconto REAL NOT NULL DEFAULT 0,
    forma_pagamento TEXT,
    observacao TEXT,
    aprovado_em TEXT
  );
  CREATE INDEX idx_orcamentos_paciente ON orcamentos(paciente_id);

  CREATE TABLE orcamento_itens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    orcamento_id INTEGER NOT NULL REFERENCES orcamentos(id),
    odontograma_item_id INTEGER REFERENCES odontograma_itens(id),
    procedimento_id INTEGER REFERENCES procedimentos(id),
    descricao TEXT NOT NULL,
    dente INTEGER NOT NULL DEFAULT 0,
    faces TEXT NOT NULL DEFAULT '',
    valor REAL NOT NULL DEFAULT 0,
    aprovado INTEGER NOT NULL DEFAULT 1
  );
  CREATE INDEX idx_orcamento_itens ON orcamento_itens(orcamento_id);

  CREATE TABLE recebimentos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    paciente_id INTEGER REFERENCES pacientes(id),
    orcamento_id INTEGER REFERENCES orcamentos(id),
    descricao TEXT NOT NULL,
    valor REAL NOT NULL,
    vencimento TEXT NOT NULL,
    pago_em TEXT,
    forma TEXT,
    parcela TEXT,
    cancelado INTEGER NOT NULL DEFAULT 0,
    observacao TEXT,
    criado_em TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  );
  CREATE INDEX idx_recebimentos_venc ON recebimentos(vencimento);
  CREATE INDEX idx_recebimentos_pago ON recebimentos(pago_em);
  CREATE INDEX idx_recebimentos_paciente ON recebimentos(paciente_id);

  CREATE TABLE despesas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    data TEXT NOT NULL,
    descricao TEXT NOT NULL,
    categoria TEXT NOT NULL,
    valor REAL NOT NULL,
    dedutivel INTEGER NOT NULL DEFAULT 1,
    observacao TEXT,
    criado_em TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  );
  CREATE INDEX idx_despesas_data ON despesas(data);

  -- Receitas e atestados emitidos: ficam guardados como foram impressos.
  CREATE TABLE documentos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    paciente_id INTEGER NOT NULL REFERENCES pacientes(id),
    tipo TEXT NOT NULL,
    dados TEXT NOT NULL,
    criado_em TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  );
  CREATE INDEX idx_documentos_paciente ON documentos(paciente_id);
  CREATE TRIGGER documento_imutavel BEFORE UPDATE ON documentos
  BEGIN SELECT RAISE(ABORT, 'Documento emitido não pode ser alterado.'); END;
  CREATE TRIGGER documento_sem_exclusao BEFORE DELETE ON documentos
  BEGIN SELECT RAISE(ABORT, 'Documento emitido não pode ser apagado.'); END;
  `,
  // 4: WhatsApp (histórico de mensagens enviadas)
  `
  CREATE TABLE mensagens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    paciente_id INTEGER REFERENCES pacientes(id),
    tipo TEXT NOT NULL,
    referencia TEXT NOT NULL,
    texto TEXT NOT NULL,
    canal TEXT NOT NULL DEFAULT 'manual',
    enviado_em TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  );
  CREATE INDEX idx_mensagens_ref ON mensagens(tipo, referencia);
  CREATE INDEX idx_mensagens_paciente ON mensagens(paciente_id);
  `,
  // 5: equipe (outros dentistas), dentista de cada consulta e repasses
  `
  CREATE TABLE profissionais (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL,
    cro TEXT,
    especialidade TEXT,
    cpf TEXT,
    telefone TEXT,
    cor TEXT NOT NULL DEFAULT '#1d4d9f',
    acordo TEXT NOT NULL DEFAULT 'comissao',
    percentual REAL NOT NULL DEFAULT 0,
    valor REAL NOT NULL DEFAULT 0,
    material TEXT NOT NULL DEFAULT 'consultorio',
    ativo INTEGER NOT NULL DEFAULT 1,
    observacao TEXT
  );
  ALTER TABLE agendamentos ADD COLUMN profissional_id INTEGER REFERENCES profissionais(id);
  ALTER TABLE orcamentos ADD COLUMN profissional_id INTEGER REFERENCES profissionais(id);
  ALTER TABLE recebimentos ADD COLUMN profissional_id INTEGER REFERENCES profissionais(id);
  ALTER TABLE recebimentos ADD COLUMN natureza TEXT NOT NULL DEFAULT 'paciente';
  ALTER TABLE recebimentos ADD COLUMN referencia TEXT;
  ALTER TABLE despesas ADD COLUMN profissional_id INTEGER REFERENCES profissionais(id);
  ALTER TABLE despesas ADD COLUMN referencia TEXT;
  `,
  // 6: pedidos que chegam pelo link público de agendamento
  `
  CREATE TABLE solicitacoes_online (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    remoto_id TEXT NOT NULL UNIQUE,
    recebida_em TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    criado_em TEXT NOT NULL,
    nome TEXT NOT NULL,
    telefone TEXT NOT NULL,
    profissional_id INTEGER REFERENCES profissionais(id),
    inicio TEXT NOT NULL,
    fim TEXT NOT NULL,
    observacao TEXT,
    status TEXT NOT NULL DEFAULT 'nova',
    agendamento_id INTEGER REFERENCES agendamentos(id),
    paciente_id INTEGER REFERENCES pacientes(id)
  );
  CREATE INDEX idx_solicitacoes_status ON solicitacoes_online(status);
  `,
  // 7: pedido do site já entra na agenda; "visto" apaga a bolinha de novidade
  `
  ALTER TABLE solicitacoes_online ADD COLUMN visto INTEGER NOT NULL DEFAULT 0;
  CREATE INDEX idx_solicitacoes_agendamento ON solicitacoes_online(agendamento_id);
  `,
  // 8: quem fez cada ação (perfis de acesso)
  `
  ALTER TABLE auditoria ADD COLUMN usuario TEXT;
  `,
  // 9: links de confirmação enviados no WhatsApp (o paciente confirma ou pede para remarcar)
  `
  CREATE TABLE convites (
    token TEXT PRIMARY KEY,
    agendamento_id INTEGER NOT NULL REFERENCES agendamentos(id),
    tipo TEXT NOT NULL,
    criado_em TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    expira_em TEXT NOT NULL,
    resposta TEXT,
    respondido_em TEXT
  );
  CREATE INDEX idx_convites_agendamento ON convites(agendamento_id);
  `
]

export function bancoExiste(caminho: string): boolean {
  return existsSync(caminho)
}

/**
 * Abre o banco criptografado. A senha do dentista é a chave do SQLCipher:
 * sem ela, o arquivo (e qualquer backup dele) é ilegível.
 * Lança erro se a senha estiver errada.
 */
export function abrirBanco(caminho: string, senha: string): DB {
  const db = new Database(caminho)
  try {
    db.pragma(`cipher='sqlcipher'`)
    db.pragma(`legacy=4`)
    db.pragma(`key=${citar(senha)}`)
    // Força a leitura: com a senha errada, isto falha.
    db.prepare('SELECT count(*) FROM sqlite_master').get()
  } catch (e) {
    db.close()
    throw new Error('SENHA_INVALIDA')
  }
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  migrar(db)
  return db
}

export function trocarSenha(db: DB, novaSenha: string): void {
  db.pragma(`rekey=${citar(novaSenha)}`)
}

function migrar(db: DB): void {
  const versao = db.pragma('user_version', { simple: true }) as number
  for (let i = versao; i < MIGRACOES.length; i++) {
    db.transaction(() => {
      db.exec(MIGRACOES[i])
      db.pragma(`user_version = ${i + 1}`)
    })()
  }
}

function citar(s: string): string {
  return `'${s.replace(/'/g, "''")}'`
}
