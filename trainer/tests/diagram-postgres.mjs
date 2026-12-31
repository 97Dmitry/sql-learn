import assert from 'node:assert/strict'

// Independent inventory of the fresh course schema. Use the server's own
// index definitions and resolve FK columns in constraint order. Keep the
// statement read-only and short enough for both database transports.
const referenceSQL = `SELECT t.relname AS relation_name,
  (SELECT json_agg(json_build_array(a.attname, format_type(a.atttypid,a.atttypmod), a.attnotnull)
                   ORDER BY a.attnum)
     FROM pg_catalog.pg_attribute a
    WHERE a.attrelid=t.oid AND a.attnum>0 AND NOT a.attisdropped) AS cols,
  (SELECT coalesce(json_agg(json_build_array(k.relname,i.indisprimary,
             ARRAY(SELECT pg_get_indexdef(i.indexrelid,n,true) FROM generate_series(1,i.indnkeyatts) n))), '[]')
     FROM pg_catalog.pg_index i JOIN pg_catalog.pg_class k ON k.oid=i.indexrelid
    WHERE i.indrelid=t.oid AND i.indisunique AND i.indisvalid
      AND i.indexprs IS NULL AND i.indpred IS NULL) AS keys,
  (SELECT coalesce(json_agg(json_build_array(f.conname,p.relname,
             ARRAY(SELECT a.attname FROM pg_catalog.pg_attribute a
                    WHERE a.attrelid=t.oid AND a.attnum=ANY(f.conkey) ORDER BY array_position(f.conkey,a.attnum)),
             ARRAY(SELECT a.attname FROM pg_catalog.pg_attribute a
                    WHERE a.attrelid=p.oid AND a.attnum=ANY(f.confkey) ORDER BY array_position(f.confkey,a.attnum)))), '[]')
     FROM pg_catalog.pg_constraint f JOIN pg_catalog.pg_class p ON p.oid=f.confrelid
    WHERE f.conrelid=t.oid AND f.contype='f') AS refs,
  current_user, current_setting('server_version_num'), pg_backend_pid()
FROM pg_catalog.pg_class t
WHERE t.relnamespace='academy'::regnamespace AND t.relkind IN ('r','p')
ORDER BY t.relname`

function inventory(rows, pid) {
  const tables = new Map()
  for (const [name, columns, keys, refs, user, version, backend] of rows) {
    assert.equal(user, 'sql_student')
    assert.match(version, /^18\d{4}$/)
    if (pid) assert.equal('PID ' + backend, pid)
    tables.set(name, {columns: JSON.parse(columns), keys: JSON.parse(keys), refs: JSON.parse(refs), links: []})
  }
  assert(tables.size > 0)
  for (const [name, table] of tables) {
    for (const [fk, parent, fields, targets] of table.refs) {
      const required = fields.every(field => table.columns.find(([column]) => column === field)[2])
      const unique = table.keys.some(([, , key]) => key.every(field => fields.includes(field)))
      table.links.push([fk, 'academy.' + parent, fields.join(', ') + ' → ' + targets.join(', '), required ? '1' : '0…1'])
      tables.get(parent).links.push([fk, 'academy.' + name, targets.join(', ') + ' ← ' + fields.join(', '), unique ? '0…1' : '0…N'])
    }
  }
  return tables
}

export async function checkPGliteKeys(execute, catalog) {
  const tables = inventory((await execute(referenceSQL)).grids[0].rows)
  for (const [name, table] of tables) {
    const actual = catalog.tables.find(t => t.id === 'academy.' + name)
    assert.deepEqual(actual.keys.map(k => [k.name,k.primary,k.columns]).sort(), table.keys.sort(), name)
    for (const [fk, parent, fields, targets] of table.refs) {
      const link = catalog.links.find(f => f.child === actual.id && f.name === fk)
      assert.deepEqual([link.parent,link.columns,link.references], ['academy.' + parent,fields,targets], fk)
      assert.equal(link.required, table.links.find(l => l[0] === fk)[3] === '1')
      assert.equal(link.unique, tables.get(parent).links.find(l => l[0] === fk && l[2].includes(' ← '))[3] === '0…1')
    }
  }
}

const label = type => type.replace('timestamp with time zone','timestamptz')
  .replace('timestamp without time zone','timestamp').replace('character varying','varchar')

export async function checkPostgresDiagram(page) {
  const lab = page.locator('.docker-lab')
  const saved = () => lab.evaluate(el => ['.cm-content','.results-table','.lab-session'].map(s => el.querySelector(s).textContent))
  const before = await saved()
  const pid = await lab.locator('.lab-session span').innerText()
  // Use a temporary variant to inspect the same backend without replacing A's
  // draft or replaying the SQL that produced its previous result.
  await lab.getByRole('button', {name:'Сравнить запросы', exact:true}).click()
  const compare = page.locator('.comparison')
  await compare.locator('.cm-content[aria-label="Вариант 1"]').click()
  await page.keyboard.press('Control+a')
  await page.keyboard.insertText(referenceSQL)
  await compare.getByRole('button', {name:'Выполнить вариант 1', exact:true}).click()
  const result = compare.locator('[aria-label="Результат варианта 1"] .results-table')
  await result.locator('th[title^="relation_name"]').waitFor()
  const tables = inventory(await result.locator('tbody tr').evaluateAll(rows =>
    rows.map(row => [...row.querySelectorAll('td')].map(cell => cell.textContent))), pid)
  await compare.getByRole('button', {name:'Закрыть', exact:true}).click()
  await page.locator('.confirm').getByRole('button', {name:'Закрыть сравнение', exact:true}).click()
  await lab.getByRole('button', {name:'ER-диаграмма', exact:true}).click()
  const diagram = page.locator('.er-diagram')
  await diagram.locator('.er-node').first().waitFor()
  const ids = await diagram.locator('.er-node').evaluateAll(nodes => nodes.map(n => n.dataset.table))
  assert.deepEqual(ids.sort(), [...tables.keys()].map(name => 'academy.' + name).sort())
  for (const [name, table] of tables) {
    await diagram.getByRole('button', {name:'academy.' + name, exact:true}).click()
    const info = diagram.locator('.er-info')
    await info.getByRole('heading', {name, exact:true}).waitFor()
    const actual = await info.evaluate(el => ({
      columns: [...el.querySelectorAll('.er-column')].map(c =>
        [c.querySelector('code').textContent, c.children[1].textContent]),
      keys: [...el.querySelectorAll('.er-key')].map(k =>
        [k.title,k.querySelector('b').textContent,k.querySelector('code').textContent]),
      links: [...el.querySelectorAll('.er-link')].map(l => {
        const cardinality = l.querySelector('strong')
        return [cardinality.parentElement.firstChild.textContent.trim(), l.dataset.target,
          l.querySelector('code').textContent, cardinality.textContent]
      }),
    }))
    assert.deepEqual(actual.columns, table.columns.map(([column,type,required]) =>
      [column, label(type) + ' · ' + (required ? 'NOT NULL' : 'NULL')]), name)
    assert.deepEqual(actual.keys.sort(), table.keys.map(([key,primary,columns]) =>
      [key,primary ? 'Первичный' : 'Уникальный',columns.join(', ')]).sort(), name)
    assert.deepEqual(actual.links.sort(), table.links.sort(), name)
  }
  await diagram.getByRole('button', {name:'Закрыть', exact:true}).click()
  await diagram.waitFor({state:'hidden'})
  assert.deepEqual(await saved(), before)
  console.log(`Docker ER: PostgreSQL 18, таблиц — ${tables.size}, проверены столбцы, ключи и обе стороны каждой связи.`)
}
