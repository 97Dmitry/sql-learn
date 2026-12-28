import {words} from '../../../shared/lib'
import {tableName, type Table} from '../../../shared/sql'
import type {ResultRule} from './offline'
import {warmup} from './warmup'

export type Task = {
  id: string; number: number; block: string; text: string; tables?: string[]; targets?: number[]
  check?: ResultRule
  parts?: (ResultRule & {label: string})[]
}
export type Practice = {id: string; path: string; intro: string; blockIntros?: Record<string, string>; tasks: Task[]}
export type Lesson = {id: string; title: string; path: string; chapters: string[]; practices: Practice[]}
export type Module = {id: string; title: string; path: string; goals?: string; lessons: Lesson[]}
export type Bundle = {
  modules: Module[]; docs: Record<string, string>; cards: string[]; guides: string[]; tables: Table[]
}
export type Exercise = {task: Task; practice: Practice; lesson: Lesson; module: Module}

export function clean(s: string) {
  return s.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\\([\\`*_[\]<>!#|()~+.\-=])|`([^`]+)`|[*#]/g, (_, literal, code) => literal ?? code ?? '')
    .replace(/\s+/g, ' ').trim()
}
export const taskText = (n: number) => `${n} ${words(n, ['задание', 'задания', 'заданий'])}`

const terms: Record<string, RegExp> = {
  users: /пользовател|покупател|клиент/,
  products: /товар|продукт|артикул/,
  categories: /категор/,
  orders: /заказ/,
  order_items: /позици|строк[аиу] заказ/,
  payments: /плат[её]ж|оплат|списани/,
  returns: /возврат/,
  addresses: /адрес/,
  discounts: /скид[ко]/,
  price_history: /истори[яию] цен|версии цен/,
  order_status_history: /истори[яию] статус|смен[аыу] статус/,
  inventory_events: /остатк|складск/,
  product_variants: /вариант[уыа]? товар/,
  product_reviews: /отзыв/,
  suppliers: /поставщик/,
  wishlist_items: /жела[не]/,
}

// Rank suggestions, never restrict what the student can query. Unique field
// names and explicit table names carry more information than shared FK names.
function related(text: string, tables: Table[], frequency: Map<string, number>) {
  const lower = text.toLowerCase()
  const names = new Set(lower.match(/[a-z_][a-z_0-9]*/g))
  return tables.map(t => {
    let weight = names.has(t.name) ? 24 : 0
    if (terms[t.name]?.test(lower)) weight += 5
    for (const c of t.columns) if (names.has(c.name)) weight += 7 / (frequency.get(c.name) || 1)
    return {t, weight}
  }).filter(x => x.weight >= 3).sort((a, b) => b.weight - a.weight)
    .filter((x, i, all) => i < 4 && x.weight >= Math.min(5, all[0].weight * .35)).map(x => x.t)
}

export class Course {
  readonly exercises: Exercise[] = []
  readonly byID = new Map<string, Exercise>()
  readonly practiceByPath = new Map<string, Practice>()
  readonly lessonByPath = new Map<string, Lesson>()
  readonly titles = new Map<string, string>()
  readonly lessons: Lesson[]
  readonly practices: Practice[]
  readonly search: {title: string; detail: string; text: string; doc?: string; id?: string; table?: string}[] = []
  private readonly related = new Map<string, Table[]>()
  private readonly frequency = new Map<string, number>()

  constructor(readonly data: Bundle) {
    this.lessons = data.modules.flatMap(m => m.lessons)
    this.practices = this.lessons.flatMap(l => l.practices)
    for (const table of data.tables) {
      for (const c of table.columns) this.frequency.set(c.name, (this.frequency.get(c.name) ?? 0) + 1)
      this.search.push({title: tableName(table), detail: 'Схема БД', table: table.name,
        text: `${tableName(table)} ${table.columns.map(c => c.name).join(' ')}`})
    }
    for (const module of data.modules) {
      for (const lesson of module.lessons) {
        for (const path of [lesson.path, ...lesson.chapters]) this.lessonByPath.set(path, lesson)
        for (const practice of lesson.practices) {
          this.practiceByPath.set(practice.path, practice)
          for (const task of practice.tasks) {
            const item = {module, lesson, practice, task}
            this.exercises.push(item)
            this.byID.set(task.id, item)
            this.search.push({id: task.id, title: clean(task.text), detail: `Задание ${task.id}`,
              text: `${task.id} ${task.text} ${practice.blockIntros?.[task.block] ?? ''} ${lesson.title}`.toLowerCase()})
          }
        }
      }
    }
    this.byID.set(warmup.id, {...this.exercises[0], task: warmup})
    this.related.set(warmup.id, data.tables.filter(t => t.name === 'products'))
    for (const [path, body] of Object.entries(data.docs)) {
      const lesson = this.lessonByPath.get(path)
      const title = path.endsWith('/summary.md') ? 'Краткий конспект' :
        path.endsWith('/topics.md') ? 'Карта урока' : clean(body.split('\n', 1)[0])
      this.titles.set(path, title)
      this.search.push({doc: path, title, detail: lesson ? `${lesson.id} · ${lesson.title}` : 'Справочник',
        text: `${lesson?.id ?? ''} ${body}`.toLowerCase()})
    }
  }

  tables(task: Task) {
    if (!this.related.has(task.id)) this.related.set(task.id, task.tables ?
      this.data.tables.filter(t => task.tables!.includes(t.name)) : related(task.text, this.data.tables, this.frequency))
    return this.related.get(task.id)!
  }

  find(query: string) {
    const keys = query.trim().toLowerCase().split(/\s+/)
    if (!keys[0]) return []
    const results = []
    for (const entry of this.search) {
      if (!keys.every(k => entry.text.includes(k))) continue
      const hit = entry.title.toLowerCase()
      let rank = entry.id ? 1 : 3
      if (entry.id === query || entry.table === query) rank += 30
      for (const k of keys) if (hit.includes(k)) rank += hit.startsWith(k) ? 12 : 6
      results.push({entry, rank})
    }
    return results.sort((a, b) => b.rank - a.rank).slice(0, 80).map(r => r.entry)
  }
}
