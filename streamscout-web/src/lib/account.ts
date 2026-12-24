import { API_BASE } from '../config'
import { getIdToken } from './cognito'

const BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? API_BASE

export class AccountError extends Error {
  constructor(message: string, public code: string, public status: number) {
    super(message)
  }
}

/** Calls the StreamScout API as the signed-in person (the server checks the Cognito token and decides whose data it is). */
export async function account<T = unknown>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const token = await getIdToken()
  if (!token) throw new AccountError('Sign in to continue.', 'unauthorized', 401)
  return send<T>(method, path, body, token)
}

/** Same, for public endpoints that need no sign-in (search terms, member rating averages). */
export const open = <T = unknown>(method: 'GET' | 'POST', path: string, body?: unknown) => send<T>(method, path, body, null)

async function send<T>(method: string, path: string, body: unknown, token: string | null): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new AccountError("Can't reach the StreamScout server. Check your connection and try again.", 'network', 0)
  }
  if (!res.ok) {
    let e: { error?: { code?: string; message?: string } } = {}
    try {
      e = await res.json()
    } catch {
      /* not JSON */
    }
    throw new AccountError(e.error?.message ?? 'Something went wrong. Try again.', e.error?.code ?? 'http_error', res.status)
  }
  return (await res.json()) as T
}
