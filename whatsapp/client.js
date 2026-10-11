/**
 * Singleton do cliente WhatsApp.
 *
 * Usa whatsapp-web.js com LocalAuth para persistir sessão em disco.
 * Em produção (Ubuntu), configure PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-browser.
 *
 * Status possíveis: 'DESCONECTADO' | 'AGUARDANDO_QR' | 'CONECTADO'
 */
const { Client, LocalAuth } = require('whatsapp-web.js')
const qrcode = require('qrcode')

let _client    = null
let _status    = 'DESCONECTADO'
let _qrDataUrl = null
let _onMessage = null   // guardado para reconectar sem perder o handler
// IDs de mensagens enviadas pelo bot — ignoradas no message_create para evitar loop
const _botSentIds = new Set()

function getStatus()  { return _status }
function getQR()      { return _qrDataUrl }
function getClient()  { return _client }

async function sendMessage(numero, texto) {
  if (!_client || _status !== 'CONECTADO') {
    throw new Error('WhatsApp não está conectado.')
  }
  const chatId = numero.includes('@c.us') ? numero : `${numero}@c.us`
  const sent   = await _client.sendMessage(chatId, texto)
  if (sent?.id?._serialized) _botSentIds.add(sent.id._serialized)
  return sent
}

async function desconectar() {
  if (!_client) return
  // Fecha o browser diretamente para evitar que LocalAuth.logout()
  // tente apagar arquivos ainda bloqueados pelo Chrome (EBUSY no Windows).
  try { await _client.pupBrowser?.close() } catch { /* ignora */ }
  _client    = null
  _status    = 'DESCONECTADO'
  _qrDataUrl = null
  console.log('[WhatsApp] Cliente desconectado.')
}

async function reconectar() {
  const fs   = require('fs')
  const path = require('path')
  await desconectar()
  // Remove a sessão salva para forçar novo QR code.
  // Ignora EBUSY: no Windows arquivos do Chrome podem ainda estar bloqueados;
  // nesse caso reconecta sem limpar e o whatsapp-web.js reutiliza a sessão.
  const sessaoDir = path.join('.wwebjs_auth', 'session')
  if (fs.existsSync(sessaoDir)) {
    try {
      fs.rmSync(sessaoDir, { recursive: true, force: true })
      console.log('[WhatsApp] Sessão removida — novo QR será gerado.')
    } catch (e) {
      console.warn('[WhatsApp] Não foi possível remover sessão (EBUSY) — reconectando sem limpar.')
    }
  }
  iniciar(_onMessage)
}

function iniciar(onMessage) {
  if (_onMessage === null && onMessage) _onMessage = onMessage
  if (_client) return _client

  const puppeteerArgs = [
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--disable-accelerated-2d-canvas',
    '--no-first-run',
    '--no-zygote',
    '--single-process',
    '--disable-gpu'
  ]

  const puppeteerOpts = {
    headless: true,
    args: puppeteerArgs
  }

  // Permite sobrescrever o caminho do Chrome em produção (Ubuntu/CI)
  if (process.env.PUPPETEER_EXECUTABLE_PATH) {
    puppeteerOpts.executablePath = process.env.PUPPETEER_EXECUTABLE_PATH
  }

  _client = new Client({
    authStrategy: new LocalAuth({ dataPath: '.wwebjs_auth' }),
    puppeteer: puppeteerOpts
  })

  _client.on('qr', async (qr) => {
    _status    = 'AGUARDANDO_QR'
    _qrDataUrl = await qrcode.toDataURL(qr)
    console.log('[WhatsApp] QR gerado — acesse /sistema para escanear.')
  })

  _client.on('authenticated', () => {
    console.log('[WhatsApp] Autenticado.')
  })

  _client.on('ready', () => {
    _status    = 'CONECTADO'
    _qrDataUrl = null
    console.log('[WhatsApp] Conectado e pronto.')
  })

  _client.on('auth_failure', (msg) => {
    _status = 'DESCONECTADO'
    console.error('[WhatsApp] Falha de autenticação:', msg)
  })

  _client.on('disconnected', (reason) => {
    _status = 'DESCONECTADO'
    console.log('[WhatsApp] Desconectado:', reason)
  })

  if (onMessage) {
    // Mensagens recebidas de outros números
    _client.on('message', onMessage)
    // Mensagens enviadas pelo próprio número autenticado (self-chat / mesmo número)
    _client.on('message_create', (msg) => {
      if (msg.fromMe && !_botSentIds.has(msg.id?._serialized)) onMessage(msg)
    })
  }

  _client.initialize().catch((err) => {
    _status    = 'DESCONECTADO'
    _qrDataUrl = null
    console.error('[WhatsApp] Falha ao inicializar cliente:', err)
  })
  console.log('[WhatsApp] Inicializando cliente...')
  return _client
}

function trackBotMessage(id) {
  if (id) _botSentIds.add(id)
}

module.exports = { iniciar, desconectar, reconectar, sendMessage, getStatus, getQR, getClient, trackBotMessage }
