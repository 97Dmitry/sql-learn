import assert from 'node:assert/strict'
import {readFileSync, readdirSync} from 'node:fs'
import {dirname, relative, resolve, sep} from 'node:path'
import {fileURLToPath} from 'node:url'
import ts from 'typescript'

// Read the source graph, not the Vite bundle: type imports, re-exports and
// dynamically loaded modules must respect the same public entry points.
const root = fileURLToPath(new URL('../', import.meta.url))
const src = resolve(root, 'src')
const config = ts.readConfigFile(resolve(root, 'tsconfig.json'), ts.sys.readFile)
assert(!config.error, 'Cannot read tsconfig.json')
const {options} = ts.parseJsonConfigFileContent(config.config, ts.sys, root)
const {dependencies} = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'))
const files = new Set(readdirSync(src, {recursive: true})
  .filter(name => /\.(?:[cm]?[jt]sx?|json|css)$/.test(name)).map(name => name.split(sep).join('/')))
const layers = ['app', 'pages', 'widgets', 'features', 'entities', 'shared']
const worker = 'entities/database/model/postgres.worker.ts'
const graph = new Map()

function boundary(from, to) {
  const [layer, slice] = from.split('/')
  const [target, owner] = to.split('/')
  const edge = `${from} → ${to}`
  if (to === 'features/editor/index.ts') {
    assert(from.startsWith('widgets/query-editor/'), `SQL editors must include comparison and diagram tools: ${edge}`)
  }
  if (layer === target && (layer === 'app' || slice === owner)) {
    assert(!from.includes('/model/') || !to.includes('/ui/'), `Model imports its UI: ${edge}`)
    return
  }
  // The profile persists personal lessons and initializes the warmup draft.
  if (from.startsWith('entities/profile/') && to === 'entities/course/@x/profile.ts') return
  assert(layers.indexOf(layer) < layers.indexOf(target) || (layer === 'shared' && target === 'shared'),
    `Forbidden dependency: ${edge}`)
  assert.equal(to, `${target}/${owner}/index.ts`, `Use the public entry point: ${edge}`)
}

function dependency(from, literal, isWorker = false) {
  assert(literal && ts.isStringLiteralLike(literal), `Expected a literal import path in ${from}`)
  const specifier = literal.text
  if (Object.keys(dependencies).some(pkg => specifier === pkg || specifier.startsWith(pkg + '/'))) {
    assert(!isWorker, `Worker must be local: ${from}`)
    if (specifier.startsWith('@electric-sql/pglite')) assert.equal(from, worker, `PGlite on the main thread: ${from}`)
    return
  }
  const file = resolve(src, from)
  const resolved = specifier.endsWith('.css') ? resolve(dirname(file), specifier) :
    ts.resolveModuleName(specifier, file, options, ts.sys).resolvedModule?.resolvedFileName
  const to = resolved && relative(src, resolved).split(sep).join('/')
  assert(files.has(to), `Unresolved or outside src: ${from} → ${specifier}`)
  assert.equal(to === worker, isWorker, `Load the database worker only via new Worker(): ${from} → ${to}`)
  boundary(from, to)
  graph.get(from).push(to)
}

function inspect(from) {
  graph.set(from, [])
  if (/\.(?:json|css)$/.test(from)) return
  const source = ts.createSourceFile(from, readFileSync(resolve(src, from), 'utf8'), ts.ScriptTarget.Latest)
  function visit(node) {
    if (ts.isImportDeclaration(node) || (ts.isExportDeclaration(node) && node.moduleSpecifier)) {
      dependency(from, node.moduleSpecifier)
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      dependency(from, node.argument.literal)
    } else if (ts.isExternalModuleReference(node)) {
      dependency(from, node.expression)
    } else if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
      (ts.isIdentifier(node.expression) && node.expression.text === 'require'))) {
      dependency(from, node.arguments[0])
    } else if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'Worker') {
      const url = node.arguments?.[0]
      assert(url && ts.isNewExpression(url) && ts.isIdentifier(url.expression) && url.expression.text === 'URL',
        `Expected new Worker(new URL(...)): ${from}`)
      dependency(from, url.arguments?.[0], true)
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
}

for (const file of files) {
  const [layer, slice, name] = file.split('/')
  assert(layers.includes(layer) && slice, `Unknown layer: ${file}`)
  if (layer !== 'app') assert(name && files.has(`${layer}/${slice}/index.ts`), `Missing public entry point: ${file}`)
  inspect(file)
}

const visited = new Set()
const stack = new Set()
function walk(file) {
  assert(!stack.has(file), `Import cycle: ${[...stack, file].join(' → ')}`)
  if (visited.has(file)) return
  stack.add(file)
  for (const next of graph.get(file)) walk(next)
  stack.delete(file)
  visited.add(file)
}
walk('app/main.tsx')
for (const file of files) assert(visited.has(file), `Unreachable from app/main.tsx: ${file}`)
console.log(`Границы модулей, точки входа, Worker и циклы импортов. Проверено файлов: ${visited.size}.`)
