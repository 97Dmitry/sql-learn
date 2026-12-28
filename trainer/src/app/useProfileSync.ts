import {useEffect} from 'react'
import {useStore} from '../entities/profile'

// The tab owns browser events; the store owns batching and revision checks.
export function useProfileSync() {
  const store = useStore()
  useEffect(() => {
    const unload = (event: BeforeUnloadEvent) => {
      if (!store.state().dirty) return
      void store.flush()
      event.preventDefault()
      event.returnValue = true
    }
    const visibility = () => {
      if (document.hidden) void store.flush()
    }
    window.addEventListener('beforeunload', unload)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      window.removeEventListener('beforeunload', unload)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [store])
}
