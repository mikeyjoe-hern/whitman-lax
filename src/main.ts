// Sign-in and saving through Supabase.
// The classic scripts in public/ render the plan; this module only decides who
// may see it, loads it after sign-in, and saves it back.
import { createClient, type PostgrestError } from '@supabase/supabase-js'

declare global {
  interface Window {
    applyLoadedState(state: unknown): void
    collectState(): unknown
    enterApp(): void
    showToast(message: string): void
    saveState(): Promise<void>
    signOut(): Promise<void>
  }
}

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

const form = el<HTMLFormElement>('s-login')
const emailIn = el<HTMLInputElement>('s-email')
const pwIn = el<HTMLInputElement>('s-pw')
const errEl = el<HTMLDivElement>('s-pw-err')
const submitBtn = el<HTMLButtonElement>('s-submit')

function showError(message: string) {
  errEl.textContent = message
  pwIn.classList.add('s-pw-shake')
  setTimeout(() => pwIn.classList.remove('s-pw-shake'), 500)
}

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

if (!url || !key) {
  submitBtn.disabled = true
  errEl.textContent = 'Sign-in is not set up yet (missing Supabase settings).'
  window.saveState = async () => window.showToast('Saving is not set up yet')
  window.signOut = async () => location.reload()
} else {
  const supabase = createClient(url, key)
  let version: number | null = null

  class NoAccessError extends Error {}

  async function openPlan() {
    const { data, error } = await supabase
      .from('team_state')
      .select('data, version')
      .eq('id', 1)
      .maybeSingle()
    if (error) throw error
    // Row-level security hides the row from anyone not on the coaches list.
    if (!data) throw new NoAccessError()
    version = data.version
    window.applyLoadedState(data.data)
    window.enterApp()
  }

  async function handleOpenFailure(e: unknown) {
    if (e instanceof NoAccessError) {
      await supabase.auth.signOut()
      showError('This account is not on the coaches list.')
    } else {
      console.error(e)
      showError('Could not load the plan. Check your connection and try again.')
    }
  }

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault()
    errEl.textContent = ''
    submitBtn.disabled = true
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: emailIn.value.trim(),
        password: pwIn.value,
      })
      if (error) {
        showError(error.status === 400 ? 'Wrong email or password.' : error.message)
        return
      }
      pwIn.value = ''
      await openPlan()
    } catch (e) {
      await handleOpenFailure(e)
    } finally {
      submitBtn.disabled = false
    }
  })

  // Already signed in on this device: go straight to the plan.
  supabase.auth.getSession().then(async ({ data }) => {
    if (!data.session) return
    try {
      await openPlan()
    } catch (e) {
      await handleOpenFailure(e)
    }
  })

  window.saveState = async () => {
    if (version === null) return
    window.showToast('Saving…')
    const { data, error } = await supabase.rpc('save_plan', {
      expected_version: version,
      new_data: window.collectState(),
    })
    if (!error) {
      version = data as number
      window.showToast('Saved')
      return
    }
    const code = (error as PostgrestError).code
    if (code === '40001') {
      window.showToast('Another coach saved since you opened this. Reload to get their changes before saving.')
    } else if (code === '42501') {
      window.showToast('Your account is not allowed to save.')
    } else if (code === 'PGRST301' || /JWT/i.test(error.message)) {
      window.showToast('Your sign-in expired. Sign in again to save.')
    } else {
      console.error(error)
      window.showToast('Save failed. Check your connection and try again.')
    }
  }

  window.signOut = async () => {
    await supabase.auth.signOut()
    location.reload()
  }
}
