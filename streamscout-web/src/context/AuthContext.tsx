import type { User } from '@supabase/supabase-js'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { supabase, supabaseConfigured } from '../lib/supabase'
interface AuthValue {
user: User | null
loading: boolean
available: boolean
modalOpen: boolean
openModal: () => void
closeModal: () => void
signIn: (email: string, password: string, captchaToken?: string) => Promise<string | null>
signUp: (email: string, password: string, captchaToken?: string) => Promise<string | null>
signInWithGoogle: () => Promise<string | null>
signInWithX: () => Promise<string | null>
sendPhoneCode: (phone: string) => Promise<string | null>
verifyPhoneCode: (phone: string, code: string) => Promise<string | null>
updatePassword: (password: string) => Promise<string | null>
updateName: (name: string) => Promise<string | null>
signOut: () => Promise<void>
}
const AuthContext = createContext<AuthValue | null>(null)
export function AuthProvider({ children }: { children: ReactNode }) {
const [user, setUser] = useState<User | null>(null)
const [loading, setLoading] = useState(supabaseConfigured)
const [modalOpen, setModalOpen] = useState(false)
const openModal = useCallback(() => setModalOpen(true), [])
const closeModal = useCallback(() => setModalOpen(false), [])
useEffect(() => {
if (!supabase) return
let active = true
supabase.auth.getSession().then(({ data }) => {
if (active) {
setUser(data.session?.user ?? null)
setLoading(false)
}
})
const { data } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null))
return () => {
active = false
data.subscription.unsubscribe()
}
}, [])
/** Each returns an error message, or null on success. */
const signIn = useCallback(async (email: string, password: string, captchaToken?: string) => {
if (!supabase) return 'Accounts are not enabled on this deployment.'
const { error } = await supabase.auth.signInWithPassword({ email, password, options: { captchaToken } })
return error ? error.message : null
}, [])
const signUp = useCallback(async (email: string, password: string, captchaToken?: string) => {
if (!supabase) return 'Accounts are not enabled on this deployment.'
const { data, error } = await supabase.auth.signUp({ email, password, options: { captchaToken } })
if (error) return error.message
if (!data.session) return 'CONFIRM_EMAIL'
return null
}, [])
const signInWithGoogle = useCallback(async () => {
if (!supabase) return 'Accounts are not enabled on this deployment.'
const { error } = await supabase.auth.signInWithOAuth({
provider: 'google',
options: { redirectTo: window.location.origin },
})
return error ? error.message : null
}, [])
const signInWithX = useCallback(async () => {
if (!supabase) return 'Accounts are not enabled on this deployment.'
const { error } = await supabase.auth.signInWithOAuth({
provider: 'x',
options: { redirectTo: window.location.origin },
})
return error ? error.message : null
}, [])
const sendPhoneCode = useCallback(async (phone: string) => {
if (!supabase) return 'Accounts are not enabled on this deployment.'
const { error } = await supabase.auth.signInWithOtp({ phone })
if (!error) return null
return /provider|sms|twilio|unsupported/i.test(error.message) ? 'Mobile sign-in is not set up yet. Please use Google, X or email for now.' : error.message
}, [])
const verifyPhoneCode = useCallback(async (phone: string, code: string) => {
if (!supabase) return 'Accounts are not enabled on this deployment.'
const { error } = await supabase.auth.verifyOtp({ phone, token: code, type: 'sms' })
return error ? error.message : null
}, [])
const updatePassword = useCallback(async (password: string) => {
if (!supabase) return 'Accounts are not enabled on this deployment.'
const { error } = await supabase.auth.updateUser({ password })
return error ? error.message : null
}, [])
const updateName = useCallback(async (name: string) => {
if (!supabase) return 'Accounts are not enabled on this deployment.'
const { data, error } = await supabase.auth.updateUser({ data: { full_name: name } })
if (error) return error.message
if (data.user) setUser(data.user)
return null
}, [])
const signOut = useCallback(async () => {
await supabase?.auth.signOut()
}, [])
const value = useMemo(
() => ({
user, loading, available: supabaseConfigured, modalOpen, openModal, closeModal, signIn, signUp, signInWithGoogle, signInWithX, sendPhoneCode, verifyPhoneCode, updatePassword, updateName, signOut,
}),
[user, loading, modalOpen, openModal, closeModal, signIn, signUp, signInWithGoogle, signInWithX, sendPhoneCode, verifyPhoneCode, updatePassword, updateName, signOut],
)
return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
export function useAuth(): AuthValue {
const ctx = useContext(AuthContext)
if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
return ctx
}
