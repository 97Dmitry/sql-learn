import {createContext, useContext} from 'react'

// A missing provider is a wiring error. Do not create a fallback store or
// start a second worker when a component is rendered outside its provider.
export function requiredContext<T>(name: string) {
  const context = createContext<T | null>(null)
  context.displayName = name
  function useRequired() {
    const value = useContext(context)
    if (value === null) throw new Error(`Missing ${name} provider`)
    return value
  }
  return [context.Provider, useRequired] as const
}
