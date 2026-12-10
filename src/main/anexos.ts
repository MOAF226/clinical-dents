import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync, copyFileSync } from 'fs'
import { extname, join } from 'path'

// Anexos ficam em disco cifrados com AES-256-GCM: [IV 12 bytes][conteúdo][tag 16 bytes].
// A chave é aleatória e fica dentro do banco, que por sua vez é cifrado pela senha.

const LIMITE_BYTES = 50 * 1024 * 1024

export const TIPOS: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
  '.dcm': 'application/dicom',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.txt': 'text/plain'
}

export function cifrarArquivo(
  origem: string,
  pastaAnexos: string,
  chave: Buffer
): { arquivo: string; hash: string; tamanho: number; tipo: string } {
  const st = statSync(origem)
  if (st.size > LIMITE_BYTES) throw new Error('Arquivo maior que 50 MB.')
  return cifrarDados(readFileSync(origem), origem, pastaAnexos, chave)
}

/** Igual a cifrarArquivo, para o conteúdo que chega de outro computador pela rede. */
export function cifrarDados(
  dados: Buffer,
  nome: string,
  pastaAnexos: string,
  chave: Buffer
): { arquivo: string; hash: string; tamanho: number; tipo: string } {
  if (dados.length > LIMITE_BYTES) throw new Error('Arquivo maior que 50 MB.')
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', chave, iv)
  const cifrado = Buffer.concat([iv, c.update(dados), c.final(), c.getAuthTag()])
  mkdirSync(pastaAnexos, { recursive: true })
  const arquivo = `${randomUUID()}.bin`
  writeFileSync(join(pastaAnexos, arquivo), cifrado)
  return {
    arquivo,
    hash: createHash('sha256').update(dados).digest('hex'),
    tamanho: dados.length,
    tipo: TIPOS[extname(nome).toLowerCase()] ?? 'application/octet-stream'
  }
}

export function decifrarArquivo(caminho: string, chave: Buffer): Buffer {
  if (!existsSync(caminho)) throw new Error('O arquivo do anexo não foi encontrado. Restaure um backup.')
  const b = readFileSync(caminho)
  const d = createDecipheriv('aes-256-gcm', chave, b.subarray(0, 12))
  d.setAuthTag(b.subarray(b.length - 16))
  return Buffer.concat([d.update(b.subarray(12, b.length - 16)), d.final()])
}

/** Copia para o destino os anexos cifrados que ainda não estão lá (os arquivos nunca mudam). */
export function espelharAnexos(origem: string, destino: string): number {
  if (!existsSync(origem)) return 0
  mkdirSync(destino, { recursive: true })
  const existentes = new Set(readdirSync(destino))
  let n = 0
  for (const f of readdirSync(origem)) {
    if (!existentes.has(f)) {
      copyFileSync(join(origem, f), join(destino, f))
      n++
    }
  }
  return n
}

export function limparPasta(pasta: string): void {
  rmSync(pasta, { recursive: true, force: true })
}
