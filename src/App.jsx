import { useEffect, useRef, useState } from 'react'
import { useForgotPassword, useLogin, useLogout, useRegister, useResendVerification, useSession } from './queries'
import StoreCatalog from './features/catalog/StoreCatalog'
import PlatformConsole from './features/platform/PlatformConsole'
import AcceptInvite from './features/platform/AcceptInvite'
import { ResetPassword, VerifyEmail } from './features/account/AccountLinks'
import workspaceSections from './features/workspaceSections'
import CommandPalette from './components/CommandPalette'
import ShortcutHelp from './components/ShortcutHelp'
import Icon from './components/Icon'
import { saveTheme, readTheme, otherTheme, themes } from './theme'
import './App.css'
import './retail.css'

function Brand({ light = false }) {
  return <div className={`brand ${light ? 'brand-light' : ''}`}><span className="brand-mark"><Icon name="store" size={25} /></span><span>nexo<span className="brand-dot">.</span><small>GESTÃO DO VAREJO</small></span></div>
}

function BusinessPanel() {
  return (
    <aside className="business-panel" aria-label="Apresentação Nexo">
      <Brand light />
      <div className="pitch">
        <span className="eyebrow"><span className="status-dot" /> NO RITMO DA SUA LOJA</span>
        <h1>Menos processos.<br />Mais tempo para<br /><span>atender bem.</span></h1>
        <p>Móveis, eletro e tudo o que sua loja oferece.<br />Uma operação organizada, do produto à venda.</p>
        <div className="workspace-preview" aria-label="Ilustração da rotina de uma loja">
          <div className="preview-top"><span className="preview-icon"><Icon name="store" size={17} /></span><span>Sua loja, em sintonia</span><span className="preview-live">VAREJO</span></div>
          <div className="preview-content"><div><span className="preview-label">Cada detalhe importa no atendimento.</span><strong>Encontre. Confira.<br /><span>Organize a venda.</span></strong></div><Icon name="sofa" size={76} /></div>
          <div className="preview-bottom"><span><span className="tiny-check"><Icon name="check" size={12} /></span> Produtos · Estoque · Vendas</span><span>Por loja</span></div>
        </div>
        <div className="panel-values"><span><Icon name="shield" size={17} /> Acesso protegido</span><span><Icon name="chart" size={17} /> Foco no que importa</span></div>
      </div>
      <div className="panel-footer"><span>Feito para quem vive o varejo.</span><span className="decorative-dots">● <span>● ●</span></span></div>
    </aside>
  )
}

