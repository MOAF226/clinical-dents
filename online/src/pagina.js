// Página pública de agendamento (HTML + CSS + JS num arquivo só, sem dependências).
import { LOGO_AZUL, LOGO_BRANCO } from './marca.js'

export function paginaHtml() {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<link rel="icon" href="${LOGO_AZUL}">
<title>Agende sua avaliação · Clinical Dents</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
:root { --azul: #0F4C81; --azul-escuro: #0B3A63; --azul-claro: #E3F2FD; --texto: #212529; --texto-2: #6C757D; --borda: #E9ECEF; --fundo: #F5F7FA; --vermelho: #c2413a; --verde: #1f8a5b; }
* { box-sizing: border-box; }
body { margin: 0; font-family: Inter, system-ui, sans-serif; color: var(--texto); background: var(--fundo); font-size: 15px; }
header { background: linear-gradient(160deg, var(--azul), var(--azul-escuro)); color: #fff; padding: 28px 20px 70px; text-align: center; }
header h1 { font-family: Inter, sans-serif; font-weight: 600; font-size: 26px; margin: 0; letter-spacing: -0.4px; display: inline-flex; align-items: center; gap: 12px; }
header h1 img { height: 44px; }
header p { margin: 6px 0 0; opacity: 0.85; font-size: 14px; }
main { max-width: 640px; margin: -48px auto 40px; padding: 0 14px; }
.cartao { background: #fff; border-radius: 14px; box-shadow: 0 2px 10px rgba(16,37,77,.08); padding: 20px; margin-bottom: 14px; }
h2 { font-family: Inter, sans-serif; font-size: 17px; margin: 0 0 12px; color: var(--azul); }
h2 span { display: inline-grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; background: var(--azul); color: #fff; font-size: 13px; margin-right: 8px; }
.opcoes { display: grid; gap: 8px; }
.opcao { all: unset; cursor: pointer; display: flex; gap: 12px; align-items: center; border: 1.5px solid var(--borda); border-radius: 10px; padding: 12px 14px; }
.opcao:hover { border-color: var(--azul); }
.opcao.sel { border-color: var(--azul); background: var(--azul-claro); }
.opcao small { display: block; color: var(--texto-2); font-size: 12.5px; }
.bolinha { width: 12px; height: 12px; border-radius: 50%; flex: none; }
.dias { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 6px; }
.dia { all: unset; cursor: pointer; flex: none; width: 64px; text-align: center; border: 1.5px solid var(--borda); border-radius: 10px; padding: 8px 0; font-size: 12px; color: var(--texto-2); }
.dia b { display: block; font-family: Inter, sans-serif; font-size: 20px; color: var(--texto); }
.dia.sel { border-color: var(--azul); background: var(--azul); color: #fff; }
.dia.sel b { color: #fff; }
.horas { display: grid; grid-template-columns: repeat(auto-fill, minmax(78px, 1fr)); gap: 8px; margin-top: 14px; }
.hora { all: unset; cursor: pointer; text-align: center; border: 1.5px solid var(--borda); border-radius: 8px; padding: 9px 0; font-weight: 500; }
.hora:hover { border-color: var(--azul); }
.hora.sel { background: var(--azul); border-color: var(--azul); color: #fff; }
label { display: block; font-size: 13px; color: var(--texto-2); margin-top: 12px; }
input, textarea { width: 100%; font: inherit; border: 1.5px solid var(--borda); border-radius: 8px; padding: 10px 12px; margin-top: 4px; color: var(--texto); }
input:focus, textarea:focus { outline: none; border-color: var(--azul); }
.check { display: flex; gap: 10px; align-items: flex-start; font-size: 13px; color: var(--texto); }
.check input { width: 18px; height: 18px; margin-top: 2px; flex: none; }
button.enviar { all: unset; cursor: pointer; display: block; width: 100%; box-sizing: border-box; text-align: center; background: var(--azul); color: #fff; font-weight: 600; padding: 14px; border-radius: 10px; margin-top: 16px; }
button.enviar:disabled { opacity: .5; cursor: default; }
.erro { color: var(--vermelho); background: #fbe9e8; padding: 10px 12px; border-radius: 8px; font-size: 13.5px; margin-top: 12px; }
.resumo { background: var(--azul-claro); border-radius: 10px; padding: 12px 14px; font-size: 14px; }
.ok { text-align: center; padding: 30px 20px; }
.ok .icone { font-size: 46px; }
.suave { color: var(--texto-2); font-size: 13px; }
footer { text-align: center; color: var(--texto-2); font-size: 12px; padding: 0 16px 30px; }
.escondido { display: none; }
</style>
</head>
<body>
<header>
  <h1><img src="${LOGO_BRANCO}" alt=""><span id="nome-clinica">Clinical Dents</span></h1>
  <p>Agende sua avaliação odontológica</p>
</header>
<main>
  <div id="carregando" class="cartao suave">Carregando horários…</div>
  <div id="fora" class="cartao escondido"><h2>Agendamento online indisponível</h2><p class="suave">No momento não é possível agendar por aqui. Chame a clínica no WhatsApp, por favor.</p></div>

  <div id="passos" class="escondido">
    <div class="cartao" id="bloco-dentista">
      <h2><span>1</span>Com quem?</h2>
      <div class="opcoes" id="dentistas"></div>
    </div>
    <div class="cartao">
      <h2><span id="n-dia">2</span>Escolha o dia e o horário</h2>
      <div class="dias" id="dias"></div>
      <div class="horas" id="horas"></div>
      <p class="suave" id="sem-horario" style="display:none">Não há horários livres nos próximos dias. Chame a clínica no WhatsApp.</p>
    </div>
    <div class="cartao">
      <h2><span id="n-dados">3</span>Seus dados</h2>
      <div class="resumo" id="resumo">Escolha um horário acima.</div>
      <label>Nome completo<input id="nome" autocomplete="name" maxlength="120"></label>
      <label>WhatsApp com DDD<input id="telefone" inputmode="tel" autocomplete="tel" placeholder="(11) 90000-0000" maxlength="16"></label>
      <label>Quer contar o motivo? (opcional)<textarea id="observacao" rows="2" maxlength="500" placeholder="Ex.: dor num dente, quero fazer limpeza, aparelho…"></textarea></label>
      <label class="check"><input type="checkbox" id="consentimento"> Autorizo a Clinical Dents a usar meu nome e WhatsApp para entrar em contato sobre este agendamento.</label>
      <div id="erro" class="erro escondido"></div>
      <button class="enviar" id="enviar" disabled>Pedir agendamento</button>
      <p class="suave" style="margin-bottom:0">É uma <b>avaliação</b> (primeira consulta). A clínica confirma pelo WhatsApp.</p>
    </div>
  </div>

  <div id="pronto" class="cartao ok escondido">
    <div class="icone">✅</div>
    <h2>Pedido enviado!</h2>
    <p id="pronto-texto"></p>
    <p class="suave">Vamos confirmar pelo WhatsApp. Se precisar mudar, é só responder a mensagem.</p>
  </div>
</main>
<footer id="rodape"></footer>
<script>
const $ = (id) => document.getElementById(id)
const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
let dados = null
const escolha = { profissional_id: null, data: null, hora: null }

function el(tag, attrs, ...filhos) {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') e.className = v
    else if (k === 'style') e.setAttribute('style', v)
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v)
    else e.setAttribute(k, v)
  }
  for (const f of filhos) if (f != null) e.append(f)
  return e
}

function dataLonga(iso) {
  const [a, m, d] = iso.split('-').map(Number)
  const dia = new Date(a, m - 1, d).getDay()
  return ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'][dia] + ', ' + d + ' de ' + MESES[m - 1]
}

async function carregar() {
  try {
    const r = await fetch('/api/horarios')
    dados = await r.json()
  } catch { dados = { disponivel: false } }
  $('carregando').classList.add('escondido')
  if (!dados.disponivel) return $('fora').classList.remove('escondido')
  $('nome-clinica').textContent = dados.clinica?.nome || 'Clinical Dents'
  $('rodape').textContent = [dados.clinica?.endereco, dados.clinica?.telefone].filter(Boolean).join(' · ')
  $('passos').classList.remove('escondido')
  montarDentistas()
  montarDias()
}

function montarDentistas() {
  const lista = dados.profissionais || []
  if (lista.length < 2) {
    $('bloco-dentista').classList.add('escondido')
    $('n-dia').textContent = '1'
    $('n-dados').textContent = '2'
    return
  }
  const box = $('dentistas')
  box.innerHTML = ''
  const opcoes = [{ id: null, nome: 'Sem preferência', especialidade: 'Primeiro horário disponível', cor: '#98a2b0' }, ...lista]
  for (const p of opcoes) {
    box.append(el('button', {
      class: 'opcao' + (escolha.profissional_id === p.id ? ' sel' : ''),
      onclick: () => { escolha.profissional_id = p.id; montarDentistas() }
    }, el('span', { class: 'bolinha', style: 'background:' + p.cor }), el('div', {}, p.nome, p.especialidade ? el('small', {}, p.especialidade) : null)))
  }
}

function montarDias() {
  const box = $('dias')
  box.innerHTML = ''
  if (!dados.dias.length) { $('sem-horario').style.display = 'block'; return }
  if (!escolha.data) escolha.data = dados.dias[0].data
  for (const d of dados.dias) {
    const [a, m, dia] = d.data.split('-').map(Number)
    box.append(el('button', {
      class: 'dia' + (escolha.data === d.data ? ' sel' : ''),
      onclick: () => { escolha.data = d.data; escolha.hora = null; montarDias() }
    }, DIAS[new Date(a, m - 1, dia).getDay()], el('b', {}, String(dia)), MESES[m - 1]))
  }
  const horas = $('horas')
  horas.innerHTML = ''
  for (const h of (dados.dias.find((x) => x.data === escolha.data) || { horarios: [] }).horarios) {
    horas.append(el('button', { class: 'hora' + (escolha.hora === h ? ' sel' : ''), onclick: () => { escolha.hora = h; montarDias() } }, h))
  }
  atualizarResumo()
}

function atualizarResumo() {
  const p = (dados.profissionais || []).find((x) => x.id === escolha.profissional_id)
  $('resumo').innerHTML = ''
  if (escolha.hora) {
    $('resumo').append(el('b', {}, 'Avaliação · ' + dataLonga(escolha.data) + ', às ' + escolha.hora), p ? el('div', { class: 'suave' }, 'com ' + p.nome) : null)
  } else $('resumo').textContent = 'Escolha um horário acima.'
  validar()
}

function validar() {
  const ok = escolha.hora && $('nome').value.trim().length >= 3 && $('telefone').value.replace(/\\D/g, '').length >= 10 && $('consentimento').checked
  $('enviar').disabled = !ok
}

$('telefone').addEventListener('input', (e) => {
  const d = e.target.value.replace(/\\D/g, '').slice(0, 11)
  e.target.value = d.length <= 2 ? d : d.length <= 6 ? '(' + d.slice(0, 2) + ') ' + d.slice(2) : d.length <= 10 ? '(' + d.slice(0, 2) + ') ' + d.slice(2, 6) + '-' + d.slice(6) : '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7)
  validar()
})
for (const id of ['nome', 'consentimento']) $(id).addEventListener('input', validar)
$('consentimento').addEventListener('change', validar)

$('enviar').addEventListener('click', async () => {
  $('enviar').disabled = true
  $('erro').classList.add('escondido')
  try {
    const r = await fetch('/api/solicitar', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...escolha, nome: $('nome').value, telefone: $('telefone').value, observacao: $('observacao').value, consentimento: $('consentimento').checked })
    })
    const j = await r.json()
    if (!r.ok) throw new Error(j.erro || 'Não foi possível enviar.')
    $('passos').classList.add('escondido')
    $('pronto-texto').textContent = 'Avaliação pedida para ' + dataLonga(escolha.data) + ', às ' + escolha.hora + '.'
    $('pronto').classList.remove('escondido')
    window.scrollTo(0, 0)
  } catch (e) {
    $('erro').textContent = e.message
    $('erro').classList.remove('escondido')
    if (/ocupado/.test(e.message)) { escolha.hora = null; const r = await fetch('/api/horarios'); dados = await r.json(); montarDias() }
    validar()
  }
})

carregar()
</script>
</body>
</html>`
}
