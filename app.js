require('dotenv').config()
const express   = require('express')
const path      = require('path')
const helmet    = require('helmet')
const session   = require('express-session')
const PgSession = require('connect-pg-simple')(session)

const { generateToken } = require('./lib/csrf')
const { requireAuth }   = require('./middleware/auth')

const app = express()

// Render (e qualquer PaaS atrás de proxy/load balancer) termina o TLS antes do Node
// e repassa a requisição via HTTP interno com X-Forwarded-For/Proto. Sem isso, req.ip
// no middleware/auth.js (fingerprint de sessão) veria sempre o IP do proxy, não o do
// cliente real — podendo deslogar usuários à toa se o proxy variar entre requisições.
app.set('trust proxy', 1)

// ─── Segurança — Headers HTTP ─────────────────────────────────────────────────
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc:     ["'self'"],
      // 'unsafe-inline': necessário para blocos <script> inline nas views EJS
      // 'unsafe-eval':   necessário para Alpine.js v3 (avaliação de expressões)
      scriptSrc:      ["'self'", "'unsafe-inline'", "'unsafe-eval'",
                       'cdn.jsdelivr.net', 'code.jquery.com', 'cdn.datatables.net'],
      styleSrc:       ["'self'", "'unsafe-inline'", 'cdn.datatables.net'],
      // connect-src: DataTables busca o JSON de tradução via fetch
      connectSrc:     ["'self'", 'cdn.datatables.net'],
      imgSrc:         ["'self'", 'data:'],
      fontSrc:        ["'self'"],
      objectSrc:      ["'none'"],
      baseUri:        ["'self'"],
      formAction:     ["'self'"],
      frameAncestors: ["'none'"]   // impede clickjacking via iframe
    }
  },
  crossOriginOpenerPolicy: { policy: 'same-origin' },
  referrerPolicy:          { policy: 'no-referrer' }
}))

// ─── Sessão ───────────────────────────────────────────────────────────────────
app.use(session({
  store: new PgSession({
    conString:            process.env.DATABASE_URL,
    tableName:            'sessions',
    createTableIfMissing: true
  }),
  secret:            process.env.SESSION_SECRET,
  resave:            false,
  saveUninitialized: false,
  name:              'hue.sid',
  cookie: {
    httpOnly: true,       // inacessível via JavaScript do browser
    sameSite: 'strict',   // bloqueia envio cross-site (mitigação CSRF adicional)
    secure:   process.env.NODE_ENV === 'production',  // HTTPS em produção
    maxAge:   8 * 60 * 60 * 1000   // 8 horas (idle timeout do cookie)
  }
}))

// ─── Parsers ──────────────────────────────────────────────────────────────────
app.use(express.urlencoded({ extended: false }))
app.use(express.json())

// ─── Views ────────────────────────────────────────────────────────────────────
app.set('view engine', 'ejs')
app.set('views', path.join(__dirname, 'views'))

// ─── Arquivos estáticos ───────────────────────────────────────────────────────
app.use('/assets', express.static(path.join(__dirname, 'assets')))
app.use(express.static(path.join(__dirname, 'public')))

// ─── Locals globais — disponíveis em todos os templates ───────────────────────
// Deve vir ANTES de qualquer rota para que res.locals esteja populado em todas as views.
app.use((req, res, next) => {
  res.locals.usuarioNome = req.session.usuarioNome || null
  res.locals.csrfToken   = generateToken(req)      // token CSRF para forms e AJAX
  res.locals.safeJson    = require('./lib/safe-json').safeJsonForScript // serializador JSON seguro p/ <script>
  next()
})

// ─── Rotas públicas ───────────────────────────────────────────────────────────
const authRouter = require('./routes/auth')
app.use('/', authRouter)

// ─── Rotas protegidas ─────────────────────────────────────────────────────────
const indexRouter      = require('./routes/index')
const financeiroRouter = require('./routes/financeiro')
const mercadoRouter    = require('./routes/mercado')
const cadastroRouter   = require('./routes/cadastro')
const sistemaRouter    = require('./routes/sistema')
const saudeRouter      = require('./routes/saude')

app.use('/',           requireAuth, indexRouter)
app.use('/financeiro', requireAuth, financeiroRouter)
app.use('/mercado',    requireAuth, mercadoRouter)
app.use('/cadastro',   requireAuth, cadastroRouter)
app.use('/sistema',    requireAuth, sistemaRouter)
app.use('/saude',      requireAuth, saudeRouter)

// ─── Tratamento de erro central ───────────────────────────────────────────────
// Deve vir DEPOIS de todas as rotas para capturar erros propagados (incluindo
// JSON malformado do body-parser). Nunca vaza stack trace ao cliente.
app.use(require('./middleware/error-handler').errorHandler)

// ─── Start ────────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000
app.listen(PORT, () => {
  console.log(`HUE rodando em http://localhost:${PORT}`)

  // Inicializa o cliente WhatsApp e o scheduler somente quando habilitado explicitamente.
  // Defina WHATSAPP_ENABLED=true no .env de produção/desenvolvimento.
  if (process.env.WHATSAPP_ENABLED === 'true') {
    const WhatsappClient    = require('./whatsapp/client')
    const { handleMessage } = require('./whatsapp/commands/index')
    const Scheduler         = require('./whatsapp/scheduler')

    const client = WhatsappClient.iniciar(handleMessage)
    Scheduler.iniciar(client)
  }
})
