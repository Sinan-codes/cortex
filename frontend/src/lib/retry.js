import { ApiError } from './api'

// Roughly a minute of waiting in total, enough for a sleeping backend to start.
const RETRY_DELAYS_MS = [2000, 4000, 8000, 15000, 15000, 15000]

// While the backend sleeps, the host's proxy answers without CORS headers, so
// fetch rejects with a network error and the real status (e.g. 429) is hidden.
function isBackendUnavailable(err) {
  return !(err instanceof ApiError) || [502, 503, 504].includes(err.status)
}

// Only use this for safe-to-repeat (GET) requests.
export async function retryWhileWaking(request, { signal, onRetry }) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await request()
    } catch (err) {
      const isLastAttempt = attempt === RETRY_DELAYS_MS.length
      if (signal.aborted || isLastAttempt || !isBackendUnavailable(err)) throw err
      onRetry()
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS_MS[attempt]))
      if (signal.aborted) throw err
    }
  }
}
