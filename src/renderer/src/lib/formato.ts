// Datas são guardadas como texto no horário local: AAAA-MM-DD e AAAA-MM-DDTHH:MM.

export const DIAS_SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']
export const DIAS_CURTOS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
export const MESES = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'
]

const p2 = (n: number): string => String(n).padStart(2, '0')

export function dataISO(d: Date): string {
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`
}

export function dataHoraISO(d: Date): string {
  return `${dataISO(d)}T${p2(d.getHours())}:${p2(d.getMinutes())}`
}

export function deISO(s: string): Date {
  const [data, hora = '00:00'] = s.split('T')
  const [a, m, d] = data.split('-').map(Number)
  const [h, mi] = hora.split(':').map(Number)
  return new Date(a, m - 1, d, h, mi)
}

export function somarDias(d: Date, n: number): Date {
  const r = new Date(d)
  r.setDate(r.getDate() + n)
  return r
}

export function somarMinutos(s: string, min: number): string {
  const d = deISO(s)
  d.setMinutes(d.getMinutes() + min)
  return dataHoraISO(d)
}

export function inicioDaSemana(d: Date): Date {
  const r = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  r.setDate(r.getDate() - r.getDay()) // domingo
  return r
}

export function minutos(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

export function hhmm(min: number): string {
  return `${p2(Math.floor(min / 60))}:${p2(min % 60)}`
}

export function dataBR(s: string | null | undefined): string {
  if (!s) return ''
  const [a, m, d] = s.slice(0, 10).split('-')
  return `${d}/${m}/${a}`
}

export function dataHoraBR(s: string | null | undefined): string {
  if (!s) return ''
  return `${dataBR(s)} ${s.slice(11, 16)}`
}

export function idade(nascimento: string | null | undefined): string {
  if (!nascimento) return ''
  const n = deISO(nascimento)
  const h = new Date()
  let anos = h.getFullYear() - n.getFullYear()
  if (h.getMonth() < n.getMonth() || (h.getMonth() === n.getMonth() && h.getDate() < n.getDate())) anos--
  return anos >= 0 ? `${anos} anos` : ''
}

export function mascararCPF(v: string): string {
  const d = v.replace(/\D/g, '').slice(0, 11)
  return d
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2')
}

export function cpfValido(v: string): boolean {
  const d = v.replace(/\D/g, '')
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false
  const calc = (n: number): number => {
    let s = 0
    for (let i = 0; i < n; i++) s += Number(d[i]) * (n + 1 - i)
    const r = (s * 10) % 11
    return r === 10 ? 0 : r
  }
  return calc(9) === Number(d[9]) && calc(10) === Number(d[10])
}

export function mascararTelefone(v: string): string {
  const d = v.replace(/\D/g, '').slice(0, 11)
  if (d.length <= 2) return d.length ? `(${d}` : ''
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
}

/** Link wa.me com mensagem pronta (envio manual, sem custo e sem risco de bloqueio). */
export function linkWhatsApp(telefone: string | null | undefined, texto: string): string | null {
  const d = (telefone ?? '').replace(/\D/g, '')
  if (d.length < 10) return null
  const numero = d.length <= 11 ? `55${d}` : d
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`
}

export function tamanhoArquivo(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
