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
