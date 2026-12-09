import type { Face, ProcedimentoInput } from './types'

// Numeração FDI, na ordem em que aparecem no odontograma (visão do dentista, de frente para o paciente).
export const PERMANENTES_SUP = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28]
export const PERMANENTES_INF = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38]
export const DECIDUOS_SUP = [55, 54, 53, 52, 51, 61, 62, 63, 64, 65]
export const DECIDUOS_INF = [85, 84, 83, 82, 81, 71, 72, 73, 74, 75]

export function quadrante(dente: number): number {
  return Math.floor(dente / 10)
}

export function superior(dente: number): boolean {
  return [1, 2, 5, 6].includes(quadrante(dente))
}

/** Lado direito do paciente aparece à esquerda do desenho. */
export function ladoDireitoDoPaciente(dente: number): boolean {
  return [1, 4, 5, 8].includes(quadrante(dente))
}

export function anterior(dente: number): boolean {
  return dente % 10 <= 3
}

export const NOMES_FACE: Record<Face, string> = {
  V: 'Vestibular',
  L: 'Lingual/Palatina',
  M: 'Mesial',
  D: 'Distal',
  O: 'Oclusal/Incisal'
}

export function rotuloFaces(dente: number, faces: string): string {
  if (!faces) return ''
  return faces
    .split('')
    .map((f) => (f === 'O' && dente && anterior(dente) ? 'I' : f === 'L' && dente && superior(dente) ? 'P' : f))
    .join('')
}

// Condições registradas no exame (o que o paciente já tem).
export const CONDICOES: { id: string; nome: string; deDente?: boolean }[] = [
  { id: 'carie', nome: 'Cárie' },
  { id: 'restauracao', nome: 'Restauração' },
  { id: 'restauracao_insatisfatoria', nome: 'Restauração insatisfatória' },
  { id: 'fratura', nome: 'Fratura' },
  { id: 'selante', nome: 'Selante' },
  { id: 'ausente', nome: 'Ausente', deDente: true },
  { id: 'extracao_indicada', nome: 'Extração indicada', deDente: true },
  { id: 'canal', nome: 'Tratamento de canal', deDente: true },
  { id: 'coroa', nome: 'Coroa', deDente: true },
  { id: 'implante', nome: 'Implante', deDente: true },
  { id: 'protese', nome: 'Prótese', deDente: true },
  { id: 'mobilidade', nome: 'Mobilidade', deDente: true },
  { id: 'resto_radicular', nome: 'Resto radicular', deDente: true },
  { id: 'incluso', nome: 'Incluso/impactado', deDente: true }
]

export function nomeCondicao(id: string | null): string {
  return CONDICOES.find((c) => c.id === id)?.nome ?? id ?? ''
}

// Tabela inicial de procedimentos: o dentista ajusta nomes e preços em Configurações.
export const PROCEDIMENTOS_PADRAO: ProcedimentoInput[] = [
  ['Consulta / avaliação', 'Clínica geral', 30],
  ['Profilaxia (limpeza)', 'Prevenção', 30],
  ['Aplicação de flúor', 'Prevenção', 15],
  ['Selante', 'Prevenção', 20],
  ['Raspagem supragengival', 'Periodontia', 40],
  ['Raspagem subgengival (por sextante)', 'Periodontia', 40],
  ['Restauração em resina', 'Dentística', 40],
  ['Restauração provisória', 'Dentística', 20],
  ['Faceta em resina', 'Dentística', 60],
  ['Clareamento', 'Dentística', 60],
  ['Tratamento de canal unirradicular', 'Endodontia', 60],
  ['Tratamento de canal birradicular', 'Endodontia', 90],
  ['Tratamento de canal multirradicular', 'Endodontia', 120],
  ['Extração simples', 'Cirurgia', 30],
  ['Extração de siso', 'Cirurgia', 60],
  ['Implante', 'Implantodontia', 90],
  ['Enxerto ósseo', 'Implantodontia', 60],
  ['Coroa sobre implante', 'Prótese', 60],
  ['Coroa protética', 'Prótese', 60],
  ['Núcleo / pino', 'Prótese', 40],
  ['Prótese total', 'Prótese', 60],
  ['Prótese parcial removível', 'Prótese', 60],
  ['Placa de bruxismo', 'Prótese', 30],
  ['Radiografia periapical', 'Radiologia', 10]
].map(([nome, categoria, duracao]) => ({
  nome: nome as string,
  categoria: categoria as string,
  duracao: duracao as number,
  preco: 0,
  ativo: 1
}))

export const FACES: Face[] = ['V', 'L', 'M', 'D', 'O']