function AuthForm() {
  const [year] = useState(() => new Date().getFullYear())
  const [mode, setMode] = useState('login')
  const [showPassword, setShowPassword] = useState(false)
  const loginMutation = useLogin()
  const registerMutation = useRegister()
  const forgotMutation = useForgotPassword()
  const busy = loginMutation.isPending || registerMutation.isPending || forgotMutation.isPending
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [values, setValues] = useState({ name: '', email: '', password: '' })
  const heading = useRef(null)
  const isRegister = mode === 'register'
  const isForgot = mode === 'forgot'

  function goTo(next) {
    setMode(next)
    setError('')
    setNotice('')
    setShowPassword(false)
    setValues((previous) => ({ ...previous, password: '' }))
    heading.current?.focus()
  }

  function switchMode() {
    setMode(isRegister || isForgot ? 'login' : 'register')
    setError('')
    setNotice('')
    setShowPassword(false)
    setValues((previous) => ({ ...previous, password: '' }))
    heading.current?.focus()
  }

  async function submit(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    if (isRegister && new TextEncoder().encode(values.password).length > 72) {
      setError('A senha deve ter no máximo 72 bytes. Reduza a quantidade de caracteres especiais.')
      return
    }
    try {
      if (isForgot) {
        await forgotMutation.mutateAsync({ email: values.email.trim() })
        setNotice('Se existir uma conta com este e-mail, enviamos um link para criar uma nova senha. Ele vale por 30 minutos. Confira também a caixa de spam.')
      } else if (isRegister) {
        await registerMutation.mutateAsync({
          name: values.name.trim(), email: values.email.trim(), password: values.password,
        })
        setMode('login')
        setValues((previous) => ({ ...previous, password: '' }))
        setShowPassword(false)
        setNotice('Conta criada! Entre com seu e-mail e senha para começar.')
        heading.current?.focus()
      } else {
        await loginMutation.mutateAsync({ email: values.email.trim(), password: values.password })
      }
    } catch (err) {
      setError(err.message)
    } finally {
      loginMutation.reset()
      registerMutation.reset()
      forgotMutation.reset()
    }
  }

  function field(name) {
    return { value: values[name], onChange: (event) => setValues({ ...values, [name]: event.target.value }) }
  }

  return (
    <section className="auth-section">
      <div className="mobile-brand"><Brand /></div>
      <div className="auth-top">A rotina da loja começa aqui. <span><Icon name="shield" size={14} /> Ambiente seguro</span></div>
      <div className="auth-card">
        <div className="welcome-icon"><Icon name={isRegister ? 'user' : 'grid'} size={25} /></div>
        <span className="section-kicker">SEU PONTO DE ENCONTRO COM A LOJA</span>
        <h2 ref={heading} tabIndex={-1}>{isForgot ? 'Vamos recuperar seu acesso.' : isRegister ? 'Seu próximo passo no varejo.' : 'Bom ter você de volta.'}</h2>
        <p className="auth-description">{isForgot ? 'Informe o e-mail da sua conta. Enviaremos um link para você criar uma nova senha.' : isRegister ? 'Crie sua conta para começar a organizar a operação das suas lojas.' : 'Entre para consultar produtos, conferir o estoque e acompanhar os vendas da sua loja.'}</p>
        <form onSubmit={submit} className="auth-form" aria-label={isForgot ? 'Recuperar senha' : isRegister ? 'Criar conta' : 'Entrar na conta'}>
          {isRegister && <div className="field-group"><label htmlFor="name">Seu nome</label><div className="input-wrap"><Icon name="user" /><input id="name" name="name" autoComplete="name" placeholder="Como podemos chamar você?" required minLength={2} maxLength={80} disabled={busy} {...field('name')} /></div></div>}
          <div className="field-group"><label htmlFor="email">E-mail</label><div className="input-wrap"><Icon name="mail" /><input id="email" name="email" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} placeholder="voce@empresa.com.br" required maxLength={254} disabled={busy} {...field('email')} /></div></div>
          {!isForgot && <div className="field-group"><label htmlFor="password">Senha</label><div className="input-wrap"><Icon name="lock" /><input id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete={isRegister ? 'new-password' : 'current-password'} placeholder={isRegister ? 'Crie uma senha forte' : 'Digite sua senha'} required minLength={isRegister ? 12 : 1} maxLength={isRegister ? 72 : 128} disabled={busy} aria-describedby={isRegister ? 'password-hint' : undefined} {...field('password')} /><button className="eye-button" type="button" aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'} aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)} disabled={busy}><Icon name={showPassword ? 'hide' : 'eye'} size={19} /></button></div>{isRegister && <small id="password-hint" className="field-hint">Use uma senha exclusiva com 12 a 72 caracteres (até 72 bytes).</small>}</div>}
          {!isRegister && !isForgot && <div className="forgot-row"><button type="button" className="inline-button" onClick={() => goTo('forgot')} disabled={busy}>Esqueci minha senha</button></div>}
          {!isRegister && !isForgot && <div className="session-note"><Icon name="lock" size={14} /> Sua sessão expira após 30 minutos de inatividade.</div>}
          {error && <div className="alert alert-error" role="alert">{error}</div>}
          {notice && <div className="alert alert-success" role="status">{notice}</div>}
          <button className="primary-button" type="submit" disabled={busy}>{busy ? <><span className="spinner" /> {isForgot ? 'Enviando...' : isRegister ? 'Criando sua conta...' : 'Entrando...'}</> : <>{isForgot ? 'Enviar link por e-mail' : isRegister ? 'Criar minha conta' : 'Entrar no workspace'}<Icon name="arrow" size={19} /></>}</button>
        </form>
        <div className="auth-divider"><span>MAIS CLAREZA EM CADA ATENDIMENTO</span></div>
        <p className="switch-mode">{isForgot ? 'Lembrou a senha?' : isRegister ? 'Já faz parte da Nexo?' : 'Ainda não tem uma conta?'} <button type="button" onClick={switchMode} disabled={busy}>{isForgot || isRegister ? 'Entrar na conta' : 'Começar agora'} <span aria-hidden="true">↗</span></button></p>
        <div className="security-note"><Icon name="shield" size={17} /><span>Seus dados protegidos. Seu foco no futuro.</span></div>
      </div>
      <footer className="auth-footer"><span>© {year} Nexo Business</span><span>Sua loja. Seu próximo passo.</span></footer>
    </section>
  )
}

