// Modelos em HTML dos documentos impressos (viram PDF com printToPDF).
import type {
  AtestadoDados,
  Configuracoes,
  Orcamento,
  Paciente,
  ReceitaDados,
  Recebimento
} from '@shared/types'
import { brl, calcularTotal, valorPorExtenso } from '@shared/financeiro'
import { rotuloFaces } from '@shared/odonto'

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

export function esc(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function dataBR(s: string | null | undefined): string {
  if (!s) return ''
  const [a, m, d] = s.slice(0, 10).split('-')
  return `${d}/${m}/${a}`
}

export function dataPorExtenso(iso: string): string {
  const [a, m, d] = iso.slice(0, 10).split('-').map(Number)
  return `${d === 1 ? '1º' : d} de ${MESES[m - 1]} de ${a}`
}

function idadeEm(nascimento: string | null, ref: string): string {
  if (!nascimento) return ''
  const [a, m, d] = nascimento.split('-').map(Number)
  const [ra, rm, rd] = ref.slice(0, 10).split('-').map(Number)
  let anos = ra - a
  if (rm < m || (rm === m && rd < d)) anos--
  return anos >= 0 ? `${anos} anos` : ''
}

const CSS = `
@page { size: A4; margin: 18mm 18mm 16mm; }
* { box-sizing: border-box; }
body { margin: 0; font-family: 'Segoe UI', 'Helvetica Neue', Arial, sans-serif; color: #1b2a41; font-size: 11pt; line-height: 1.5; }
.pagina { min-height: 257mm; display: flex; flex-direction: column; }
.pagina + .pagina { page-break-before: always; }
.topo { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2.5px solid #1d4d9f; padding-bottom: 10px; }
.marca { font-size: 22pt; font-weight: 800; color: #1d4d9f; letter-spacing: -0.5px; line-height: 1; }
.marca small { display: block; white-space: nowrap; font-size: 10pt; font-weight: 500; color: #1b2a41; letter-spacing: 0; margin-top: 6px; }
.contato { max-width: 48%; text-align: right; font-size: 8.5pt; color: #5b6b80; line-height: 1.45; }
h1 { font-size: 15pt; text-align: center; letter-spacing: 3px; text-transform: uppercase; color: #1d4d9f; margin: 26px 0 18px; font-weight: 700; }
.via { text-align: right; font-size: 8.5pt; color: #5b6b80; margin-top: 8px; }
.dados { background: #f2f5fa; border-radius: 6px; padding: 10px 14px; font-size: 10pt; }
.dados b { font-weight: 600; }
.corpo { flex: 1; }
table { width: 100%; border-collapse: collapse; margin-top: 14px; font-size: 10pt; }
th { text-align: left; font-weight: 600; color: #5b6b80; border-bottom: 1.5px solid #1d4d9f; padding: 6px 8px; font-size: 9pt; text-transform: uppercase; letter-spacing: 0.5px; }
td { padding: 7px 8px; border-bottom: 1px solid #e1e6ee; vertical-align: top; }
td.valor, th.valor { text-align: right; white-space: nowrap; }
tr.nao td { color: #98a2b0; text-decoration: line-through; }
.totais { margin-left: auto; width: 46%; margin-top: 10px; font-size: 10.5pt; }
.totais div { display: flex; justify-content: space-between; padding: 3px 8px; }
.totais .total { border-top: 1.5px solid #1d4d9f; font-weight: 700; font-size: 12.5pt; color: #1d4d9f; margin-top: 4px; padding-top: 6px; }
.bloco { margin-top: 18px; font-size: 10pt; }
.bloco b { display: block; font-size: 9pt; text-transform: uppercase; letter-spacing: 0.5px; color: #5b6b80; margin-bottom: 2px; }
.uso { margin: 20px 0 6px; font-weight: 700; font-size: 10.5pt; text-decoration: underline; }
.med { margin: 0 0 16px 0; }
.med .nome { display: flex; gap: 8px; font-weight: 600; }
.med .nome .pontos { flex: 1; border-bottom: 1px dotted #98a2b0; margin-bottom: 5px; }
.med .pos { margin-left: 22px; }
.texto { font-size: 12pt; line-height: 1.9; text-align: justify; margin-top: 30px; }
.local { margin-top: 36px; text-align: right; }
.assinatura { margin: 60px auto 0; width: 70%; border-top: 1px solid #1b2a41; text-align: center; padding-top: 6px; font-size: 10pt; }
.assinatura small { display: block; color: #5b6b80; font-size: 9pt; }
.assinaturas { display: flex; gap: 40px; }
.assinaturas .assinatura { width: auto; flex: 1; }
.rodape { margin-top: 24px; font-size: 8pt; color: #98a2b0; text-align: center; border-top: 1px solid #e1e6ee; padding-top: 6px; }
`

function topo(cfg: Configuracoes): string {
  const contato = [cfg.endereco, [cfg.telefone, cfg.email].filter(Boolean).join(' · ')].filter(Boolean)
  return `<div class="topo">
    <div class="marca">${esc(cfg.consultorio_nome)}<small>${esc(cfg.dentista_nome)}${cfg.cro ? ` · ${esc(cfg.cro)}` : ''}</small></div>
    <div class="contato">${contato.map(esc).join('<br>')}</div>
  </div>`
}

function assinatura(cfg: Configuracoes): string {
  return `<div class="assinatura">${esc(cfg.dentista_nome)}<small>Cirurgião-dentista${cfg.cro ? ` · ${esc(cfg.cro)}` : ''}</small></div>`
}

function local(cfg: Configuracoes, data: string): string {
  return `<div class="local">${esc(cfg.cidade || '')}${cfg.cidade ? ', ' : ''}${dataPorExtenso(data)}.</div>`
}

function documento(titulo: string, paginas: string[]): string {
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(titulo)}</title><style>${CSS}</style></head>
  <body>${paginas.map((p) => `<div class="pagina">${p}</div>`).join('')}</body></html>`
}

// ---------- Orçamento ----------

export function htmlOrcamento(cfg: Configuracoes, p: Paciente, o: Orcamento): string {
  const aprovado = o.status === 'aprovado'
  const t = calcularTotal(aprovado ? o.itens.filter((i) => i.aprovado) : o.itens, o.desconto_tipo, o.desconto)
  const linhas = o.itens
    .map((i) => {
      const onde = i.dente ? `${i.dente}${i.faces ? ` (${rotuloFaces(i.dente, i.faces)})` : ''}` : '—'
      return `<tr class="${aprovado && !i.aprovado ? 'nao' : ''}"><td>${esc(i.descricao)}</td><td>${esc(onde)}</td><td class="valor">${brl(i.valor)}</td></tr>`
    })
    .join('')
  const situacao = { aberto: '', aprovado: `Aprovado em ${dataBR(o.aprovado_em)}`, recusado: 'Recusado', cancelado: 'Cancelado' }[o.status]
  const corpo = `${topo(cfg)}
    <h1>Orçamento nº ${o.id}</h1>
    <div class="dados"><b>Paciente:</b> ${esc(p.nome)}${p.cpf ? ` · <b>CPF:</b> ${esc(p.cpf)}` : ''}<br>
      <b>Data:</b> ${dataBR(o.criado_em)} · <b>Válido até:</b> ${dataBR(o.validade)}${situacao ? ` · <b>${esc(situacao)}</b>` : ''}</div>
    <div class="corpo">
      <table><thead><tr><th>Procedimento</th><th>Dente</th><th class="valor">Valor</th></tr></thead><tbody>${linhas}</tbody></table>
      <div class="totais">
        <div><span>Subtotal${aprovado ? ' aprovado' : ''}</span><span>${brl(t.subtotal)}</span></div>
        ${t.desconto ? `<div><span>Desconto${o.desconto_tipo === 'percentual' ? ` (${o.desconto}%)` : ''}</span><span>− ${brl(t.desconto)}</span></div>` : ''}
        <div class="total"><span>Total</span><span>${brl(t.total)}</span></div>
      </div>
      ${o.forma_pagamento ? `<div class="bloco"><b>Forma de pagamento</b>${esc(o.forma_pagamento)}</div>` : ''}
      ${o.observacao ? `<div class="bloco"><b>Observações</b>${esc(o.observacao).replace(/\n/g, '<br>')}</div>` : ''}
      <div class="bloco" style="color:#5b6b80;font-size:9pt">O plano pode ser ajustado se, durante o tratamento, surgirem achados clínicos que não eram visíveis na avaliação.</div>
    </div>
    <div class="assinaturas">${assinatura(cfg)}<div class="assinatura">${esc(p.responsavel_nome || p.nome)}<small>${p.responsavel_nome ? 'Responsável' : 'Paciente'}</small></div></div>
    <div class="rodape">${esc(cfg.consultorio_nome)} · documento gerado em ${dataBR(new Date().toISOString())}</div>`
  return documento(`Orçamento ${o.id} - ${p.nome}`, [corpo])
}

// ---------- Recibo ----------

const FORMAS_RECIBO: Record<string, string> = {
  Pix: 'via Pix',
  Dinheiro: 'em dinheiro',
  'Cartão de débito': 'com cartão de débito',
  'Cartão de crédito': 'com cartão de crédito',
  Transferência: 'por transferência bancária',
  Boleto: 'por boleto',
  Outro: ''
}

export function htmlRecibo(cfg: Configuracoes, p: Paciente | null, r: Recebimento): string {
  if (!r.pago_em) throw new Error('Este lançamento ainda não foi recebido.')
  const pagador = p?.responsavel_nome ? { nome: p.responsavel_nome, cpf: p.responsavel_cpf } : { nome: p?.nome ?? r.descricao, cpf: p?.cpf }
  const beneficiario = p?.responsavel_nome ? ` de ${esc(p.nome)}${p.cpf ? ` (CPF ${esc(p.cpf)})` : ''}` : ''
  const forma = r.forma ? (FORMAS_RECIBO[r.forma] ?? `por ${r.forma.toLowerCase()}`) + ' ' : ''
  const via = (n: string): string => `${topo(cfg)}
    <h1>Recibo</h1>
    <div style="text-align:right;font-size:16pt;font-weight:700;color:#1d4d9f">${brl(r.valor)}</div>
    <div class="texto">Recebi de <b>${esc(pagador.nome)}</b>${pagador.cpf ? `, CPF ${esc(pagador.cpf)},` : ''} a importância de
      <b>${brl(r.valor)}</b> (${esc(valorPorExtenso(r.valor))}), referente a ${r.natureza === 'aluguel' ? 'cessão de uso de consultório odontológico' : `tratamento odontológico${beneficiario}`}
      (${esc(r.descricao)}${r.parcela ? `, parcela ${esc(r.parcela)}` : ''}), pago ${esc(forma)}em ${dataBR(r.pago_em)}.</div>
    <div class="bloco">Para clareza, firmo o presente.</div>
    ${local(cfg, r.pago_em!)}
    <div class="corpo"></div>
    <div class="assinatura">${esc(cfg.dentista_nome)}<small>Cirurgião-dentista${cfg.cro ? ` · ${esc(cfg.cro)}` : ''}${cfg.dentista_cpf ? ` · CPF ${esc(cfg.dentista_cpf)}` : ''}</small></div>
    <div class="via">${n}</div>`
  return documento(`Recibo ${r.id}`, [via('Via do paciente'), via('Via do consultório')])
}

// ---------- Receita ----------

export function htmlReceita(cfg: Configuracoes, p: Paciente, d: ReceitaDados): string {
  const grupo = (uso: 'interno' | 'externo'): string => {
    const itens = d.itens.filter((i) => i.uso === uso)
    if (!itens.length) return ''
    return `<div class="uso">Uso ${uso}</div>${itens
      .map(
        (i, n) => `<div class="med"><div class="nome"><span>${n + 1}. ${esc(i.medicamento)}</span><span class="pontos"></span><span>${esc(i.quantidade)}</span></div>
        <div class="pos">${esc(i.posologia)}</div></div>`
      )
      .join('')}`
  }
  const sexo = { F: 'Feminino', M: 'Masculino', O: 'Outro' }[p.sexo ?? ''] ?? ''
  const extra = [idadeEm(p.nascimento, d.data) && `<b>Idade:</b> ${idadeEm(p.nascimento, d.data)}`, sexo && `<b>Sexo:</b> ${sexo}`]
    .filter(Boolean)
    .join(' · ')
  const pagina = (via: string): string => `${topo(cfg)}
    <h1>Receituário</h1>
    <div class="dados"><b>Paciente:</b> ${esc(p.nome)}${extra ? `<br>${extra}` : ''}${p.endereco && d.duas_vias ? `<br><b>Endereço:</b> ${esc(p.endereco)}` : ''}</div>
    <div class="corpo">${grupo('interno')}${grupo('externo')}</div>
    ${local(cfg, d.data)}
    ${assinatura(cfg)}
    ${via ? `<div class="via">${via}</div>` : ''}`
  return documento(`Receita - ${p.nome}`, d.duas_vias ? [pagina('1ª via: retenção da farmácia'), pagina('2ª via: paciente')] : [pagina('')])
}

// ---------- Atestado ----------

export function htmlAtestado(cfg: Configuracoes, p: Paciente, d: AtestadoDados): string {
  const corpo = `${topo(cfg)}
    <h1>Atestado</h1>
    <div class="texto">${esc(d.texto).replace(/\n/g, '<br>')}</div>
    ${d.cid ? `<div class="bloco"><b>CID</b>${esc(d.cid)} (informado com autorização do paciente)</div>` : ''}
    ${local(cfg, d.data)}
    <div class="corpo"></div>
    ${assinatura(cfg)}`
  return documento(`Atestado - ${p.nome}`, [corpo])
}
