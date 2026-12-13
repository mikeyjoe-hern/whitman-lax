import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'

const QUOTES = [
  'To Begin, Begin.',
  'Outwork everyone.',
  'Win the day.',
  'Be where your feet are.',
  'Earn it.',
  'Compete on every rep.',
  'Details matter.',
  'Leave it all on the field.',
  'Better today than yesterday.',
  'Champions are made in practice.',
  'One play at a time.',
  'Focus is a skill.',
  'Do the work.',
  'Trust the process.',
  'Attitude determines altitude.',
  'Show up fully.',
  'Hard work beats talent.',
  'Win the small battles.',
  'Stay locked in.',
  'Be the standard.',
]

interface Props {
  checking: boolean
  error?: string
  disabled: boolean
  onSignedIn: () => Promise<void>
}

export default function SignIn({ checking, error, disabled, onSignedIn }: Props) {
  const [quote] = useState(() => QUOTES[Math.floor(Math.random() * QUOTES.length)])
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(error ?? '')
  const [shake, setShake] = useState(0)

  useEffect(() => {
    if (error) {
      setMessage(error)
      setShake((n) => n + 1)
    }
  }, [error])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!supabase) return
    setBusy(true)
    setMessage('')
    const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (authError) {
      setMessage(authError.status === 400 ? 'Wrong email or password.' : authError.message)
      setShake((n) => n + 1)
      setBusy(false)
      return
    }
    setPassword('')
    await onSignedIn()
    setBusy(false)
  }

  const input =
    'w-60 border-0 border-b-2 border-white/25 bg-transparent px-4 py-2.5 text-center text-sm tracking-widest text-white outline-none transition-colors placeholder:text-neutral-500 focus:border-brand'

  return (
    <div className="fixed inset-0 z-[1000] flex flex-col items-center justify-center bg-ink px-4">
      <div className="absolute inset-x-0 top-0 h-2 bg-brand" />
      <div className="absolute inset-x-0 bottom-0 h-2 bg-brand" />

      <div className="animate-fade-up mb-3.5 text-xs tracking-[.35em] text-brand uppercase [animation-delay:.2s]">
        Walt Whitman High School · Lacrosse
      </div>
      <h1 className="animate-fade-up text-center text-[clamp(72px,14vw,160px)] leading-[.88] font-bold text-white uppercase [animation-delay:.4s]">
        Practice
        <br />
        <span className="text-brand">Plan</span>
      </h1>
      <div className="animate-fade-up mx-auto my-6 h-1.5 w-18 bg-brick [animation-delay:.7s]" />
      <p className="animate-fade-up text-lg font-light tracking-wider text-neutral-400 italic [animation-delay:.9s]">
        “{quote}”
      </p>

      {checking ? (
        <p className="animate-breathe mt-10 text-xs tracking-widest text-neutral-500 uppercase">Checking sign-in…</p>
      ) : (
        <form onSubmit={submit} className="animate-fade-up mt-7 flex flex-col items-center gap-1.5 [animation-delay:1.1s]">
          <input
            type="email"
            className={input}
            placeholder="Coach email"
            autoComplete="username"
            required
            autoFocus
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <input
            key={shake}
            type="password"
            className={`${input} ${shake ? 'animate-shake border-brick' : ''}`}
            placeholder="Password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <div role="alert" className="min-h-4 text-[11px] tracking-wider text-brick uppercase">
            {message}
          </div>
          <button
            type="submit"
            disabled={busy || disabled}
            className="mt-6 bg-brand px-12 py-3 text-[15px] tracking-[.18em] text-white uppercase transition hover:-translate-y-0.5 hover:bg-brand-light disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
          >
            {busy ? 'Signing in…' : 'Sign In'}
          </button>
        </form>
      )}
    </div>
  )
}
