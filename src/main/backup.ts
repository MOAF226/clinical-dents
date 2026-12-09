import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync, unlinkSync } from 'fs'
import { basename, join } from 'path'
import type { BackupInfo } from '@shared/types'
import type { DB } from './db'
import { espelharAnexos } from './anexos'

const PREFIXO = 'clinical-dents_'
const EXTENSAO = '.cdbak'

function carimbo(d = new Date()): string {
  const p = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
}

/**
 * Copia o arquivo do banco (já criptografado com a senha do dentista) para cada pasta de destino.
 * better-sqlite3 é síncrono, então nenhuma escrita acontece durante a cópia.
 */
export function fazerBackup(
  db: DB,
  caminhoBanco: string,
  pastas: string[],
  sufixo = '',
  pastaAnexos?: string
): BackupInfo[] {
  db.pragma('wal_checkpoint(TRUNCATE)')
  const nome = `${PREFIXO}${carimbo()}${sufixo}${EXTENSAO}`
  const feitos: BackupInfo[] = []
  for (const pasta of pastas.filter(Boolean)) {
    mkdirSync(pasta, { recursive: true })
    const destino = join(pasta, nome)
    copyFileSync(caminhoBanco, destino)
    // Anexos cifrados: cópia incremental para <pasta>/anexos (o banco guarda a chave).
    if (pastaAnexos) espelharAnexos(pastaAnexos, join(pasta, 'anexos'))
    const st = statSync(destino)
    feitos.push({ arquivo: destino, pasta, tamanho: st.size, criado_em: st.mtime.toISOString() })
    aplicarRetencao(pasta)
  }
  return feitos
}

export function listarBackups(pastas: string[]): BackupInfo[] {
  const lista: BackupInfo[] = []
  for (const pasta of pastas.filter(Boolean)) {
    if (!existsSync(pasta)) continue
    for (const f of readdirSync(pasta)) {
      if (!f.startsWith(PREFIXO) || !f.endsWith(EXTENSAO)) continue
      const arquivo = join(pasta, f)
      const st = statSync(arquivo)
      lista.push({ arquivo, pasta, tamanho: st.size, criado_em: st.mtime.toISOString() })
    }
  }
  return lista.sort((a, b) => b.criado_em.localeCompare(a.criado_em))
}

/** Guarda o mais recente de cada um dos últimos 30 dias e o mais recente de cada um dos últimos 12 meses. */
export function aplicarRetencao(pasta: string): void {
  const arquivos = readdirSync(pasta)
    .filter((f) => f.startsWith(PREFIXO) && f.endsWith(EXTENSAO))
    .sort()
    .reverse() // mais recentes primeiro (o nome começa pela data)
  const dias = new Set<string>()
  const meses = new Set<string>()
  const manter = new Set<string>()
  for (const f of arquivos) {
    const data = basename(f).slice(PREFIXO.length, PREFIXO.length + 10) // AAAA-MM-DD
    const mes = data.slice(0, 7)
    if (f.includes('_antes-restauracao')) {
      manter.add(f)
      continue
    }
    if (!dias.has(data) && dias.size < 30) {
      dias.add(data)
      manter.add(f)
    }
    if (!meses.has(mes) && meses.size < 12) {
      meses.add(mes)
      manter.add(f)
    }
  }
  for (const f of arquivos) if (!manter.has(f)) unlinkSync(join(pasta, f))
}
