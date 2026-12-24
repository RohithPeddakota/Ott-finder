import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import * as cognito from '../lib/cognito'

/** The signed-in person. `id` is their e-mail address in lower case: the same key the server uses for their data. */
export interface AppUser {
  id: string
  email: string
  created_at?: string
  user_metadata: { full_name?: string; avatar_url?: string; picture?: string }
  app_metadata: { providers: string[]; provider?: string }
}

interface AuthValue {
  user: AppUser | null
  loading: boolean
  available: boolean
  modalOpen: boolean
  openModal: () => void
  closeModal: () => void
  /** Each returns an error message, or null on success. Special results: 'CONFIRM_EMAIL' means a code was sent and must be entered. */
  signIn: (email: string, password: string) => Promise<string | null>
  signUp: (email: string, password: string, captchaToken?: string) => Promise<string | null>
  confirmSignUp: (email: string, code: string, password?: string) => Promise<string | null>
  resendCode: (email: string) => Promise<string | null>
  forgotPassword: (email: string) => Promise<string | null>
  resetPassword: (email: string, code: string, password: string) => Promise<string | null>
  signInWithGoogle: () => Promise<string | null>
  updatePassword: (current: string, next: string) => Promise<string | null>
  updateName: (name: string) => Promise<string | null>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthValue | null>(null)

function userOf(s: cognito.Session | null): AppUser | null {
  if (!s) return null
  const c = cognito.claimsOf(s.idToken)
  const email = (c.email ?? '').toLowerCase()
  if (!email) return null
  const ids = typeof c.identities === 'string' ? safeParse(c.identities) : c.identities
  const google = Array.isArray(ids) && ids.some((i) => String(i.providerName).toLowerCase() === 'google')
  return {
    id: email,
    email,
    created_at: undefined,
    user_metadata: { full_name: c.name, avatar_url: c.picture },
    app_metadata: { providers: [google ? 'google' : 'email'] },
  }
}
function safeParse(raw: string): Array<{ providerName?: string }> {
  try {
    return JSON.parse(raw)
  } catch {
    return []
  }
}

const run = async (fn: () => Promise<unknown>): Promise<string | null> => {
  try {
    await fn()
    return null
  } catch (e) {
    return e instanceof Error ? e.message : 'Something went wrong. Try again.'
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [modalOpen, setModalOpen] = useState(false)
  const openModal = useCallback(() => setModalOpen(true), [])
  const closeModal = useCallback(() => setModalOpen(false), [])

  useEffect(() => {
    let active = true
    void cognito.freshSession().then((s) => {
      if (active) {
        setUser(userOf(s))
        setLoading(false)
      }
    })
    // Another tab signed in or out.
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'ss:auth:v1') setUser(userOf(cognito.readSession()))
    }
    window.addEventListener('storage', onStorage)
    return () => {
      active = false
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  const signIn = useCallback(async (email: string, password: string) => {
    try {
      setUser(userOf(await cognito.signInPassword(email.trim().toLowerCase(), password)))
      return null
    } catch (e) {
      if (e instanceof cognito.CognitoError && e.code === 'UserNotConfirmedException') {
        await run(() => cognito.resendCode(email.trim().toLowerCase()))
        return 'CONFIRM_EMAIL'
      }
      return e instanceof Error ? e.message : 'Something went wrong. Try again.'
    }
  }, [])

  const signUp = useCallback(async (email: string, password: string, captchaToken?: string) => {
    const err = await run(() => cognito.signUpEmail(email.trim().toLowerCase(), password, captchaToken))
    return err ?? 'CONFIRM_EMAIL'
  }, [])

  const confirmSignUp = useCallback(async (email: string, code: string, password?: string) => {
    const e = email.trim().toLowerCase()
    const err = await run(() => cognito.confirmSignUp(e, code.trim()))
    if (err) return err
    if (password) return run(async () => setUser(userOf(await cognito.signInPassword(e, password))))
    return null
  }, [])

  const resendCode = useCallback((email: string) => run(() => cognito.resendCode(email.trim().toLowerCase())), [])
  const forgotPassword = useCallback((email: string) => run(() => cognito.forgotPassword(email.trim().toLowerCase())), [])
  const resetPassword = useCallback((email: string, code: string, password: string) => run(() => cognito.resetPassword(email.trim().toLowerCase(), code.trim(), password)), [])
  const signInWithGoogle = useCallback(() => run(() => cognito.startGoogle()), [])
  const updatePassword = useCallback((current: string, next: string) => run(() => cognito.changePassword(current, next)), [])
  const updateName = useCallback(
    (name: string) => run(async () => setUser(userOf(await cognito.updateName(name)))),
    [],
  )
  const signOut = useCallback(async () => {
    const google = cognito.signOutLocal()
    setUser(null)
    if (google) cognito.endHostedSession()
  }, [])

  const value = useMemo(
    () => ({
      user, loading, available: true, modalOpen, openModal, closeModal, signIn, signUp, confirmSignUp, resendCode, forgotPassword, resetPassword,
      signInWithGoogle, updatePassword, updateName, signOut,
    }),
    [user, loading, modalOpen, openModal, closeModal, signIn, signUp, confirmSignUp, resendCode, forgotPassword, resetPassword, signInWithGoogle, updatePassword, updateName, signOut],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
