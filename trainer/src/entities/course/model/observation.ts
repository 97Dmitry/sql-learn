// Compare a stated property, never infer an expected timing from the machine.
// Keep numeric values exact even for counters beyond Number.MAX_SAFE_INTEGER.
export function compareObservation(expected: string, actual: string): boolean | undefined {
  const state = /^SQLSTATE\s+([0-9A-Z]{5})$/i.exec(expected.trim())
  if (state) {
    const code = /^(?:SQLSTATE\s+)?([0-9A-Z]{5})$/i.exec(actual.trim())
    if (code) return code[1].toUpperCase() === state[1].toUpperCase()
    return
  }
  const rule = /^(<=|>=|<>|<|>|=)?\s*(-?\d+)(?:[.,](\d+))?$/.exec(expected.trim())
  const value = /^(-?\d+)(?:[.,](\d+))?$/.exec(actual.trim())
  if (!rule || !value) return
  const places = Math.max(rule[3]?.length ?? 0,value[2]?.length ?? 0)
  const scaled = (whole:string, fraction='') => BigInt(whole + fraction.padEnd(places,'0'))
  const a = scaled(value[1],value[2])
  const b = scaled(rule[2],rule[3])
  switch (rule[1]) {
    case '<': return a < b
    case '<=': return a <= b
    case '>': return a > b
    case '>=': return a >= b
    case '<>': return a !== b
    default: return a === b
  }
}