function VerifyEmailBanner() {
  const resend = useResendVerification()
  return <div className="verify-banner" role="status">
    <Icon name="mail" size={18} />
    <span>{resend.isSuccess ? 'Enviamos um novo e-mail de confirmação. Confira sua caixa de entrada.' : 'Confirme seu e-mail para poder recuperar sua senha se precisar.'}</span>
    {!resend.isSuccess && <button type="button" className="inline-button" disabled={resend.isPending}
      onClick={() => resend.mutate()}>{resend.isPending ? 'Enviando...' : 'Reenviar e-mail'}</button>}
    {resend.isError && <span className="verify-banner-error">{resend.error.message}</span>}
  </div>
}

function WorkspaceMenu({ section, onSectionChange }) {
  const navRef = useRef(null)
  useEffect(() => {
    const nav = navRef.current
    const active = nav?.querySelector('[aria-current="page"]')
    if (!nav || !active || nav.scrollWidth <= nav.clientWidth) return
    nav.scrollTo({ left: active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2, behavior: 'smooth' })
  }, [section])
  return <nav ref={navRef} className="workspace-menu" aria-label="Navegação principal">
    <span className="workspace-menu-label">DIA A DIA DA LOJA</span>
    {workspaceSections.map((item) =>
      <button key={item.id} type="button" className="workspace-nav-button"
        aria-label={item.label} title={item.label}
        aria-current={section === item.id ? 'page' : undefined}
        onClick={() => onSectionChange(item.id)}>
        <Icon name={item.icon} size={19} />
        <span>{item.label}</span>
        {item.preparing && <small className="nav-preparing">Em preparação</small>}
      </button>)}
    <div className="workspace-menu-note">
      <Icon name="shield" size={16} />
      <span>Uma operação por vez.<br />Acesso por loja e perfil.</span>
    </div>
  </nav>
}

const sidebarKey = 'nexo.sidebar-collapsed'

// Preferência de interface (não é dado de negócio); falhas de armazenamento são ignoradas.
function readSidebarPreference() {
  try {
    return window.localStorage.getItem(sidebarKey) === '1'
  } catch {
    return false
  }
}

function saveSidebarPreference(collapsed) {
  try {
    window.localStorage.setItem(sidebarKey, collapsed ? '1' : '0')
  } catch {
    // Sem armazenamento disponível, a preferência vale só nesta sessão.
  }
}

