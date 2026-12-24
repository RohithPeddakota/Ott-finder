import { COGNITO_CLIENT_ID, COGNITO_DOMAIN, COGNITO_REGION } from '../config'

/** Sign-in against AWS Cognito, called straight from the browser (no SDK). Tokens live in this browser's localStorage. */

const ENDPOINT = `https://cognito-idp.${COGNITO_REGION}.amazonaws.com/`
const STORE = 'ss:auth:v1'
const PKCE = 'ss:pkce'
const RETURN_TO = 'ss:return-to'

export interface Session {
  idToken: string
  accessToken: string
  refreshToken: string
  expiresAt: number // ms
  google?: boolean
}

export class CognitoError extends Error {
  constructor(public code: string, message: string) {
    super(message)
  }
}

const FRIENDLY: Record<string, string> = {
  NotAuthorizedException: 'Wrong email or password.',
  UserNotFoundException: 'Wrong email or password.',
  UsernameExistsException: 'An account with this email already exists. Sign in instead.',
  InvalidPasswordException: 'Use at least 8 characters with a number and a lowercase letter.',
  CodeMismatchException: 'That code is not right. Check the latest email and try again.',
  ExpiredCodeException: 'That code has expired. Ask for a new one.',
  LimitExceededException: 'Too many tries. Wait a few minutes and try again.',
  TooManyRequestsException: 'Too many tries. Wait a few minutes and try again.',
  TooManyFailedAttemptsException: 'Too many tries. Wait a few minutes and try again.',
  InvalidParameterException: 'Check the details and try again.',
  UserNotConfirmedException: 'Confirm your email first.',
}

async function idp<T>(target: string, body: Record<string, unknown>): Promise<T> {
  let res: Response
  try {
    res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-amz-json-1.1', 'X-Amz-Target': `AWSCognitoIdentityProviderService.${target}` },
      body: JSON.stringify(body),
    })
  } catch {
    throw new CognitoError('network', "Can't reach the sign-in service. Check your connection and try again.")
  }
  const data = (await res.json().catch(() => ({}))) as { __type?: string; message?: string } & T
  if (!res.ok) {
    const code = (data.__type ?? 'Error').split('#').pop() ?? 'Error'
    // The pre sign-up check reports its own message (security check failed); show it.
    const msg = code === 'UserLambdaValidationException' ? (data.message ?? '').replace(/^PreSignUp failed with error /, '').replace(/\.$/, '') + '.' : FRIENDLY[code] ?? 'Something went wrong. Try again.'
    throw new CognitoError(code, msg)
  }
  return data
}

// ---------- session storage ----------
export function readSession(): Session | null {
  try {
    const s = JSON.parse(localStorage.getItem(STORE) ?? 'null') as Session | null
    return s && s.idToken && s.refreshToken ? s : null
  } catch {
    return null
  }
}
function writeSession(s: Session | null) {
  try {
    if (s) localStorage.setItem(STORE, JSON.stringify(s))
    else localStorage.removeItem(STORE)
  } catch {
    /* storage unavailable: the person stays signed in until the page closes */
  }
}

interface AuthResult {
  AuthenticationResult?: { IdToken: string; AccessToken: string; RefreshToken?: string; ExpiresIn: number }
  ChallengeName?: string
}
function toSession(r: AuthResult, prev?: Session | null, google = false): Session {
  const a = r.AuthenticationResult
  if (!a) throw new CognitoError('challenge', 'This account needs another sign-in step that is not supported here.')
  return {
    idToken: a.IdToken,
    accessToken: a.AccessToken,
    refreshToken: a.RefreshToken ?? prev?.refreshToken ?? '',
    expiresAt: Date.now() + a.ExpiresIn * 1000,
    google: google || prev?.google,
  }
}

export interface Claims {
  email?: string
  name?: string
  picture?: string
  email_verified?: boolean | string
  identities?: string | Array<{ providerName?: string }>
  iat?: number
}
export function claimsOf(idToken: string): Claims {
  try {
    const part = idToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const json = decodeURIComponent(
      atob(part.padEnd(part.length + ((4 - (part.length % 4)) % 4), '='))
        .split('')
        .map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0'))
        .join(''),
    )
    return JSON.parse(json) as Claims
  } catch {
    return {}
  }
}

let refreshing: Promise<Session | null> | null = null
/** A session whose ID token is good for at least another minute, refreshing it when needed. Null when signed out. */
export async function freshSession(): Promise<Session | null> {
  const s = readSession()
  if (!s) return null
  if (s.expiresAt - Date.now() > 60_000) return s
  refreshing ??= idp<AuthResult>('InitiateAuth', { ClientId: COGNITO_CLIENT_ID, AuthFlow: 'REFRESH_TOKEN_AUTH', AuthParameters: { REFRESH_TOKEN: s.refreshToken } })
    .then((r) => {
      const next = toSession(r, s)
      writeSession(next)
      return next
    })
    .catch((e: unknown) => {
      if (e instanceof CognitoError && e.code !== 'network') writeSession(null) // refresh token expired or revoked
      return e instanceof CognitoError && e.code === 'network' ? s : null
    })
    .finally(() => {
      refreshing = null
    })
  return refreshing
}

export async function getIdToken(): Promise<string | null> {
  return (await freshSession())?.idToken ?? null
}

