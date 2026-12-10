// Perfis de acesso. O banco tem uma chave única (a "chave mestra" do SQLCipher); cada usuário
// guarda essa chave cifrada com a própria senha (scrypt + AES-256-GCM) em usuarios.json.
// Assim cada pessoa tem sua senha, e trocar a senha de alguém não exige recriptografar o banco.
import { createCipheriv, createDecipheriv, randomBytes, scryptSync, timingSafeEqual } from 'crypto'
import { existsSync, readFileSync, renameSync, writeFileSync } from 'fs'
import type { Perfil, UsuarioPublico } from '@shared/types'

interface UsuarioGuardado extends UsuarioPublico {
  sal: string
  iv: string
  tag: string
  chave: string // chave mestra cifrada
  verificador: string // hash da senha, para conferir sem decifrar
}

interface Arquivo {
  versao: 1
  usuarios: UsuarioGuardado[]
}

const SCRYPT = { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }

function derivar(senha: string, sal: Buffer): Buffer {
  return scryptSync(senha.normalize('NFC'), sal, 64, SCRYPT)
}

export class CofreUsuarios {
  constructor(private caminho: string) {}

  existe(): boolean {
    return existsSync(this.caminho)
  }

  private ler(): Arquivo {
    if (!this.existe()) return { versao: 1, usuarios: [] }
    return JSON.parse(readFileSync(this.caminho, 'utf8')) as Arquivo
  }

  private gravar(a: Arquivo): void {
    const tmp = this.caminho + '.tmp'
    writeFileSync(tmp, JSON.stringify(a, null, 2), 'utf8')
    renameSync(tmp, this.caminho)
  }

  listar(incluirInativos = false): UsuarioPublico[] {
    return this.ler()
      .usuarios.filter((u) => incluirInativos || u.ativo)
      .map(({ id, nome, usuario, perfil, ativo }) => ({ id, nome, usuario, perfil, ativo }))
  }

  private embrulhar(senha: string, mestra: string): Pick<UsuarioGuardado, 'sal' | 'iv' | 'tag' | 'chave' | 'verificador'> {
    if (!senha || senha.length < 6) throw new Error('A senha precisa ter pelo menos 6 caracteres.')
    const sal = randomBytes(16)
    const k = derivar(senha, sal)
    const iv = randomBytes(12)
    const c = createCipheriv('aes-256-gcm', k.subarray(0, 32), iv)
    const chave = Buffer.concat([c.update(mestra, 'utf8'), c.final()])
    return {
      sal: sal.toString('hex'),
      iv: iv.toString('hex'),
      tag: c.getAuthTag().toString('hex'),
      chave: chave.toString('hex'),
      verificador: k.subarray(32).toString('hex')
    }
  }

  /** Confere usuário e senha e devolve a chave mestra do banco. */
  entrar(usuario: string, senha: string): { usuario: UsuarioPublico; mestra: string } {
    const u = this.ler().usuarios.find((x) => x.usuario === usuario.trim().toLowerCase() && x.ativo)
    if (!u) throw new Error('Usuário ou senha incorretos.')
    const k = derivar(senha, Buffer.from(u.sal, 'hex'))
    const ver = Buffer.from(u.verificador, 'hex')
    if (!timingSafeEqual(k.subarray(32), ver)) throw new Error('Usuário ou senha incorretos.')
    const d = createDecipheriv('aes-256-gcm', k.subarray(0, 32), Buffer.from(u.iv, 'hex'))
    d.setAuthTag(Buffer.from(u.tag, 'hex'))
    const mestra = Buffer.concat([d.update(Buffer.from(u.chave, 'hex')), d.final()]).toString('utf8')
    const { id, nome, usuario: login, perfil, ativo } = u
    return { usuario: { id, nome, usuario: login, perfil, ativo }, mestra }
  }

  criar(d: { nome: string; usuario: string; perfil: Perfil; senha: string }, mestra: string): UsuarioPublico {
    const a = this.ler()
    const login = normalizarLogin(d.usuario)
    if (!d.nome.trim()) throw new Error('Informe o nome.')
    if (!['admin', 'secretaria', 'desenvolvedor'].includes(d.perfil)) throw new Error('Perfil inválido.')
    if (a.usuarios.some((u) => u.usuario === login)) throw new Error('Já existe alguém com esse usuário.')
    const novo: UsuarioGuardado = {
      id: Math.max(0, ...a.usuarios.map((u) => u.id)) + 1,
      nome: d.nome.trim(),
      usuario: login,
      perfil: d.perfil,
      ativo: true,
      ...this.embrulhar(d.senha, mestra)
    }
    a.usuarios.push(novo)
    this.gravar(a)
    return { id: novo.id, nome: novo.nome, usuario: novo.usuario, perfil: novo.perfil, ativo: true }
  }

  alterar(id: number, d: { nome?: string; perfil?: Perfil; ativo?: boolean }): void {
    const a = this.ler()
    const u = a.usuarios.find((x) => x.id === id)
    if (!u) throw new Error('Usuário não encontrado.')
    if (d.nome !== undefined) u.nome = d.nome.trim() || u.nome
    if (d.perfil !== undefined) u.perfil = d.perfil
    if (d.ativo !== undefined) u.ativo = d.ativo
    const gestores = a.usuarios.filter((x) => x.ativo && x.perfil !== 'secretaria')
    if (!gestores.length) throw new Error('Precisa sobrar pelo menos um administrador ou desenvolvedor ativo.')
    this.gravar(a)
  }

  definirSenha(id: number, senha: string, mestra: string): void {
    const a = this.ler()
    const u = a.usuarios.find((x) => x.id === id)
    if (!u) throw new Error('Usuário não encontrado.')
    Object.assign(u, this.embrulhar(senha, mestra))
    this.gravar(a)
  }

  /** Procura entre os usuários alguém cuja senha seja esta; usado para abrir backups. */
  mestraPorSenha(senha: string): string | null {
    for (const u of this.ler().usuarios) {
      try {
        return this.entrar(u.usuario, senha).mestra
      } catch {
        /* não é desse */
      }
    }
    return null
  }
}

export function normalizarLogin(s: string): string {
  const l = s
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9._-]/g, '')
  if (l.length < 2) throw new Error('O usuário precisa ter pelo menos 2 letras (sem espaços).')
  return l
}

/** Chave mestra para um banco novo: aleatória (ninguém precisa decorá-la). */
export function novaChaveMestra(): string {
  return randomBytes(32).toString('base64')
}

// ---------- Permissões ----------

/** O que a secretária NÃO pode fazer (prontuário clínico, equipe, configurações, usuários). */
export const BLOQUEADO_SECRETARIA = new Set([
  'adicionarItens',
  'mudarSituacaoItem',
  'removerItem',
  'evolucoes',
  'salvarRascunho',
  'excluirRascunho',
  'finalizarEvolucao',
  'criarAdendo',
  'verificarEvolucoes',
  'listarAnexos',
  'descreverAnexo',
  'removerAnexo',
  'documentos',
  'emitirDocumento',
  'salvarConfiguracoes',
  'salvarProcedimento',
  'salvarProfissional',
  'repasses',
  'lancarRepasse',
  'carneLeao'
])

export function podeGerenciar(perfil: Perfil | undefined): boolean {
  return perfil === 'admin' || perfil === 'desenvolvedor'
}
