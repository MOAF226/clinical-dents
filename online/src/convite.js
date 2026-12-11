// Página do link de confirmação que vai no WhatsApp: Confirmar, Preciso remarcar ou Cancelar.
// Mostra só o primeiro nome, o dia, a hora e o dentista. Nada de dado de saúde.
import { LOGO_AZUL, LOGO_BRANCO } from './marca.js'

const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado']

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
}

function quando(inicio) {
  const [a, m, d] = inicio.slice(0, 10).split('-').map(Number)
  const dia = DIAS[new Date(Date.UTC(a, m - 1, d)).getUTCDay()]
  return { dia: `${dia.charAt(0).toUpperCase()}${dia.slice(1)}, ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`, hora: inicio.slice(11, 16) }
}

function linkWhatsApp(telefone) {
  const d = String(telefone || '').replace(/\D/g, '')
  if (d.length < 10) return ''
  return `https://wa.me/${d.length <= 11 ? `55${d}` : d}`
}

/** c: convite válido ou null (expirado / não existe). */
export function paginaConvite(c, clinica, origem) {
  const nomeClinica = esc(clinica.nome || 'Clinical Dents')
  const zap = linkWhatsApp(clinica.telefone)
  const q = c ? quando(c.inicio) : null
  const dados = c ? JSON.stringify({ resposta: c.resposta || null, zap }).replace(/</g, '\\u003c') : 'null'

  const corpo = c
    ? `
  <div class="cartao">
    <p class="ola">Olá, ${esc(c.nome)}!</p>
    <h2>Sua consulta na ${nomeClinica}</h2>
    <div class="caixa">
      <span class="rotulo">Data / Horário</span>
      <b>${esc(q.dia)} às ${esc(q.hora)}</b>
      ${c.dentista ? `<small>com ${esc(c.dentista)}</small>` : ''}
    </div>
    <div id="estado" class="estado" hidden></div>
    <div id="botoes" class="botoes">
      <button class="btn primario" data-acao="confirmar">Confirmar presença</button>
      <button class="btn" data-acao="remarcar">Preciso remarcar</button>
      <button class="btn texto" data-acao="cancelar">Cancelar consulta</button>
    </div>
    <p id="erro" class="erro" hidden></p>
  </div>
  ${clinica.endereco ? `<p class="rodape">${esc(clinica.endereco)}</p>` : ''}`
    : `
  <div class="cartao">
    <h2>Este link expirou</h2>
    <p>Ele vale até o dia da consulta. Se precisar de algo, fale com a ${nomeClinica}.</p>
    <div class="botoes">
      ${zap ? `<a class="btn primario" href="${zap}">Chamar no WhatsApp</a>` : ''}
      <a class="btn" href="/agendar">Agendar uma avaliação</a>
    </div>
  </div>`

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Sua consulta · ${nomeClinica}</title>
<meta property="og:title" content="Sua consulta na ${nomeClinica}">
<meta property="og:description" content="Confirme, remarque ou cancele com um toque.">
<meta property="og:image" content="${esc(origem)}/logo.png">
<meta property="og:type" content="website">
<link rel="icon" href="${LOGO_AZUL}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<style>
:root { --azul: #0F4C81; --azul-escuro: #0B3A63; --azul-claro: #E3F2FD; --texto: #212529; --texto-2: #6C757D; --borda: #E9ECEF; --fundo: #F5F7FA; --vermelho: #c2413a; --verde: #1f8a5b; }
* { box-sizing: border-box; }
body { margin: 0; font-family: Inter, system-ui, sans-serif; color: var(--texto); background: var(--fundo); font-size: 16px; }
header { background: linear-gradient(160deg, var(--azul), var(--azul-escuro)); color: #fff; padding: 26px 20px 74px; text-align: center; }
header img { height: 46px; }
main { max-width: 480px; margin: -52px auto 40px; padding: 0 14px; }
.cartao { background: #fff; border-radius: 16px; box-shadow: 0 2px 12px rgba(16,37,77,.09); padding: 26px 22px; }
.ola { margin: 0; color: var(--texto-2); }
h2 { margin: 4px 0 18px; font-size: 22px; font-weight: 600; color: var(--azul); }
.caixa { background: var(--azul); color: #fff; border-radius: 14px; padding: 18px 20px; margin-bottom: 20px; }
.caixa .rotulo { display: block; font-size: 11px; letter-spacing: 2px; text-transform: uppercase; opacity: .8; margin-bottom: 6px; }
.caixa b { font-size: 21px; font-weight: 600; display: block; }
.caixa small { display: block; margin-top: 6px; opacity: .85; font-size: 14px; }
.botoes { display: grid; gap: 10px; }
.btn { all: unset; box-sizing: border-box; cursor: pointer; text-align: center; padding: 15px; border-radius: 12px; font-weight: 600; border: 1.5px solid var(--borda); color: var(--azul); }
.btn.primario { background: var(--azul); color: #fff; border-color: var(--azul); }
.btn.texto { border: none; color: var(--vermelho); font-weight: 500; padding: 10px; }
.btn[disabled] { opacity: .5; cursor: default; }
.estado { border-radius: 12px; padding: 14px 16px; margin-bottom: 16px; font-size: 15px; line-height: 1.45; }
.estado.ok { background: #e7f6ee; color: var(--verde); }
.estado.info { background: var(--azul-claro); color: var(--azul); }
.estado.cancelado { background: #fbeceb; color: var(--vermelho); }
.erro { color: var(--vermelho); font-size: 14px; }
.rodape { text-align: center; color: var(--texto-2); font-size: 13px; margin-top: 18px; }
</style>
</head>
<body>
<header><img src="${LOGO_BRANCO}" alt="${nomeClinica}"></header>
<main>${corpo}</main>
<script>
const D = ${dados};
if (D) {
  const estado = document.getElementById('estado');
  const botoes = document.getElementById('botoes');
  const erro = document.getElementById('erro');
  const TEXTOS = {
    confirmar: ['ok', 'Presença confirmada! Vamos te esperar. Chegue 10 minutos antes.'],
    remarcar: ['info', 'Certo! A clínica vai te chamar no WhatsApp para combinar outro horário.'],
    cancelar: ['cancelado', 'Consulta cancelada. Quando quiser, é só agendar de novo.']
  };
  function mostrar(r) {
    if (!r) return;
    estado.hidden = false;
    estado.className = 'estado ' + TEXTOS[r][0];
    estado.textContent = TEXTOS[r][1];
    if (r === 'cancelar') {
      botoes.innerHTML = '<a class="btn primario" href="/agendar">Agendar de novo</a>';
    } else if (r === 'remarcar' && D.zap) {
      botoes.innerHTML = '<a class="btn primario" href="' + D.zap + '">Falar agora no WhatsApp</a><button class="btn" data-acao="confirmar">Consigo ir, quero confirmar</button><button class="btn texto" data-acao="cancelar">Cancelar consulta</button>';
    } else if (r === 'remarcar') {
      botoes.innerHTML = '<button class="btn" data-acao="confirmar">Consigo ir, quero confirmar</button><button class="btn texto" data-acao="cancelar">Cancelar consulta</button>';
    } else if (r === 'confirmar') {
      botoes.innerHTML = '<button class="btn" data-acao="remarcar">Preciso remarcar</button><button class="btn texto" data-acao="cancelar">Cancelar consulta</button>';
    }
  }
  mostrar(D.resposta);
  botoes.addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-acao]');
    if (!b) return;
    const acao = b.dataset.acao;
    if (acao === 'cancelar' && !confirm('Quer mesmo cancelar a consulta?')) return;
    erro.hidden = true;
    botoes.querySelectorAll('button').forEach((x) => (x.disabled = true));
    try {
      const r = await fetch(location.pathname, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ acao }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.erro || 'Não deu certo. Tente de novo.');
      mostrar(j.resposta);
    } catch (x) {
      erro.textContent = x.message;
      erro.hidden = false;
    } finally {
      botoes.querySelectorAll('button').forEach((x) => (x.disabled = false));
    }
  });
}
</script>
</body>
</html>`
}
