import { Eye, EyeOff, Mail, LockKeyhole, UserRound } from 'lucide-react'
import { AssistantAvatar } from './components/AssistantAvatar'
import { Icon } from './components/Icon'
import { useCallback, useEffect, useRef, useState } from 'react'
import { LoamLogo } from './components/LoamLogo'
import { Turnstile } from './components/Turnstile'
import { contactEmail, turnstileSiteKey } from './lib/publicConfig'
import { supabase } from './lib/supabase'
import { isAppleMobile, isInstalledApp } from './lib/displayMode'

export function StudioEntry({ dark, onToggleTheme, onOverview, onResumeLocal }: {
  onResumeLocal?: () => void
  dark: boolean
  onToggleTheme: () => void
  onOverview: () => void
}) {
  const [mode, setMode] = useState<'sign-in' | 'create' | 'reset'>(() => new URLSearchParams(window.location.search).get('entry') === 'signup' ? 'create' : 'sign-in')
  const [welcome, setWelcome] = useState(() => { try { const entry = new URLSearchParams(window.location.search).get('entry'); return entry ? entry === 'welcome' : localStorage.getItem('loam-welcomed') !== 'true' } catch { return true } })
  const [showPassword, setShowPassword] = useState(false)
  const [emailValue, setEmailValue] = useState('')
  const [displayNameValue, setDisplayNameValue] = useState('')
  const [passwords, setPasswords] = useState({ 'sign-in': '', create: '' })
  const authInFlight = useRef(false)
  const googleInFlight = useRef(false)
  const [googleStatus, setGoogleStatus] = useState<'checking' | 'enabled' | 'unavailable' | 'failed'>(() => supabase ? 'checking' : 'unavailable')
  const [openingGoogle, setOpeningGoogle] = useState(false)
  const [googleMessage, setGoogleMessage] = useState('')
  const googleEndpoint = import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, '') + '/auth/v1/authorize'
  const appleHomeScreen = isAppleMobile() && isInstalledApp()
  useEffect(() => {
    const url = import.meta.env.VITE_SUPABASE_URL
    const apikey = import.meta.env.VITE_SUPABASE_ANON_KEY
    if (!supabase || !url || !apikey || welcome) return
    let active = true
    const check = async () => {
      try {
        const response = await fetch(url.replace(/\/$/, '') + '/auth/v1/settings', {
          headers: {apikey}, signal: AbortSignal.timeout(6000), cache: 'no-store',
        })
        if (!response.ok) throw new Error('Unable to check Google sign-in')
        const settings = await response.json()
        if (active) setGoogleStatus(settings.external?.google === true ? 'enabled' : 'unavailable')
      } catch {
        if (active) setGoogleStatus(current => current === 'enabled' ? current : 'failed')
      }
    }
    void check()
    window.addEventListener('online', check)
    window.addEventListener('focus', check)
    return () => {
      active = false
      window.removeEventListener('online', check)
      window.removeEventListener('focus', check)
    }
  }, [welcome])
  const create = mode === 'create'
  const reset = mode === 'reset'
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const [messageSuccess, setMessageSuccess] = useState(false)
  const [captchaToken, setCaptchaToken] = useState('')
  const [challenge, setChallenge] = useState(0)
  const captchaUnavailable = useCallback(() => {
    setCaptchaToken('')
    setMessage('Verification is unavailable. Reload and try again.')
  }, [])

  const navigate = (next: 'sign-in' | 'create' | 'reset') => {
    setMode(next); setWelcome(false); setMessage(''); setMessageSuccess(false); setShowPassword(false)
    try { localStorage.setItem('loam-welcomed', 'true') } catch { /* onboarding remains usable */ }
  }
  useEffect(() => {
    function resetOpening() {
      googleInFlight.current = false
      setOpeningGoogle(false)
    }
    const events = ['pageshow', 'pagehide', 'focus']
    events.forEach(name => window.addEventListener(name, resetOpening))
    document.addEventListener('visibilitychange', resetOpening)
    return () => {
      events.forEach(name => window.removeEventListener(name, resetOpening))
      document.removeEventListener('visibilitychange', resetOpening)
    }
  }, [])
  useEffect(() => {
    if (!openingGoogle) return
    const timer = window.setTimeout(() => {
      googleInFlight.current = false
      setOpeningGoogle(false)
      setGoogleMessage('If Google didn’t open, try again or open LOAM in Chrome or Safari.')
    }, 10000)
    return () => clearTimeout(timer)
  }, [openingGoogle])

  const googleSignIn = (event: React.FormEvent<HTMLFormElement>) => {
    if (authInFlight.current || googleInFlight.current || !navigator.onLine) {
      event.preventDefault()
      if (!navigator.onLine) setGoogleMessage('You’re offline. Reconnect and tap Continue with Google again.')
      return
    }
    setGoogleMessage('')
    googleInFlight.current = true
    setOpeningGoogle(true)
  }
  const googleForm = !reset && supabase && googleStatus !== 'unavailable' && <>{!create && <div className="loam-auth-divider"><span />or continue with<span /></div>}
        <form action={googleEndpoint} autoComplete="off" method="get" target="_self" onSubmit={googleSignIn}>
          <input type="hidden" name="provider" value="google" />
          <input type="hidden" name="redirect_to" value={new URL(import.meta.env.BASE_URL, window.location.origin).href} />
          <input type="hidden" name="prompt" value="select_account" />
          <button type="submit" className="loam-google-button" disabled={pending} aria-busy={openingGoogle}><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.56c2.08-1.92 3.28-4.75 3.28-8.09Z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.56-2.76c-.98.66-2.23 1.06-3.72 1.06-2.86 0-5.3-1.93-6.17-4.53H2.15v2.84A11 11 0 0 0 12 23Z"/><path fill="#FBBC05" d="M5.83 14.11A6.6 6.6 0 0 1 5.48 12c0-.73.13-1.44.35-2.11V7.05H2.15A11 11 0 0 0 1 12c0 1.78.43 3.47 1.15 4.95Z"/><path fill="#EA4335" d="M12 5.36c1.62 0 3.07.56 4.21 1.64l3.16-3.16A10.54 10.54 0 0 0 12 1a11 11 0 0 0-9.85 6.05l3.68 2.84C6.7 7.29 9.14 5.36 12 5.36Z"/></svg>{openingGoogle ? 'Opening Google…' : 'Continue with Google'}</button>
        </form>
        {googleMessage && <p className="account-help" role="alert">{googleMessage}</p>}
      </>
  return <main className={`loam-entry loam-auth-page ${welcome ? 'is-welcome' : 'is-form'}`}>
    <header className="loam-auth-top">
      {!welcome ? <button type="button" className="loam-icon-button" aria-label="Back to welcome" disabled={pending} onClick={() => { setWelcome(true); setMessage('') }}><Icon name="arrow_back" /></button> : <span />}
      <button type="button" className="loam-icon-button" aria-label={dark ? 'Use light theme' : 'Use dark theme'} onClick={onToggleTheme}><Icon name={dark ? 'light_mode' : 'dark_mode'} /></button>
    </header>
    {welcome ? <section className="loam-auth-welcome">
      <div className="loam-auth-hero-avatar"><AssistantAvatar state="greeting" /></div>
      <LoamLogo dark={dark} className="loam-auth-wordmark" />
      <h1>Every idea needs a place to grow.</h1>
      <p>Save a thought or voice note, find it again, and build on it when you’re ready.</p>
      <button type="button" className="loam-primary-button loam-auth-submit" onClick={() => navigate('create')}>Get started <Icon name="arrow_forward" /></button>
      <p className="loam-auth-switch">I already have an account. <button type="button" onClick={() => navigate('sign-in')}>Log in</button></p>
      <a className="loam-text-button" href="/about.html">Explore LOAM’s features</a>
    </section> : <section className="loam-auth-content" aria-label={create ? 'Create account' : reset ? 'Password recovery' : 'Log in'}>
      <LoamLogo dark={dark} className="loam-auth-wordmark" />
      <div className="loam-auth-heading"><h1>{reset ? 'Reset your password' : create ? 'Create your account' : 'Welcome back'}</h1>
      <p>{reset ? 'We will send you a password reset link.' : create ? 'Start creating with LOAM.' : 'Log in to continue creating.'}</p></div>
      {create && googleForm}
      {create && googleForm && <div className="loam-auth-divider"><span />or sign up with email<span /></div>}
      <form onSubmit={async (event) => {
            event.preventDefault()
            if (authInFlight.current || googleInFlight.current || (turnstileSiteKey && !captchaToken)) return
            if (!supabase) { setMessage('Account access has not been configured for this installation. Login and password reset are unavailable until setup is complete.'); return }
            const values = new FormData(event.currentTarget)
            const email = String(values.get('email')).trim()
            const password = String(values.get('password'))
            const displayName = String(values.get('displayName') ?? '').trim()
            if (create && (!displayName || displayName.length > 60)) {
              setMessage('Enter a display name between 1 and 60 characters.')
              return
            }
            authInFlight.current = true
            setPending(true)
            setMessage('')
            setMessageSuccess(false)
            try {
              if (reset) {
                const { error } = await supabase.auth.resetPasswordForEmail(email, {
                  captchaToken: captchaToken || undefined,
                  redirectTo: new URL(import.meta.env.BASE_URL, window.location.origin).href,
                })
                if (error) throw error
                // The email link can open in a different browser from this window.
                navigate('sign-in')
                setMessageSuccess(true)
                setMessage('If this email has an account, you’ll receive a password reset link. After saving your new password, log in here.')
              } else if (create) {
                const { data, error } = await supabase.auth.signUp({ email, password, options: { captchaToken: captchaToken || undefined, data: { display_name: displayName } } })
                if (error) throw error
                if (data.user?.id && data.user.identities?.length !== 0) {
                  const key = 'loam-account:' + data.user.id + ':tour'
                  try { if (!localStorage.getItem(key)) localStorage.setItem(key, 'pending') } catch { /* session event below */ }
                  window.dispatchEvent(new CustomEvent('loam-registration', { detail: data.user.id }))
                }
                if (!data.session) { setMessageSuccess(true); setMessage('Check your email for a confirmation link.') }
                setPasswords(current => ({ ...current, create: '' }))
              } else {
                const { error } = await supabase.auth.signInWithPassword({ email, password, options: { captchaToken: captchaToken || undefined } })
                if (error) throw error
              }
            } catch (error) {
              const code = error && typeof error === 'object' && 'code' in error ? error.code : ''
              const rateLimited = code === 'over_request_rate_limit' || (error && typeof error === 'object' && 'status' in error && error.status === 429)
              setMessage(code === 'over_email_send_rate_limit'
                ? (create && googleStatus !== 'unavailable'
                    ? 'Confirmation emails are temporarily paused. Continue with Google above to create your account now, or try email signup later.'
                    : 'The email service has temporarily paused sending. Please try again later.')
                : rateLimited ? 'Too many attempts. Please wait a moment and try again.' : !navigator.onLine ? 'You are offline. Reconnect, then try again.' : !reset && !create && code === 'email_not_confirmed' ? 'Confirm your email before logging in. Open the confirmation email from LOAM, then return here.' : reset ? 'The email service could not send your reset link. Please try again later. Your internet connection may be working normally.' : create ? 'Could not create your account. Check your details and try again.' : code === 'invalid_credentials' ? 'The email or password is incorrect. Check your details, or use Forgot password to choose a new password.' : 'Could not connect to your account. Please try again.')
            } finally {
              authInFlight.current = false
              setPending(false)
              setCaptchaToken('')
              setChallenge((value) => value + 1)
            }
          }}>
        {create && <label className="loam-auth-field"><UserRound aria-hidden="true" size={20} /><span className="loam-sr-only">Display name</span><input name="displayName" aria-label="Display name" placeholder="Full name" autoComplete="nickname" value={displayNameValue} onChange={event => setDisplayNameValue(event.target.value)} maxLength={60} required pattern=".*\S.*" disabled={pending} /></label>}
        <label className="loam-auth-field"><Mail aria-hidden="true" size={20} /><span className="loam-sr-only">Email address</span><input name="email" aria-label="Email address" aria-invalid={Boolean(message && !messageSuccess)} aria-describedby={message ? 'auth-feedback' : undefined} placeholder="Enter Email Address" value={emailValue} onChange={(event) => setEmailValue(event.target.value)} type="email" autoComplete="email" required disabled={pending} /></label>
        {!reset && <label className="loam-auth-field"><LockKeyhole aria-hidden="true" size={20} /><span className="loam-sr-only">Password</span><input name="password" aria-label="Password" aria-invalid={Boolean(message && !messageSuccess)} aria-describedby={message ? 'auth-feedback' : undefined} placeholder="Enter Password" value={passwords[create ? 'create' : 'sign-in']} onChange={event => { const value = event.target.value; setPasswords(current => ({ ...current, [create ? 'create' : 'sign-in']: value })) }} type={showPassword ? 'text' : 'password'} minLength={create ? 10 : undefined} autoComplete={create ? 'new-password' : 'current-password'} required disabled={pending} /><button type="button" className="loam-password-toggle" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <Eye size={20} /> : <EyeOff size={20} />}</button></label>}
        {message && <p id="auth-feedback" className={messageSuccess ? 'loam-auth-feedback is-success' : 'loam-auth-feedback is-error'} role={messageSuccess ? 'status' : 'alert'}>{message}</p>}
        {!reset && !create && <button type="button" className="loam-auth-forgot" disabled={pending} onClick={() => navigate('reset')}>Forgot password?</button>}
        {turnstileSiteKey && <Turnstile key={challenge} siteKey={turnstileSiteKey} onToken={setCaptchaToken} onUnavailable={captchaUnavailable} />}
        <button type="submit" className="loam-primary-button loam-auth-submit" disabled={pending || Boolean(turnstileSiteKey && !captchaToken)}>{pending ? reset ? 'Sending link...' : create ? 'Creating account...' : 'Logging in...' : reset ? 'Send reset link' : create ? 'Create account' : 'Log in'}</button>
      </form>
      {!create && googleForm}
      {!reset && googleStatus === 'checking' && <p className="account-help" role="status">Checking Google sign-in…</p>}
      {!reset && !create && appleHomeScreen && <p className="account-help">Sign in with the same Google account you used in Safari. If Google asks for your email, enter that account’s address to load your saved work.</p>}
      {!reset && googleStatus === 'failed' && <p className="account-help" role="status">Could not check Google availability. Check your connection and try the button again.</p>}
      {!reset && googleStatus === 'unavailable' && <details className="account-help">
        <summary>Google sign-in is unavailable</summary>
        <p>If you registered with Gmail, enter that address and your LOAM password above. Never enter your Google password here.</p>
        <button type="button" disabled={pending} onClick={() => navigate('reset')}>Reset my LOAM password</button>
        <p>To find saved ideas, use the same browser profile and site address you used before. After signing in, choose Copy local work into my account to sync those ideas across devices.</p>
      </details>}
      {!reset && !create && onResumeLocal && <button className="loam-google-button" type="button" disabled={pending} onClick={() => {
        try { onResumeLocal() } catch { setMessageSuccess(false); setMessage('Cannot open local work. Allow browser storage and try again.') }
      }}>Resume local ideas on this browser</button>}
      <p className="loam-auth-switch">{reset ? 'Remember your password?' : create ? 'Already have an account?' : "Don't have an account?"} <button type="button" disabled={pending} onClick={() => navigate(create || reset ? 'sign-in' : 'create')}>{create || reset ? 'Log in' : 'Sign up'}</button></p>
    </section>}
    <footer className="loam-entry-footer"><button type="button" onClick={onOverview}>About Loam</button>{contactEmail && <><a href={import.meta.env.BASE_URL + 'privacy'}>Privacy</a><a href={import.meta.env.BASE_URL + 'terms'}>Terms</a></>}</footer>
  </main>
}