// ---------- email and password ----------
export async function signInPassword(email: string, password: string): Promise<Session> {
  const r = await idp<AuthResult>('InitiateAuth', { ClientId: COGNITO_CLIENT_ID, AuthFlow: 'USER_PASSWORD_AUTH', AuthParameters: { USERNAME: email, PASSWORD: password } })
  const s = toSession(r)
  writeSession(s)
  return s
}
export async function signUpEmail(email: string, password: string, turnstile: string | undefined): Promise<void> {
  await idp('SignUp', {
    ClientId: COGNITO_CLIENT_ID, Username: email, Password: password,
    UserAttributes: [{ Name: 'email', Value: email }],
    ClientMetadata: turnstile ? { turnstile } : {},
  })
}
export const confirmSignUp = (email: string, code: string) => idp('ConfirmSignUp', { ClientId: COGNITO_CLIENT_ID, Username: email, ConfirmationCode: code })
export const resendCode = (email: string) => idp('ResendConfirmationCode', { ClientId: COGNITO_CLIENT_ID, Username: email })
export const forgotPassword = (email: string) => idp('ForgotPassword', { ClientId: COGNITO_CLIENT_ID, Username: email })
export const resetPassword = (email: string, code: string, password: string) =>
  idp('ConfirmForgotPassword', { ClientId: COGNITO_CLIENT_ID, Username: email, ConfirmationCode: code, Password: password })

export async function changePassword(oldPassword: string, newPassword: string): Promise<void> {
  const s = await freshSession()
  if (!s) throw new CognitoError('signed_out', 'Sign in again to continue.')
  await idp('ChangePassword', { AccessToken: s.accessToken, PreviousPassword: oldPassword, ProposedPassword: newPassword })
}
export async function updateName(name: string): Promise<Session> {
  const s = await freshSession()
  if (!s) throw new CognitoError('signed_out', 'Sign in again to continue.')
  await idp('UpdateUserAttributes', { AccessToken: s.accessToken, UserAttributes: [{ Name: 'name', Value: name }] })
  const r = await idp<AuthResult>('InitiateAuth', { ClientId: COGNITO_CLIENT_ID, AuthFlow: 'REFRESH_TOKEN_AUTH', AuthParameters: { REFRESH_TOKEN: s.refreshToken } })
  const next = toSession(r, s)
  writeSession(next)
  return next
}

// ---------- Google through the hosted sign-in page (authorisation code with PKCE) ----------
const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const redirectUri = () => `${window.location.origin}/auth/callback`

export async function startGoogle(): Promise<void> {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)))
  const state = b64url(crypto.getRandomValues(new Uint8Array(16)))
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))))
  try {
    sessionStorage.setItem(PKCE, JSON.stringify({ verifier, state }))
    sessionStorage.setItem(RETURN_TO, window.location.pathname + window.location.search)
  } catch {
    throw new CognitoError('storage', 'Your browser blocked storage, which Google sign-in needs.')
  }
  const q = new URLSearchParams({
    response_type: 'code', client_id: COGNITO_CLIENT_ID, redirect_uri: redirectUri(), scope: 'openid email profile',
    identity_provider: 'Google', code_challenge: challenge, code_challenge_method: 'S256', state,
  })
  window.location.assign(`https://${COGNITO_DOMAIN}/oauth2/authorize?${q}`)
}

/** Finishes the Google sign-in on /auth/callback. Returns the page to go back to. */
export async function finishGoogle(search: string): Promise<string> {
  const p = new URLSearchParams(search)
  let saved: { verifier: string; state: string } | null = null
  try {
    saved = JSON.parse(sessionStorage.getItem(PKCE) ?? 'null')
  } catch {
    saved = null
  }
  const code = p.get('code')
  if (p.get('error') || !code || !saved || p.get('state') !== saved.state) throw new CognitoError('oauth', 'Google sign-in was cancelled or did not finish. Try again.')
  const res = await fetch(`https://${COGNITO_DOMAIN}/oauth2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', client_id: COGNITO_CLIENT_ID, code, redirect_uri: redirectUri(), code_verifier: saved.verifier }),
  })
  if (!res.ok) throw new CognitoError('oauth', 'Google sign-in did not finish. Try again.')
  const t = (await res.json()) as { id_token: string; access_token: string; refresh_token: string; expires_in: number }
  writeSession({ idToken: t.id_token, accessToken: t.access_token, refreshToken: t.refresh_token, expiresAt: Date.now() + t.expires_in * 1000, google: true })
  let back = '/'
  try {
    back = sessionStorage.getItem(RETURN_TO) || '/'
    sessionStorage.removeItem(PKCE)
    sessionStorage.removeItem(RETURN_TO)
  } catch {
    /* default to home */
  }
  return back.startsWith('/') && !back.startsWith('//') && !back.startsWith('/auth/') ? back : '/'
}

export function signOutLocal(): boolean {
  const wasGoogle = Boolean(readSession()?.google)
  writeSession(null)
  return wasGoogle
}
/** Google sign-ins also leave a cookie on the hosted sign-in page; clearing it makes the next sign-in start fresh. */
export function endHostedSession(): void {
  const q = new URLSearchParams({ client_id: COGNITO_CLIENT_ID, logout_uri: `${window.location.origin}/` })
  window.location.assign(`https://${COGNITO_DOMAIN}/logout?${q}`)
}
