import { useCallback, useEffect, useRef, useState } from 'react'
import { listDocuments } from '../lib/api'
import { retryWhileWaking } from '../lib/retry'

const ACTIVE_STATUSES = new Set(['pending', 'processing'])
const SLOW_LOAD_MS = 3000

export function useDocuments() {
  const [documents, setDocuments] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [isWaking, setIsWaking] = useState(false)
  const [error, setError] = useState(null)
  const intervalRef = useRef(null)

  const refetch = useCallback(async () => {
    try {
      const data = await listDocuments()
      setDocuments(data)
      setError(null)
    } catch (err) {
      setError(err)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const showWaking = () => {
      if (!signal.aborted) setIsWaking(true)
    }
    // A waking backend may hold the request open instead of rejecting it.
    const slowTimer = setTimeout(showWaking, SLOW_LOAD_MS)

    async function loadInitial() {
      try {
        const data = await retryWhileWaking(listDocuments, { signal, onRetry: showWaking })
        if (!signal.aborted) setDocuments(data)
      } catch (err) {
        if (!signal.aborted) setError(err)
      } finally {
        clearTimeout(slowTimer)
        if (!signal.aborted) {
          setIsWaking(false)
          setIsLoading(false)
        }
      }
    }

    loadInitial()

    return () => {
      controller.abort()
      clearTimeout(slowTimer)
    }
  }, [])

  useEffect(() => {
    const hasActive = documents.some((doc) => ACTIVE_STATUSES.has(doc.status))

    if (hasActive && !intervalRef.current) {
      intervalRef.current = setInterval(refetch, 2000)
    } else if (!hasActive && intervalRef.current) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }

    return () => {
      if (!hasActive && intervalRef.current) {
        clearInterval(intervalRef.current)
        intervalRef.current = null
      }
    }
  }, [documents, refetch])

  useEffect(() => () => clearInterval(intervalRef.current), [])

  const addDocument = useCallback((document) => {
    setDocuments((prev) => [document, ...prev])
  }, [])

  const removeDocument = useCallback((id) => {
    setDocuments((prev) => prev.filter((doc) => doc.id !== id))
  }, [])

  return { documents, isLoading, isWaking, error, addDocument, removeDocument }
}
