// Только контрольные примеры из карточек показателей. Левая колонка
// воспроизводит расчёт, правая — намеренную ошибку на тех же данных.
// Здесь нет запросов к учебным таблицам, к профилю или к стенду.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PGlite} from '@electric-sql/pglite'

const checks = {
  'sales/orders': `
    SELECT count(DISTINCT id), count(*)
    FROM (VALUES (1,'А'), (1,'Б'), (2,'А')) AS lines(id,item)`,
  'sales/units': `
    SELECT sum(qty), sum(DISTINCT qty)
    FROM (VALUES (2,true), (2,true), (5,false)) AS lines(qty,paid)
    WHERE paid`,
  'sales/revenue': `
    SELECT qty*price-discount, qty*(price-discount)
    FROM (VALUES (3,10.00,2.00)) AS line(qty,price,discount)`,

  // В одной копии лишняя строка, во второй пропуск. Разность размеров нулевая.
  'finance/orders': `
    SELECT count(*) FILTER (WHERE copies <> 1), abs(sum(copies)-count(*))
    FROM (
      SELECT e.id, count(a.id) AS copies
      FROM (VALUES (1),(2),(3)) AS e(id)
      LEFT JOIN (VALUES (1),(1),(3)) AS a(id) USING (id)
      GROUP BY e.id
    ) AS match`,
  'finance/currencies': `
    SELECT actual-(paid-refunded), (paid-refunded)-actual
    FROM (VALUES (20.00,3.00,16.50)) AS eur(paid,refunded,actual)`,
  'finance/compensation': `
    SELECT sum(abs(delta)), abs(sum(delta))
    FROM (VALUES (0.01),(-0.01)) AS usd(delta)`,

  'retention/cohort': `
    SELECT count(DISTINCT buyer), count(*)
    FROM (VALUES ('А',true),('А',true),('Б',true),('В',false)) AS jan(buyer,paid)
    WHERE paid`,
  'retention/rate': `
    SELECT round(100.0*count(*) FILTER (WHERE purchases>0)/count(*),2),
           round(100.0*sum(purchases)/count(*),2)
    FROM (VALUES (2),(0),(0),(0)) AS feb(purchases)`,

  'booking/occupied': `
    SELECT sum(first_qty), sum(attempts_qty)
    FROM (
      SELECT id, max(qty) AS first_qty, sum(qty) AS attempts_qty
      FROM (VALUES (1,2,true),(2,1,false),(1,2,true)) AS log(id,qty,active)
      WHERE active GROUP BY id
    ) AS tickets`,
  'booking/excess': `
    SELECT greatest(max(taken)-2,0), greatest((array_agg(taken ORDER BY step DESC))[1]-2,0)
    FROM (VALUES (1,2),(2,3),(3,1)) AS log(step,taken)`,
  'booking/duplicates': `
    SELECT count(DISTINCT (request,ticket))-count(DISTINCT request),
           count(*)-count(DISTINCT request)
    FROM (VALUES ('К1',7),('К1',7),('К1',8),('К2',9)) AS log(request,ticket)`,

  // Числа описывают протокол из условия. Время работы тестового процесса
  // и порядок чтения страниц на машине проверяющего на них не влияют.
  'slow-report/time': `
    SELECT percentile_disc(0.5) WITHIN GROUP (ORDER BY elapsed),
           (array_agg(elapsed ORDER BY run))[3]
    FROM (VALUES (0,2),(1,10),(2,7),(3,11),(4,35),(5,8)) AS log(run,elapsed)
    WHERE run>0`,
  'slow-report/rows': `
    SELECT (actual-estimate)*loops, actual-estimate
    FROM (VALUES (4,7,3)) AS node(estimate,actual,loops)`,
  'slow-report/blocks': `
    SELECT sum(read) FILTER (WHERE root), sum(read)
    FROM (VALUES (true,14),(false,11)) AS plan(root,read)`,

  'locks/duration': `
    SELECT max(ms) FILTER (WHERE waiting)-min(ms) FILTER (WHERE waiting), max(ms)-min(ms)
    FROM (VALUES (100,false),(130,true),(170,true),(200,false)) AS log(ms,waiting)`,
  'locks/blocked': `
    SELECT count(DISTINCT waiter), count(*)
    FROM (VALUES (31,20),(31,21)) AS edges(waiter,holder)`,

  'scale/read': `
    SELECT percentile_disc(0.5) WITHIN GROUP (ORDER BY ms), avg(ms)::int
    FROM (VALUES (6),(8),(11),(12),(63)) AS log(ms)`,
  'scale/write': `
    SELECT percentile_disc(0.5) WITHIN GROUP (ORDER BY send+ack),
           percentile_disc(0.5) WITHIN GROUP (ORDER BY send)
    FROM (VALUES (7,3),(7,3),(7,3),(7,3),(7,3)) AS log(send,ack)`,
  'scale/indexes': `
    SELECT new_bytes-old_bytes, new_bytes
    FROM (VALUES (8192,24576)) AS snapshots(old_bytes,new_bytes)`,
  'scale/results': `
    SELECT sum(abs(diff)), abs(sum(diff))
    FROM (
      SELECT value,sum(sign) AS diff
      FROM (VALUES ('А',1),('А',1),('Б',1),('А',-1),('Б',-1),('Б',-1)) AS r(value,sign)
      GROUP BY value
    ) AS amounts`,

  'coupons/missing': `
    SELECT count(*) FILTER (WHERE seen.id IS NULL),
           count(seen.id) FILTER (WHERE seen.id IS NULL)
    FROM (VALUES (7),(8)) AS issued(id)
    CROSS JOIN (VALUES ('wallet'),('mail')) AS dest(client)
    LEFT JOIN (VALUES (7,'wallet'),(7,'mail'),(8,'wallet')) AS seen(id,client)
      ON seen.id=issued.id AND seen.client=dest.client`,
  'coupons/repeats': `
    SELECT count(*) FILTER (WHERE amount=100)-1, count(*)-1
    FROM (VALUES (100),(100),(100),(120)) AS log(amount)`,
  'coupons/applied': `
    SELECT count(*) FILTER (WHERE inserted), count(*)
    FROM (VALUES (7,true),(7,false)) AS attempts(id,inserted)`,
}

