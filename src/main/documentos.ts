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
import { LOGO_SIMBOLO } from '@shared/marca'
import { CSS_INTER } from './fontes'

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
${CSS_INTER}
@page { size: A4; margin: 14mm 16mm 12mm; }
* { box-sizing: border-box; }
body { margin: 0; font-family: 'Inter', 'Segoe UI', Arial, sans-serif; color: #212529; font-size: 10.5pt; line-height: 1.55; }
.pagina { min-height: 270mm; display: flex; flex-direction: column; }
.pagina + .pagina { page-break-before: always; }
.topo { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1px solid #E9ECEF; padding-bottom: 14px; }
.logo { display: flex; align-items: center; gap: 10px; }
.logo img { height: 40px; }
.logo span { font-size: 17pt; font-weight: 600; color: #0F4C81; letter-spacing: -0.3px; }
.contato { text-align: right; font-size: 7.5pt; color: #6C757D; text-transform: uppercase; letter-spacing: 1.4px; line-height: 1.7; padding-top: 4px; }
.contato b { color: #0F4C81; font-weight: 600; }
h1 { font-size: 13pt; letter-spacing: 3px; text-transform: uppercase; color: #0F4C81; margin: 26px 0 16px; font-weight: 600; }
.via { text-align: right; font-size: 7.5pt; color: #6C757D; text-transform: uppercase; letter-spacing: 1.2px; margin-top: 6px; }
.dados { background: #E3F2FD; border-radius: 10px; padding: 12px 16px; font-size: 9.5pt; color: #212529; }
.dados b { font-weight: 600; color: #0F4C81; }
.corpo { flex: 1; }
table { width: 100%; border-collapse: collapse; margin-top: 14px; font-size: 9.5pt; }
th { text-align: left; font-weight: 600; color: #6C757D; border-bottom: 1px solid #0F4C81; padding: 6px 8px; font-size: 7.5pt; text-transform: uppercase; letter-spacing: 1.2px; }
td { padding: 7px 8px; border-bottom: 1px solid #E9ECEF; vertical-align: top; }
td.valor, th.valor { text-align: right; white-space: nowrap; }
tr.nao td { color: #ADB5BD; text-decoration: line-through; }
.totais { margin-left: auto; width: 46%; margin-top: 10px; font-size: 10pt; }
.totais div { display: flex; justify-content: space-between; padding: 3px 8px; }
.totais .total { border-top: 1px solid #0F4C81; font-weight: 600; font-size: 12pt; color: #0F4C81; margin-top: 4px; padding-top: 6px; }
.bloco { margin-top: 18px; font-size: 9.5pt; }
.bloco b { display: block; font-size: 7.5pt; text-transform: uppercase; letter-spacing: 1.2px; color: #6C757D; font-weight: 600; margin-bottom: 2px; }
.uso { margin: 22px 0 8px; font-weight: 600; font-size: 8pt; text-transform: uppercase; letter-spacing: 1.5px; color: #0F4C81; }
.med { margin: 0 0 16px 0; }
.med .nome { display: flex; gap: 8px; font-weight: 600; }
.med .nome .pontos { flex: 1; border-bottom: 1px dotted #ADB5BD; margin-bottom: 5px; }
.med .pos { margin-left: 20px; color: #343A40; }
.texto { font-size: 11.5pt; line-height: 1.9; text-align: justify; margin-top: 26px; }
.local { margin-top: 34px; text-align: right; color: #343A40; }
.assinatura { margin: 56px auto 0; width: 66%; border-top: 1px solid #212529; text-align: center; padding-top: 6px; font-size: 10pt; font-weight: 500; }
.assinatura small { display: block; color: #6C757D; font-size: 8pt; font-weight: 400; letter-spacing: 0.3px; }
.assinaturas { display: flex; gap: 40px; }
.assinaturas .assinatura { width: auto; flex: 1; }
.rodape { margin-top: 22px; padding-top: 10px; border-top: 1px solid #E9ECEF; display: flex; justify-content: space-between; gap: 20px; font-size: 7.5pt; color: #6C757D; line-height: 1.6; }
.rodape .marca-rodape { color: #0F4C81; font-weight: 600; white-space: nowrap; }
`

function topo(cfg: Configuracoes, prof: { nome: string; cro: string } = { nome: cfg.dentista_nome, cro: cfg.cro }): string {
  return `<div class="topo">
    <div class="logo"><img src="${LOGO_SIMBOLO}" alt=""><span>${esc(cfg.consultorio_nome)}</span></div>
    <div class="contato"><b>${esc(prof.nome)}</b>${prof.cro ? `<br>${esc(prof.cro)}` : ''}<br>Cirurgião-dentista</div>
  </div>`
}

function rodape(cfg: Configuracoes): string {
  const linha2 = [cfg.telefone, cfg.email].filter(Boolean).map(esc).join(' • ')
  return `<div class="rodape"><div>${esc(cfg.endereco)}${linha2 ? `<br>${linha2}` : ''}</div><div class="marca-rodape">${esc(cfg.consultorio_nome)}</div></div>`
}

function assinatura(cfg: Configuracoes): string {
  return `<div class="assinatura">${esc(cfg.dentista_nome)}<small>Cirurgião-dentista${cfg.cro ? ` · ${esc(cfg.cro)}` : ''}</small></div>`
}

function local(cfg: Configuracoes, data: string): string {
  return `<div class="local">${esc(cfg.cidade || '')}${cfg.cidade ? ', ' : ''}${dataPorExtenso(data)}.</div>`
}

function documento(cfg: Configuracoes, titulo: string, paginas: string[]): string {
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(titulo)}</title><style>${CSS}</style></head>
  <body>${paginas.map((p) => `<div class="pagina">${p}${rodape(cfg)}</div>`).join('')}</body></html>`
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
`
  return documento(cfg, `Orçamento ${o.id} - ${p.nome}`, [corpo])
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
    <div style="text-align:right;font-size:16pt;font-weight:600;color:#0F4C81">${brl(r.valor)}</div>
    <div class="texto">Recebi de <b>${esc(pagador.nome)}</b>${pagador.cpf ? `, CPF ${esc(pagador.cpf)},` : ''} a importância de
      <b>${brl(r.valor)}</b> (${esc(valorPorExtenso(r.valor))}), referente a ${r.natureza === 'aluguel' ? 'cessão de uso de consultório odontológico' : `tratamento odontológico${beneficiario}`}
      (${esc(r.descricao)}${r.parcela ? `, parcela ${esc(r.parcela)}` : ''}), pago ${esc(forma)}em ${dataBR(r.pago_em)}.</div>
    <div class="bloco">Para clareza, firmo o presente.</div>
    ${local(cfg, r.pago_em!)}
    <div class="corpo"></div>
    <div class="assinatura">${esc(cfg.dentista_nome)}<small>Cirurgião-dentista${cfg.cro ? ` · ${esc(cfg.cro)}` : ''}${cfg.dentista_cpf ? ` · CPF ${esc(cfg.dentista_cpf)}` : ''}</small></div>
    <div class="via">${n}</div>`
  return documento(cfg, `Recibo ${r.id}`, [via('Via do paciente'), via('Via do consultório')])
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
  return documento(cfg, `Receita - ${p.nome}`, d.duas_vias ? [pagina('1ª via: retenção da farmácia'), pagina('2ª via: paciente')] : [pagina('')])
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
  return documento(cfg, `Atestado - ${p.nome}`, [corpo])
}
