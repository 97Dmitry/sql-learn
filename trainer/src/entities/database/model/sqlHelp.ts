// The course owns the reading order. PostgreSQL supplies the actual overloads;
// these links only choose which chapter to open for a word in the editor.
import chapters from './sqlHelp.json'

export const reading = new Map(chapters.flatMap(([key, words]) =>
  words.split(' ').map(word => [word, key] as const)))

export type Signature = {name: string; args: string; result: string; kind: 'a'|'f'|'w'}

// pg_proc also contains implementation functions for casts and keywords.
// Advertising all of them as ordinary SQL calls would suggest current_user().
const internal = new Set('bit bytea char cidr current_user date interval like numeric session_user text timestamp timestamptz varchar'.split(' '))
export const functionNames = [...reading.keys()].filter(name => !internal.has(name))

// The catalog uses the CREATE AGGREGATE spelling. Present the corresponding
// call syntax, including the special zero-argument form of count.
export function callForm(row: Signature) {
  const {name, args, result, kind} = row
  const [direct, ordered] = args.split(/\s*\bORDER BY /)
  let call = `${name}(${name === 'count' && !args ? '*' : direct})`
  if (ordered) call += ` WITHIN GROUP (ORDER BY ${ordered})`
  if (kind === 'w') call += ' OVER (…)'
  return `${call} → ${result}`
}

export const special = new Map<string, string>([
  ['coalesce', 'COALESCE(значение, …) → первое значение, отличное от NULL. Если такого значения нет, результат NULL'],
  ['nullif', 'NULLIF(a, b) → NULL при равенстве, иначе первый аргумент после разрешения типов'],
  ['greatest', 'GREATEST(значение, …) → наибольшее значение. PostgreSQL пропускает NULL и возвращает NULL, только если все аргументы NULL'],
  ['least', 'LEAST(значение, …) → наименьшее значение. PostgreSQL пропускает NULL и возвращает NULL, только если все аргументы NULL'],
  ['grouping', 'GROUPING(выражение, …) → integer · битовая маска выражений, которые не входят в текущий набор группировки'],
  ['extract', 'EXTRACT(поле FROM источник) → numeric'],
  ['normalize', 'NORMALIZE(строка [, форма]) → text · форма NFC, NFD, NFKC или NFKD'],
  ['position', 'POSITION(подстрока IN строка) → integer · 0, если подстрока не найдена'],
  ['trim', 'TRIM([LEADING | TRAILING | BOTH] [символы] FROM строка) → text'],
])