function numberOf(answer) {
  const match = /^([−-]?\d+(?:[.,]\d+)?) \S+$/u.exec(answer)
  assert.ok(match,'Ожидается число с единицей измерения — ' + answer)
  return match[1].replace('−','-').replace(',','.')
}

export async function checkProjectMetrics(db,projects) {
  const samples = projects.flatMap(p => p.metrics.map(m => [p.id+'/'+m.id,m.sample]))
  assert.deepEqual(samples.map(([id]) => id).sort(),Object.keys(checks).sort())
  for (const [id,sample] of samples) {
    const sql = checks[id]
    assert.match(sql,/^\s*SELECT\b.*\bVALUES\b/is)
    assert.doesNotMatch(sql,/;|\b(?:UPDATE|INSERT|DELETE|MERGE|COPY|INTO|LOCK|SET)\b/i)
    const {rows} = await db.query('SELECT valid::text, faulty::text FROM ('+sql+') AS sample(valid,faulty)')
    assert.equal(rows.length,1,id)
    const {valid,faulty} = rows[0]
    assert.equal(valid,numberOf(sample.expected),id+' — '+sample.input)
    assert.equal(faulty,numberOf(sample.incorrect),id+' — '+sample.input)
    assert.notEqual(faulty,valid,id+' — проверка не различила варианты')
  }
  console.log('Контрольные примеры проектов — '+projects.length+'. '+
    'Проверены расчёты и намеренные ошибки по всем показателям — '+samples.length+'.')
}

if (import.meta.main) {
  const data = JSON.parse(readFileSync(new URL('../public/bundle/course.json',import.meta.url),'utf8'))
  const db = await PGlite.create()
  try { await checkProjectMetrics(db,data.projects) } finally { await db.close() }
}
