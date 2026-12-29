import {bytes} from '../lib'

export const message = (e: unknown) => e instanceof Error ? e.message : 'Ошибка локального сервера.'

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, text: string) {
    super(text)
    this.status = status
  }
}

let key: string | null = null

// Capture the launch fragment once, before the first request. Importing the
// client (e.g. from the profile model) must not touch the browser's URL.
export function captureLaunchKey() {
  key = new URLSearchParams(location.hash.slice(1)).get('key')
  if (!key) return
  history.replaceState(null, '', location.pathname)
  try { sessionStorage.setItem('sql-learn', key) } catch { /* a private tab may disable storage */ }
}

function access() {
  try { return key || sessionStorage.getItem('sql-learn') } catch { return key }
}

export async function api<T>(route: string, value?: unknown, signal?: AbortSignal): Promise<T> {
  const body = value === undefined ? undefined : JSON.stringify(value)
  let response: Response
  try {
    response = await fetch(`/api/${route}`, {
      headers: {Authorization: `Bearer ${access() ?? ''}`, 'Content-Type': 'application/json'},
      method: body ? 'POST' : 'GET', body, signal,
      keepalive: (route === 'save' || route === 'lab/disconnect') && !!body && bytes(body) < 60000,
    })
  } catch {
    throw new Error(signal?.aborted ? 'Запрос отменён.' : 'Нет связи с SQL Learn. Проверь, запущен ли сервер.')
  }
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    throw new ApiError(response.status, data?.error || `Ответ сервера: ${response.status}`)
  }
  return response.json()
}
