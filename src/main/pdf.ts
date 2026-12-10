import { BrowserWindow } from 'electron'

/** Renderiza um HTML numa janela invisível e devolve o PDF (A4). */
export async function gerarPdf(html: string): Promise<Buffer> {
  const w = new BrowserWindow({
    show: false,
    webPreferences: { javascript: false, sandbox: true, contextIsolation: true, nodeIntegration: false }
  })
  try {
    await w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html))
    return await w.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true })
  } finally {
    w.destroy()
  }
}
