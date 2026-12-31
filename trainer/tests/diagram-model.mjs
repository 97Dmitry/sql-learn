import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PGlite} from '@electric-sql/pglite'
import {limitRows} from '../src/shared/sql/index.ts'
import {follow, loadCatalog, preview} from '../src/features/diagram/model/catalog.ts'
import {sqlTables} from '../src/features/diagram/model/references.ts'
import {checkPGliteKeys} from './diagram-postgres.mjs'

// Use the same PostgreSQL text protocol and clipping policy as the browser.
// The tests run before the frontend is built, so read the reviewed init files
// directly, never an arbitrary file found in the working directory.
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const init = ['00-roles','01-schema','02-seed','03-schema-enrichment','04-seed-enrichment',
  '05-privileges','06-seed-coverage'].map(name => read('../../db/init/' + name + '.sql')).join('\n')
const db = await PGlite.create()
try {
  await db.exec('CREATE ROLE sql_admin NOLOGIN SUPERUSER; SET ROLE sql_admin;')
  await db.exec(init)
  await db.exec(`
    CREATE TABLE sandbox.private_table (id int);
    CREATE TABLE sandbox.limited (id int, hidden int, UNIQUE(id, hidden));
    INSERT INTO sandbox.limited SELECT i, -i FROM generate_series(1,103) i;
    GRANT SELECT (id) ON sandbox.limited TO sql_student;
    RESET ROLE; SET SESSION AUTHORIZATION sql_student;
    SET search_path TO pg_catalog, academy; SET TIME ZONE 'UTC';
  `)
  const parsers = Object.fromEntries((await db.query('SELECT oid FROM pg_type')).rows.map(t => [t.oid, v => v]))
  const execute = async sql => {
    const result = await db.query(sql, [], {rowMode: 'array', parsers})
    return {grids: [{...limitRows(result.rows), count: result.rows.length, columns: result.fields}]}
  }
  await db.exec('BEGIN READ ONLY')
  const first = await loadCatalog(execute)
  await checkPGliteKeys(execute, first)
  const snapshot = JSON.parse(read('../schema.json'))
  const academy = first.tables.filter(t => t.schema === 'academy')
  assert.deepEqual(academy.map(t => t.name).sort(), snapshot.map(t => t.name).sort())
  for (const known of snapshot) {
    const table = academy.find(t => t.name === known.name)
    assert.deepEqual(table.columns, known.columns, known.name)
    assert.equal((await preview(execute, table)).count, Math.min(known.count, 100))
  }
  assert.equal(first.links.length, snapshot.flatMap(t => t.columns).filter(c => c.ref).length)
  assert.deepEqual(first.tables.filter(t => t.schema === 'sandbox').map(t => t.name), ['limited'])
  const limited = first.tables.find(t => t.name === 'limited')
  assert.deepEqual(limited.keys, [])
  const visible = await preview(execute, limited)
  assert.deepEqual(visible.columns.map(c => c.name), ['id'])
  assert.equal(visible.next, 100)
  const final = await preview(execute, limited, undefined, visible.next)
  assert.equal(final.next, undefined)
  assert.deepEqual([...visible.rows, ...final.rows].flat().sort(), Array.from({length:103}, (_, i) => String(i+1)).sort())
  await db.exec('ROLLBACK')

  const oddName = 'Table "one"; SELECT 42; --'
  const quoted = '"' + oddName.replaceAll('"', '""') + '"'
  const payload = "x\\'; DELETE FROM sandbox.orders; --"
  await db.exec(`
    SET search_path TO sandbox, pg_catalog, academy;
    SET standard_conforming_strings TO off;
    CREATE TABLE sandbox.${quoted} (b bigint, gone text, "it's""a" text,
      PRIMARY KEY("it's""a", b));
    ALTER TABLE sandbox.${quoted} DROP COLUMN gone;
    CREATE TABLE sandbox.orders (k text, value bigint NOT NULL, note text,
      FOREIGN KEY (value, k) REFERENCES sandbox.${quoted} (b, "it's""a"));
    CREATE UNIQUE INDEX uq ON sandbox.orders (k, value) INCLUDE (note);
    CREATE TABLE sandbox.many (k text, value bigint NOT NULL, note text, UNIQUE (k,value,note),
      FOREIGN KEY (k, value) REFERENCES sandbox.${quoted} MATCH FULL);
    CREATE UNIQUE INDEX conditional ON sandbox.many(k) WHERE note IS NULL;
    CREATE UNIQUE INDEX computed ON sandbox.many(lower(k));
    CREATE VIEW sandbox.not_a_table AS SELECT 1 / 0 AS error;
    CREATE TABLE sandbox.unrelated (k text, value bigint);
    CREATE TABLE sandbox.tree (id bigint PRIMARY KEY, parent bigint REFERENCES sandbox.tree);
    INSERT INTO sandbox.tree VALUES (1,NULL),(2,1),(3,1);
    INSERT INTO sandbox.tree SELECT i, 2 FROM generate_series(4,203) i;
    CREATE TABLE sandbox.narrow (ref integer REFERENCES sandbox.tree);
    INSERT INTO sandbox.tree VALUES (2147483648, NULL);
    CREATE TABLE sandbox.notes AS SELECT i, repeat('x',11000) AS body FROM generate_series(1,108) i;
    CREATE TABLE sandbox.legacy (ref bigint NOT NULL);
    INSERT INTO sandbox.legacy VALUES (4);
    ALTER TABLE sandbox.legacy ADD FOREIGN KEY (ref) REFERENCES sandbox.tree NOT VALID;
    CREATE TABLE sandbox.periods (unit int4range, active daterange, PRIMARY KEY (unit,active WITHOUT OVERLAPS));
    CREATE TABLE sandbox.taken (unit int4range NOT NULL, used daterange NOT NULL, UNIQUE(unit,used),
      FOREIGN KEY (unit,PERIOD used) REFERENCES sandbox.periods(unit, PERIOD active));
    INSERT INTO sandbox.periods VALUES ('[1,2)', '[2024-01-01,2024-02-01)'), ('[1,2)', '[2024-02-01,2024-03-01)'),
      ('[1,2)', '[2024-03-01,2024-04-01)');
    INSERT INTO sandbox.taken VALUES ('[1,2)', '[2024-01-15,2024-02-15)');
    CREATE TABLE sandbox.parts (id int) PARTITION BY LIST (id);
    CREATE TABLE sandbox.part1 PARTITION OF sandbox.parts FOR VALUES IN (1);
    INSERT INTO sandbox.parts VALUES (1);
  `)
  const big = '9007199254740993'
  await db.query(`INSERT INTO sandbox.${quoted} VALUES ($1,$2),(1,$2),($1,'')`, [big, payload])
  await db.query("INSERT INTO sandbox.orders VALUES ($1,$2,'test'),('', $2,''),(NULL,1,NULL)", [payload,big])
  const catalog = await loadCatalog(execute)
  const table = name => catalog.tables.find(t => t.id === 'sandbox.' + name)
  assert.equal(table('not_a_table'), undefined)
  assert.equal(catalog.links.some(fk => fk.child === 'sandbox.unrelated'), false)
  assert.equal((await preview(execute, table('parts'))).count, 1)
  assert.deepEqual(table(oddName).keys[0].columns, ['it\'s"a','b'])
  const fk = catalog.links.find(link => link.child === 'sandbox.orders')
  assert.equal(fk.required, false)
  assert.equal(fk.unique, true)
  const many = catalog.links.find(link => link.child === 'sandbox.many')
  assert.equal(many.unique, false)
  assert.equal(many.required, true)
  const orders = table('orders')
  const rows = (await preview(execute, orders)).rows
  for (const row of rows) {
    const forward = follow(catalog, fk, true, row)
    if (row[0] === null) {assert.equal(forward, undefined); continue}
    const result = await preview(execute, forward.table, forward)
    assert.deepEqual(result.rows, [[big,row[0]]])
    const back = follow(catalog, fk, false, result.rows[0])
    assert.deepEqual((await preview(execute, back.table, back)).rows, [row])
  }
  assert.equal(follow(catalog, fk, true, ['truncated…',big,'test'], true), undefined)
  const narrow = catalog.links.find(f => f.child === 'sandbox.narrow')
  const beyond = follow(catalog, narrow, false, ['2147483648', null])
  assert.deepEqual((await preview(execute, beyond.table, beyond)).rows, [])
  const self = catalog.links.find(f => f.child === 'sandbox.tree')
  const children = follow(catalog, self, false, ['1',null])
  assert.deepEqual((await preview(execute, children.table, children)).rows.map(r => r[0]).sort(), ['2','3'])
  const descendants = follow(catalog, self, false, ['2','1'])
  const page1 = await preview(execute, descendants.table, descendants)
  assert.equal(page1.next, 100)
  const page2 = await preview(execute, descendants.table, descendants, page1.next)
  assert.equal(page2.next, undefined)
  assert.deepEqual([...page1.rows, ...page2.rows], Array.from({length:200}, (_, i) => [String(i+4), '2']))
  // The text budget ends partway through the first batch of wide rows.
  const notes = await preview(execute, table('notes'))
  assert(notes.clipped && notes.rows.length > 0 && notes.rows.length < 100)
  assert.equal(notes.next, notes.rows.length)
  const tail = await preview(execute, table('notes'), undefined, notes.next)
  assert.equal(tail.next, undefined)
  assert.deepEqual([...notes.rows, ...tail.rows].map(r => r[0]), Array.from({length:108}, (_, i) => String(i+1)))
  for (const invalid of [-1, 0.1, NaN, Number.MAX_SAFE_INTEGER+1, '1; SELECT 1']) {
    await assert.rejects(preview(execute, orders, undefined, invalid), /первую строку страницы/)
  }
  const legacy = catalog.links.find(f => f.child === 'sandbox.legacy')
  assert(!legacy.validated && legacy.enforced && !legacy.required)
  const period = catalog.links.find(f => f.child === 'sandbox.taken')
  assert(period.period && period.required && !period.unique && table('periods').keys[0].period)
  const use = (await preview(execute, table('taken'))).rows[0]
  const ranges = follow(catalog, period, true, use)
  const covered = (await preview(execute, ranges.table, ranges)).rows
  assert.equal(covered.length, 2)
  for (const row of covered) {
    const reverse = follow(catalog, period, false, row)
    assert.deepEqual((await preview(execute, reverse.table, reverse)).rows, [use])
  }
  await assert.rejects(preview(execute, {...orders, schema: 'pg_catalog'}))
  await assert.rejects(loadCatalog(async () => ({grids: [{clipped: true}]})), /Тренажёр получил только часть схемы/)

  const used = (sql, ...ids) => assert.deepEqual(sqlTables(sql, catalog.tables), new Set(ids), sql)
  used('select products.* from orders AS products JOIN academy.users u on u.user_id = products.value',
    'sandbox.orders','academy.users')
  used('select * from (select * from academy.orders) as users, sandbox.tree as orders',
    'academy.orders','sandbox.tree')
  used('with orders(k) as not materialized (select * from users), products as (table orders) select * from products',
    'academy.users')
  used('with orders as (select * from orders) select * from orders', 'sandbox.orders')
  used('with recursive orders as (select 1 union all select * from orders) select * from orders')
  used('select * from (with orders as (select * from products) select * from orders) o join orders on true',
    'academy.products','sandbox.orders')
  used(`select * from sandbox.${quoted} as payments`, 'sandbox.' + oddName)
  used('SELECT \'FROM users\', $txt$ JOIN orders $txt$, extract(day from products) /* outer /* nested */ FROM products */ -- from orders')
  used('SELECT * FROM generate_series(1,2) AS users, LATERAL (SELECT * FROM academy.products) p', 'academy.products')
  used('with users as (select 1) table users; SELECT * FROM ONLY (users)', 'academy.users')
  used('UPDATE orders SET k = o.k FROM sandbox.many o; INSERT INTO sandbox.tree(id) VALUES (9)',
    'sandbox.orders','sandbox.many','sandbox.tree')

  await db.exec('DROP TABLE sandbox.orders; CREATE VIEW sandbox.orders AS SELECT 1/0 AS k, 1 AS value, NULL AS note')
  const refreshed = await loadCatalog(execute)
  assert(!refreshed.tables.some(t => t.id === 'sandbox.orders'))
  used('select * from pg_catalog.orders')
  // The unlisted view still shadows academy.orders in the search path.
  assert.deepEqual([...sqlTables('SELECT * FROM orders', refreshed.tables)], [])
  await db.exec('DROP VIEW sandbox.orders')
  const wide = Array.from({length: 600}, (_, i) => 'c_' + i + ' text').join(',')
  await db.exec(`CREATE TABLE sandbox.wide (${wide})`)
  const updated = await loadCatalog(execute)
  assert.deepEqual([...sqlTables('SELECT * FROM orders', updated.tables)], ['academy.orders'])
  assert.equal(updated.tables.find(t => t.id === 'sandbox.wide').columns.length, 600)
  console.log(`ER: сверено таблиц academy — ${academy.length}, связей — ${first.links.length}. Проверены права, составные ключи, переходы и SQL.`)
} finally {
  await db.close()
}