function Workspace({ user }) {
  const logoutMutation = useLogout()
  const [error, setError] = useState('')
  const [section, setSection] = useState('catalog')
  const busy = logoutMutation.isPending
  const [collapsed, setCollapsed] = useState(readSidebarPreference)
  const [theme, setTheme] = useState(readTheme)
  const [palette, setPalette] = useState(false)
  const [help, setHelp] = useState(false)

  function toggleTheme() {
    const next = otherTheme(theme)
    setTheme(next)
    saveTheme(next)
  }

  function toggleSidebar() {
    const next = !collapsed
    setCollapsed(next)
    saveSidebarPreference(next)
  }

  function changeSection(nextSection) {
    setSection(nextSection)
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }

  // Atalhos globais: Ctrl+K (ir para tela), F2 (buscar produto), F4 (estoque nas lojas), F9 (salvar rascunho),
  // / (busca da tela) e ? (ajuda).
  useEffect(() => {
    function focusProductSearch() {
      const find = () => document.querySelector('[data-hotkey-target="product-search"]')
      const input = find()
      if (input) { input.focus(); input.select?.(); return }
      changeSection('orders')
      let tries = 0
      const retry = () => {
        const element = find()
        if (element) element.focus()
        else if (tries++ < 30) requestAnimationFrame(retry)
      }
      requestAnimationFrame(retry)
    }

    function onKey(event) {
      const modalOpen = Boolean(document.querySelector('dialog[open]'))
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        if (!modalOpen) setPalette(true)
        return
      }
      if (modalOpen) return
      if (event.key === 'F2') { event.preventDefault(); focusProductSearch(); return }
      if (event.key === 'F4' && !event.altKey && !event.ctrlKey) {
        const button = document.querySelector('[data-hotkey="stock-lookup"]')
        if (button) { event.preventDefault(); button.click() }
        return
      }
      if (event.key === 'F9') {
        const button = document.querySelector('[data-hotkey="save-draft"]')
        if (button && !button.disabled) { event.preventDefault(); button.click() }
        return
      }
      const target = event.target
      const typing = target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
      if (typing || event.ctrlKey || event.altKey || event.metaKey) return
      if (event.key === '?') { event.preventDefault(); setHelp(true) }
      else if (event.key === '/') {
        const search = document.querySelector('main input[type="search"]')
        if (search) { event.preventDefault(); search.focus() }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  async function signOut() {
    setError('')
    try {
      await logoutMutation.mutateAsync()
    } catch (err) {
      setError(err.message)
    }
  }

  return <div className={`workspace${collapsed ? ' workspace-collapsed' : ''}`}>
    <a className="skip-link" href="#workspace-content">Ir para o conteúdo</a>
    <aside className="workspace-sidebar">
      <button type="button" className="sidebar-toggle" aria-expanded={!collapsed}
        aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'} title={collapsed ? 'Expandir menu' : 'Recolher menu'}
        onClick={toggleSidebar}><Icon name="menu" size={18} /></button>
      <Brand light />
      <WorkspaceMenu section={section} onSectionChange={changeSection} />
      <div className="sidebar-edition"><Icon name="sofa" size={28} /><p>Varejo, de perto.<span>Móveis · Eletro · Vendas em geral</span></p></div>
    </aside>
    <div className="workspace-content">
      <header className="workspace-header">
        <div className="workspace-location"><Icon name="store" size={18} /><span>Operação de loja <span aria-hidden="true">/</span> <strong>{workspaceSections.find(item => item.id === section).label}</strong></span></div>
        <div className="account-menu"><button type="button" className="theme-toggle" onClick={() => setHelp(true)} aria-label="Atalhos do teclado" title="Atalhos do teclado (?)">?</button><button type="button" className="theme-toggle" onClick={toggleTheme} aria-label={`Mudar para ${themes.find(item => item.id === otherTheme(theme)).label.toLowerCase()}`} title={`Tema atual: ${themes.find(item => item.id === theme).label}`}><Icon name={theme === 'dark' ? 'moon' : 'contrast'} size={18} /></button><span className="account-avatar" aria-hidden="true">{user.name.slice(0, 1)}</span><span>{user.name}</span><button type="button" className="secondary-button" onClick={signOut} disabled={busy}><Icon name="exit" size={17} /> Sair</button></div>
      </header>
      <main className="workspace-body" id="workspace-content" tabIndex={-1} data-section={section}>
        {user.emailVerified === false && <VerifyEmailBanner />}
        <div className="workspace-intro"><div><span className="section-kicker">CADA ATENDIMENTO COMEÇA COM ORGANIZAÇÃO</span><h1>Olá, {user.name.split(' ')[0]}<span className="brand-dot">.</span></h1><p>Produtos, estoque e vendas. No contexto certo, para atender melhor.</p></div><span className="retail-signature"><Icon name="sofa" size={22} /> Sua loja, mais próxima.</span></div>
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        <StoreCatalog userId={user.id} section={section} onSectionChange={changeSection} canCreateStore={user.platformOwner === true} />
      </main>
    </div>
    {palette && <CommandPalette sections={workspaceSections} current={section} onSelect={changeSection} onClose={() => setPalette(false)} />}
    {help && <ShortcutHelp onClose={() => setHelp(false)} />}
  </div>
}

function readInvite() {
  const params = new URLSearchParams(window.location.search)
  const kinds = { convite: 'owner', acesso: 'seller', redefinir: 'reset', verificar: 'verify' }
  const param = Object.keys(kinds).find(name => params.get(name) !== null)
  if (!param) return null
  const invite = { token: params.get(param), kind: kinds[param] }
  // Remove o token da barra de endereço para não vazar em histórico ou referrer.
  Object.keys(kinds).forEach(name => params.delete(name))
  const query = params.toString()
  window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`)
  return invite
}

const initialInvite = readInvite()

function App() {
  const session = useSession()
  const user = session.data
  const checking = session.isPending || (session.isError && session.isFetching)
  const [invite, setInvite] = useState(initialInvite)

  if (checking || session.isError) return <main className="startup-screen"><Brand />{checking ? <p role="status"><span className="spinner" /> Preparando seu workspace...</p> : <><div className="alert alert-error" role="alert">{session.error.message}</div><button className="primary-button" onClick={() => session.refetch()}>Tentar novamente <Icon name="arrow" /></button></>}</main>
  if (invite?.kind === 'reset') return <ResetPassword token={invite.token} onDone={() => setInvite(null)} />
  if (invite?.kind === 'verify') return <VerifyEmail token={invite.token} onDone={() => setInvite(null)} />
  if (user?.platformAdmin) return <PlatformConsole key={user.id} user={user} />
  if (user) return <Workspace key={user.id} user={user} />
  if (invite) return <AcceptInvite token={invite.token} kind={invite.kind} onDone={() => setInvite(null)} />
  return <main className="login-layout"><BusinessPanel /><AuthForm /></main>
}

export default App
