// Dinheiro, parcelas, valor por extenso e modelos de receita.
import type { ItemReceita, OrcamentoItem, TipoDesconto } from './types'

export function brl(v: number | null | undefined): string {
  return (v ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

/** Arredonda para centavos (evita 0,1 + 0,2 = 0,30000000000000004). */
export function centavos(v: number): number {
  return Math.round((Number(v) || 0) * 100) / 100
}

/** Divide um total em n parcelas; a diferença de centavos fica na primeira. */
export function dividirParcelas(total: number, n: number): number[] {
  const qtd = Math.max(1, Math.floor(n))
  const c = Math.round(total * 100)
  const base = Math.floor(c / qtd)
  const resto = c - base * qtd
  return Array.from({ length: qtd }, (_, i) => (base + (i === 0 ? resto : 0)) / 100)
}

/** Soma o mesmo dia do mês seguinte (31/01 + 1 mês = 28 ou 29/02). */
export function somarMeses(dataISO: string, meses: number): string {
  const [a, m, d] = dataISO.split('-').map(Number)
  const alvo = new Date(a, m - 1 + meses, 1)
  const ultimo = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate()
  alvo.setDate(Math.min(d, ultimo))
  const p2 = (n: number): string => String(n).padStart(2, '0')
  return `${alvo.getFullYear()}-${p2(alvo.getMonth() + 1)}-${p2(alvo.getDate())}`
}

export function calcularTotal(
  itens: Pick<OrcamentoItem, 'valor'>[],
  tipo: TipoDesconto,
  desconto: number
): { subtotal: number; desconto: number; total: number } {
  const subtotal = centavos(itens.reduce((s, i) => s + (Number(i.valor) || 0), 0))
  const d = Math.max(0, Number(desconto) || 0)
  const valorDesconto = centavos(Math.min(subtotal, tipo === 'percentual' ? (subtotal * Math.min(d, 100)) / 100 : d))
  return { subtotal, desconto: valorDesconto, total: centavos(subtotal - valorDesconto) }
}

export const FORMAS_PAGAMENTO = [
  'Pix',
  'Dinheiro',
  'Cartão de débito',
  'Cartão de crédito',
  'Transferência',
  'Boleto',
  'Outro'
]

/** Categorias de despesa; `dedutivel` sugere se entra no livro-caixa (o contador confirma). */
export const CATEGORIAS_DESPESA: { nome: string; dedutivel: boolean }[] = [
  { nome: 'Aluguel e condomínio', dedutivel: true },
  { nome: 'Material odontológico', dedutivel: true },
  { nome: 'Laboratório / prótese', dedutivel: true },
  { nome: 'Energia, água e internet', dedutivel: true },
  { nome: 'Telefone', dedutivel: true },
  { nome: 'Salários e encargos', dedutivel: true },
  { nome: 'Contador', dedutivel: true },
  { nome: 'CRO e taxas', dedutivel: true },
  { nome: 'Manutenção de equipamentos', dedutivel: true },
  { nome: 'Limpeza e esterilização', dedutivel: true },
  { nome: 'Compra de equipamentos', dedutivel: false },
  { nome: 'Repasse a dentistas', dedutivel: false },
  { nome: 'Impostos (INSS, ISS)', dedutivel: false },
  { nome: 'Outros', dedutivel: false }
]

// ---------- Valor por extenso (recibos) ----------

const UNIDADES = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'catorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove']
const DEZENAS = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa']
const CENTENAS = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos']

function ate999(n: number): string {
  if (n === 0) return ''
  if (n === 100) return 'cem'
  const c = Math.floor(n / 100)
  const r = n % 100
  const partes: string[] = []
  if (c) partes.push(CENTENAS[c])
  if (r) {
    if (r < 20) partes.push(UNIDADES[r])
    else {
      const d = Math.floor(r / 10)
      const u = r % 10
      partes.push(u ? `${DEZENAS[d]} e ${UNIDADES[u]}` : DEZENAS[d])
    }
  }
  return partes.join(' e ')
}

export function numeroPorExtenso(n: number): string {
  n = Math.floor(n)
  if (n === 0) return 'zero'
  const milhoes = Math.floor(n / 1_000_000)
  const milhares = Math.floor((n % 1_000_000) / 1000)
  const resto = n % 1000
  const partes: string[] = []
  if (milhoes) partes.push(milhoes === 1 ? 'um milhão' : `${ate999(milhoes)} milhões`)
  if (milhares) partes.push(milhares === 1 ? 'mil' : `${ate999(milhares)} mil`)
  if (resto) partes.push(ate999(resto))
  if (partes.length === 1) return partes[0]
  // "e" antes do último grupo quando ele é < 100 ou centena redonda (mil e duzentos; mil duzentos e trinta).
  const ultimo = partes.pop()!
  const usaE = resto > 0 && (resto < 100 || resto % 100 === 0)
  return `${partes.join(' ')}${usaE ? ' e ' : ' '}${ultimo}`
}

export function valorPorExtenso(valor: number): string {
  const c = Math.round(valor * 100)
  const reais = Math.floor(c / 100)
  const cent = c % 100
  const partes: string[] = []
  if (reais) {
    const redondoMilhao = reais % 1_000_000 === 0
    partes.push(`${numeroPorExtenso(reais)}${redondoMilhao ? ' de' : ''} ${reais === 1 ? 'real' : 'reais'}`)
  }
  if (cent) partes.push(`${numeroPorExtenso(cent)} ${cent === 1 ? 'centavo' : 'centavos'}`)
  return partes.length ? partes.join(' e ') : 'zero real'
}

// ---------- Modelos de receita (editáveis; o dentista confere as doses) ----------

export const MODELOS_RECEITA: (ItemReceita & { antimicrobiano?: boolean })[] = [
  { medicamento: 'Amoxicilina 500 mg', quantidade: '21 cápsulas', posologia: 'Tomar 1 cápsula de 8 em 8 horas, por 7 dias.', uso: 'interno', antimicrobiano: true },
  { medicamento: 'Amoxicilina 875 mg + Clavulanato de potássio 125 mg', quantidade: '14 comprimidos', posologia: 'Tomar 1 comprimido de 12 em 12 horas, por 7 dias.', uso: 'interno', antimicrobiano: true },
  { medicamento: 'Azitromicina 500 mg', quantidade: '3 comprimidos', posologia: 'Tomar 1 comprimido ao dia, por 3 dias.', uso: 'interno', antimicrobiano: true },
  { medicamento: 'Clindamicina 300 mg', quantidade: '28 cápsulas', posologia: 'Tomar 1 cápsula de 6 em 6 horas, por 7 dias.', uso: 'interno', antimicrobiano: true },
  { medicamento: 'Metronidazol 400 mg', quantidade: '21 comprimidos', posologia: 'Tomar 1 comprimido de 8 em 8 horas, por 7 dias.', uso: 'interno', antimicrobiano: true },
  { medicamento: 'Ibuprofeno 600 mg', quantidade: '9 comprimidos', posologia: 'Tomar 1 comprimido de 8 em 8 horas, por 3 dias.', uso: 'interno' },
  { medicamento: 'Nimesulida 100 mg', quantidade: '6 comprimidos', posologia: 'Tomar 1 comprimido de 12 em 12 horas, por 3 dias.', uso: 'interno' },
  { medicamento: 'Dipirona 500 mg', quantidade: '12 comprimidos', posologia: 'Tomar 1 comprimido de 6 em 6 horas, em caso de dor.', uso: 'interno' },
  { medicamento: 'Paracetamol 750 mg', quantidade: '12 comprimidos', posologia: 'Tomar 1 comprimido de 6 em 6 horas, em caso de dor.', uso: 'interno' },
  { medicamento: 'Dexametasona 4 mg', quantidade: '2 comprimidos', posologia: 'Tomar 1 comprimido 1 hora antes do procedimento.', uso: 'interno' },
  { medicamento: 'Digluconato de clorexidina 0,12%', quantidade: '1 frasco', posologia: 'Bochechar 15 mL por 1 minuto, 2 vezes ao dia, por 7 dias. Não engolir.', uso: 'externo' }
]

export function ehAntimicrobiano(medicamento: string): boolean {
  const m = medicamento.toLowerCase()
  return (
    MODELOS_RECEITA.some((x) => x.antimicrobiano && m.startsWith(x.medicamento.split(' ')[0].toLowerCase())) ||
    /cilina|micina|ciclina|floxacino|cefalex|metronidazol|sulfa/.test(m)
  )
}
