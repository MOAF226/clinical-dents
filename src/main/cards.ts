// Cards do WhatsApp (imagem 1080 × 1350) no visual dos "Cards do WhatsApp" do Gerador de Posts.
// São gerados neste computador, já com o primeiro nome, o dia e a hora, e vão para a área de
// transferência: na conversa, é só colar (Ctrl+V).
import { app, BrowserWindow } from 'electron'
import { rmSync, writeFileSync } from 'fs'
import { join } from 'path'
import { randomBytes } from 'crypto'
import type { DadosCard } from '@shared/mensagens'
import { LOGO_SIMBOLO, LOGO_SIMBOLO_BRANCO } from '@shared/marca'
import { CSS_INTER } from './fontes'

const L = 1080
const A = 1350

const AZUL = '#0F4C81'
const AZUL_ESCURO = '#0B3A63'
const AZUL_CLARO = '#E3F2FD'
const TEXTO = '#212529'
const TEXTO_2 = '#6C757D'
const CINZA = '#F3F4F6'

function esc(s: string | undefined): string {
  return (s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

const ICONE_CALENDARIO = `<svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="${AZUL}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="m9 16 2 2 4-4"/></svg>`

function conteudo(d: DadosCard): { fundo: string; html: string } {
  const nome = esc(d.nome)
  const dentista = d.dentista ? `com ${esc(d.dentista)}` : ''
  switch (d.tipo) {
    case 'confirmacao':
      return {
        fundo: AZUL,
        html: `
<div class="brilho"></div>
<div class="pad" style="color:#fff;display:flex;flex-direction:column;height:100%">
  <div class="topo-claro">Lembrete de consulta</div>
  <h1 style="font-weight:500;font-size:84px;line-height:1.15;margin:40px 0 0">${nome}, sua consulta está chegando</h1>
  <div class="caixa">
    <div class="rotulo">Data / Horário</div>
    <div style="font-weight:600;font-size:64px;line-height:1.15">${esc(d.data)}<br>às ${esc(d.hora)}</div>
    ${dentista ? `<div style="font-size:38px;opacity:.85;margin-top:14px">${dentista}</div>` : ''}
  </div>
  <p style="font-size:42px;line-height:1.45;opacity:.92;margin:0">${
    d.com_link
      ? 'Toque no link da mensagem para <b>confirmar</b>, <b>remarcar</b> ou <b>cancelar</b>. Chegue 10 minutos antes.'
      : 'Responda esta mensagem para confirmar. Chegue 10 minutos antes.'
  }</p>
  <img class="logo" src="${LOGO_SIMBOLO_BRANCO}" alt="">
</div>`
      }
    case 'agendamento':
      return {
        fundo: '#fff',
        html: `
<div class="pad" style="display:flex;flex-direction:column;height:100%">
  <div style="width:120px;height:120px;border-radius:50%;background:${AZUL_CLARO};display:flex;align-items:center;justify-content:center">${ICONE_CALENDARIO}</div>
  <h1 style="font-weight:600;font-size:84px;line-height:1.15;color:${TEXTO};margin:72px 0 40px">${nome}, sua avaliação está marcada!</h1>
  <div style="font-weight:600;font-size:60px;color:${AZUL};line-height:1.2">${esc(d.data)}, às ${esc(d.hora)}</div>
  ${dentista ? `<div style="font-size:40px;color:${TEXTO_2};margin-top:14px">${dentista}</div>` : ''}
  <p style="font-size:42px;line-height:1.5;color:${TEXTO_2};margin:44px 0 0">Vamos te esperar! Chegue 10 minutos antes.</p>
  <div class="botao" style="margin-top:auto;background:${AZUL};color:#fff">${
    d.com_link ? 'Confirme pelo link da mensagem' : 'Dúvidas? É só responder'
  }</div>
</div>`
      }
    case 'retorno':
      return {
        fundo: AZUL,
        html: `
<div class="brilho"></div>
<div class="pad" style="color:#fff;display:flex;flex-direction:column;justify-content:center;height:100%">
  <h1 style="font-weight:600;font-size:88px;line-height:1.15;margin:0 0 48px">${nome}, que tal uma revisão?</h1>
  <p style="font-size:46px;line-height:1.5;opacity:.85;margin:0 0 90px">${
    d.tempo ? `Já faz ${esc(d.tempo)} desde a sua última consulta. ` : ''
  }Cuidar do sorriso com regularidade evita surpresas.</p>
  <div class="botao" style="background:#fff;color:${AZUL}">Responda e escolha seu horário</div>
  <img class="logo" src="${LOGO_SIMBOLO_BRANCO}" alt="">
</div>`
      }
    case 'aniversario':
      return {
        fundo: '#fff',
        html: `
<div style="height:42%;background:linear-gradient(150deg, ${AZUL}, ${AZUL_ESCURO});position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center">
  <div style="position:absolute;width:520px;height:520px;border-radius:50%;border:2px solid rgba(255,255,255,.14);top:-160px;right:-140px"></div>
  <div style="position:absolute;width:360px;height:360px;border-radius:50%;background:rgba(255,255,255,.06);bottom:-170px;left:-90px"></div>
  <img src="${LOGO_SIMBOLO_BRANCO}" alt="" style="height:190px">
</div>
<div class="pad" style="text-align:center;padding-top:96px">
  <h1 style="font-weight:600;font-size:80px;line-height:1.15;color:${TEXTO};margin:0 0 40px">Feliz aniversário, ${nome}!</h1>
  <p style="font-size:44px;line-height:1.5;color:${TEXTO_2};margin:0">Toda a equipe da Clinical Dents deseja um dia muito especial e um sorriso cheio de saúde.</p>
</div>
<img class="logo" src="${LOGO_SIMBOLO}" alt="" style="opacity:.5">`
      }
    case 'pos_consulta':
      return {
        fundo: '#fff',
        html: `
<div class="pad" style="text-align:center;display:flex;flex-direction:column;height:100%">
  <h1 style="font-weight:600;font-size:84px;line-height:1.15;color:${AZUL};margin:40px 0 36px">Obrigado pela visita, ${nome}!</h1>
  <div style="width:110px;height:3px;background:#E5E7EB;margin:0 auto 64px"></div>
  <p style="font-weight:500;font-size:46px;line-height:1.45;color:${TEXTO};margin:0 0 56px">Foi um prazer cuidar do seu sorriso.</p>
  <p style="font-size:42px;line-height:1.55;color:${TEXTO_2};margin:0;background:${CINZA};border-radius:44px;padding:56px 60px">Se sentir qualquer desconforto ou tiver alguma dúvida, é só responder esta mensagem.</p>
  <div class="botao" style="margin-top:auto;border:3px solid rgba(15,76,129,.2);color:${AZUL}">Estamos à disposição</div>
</div>`
      }
  }
}

export function htmlCard(d: DadosCard): string {
  const { fundo, html } = conteudo(d)
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
${CSS_INTER}
* { box-sizing: border-box; }
html, body { margin: 0; width: ${L}px; height: ${A}px; overflow: hidden; }
body { font-family: 'Inter', sans-serif; background: ${fundo}; position: relative; -webkit-font-smoothing: antialiased; }
.pad { padding: 110px 108px 150px; }
.brilho { position: absolute; top: 0; right: 0; width: 520px; height: 520px; background: radial-gradient(circle at top right, rgba(227,242,253,.35), transparent 70%); }
.topo-claro { font-size: 30px; letter-spacing: 6px; text-transform: uppercase; opacity: .75; font-weight: 500; }
.caixa { background: rgba(255,255,255,.1); border: 3px solid rgba(255,255,255,.22); border-radius: 48px; padding: 52px 58px; margin: 64px 0 60px; }
.rotulo { font-size: 30px; letter-spacing: 6px; text-transform: uppercase; opacity: .8; margin-bottom: 18px; font-weight: 500; }
.botao { text-align: center; font-weight: 600; font-size: 34px; letter-spacing: 5px; text-transform: uppercase; padding: 44px 30px; border-radius: 26px; }
.logo { position: absolute; bottom: 64px; left: 50%; transform: translateX(-50%); height: 52px; }
</style></head><body>${html}</body></html>`
}

/** Gera o PNG do card numa janela invisível. */
export async function cardPng(d: DadosCard): Promise<Buffer> {
  const w = new BrowserWindow({
    show: false,
    width: L,
    height: A,
    useContentSize: true,
    enableLargerThanScreen: true,
    webPreferences: { offscreen: true, sandbox: true, contextIsolation: true, nodeIntegration: false }
  })
  // Arquivo temporário (o HTML com a fonte embutida passa do limite de um endereço data:).
  const arquivo = join(app.getPath('temp'), `card-${randomBytes(6).toString('hex')}.html`)
  try {
    writeFileSync(arquivo, htmlCard(d), 'utf8')
    // Telas de notebook são mais baixas que o card: força o tamanho cheio.
    w.setContentSize(L, A)
    w.webContents.setZoomFactor(1)
    await w.loadFile(arquivo)
    await w.webContents.executeJavaScript('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 120)))')
    const img = await w.webContents.capturePage({ x: 0, y: 0, width: L, height: A })
    const s = img.getSize()
    return (s.width === L ? img : img.resize({ width: L, height: A, quality: 'best' })).toPNG()
  } finally {
    w.destroy()
    rmSync(arquivo, { force: true })
  }
}
