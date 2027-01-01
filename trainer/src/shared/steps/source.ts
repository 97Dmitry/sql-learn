import type {ScanToken} from 'libpg-query'
import type {Span} from './types'

type Token = {byte: number; from: number; to: number; word: string; mate: number; parent: number}

// Use the PostgreSQL scanner so dollar strings, quoted names and comments
// cannot introduce a false parenthesis, keyword or statement boundary.
export class SourceText {
  sql: string
  tokens: Token[] = []

  constructor(sql: string, input: ScanToken[]) {
    this.sql = sql
    let byte = 0, offset = 0
    function position(target: number) {
      while (byte < target && offset < sql.length) {
        const c = sql.codePointAt(offset)!
        byte += c < 128 ? 1 : c < 2048 ? 2 : c < 65536 ? 3 : 4
        offset += c < 65536 ? 1 : 2
      }
      return offset
    }
    const stack: number[] = []
    for (const token of input) {
      if (token.tokenName.endsWith('_COMMENT')) continue
      const i = this.tokens.length
      const word = token.keywordKind ? token.text.toUpperCase() : token.text
      const t = {byte:token.start, from:position(token.start), to:position(token.end),
        word, mate:i, parent:stack.at(-1) ?? -1}
      if (word === '(' || word === '[') stack.push(i)
      else if (word === ')' || word === ']') {
        t.mate = stack.pop()!
        this.tokens[t.mate].mate = i
        t.parent = stack.at(-1) ?? -1
      }
      this.tokens.push(t)
    }
  }

  at(byte: number) {
    let a = 0, b = this.tokens.length
    while (a < b) {
      const m = (a+b) >>> 1
      if (this.tokens[m].byte < byte) a = m+1
      else b = m
    }
    return a
  }

  word(i: number) { return this.tokens[i]?.word ?? '' }
  after(i: number) { return Math.max(this.tokens[i]?.mate ?? i, i)+1 }

  // lo and hi throughout the analyzer are token indices, hi excluded.
  level(lo: number, hi: number) {
    const indices = []
    for (let i=lo; i<hi; i=this.after(i)) indices.push(i)
    return indices
  }

  trim(lo: number, hi: number): [number, number] {
    while (lo < hi && this.word(lo) === '(' && this.after(lo) === hi) {
      lo++
      hi--
    }
    return [lo, hi]
  }

  span(lo: number, hi: number): Span {
    const from = this.tokens[lo]?.from ?? this.sql.length
    const to = hi > lo ? this.tokens[hi-1]?.to ?? this.sql.length : from
    return {from, to, sql:this.sql.slice(from,to)}
  }
}

// Walk expressions of a single query block. Queries carried by SubLink and
// RangeSubselect are visited separately, with their own name resolution.
export function walk(value: unknown, visit: (node: Record<string, unknown>) => void) {
  const todo = [value]
  while (todo.length) {
    const next = todo.pop()
    if (!next || typeof next !== 'object') continue
    if (Array.isArray(next)) {
      for (let i=next.length-1;i>=0;i--) todo.push(next[i])
      continue
    }
    const node = next as Record<string, unknown>
    visit(node)
    if (!node.SelectStmt) todo.push(...Object.values(node))
  }
}

export function firstByte(value: unknown): number {
  let first = Infinity
  walk(value, node => {
    if (typeof node.location === 'number' && node.location >= 0) first = Math.min(first, node.location)
  })
  return first
}

export function nameOf(fields?: unknown[]) {
  return fields?.map(f => (f as {String?:{sval?:string}})?.String?.sval ?? '*') ?? []
}
