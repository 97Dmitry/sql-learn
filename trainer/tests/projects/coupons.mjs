import assert from 'node:assert/strict'
import {setTimeout as pause} from 'node:timers/promises'

// Сеансы одноразового сервера создаёт projects-postgres.mjs. Получатель mail
// пишет только в локальную таблицу. Все тестовые сообщения заданы в этом файле.
const schema = `
CREATE TABLE sandbox.c_coupon(
  id int PRIMARY KEY, code text UNIQUE NOT NULL, buyer int NOT NULL, points int NOT NULL CHECK (points>0));
CREATE TABLE sandbox.c_changes(
  seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, operation text, id int, old_points int, new_points int);
CREATE FUNCTION sandbox.c_valid(m jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT coalesce(jsonb_typeof(m)='object' AND m ?& ARRAY['id','code','buyer','points','destinations']
    AND jsonb_typeof(m->'id')='number' AND jsonb_typeof(m->'code')='string'
    AND jsonb_typeof(m->'buyer')='number' AND jsonb_typeof(m->'points')='number'
    AND m->'destinations'='["wallet","mail"]'::jsonb,false)
$$;
CREATE TABLE sandbox.c_event(
  id int PRIMARY KEY REFERENCES sandbox.c_coupon, created timestamptz NOT NULL DEFAULT clock_timestamp(),
  payload jsonb NOT NULL CHECK (sandbox.c_valid(payload)),
  destinations text[] NOT NULL CHECK (to_jsonb(destinations)=payload->'destinations'));
CREATE TABLE sandbox.c_job(
  id int REFERENCES sandbox.c_event, dest text, worker text, token int NOT NULL DEFAULT 0,
  expires timestamptz, acknowledged timestamptz, PRIMARY KEY(id,dest));
CREATE FUNCTION sandbox.c_publish() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE recipients text[]:=ARRAY['wallet','mail'];
BEGIN
  INSERT INTO sandbox.c_changes(operation,id,old_points,new_points) VALUES(TG_OP,NEW.id,OLD.points,NEW.points);
  IF TG_OP='INSERT' THEN
    INSERT INTO sandbox.c_event(id,payload,destinations)
      VALUES (NEW.id,to_jsonb(NEW)||jsonb_build_object('destinations',recipients),recipients);
    INSERT INTO sandbox.c_job(id,dest) SELECT NEW.id,unnest(recipients);
    PERFORM pg_notify('coupon_events',NEW.id::text);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER issue AFTER INSERT OR UPDATE ON sandbox.c_coupon FOR EACH ROW EXECUTE FUNCTION sandbox.c_publish();
CREATE FUNCTION sandbox.c_pending(target text) RETURNS TABLE(id int,dest text)
  LANGUAGE sql STABLE STRICT PARALLEL UNSAFE SECURITY INVOKER SET search_path=pg_catalog AS $$
    SELECT id,dest FROM sandbox.c_job WHERE dest=target AND acknowledged IS NULL
$$;
CREATE FUNCTION sandbox.c_pending(target int) RETURNS TABLE(id int,dest text)
  LANGUAGE sql STABLE STRICT PARALLEL UNSAFE SECURITY INVOKER SET search_path=pg_catalog AS $$
    SELECT id,dest FROM sandbox.c_job WHERE id=target AND acknowledged IS NULL
$$;
CREATE TABLE sandbox.c_receipt(
  id int,dest text,payload jsonb NOT NULL,PRIMARY KEY(id,dest),FOREIGN KEY(id,dest) REFERENCES sandbox.c_job);
CREATE TABLE sandbox.c_wallet(id int PRIMARY KEY REFERENCES sandbox.c_event,buyer int,code text,points int);
CREATE TABLE sandbox.c_mail(id int PRIMARY KEY REFERENCES sandbox.c_event,payload jsonb NOT NULL);
CREATE TABLE sandbox.c_attempt(
  attempt int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,at timestamptz NOT NULL DEFAULT clock_timestamp(),
  id int, dest text, payload jsonb NOT NULL, outcome text, acknowledged boolean NOT NULL DEFAULT false,
  FOREIGN KEY(id,dest) REFERENCES sandbox.c_job);
CREATE PROCEDURE sandbox.c_receive(batch jsonb) LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE item jsonb; original jsonb; body jsonb; event int; recipient text; no int; result text; reply boolean;
BEGIN
  FOR item IN SELECT value FROM jsonb_array_elements(batch) WITH ORDINALITY AS x(value,i) ORDER BY i LOOP
    event:=(item->>'id')::int;
    recipient:=item->>'dest';
    SELECT payload INTO STRICT original FROM sandbox.c_event WHERE id=event;
    body:=original||coalesce(item->'change','{}'::jsonb);
    INSERT INTO sandbox.c_attempt(id,dest,payload) VALUES(event,recipient,body) RETURNING attempt INTO no;
    reply:=false;
    BEGIN
      IF body IS DISTINCT FROM original THEN result:='конфликт';
      ELSE
        INSERT INTO sandbox.c_receipt VALUES(event,recipient,body) ON CONFLICT(id,dest) DO NOTHING;
        IF FOUND THEN
          IF item ? 'fail' THEN RAISE EXCEPTION 'Пробный сбой' USING ERRCODE='P0017'; END IF;
          IF recipient='wallet' THEN
            INSERT INTO sandbox.c_wallet VALUES(event,(body->>'buyer')::int,body->>'code',(body->>'points')::int);
          ELSE INSERT INTO sandbox.c_mail VALUES(event,body);
          END IF;
          result:='применено';
        ELSE result:='повтор';
        END IF;
        IF NOT (item ? 'lost') THEN
          UPDATE sandbox.c_job SET acknowledged=coalesce(acknowledged,clock_timestamp())
            WHERE id=event AND dest=recipient AND token=coalesce((item->>'token')::int,0)
              AND (expires IS NULL OR expires>clock_timestamp());
          reply:=FOUND;
        END IF;
      END IF;
    EXCEPTION WHEN SQLSTATE 'P0017' THEN result:='откат';
    END;
    UPDATE sandbox.c_attempt SET outcome=result,acknowledged=reply WHERE attempt=no;
  END LOOP;
END $$;
CREATE FUNCTION sandbox.c_log(target text,sort_by text) RETURNS SETOF sandbox.c_attempt
  LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
BEGIN
  IF sort_by IS NULL OR sort_by NOT IN ('at','id') THEN
    RAISE EXCEPTION 'Неизвестный порядок' USING ERRCODE='22023';
  END IF;
  RETURN QUERY EXECUTE format('SELECT * FROM sandbox.c_attempt WHERE dest=$1 ORDER BY %I,attempt',sort_by) USING target;
END $$;
CREATE VIEW sandbox.c_actual AS
  SELECT w.id,'wallet'::text AS dest,e.payload FROM sandbox.c_wallet w JOIN sandbox.c_event e USING(id)
  WHERE (w.buyer,w.code,w.points)=((e.payload->>'buyer')::int,e.payload->>'code',(e.payload->>'points')::int)
  UNION ALL SELECT id,'mail',payload FROM sandbox.c_mail;
CREATE VIEW sandbox.c_results AS
  SELECT e.id,d.dest, count(a.attempt) AS attempts,
    greatest(0,count(a.attempt) FILTER(WHERE a.payload=e.payload)-1) AS repeats,
    count(a.attempt) FILTER(WHERE a.payload<>e.payload) AS conflicts,
    (SELECT count(*) FROM sandbox.c_actual x WHERE x.id=e.id AND x.dest=d.dest AND x.payload=e.payload) AS applied,
    j.acknowledged IS NOT NULL AS confirmed
  FROM sandbox.c_event e CROSS JOIN LATERAL unnest(e.destinations) d(dest)
  LEFT JOIN sandbox.c_attempt a ON a.id=e.id AND a.dest=d.dest
  LEFT JOIN sandbox.c_job j ON j.id=e.id AND j.dest=d.dest
  GROUP BY e.id,e.payload,d.dest,j.acknowledged;`

const first = "(7,'К7',41,100)", second = "(8,'К8',42,50)"
const mail = {id:7,dest:'mail'}, wallet = {id:7,dest:'wallet',token:2}
const deliver = (...items) => "CALL sandbox.c_receive('"+JSON.stringify(items)+"'::jsonb);"
const counts = `SELECT (SELECT count(*) FROM sandbox.c_coupon),(SELECT count(*) FROM sandbox.c_event),
  (SELECT count(*) FROM sandbox.c_job),(SELECT count(*) FROM sandbox.c_changes);`
const report = 'SELECT id,dest,attempts,repeats,conflicts,applied,confirmed FROM sandbox.c_results ORDER BY id,dest;'
const compare = `SELECT count(*) FROM (
  (SELECT id,dest,payload FROM sandbox.c_receipt EXCEPT ALL SELECT id,dest,payload FROM sandbox.c_actual)
  UNION ALL (SELECT id,dest,payload FROM sandbox.c_actual EXCEPT ALL SELECT id,dest,payload FROM sandbox.c_receipt)
) diff;`

async function publish(a,b,observer) {
  assert.deepEqual(await a.run("SELECT count(*) FROM sandbox.c_pending('mail'::text);"),['0'])
  await b.run(`BEGIN; INSERT INTO sandbox.c_coupon VALUES ${first},${second};
    UPDATE sandbox.c_coupon SET points=points WHERE id IN (7,8);`)
  assert.deepEqual(await b.run(counts),['2|2|4|4'])
  const changes = await b.run('SELECT operation,id,old_points IS NULL,new_points,old_points IS NOT DISTINCT FROM new_points FROM sandbox.c_changes ORDER BY operation,id;')
  assert.deepEqual(changes,['INSERT|7|t|100|f','INSERT|8|t|50|f','UPDATE|7|f|100|t','UPDATE|8|f|50|t'])
  await b.run('ROLLBACK;')
  assert.deepEqual(await observer.run(counts),['0|0|0|0'])
  await a.run('LISTEN coupon_events;')
  const baseline = a.notifications.length
  await b.run(`BEGIN; INSERT INTO sandbox.c_coupon VALUES ${first};`)
  assert.deepEqual(await observer.run(counts),['0|0|0|0'])
  await a.run('SELECT 1;')
  assert.equal(a.notifications.length,baseline)
  await b.run('COMMIT;')
  await a.run('SELECT 1;')
  const [delivery] = await a.run(`SELECT created,clock_timestamp(),created<=clock_timestamp()
    FROM sandbox.c_event WHERE id=7;`)
  assert.ok(delivery.endsWith('|t'))
  assert.equal(a.notifications.length,baseline+1)
  assert.match(a.notifications.at(-1),/coupon_events.*7/)
  await a.run('UNLISTEN coupon_events;')
  await b.run(`INSERT INTO sandbox.c_coupon VALUES ${second};`)
  await a.run('SELECT 1;')
  assert.equal(a.notifications.length,baseline+1)
  assert.deepEqual(await observer.run(counts),['2|2|4|2'])
  assert.deepEqual(await a.run(`SELECT id,dest FROM sandbox.c_pending(7) ORDER BY dest;
    SELECT id,dest FROM sandbox.c_pending('mail'::text) ORDER BY id;
    SELECT count(*) FROM sandbox.c_pending(NULL::text);`),['7|mail','7|wallet','7|mail','8|mail','0'])
  return {changes,delivery,received:a.notifications.length-baseline}
}

async function message(a) {
  assert.deepEqual(await a.run(`SELECT sandbox.c_valid(payload),sandbox.c_valid(payload-'points'),
    sandbox.c_valid(payload||'{"points":null}'),sandbox.c_valid(payload||'{"points":[]}'),
    (payload-'points') ? 'points',(payload||'{"points":null}') ? 'points',
    sandbox.c_valid(jsonb_set(payload,'{destinations}','["wallet","wallet"]')),
    jsonb_set(payload,'{delivery,state}','true')=payload FROM sandbox.c_event WHERE id=7;`),
    ['t|f|f|f|f|t|f|t'])
  const recipients = await a.run(`SELECT i,recipient,destinations[i] FROM sandbox.c_event,
    jsonb_array_elements_text(payload->'destinations') WITH ORDINALITY d(recipient,i) WHERE id=7 ORDER BY i;`)
  assert.deepEqual(recipients,['1|wallet|wallet','2|mail|mail'])
  assert.deepEqual(await a.run(`SELECT array_lower(a,1),a[0],a[1] FROM (VALUES ('[0:1]={wallet,mail}'::text[])) x(a);
    SELECT uuid_extract_version(u),uuid_extract_timestamp(u) IS NOT NULL FROM (VALUES (uuidv4()),(uuidv7())) x(u) ORDER BY 1;
    SELECT inet '192.0.2.9' <<= cidr '192.0.2.0/28';`),['0|wallet|mail','4|f','7|t','t'])
  return {recipients,checks:'Отсутствующее поле и явный null различаются по наличию ключа. Без родителя jsonb_set не создал вложенное поле. У UUID версии 7 доступно время генерации, у версии 4 его нет. Адрес попал в заданную сеть.'}
}

async function claim(a,b,observer,snapshot) {
  await a.run(`BEGIN; DECLARE jobs SCROLL CURSOR FOR
    SELECT id,dest FROM sandbox.c_job WHERE acknowledged IS NULL ORDER BY id,dest;`)
  assert.deepEqual(await a.run('FETCH RELATIVE 0 FROM jobs;'),[])
  assert.deepEqual(await a.run('FETCH FORWARD 2 FROM jobs;'),['7|mail','7|wallet'])
  assert.deepEqual(await a.run('FETCH FORWARD 2 FROM jobs;'),['8|mail','8|wallet'])
  assert.deepEqual(await a.run('FETCH RELATIVE 0 FROM jobs;'),['8|wallet'])
  assert.deepEqual(await a.run('FETCH NEXT FROM jobs;'),[])
  await a.run('COMMIT;')
  assert.equal(await a.error('FETCH NEXT FROM jobs;'),'34000')

  const take = (worker,period)=>`UPDATE sandbox.c_job
    SET worker='${worker}',token=token+1,expires=clock_timestamp()+interval '${period}'
    WHERE id=7 AND dest='wallet' AND (expires IS NULL OR expires<=clock_timestamp())
    RETURNING worker,token,expires;`
  await a.run('BEGIN;')
  const [lease] = await a.run(take('A','500 milliseconds'))
  assert.match(lease,/^A\|1\|/)
  const lock = "SELECT token FROM sandbox.c_job WHERE id=7 AND dest='wallet' FOR UPDATE NOWAIT;"
  assert.equal(await b.error(lock),'55P03')
  assert.deepEqual(await observer.run("SELECT token FROM sandbox.c_job WHERE id=7 AND dest='wallet';"),['0'])
  await snapshot()
  await a.run('COMMIT;')
  assert.deepEqual(await b.run(lock),['1'])
  const deadline = Date.now()+5000
  while ((await observer.run("SELECT expires<=clock_timestamp() FROM sandbox.c_job WHERE id=7 AND dest='wallet';"))[0]==='f') {
    assert.ok(Date.now()<deadline)
    await pause(80)
  }
  const [next] = await b.run(take('B','5 minutes'))
  assert.match(next,/^B\|2\|/)
  // Срок новой выдачи ещё не истёк. Только сверка номера выдачи в c_receive
  // отличает запоздалый ответ A от действительного ответа B.
  await a.run('BEGIN;')
  await a.run(deliver({...wallet,token:1}))
  const stale = await a.run(`SELECT j.worker,j.token,j.expires>clock_timestamp(),
      j.acknowledged IS NOT NULL,t.acknowledged
    FROM sandbox.c_job j JOIN sandbox.c_attempt t USING(id,dest)
    WHERE j.id=7 AND j.dest='wallet';`)
  await a.run('ROLLBACK;')
  assert.deepEqual(stale,['B|2|t|f|f'])
  assert.deepEqual(await observer.run(`SELECT (SELECT count(*) FROM sandbox.c_attempt),
    (SELECT count(*) FROM sandbox.c_receipt),(SELECT count(*) FROM sandbox.c_wallet),
    (SELECT count(acknowledged) FROM sandbox.c_job);`),['0|0|0|0'])
  return {lease,next,stale,lock:'До COMMIT A запрос B с NOWAIT вернул 55P03, затем B получил блокировку. После истечения 500 мс B получил выдачу № 2 на пять минут. Процедура отклонила подтверждение с номером 1. Пробную доставку откатили.'}
}

async function trial(a,observer) {
  await a.run('BEGIN;')
  await a.run(deliver())
  assert.deepEqual(await a.run('SELECT count(*) FROM sandbox.c_attempt;'),['0'])
  await a.run(deliver({...mail,fail:true}))
  const local = await a.run(`SELECT outcome,(SELECT count(*) FROM sandbox.c_receipt),(SELECT count(*) FROM sandbox.c_mail)
    FROM sandbox.c_attempt;`)
  assert.deepEqual(local,['откат|0|0'])
  assert.deepEqual(await observer.run('SELECT count(*) FROM sandbox.c_attempt;'),['0'])
  await a.run(deliver({...mail,lost:true},mail))
  const repeated = await a.run(`SELECT outcome,acknowledged FROM sandbox.c_attempt ORDER BY attempt;
    SELECT count(*) FROM sandbox.c_mail;`)
  assert.deepEqual(repeated,['откат|f','применено|f','повтор|t','1'])
  await a.run('ROLLBACK;')
  assert.deepEqual(await observer.run(`SELECT (SELECT count(*) FROM sandbox.c_attempt),
    (SELECT count(*) FROM sandbox.c_receipt),(SELECT count(*) FROM sandbox.c_mail);`),['0|0|0'])
  return {local,repeated,rule:'При сбое внутри блока сервер отменил регистрацию. Запись о попытке сохранилась до отката внешней транзакции. Транзакцию завершает вызывающий сеанс.'}
}

async function series(a,b,observer) {
  const claimed = 'SELECT id,buyer,code,points FROM sandbox.c_wallet WHERE id=7;'
  await b.run('BEGIN;')
  await b.run(deliver({...wallet,lost:true}))
  assert.deepEqual(await observer.run(claimed),[])
  await b.run('COMMIT;')
  assert.deepEqual(await observer.run(claimed),['7|41|К7|100'])
  assert.deepEqual(await observer.run("SELECT id FROM sandbox.c_pending('wallet'::text) ORDER BY id;"),['7','8'])
  await b.run(deliver(wallet))
  assert.deepEqual(await observer.run(claimed),['7|41|К7|100'])
  await a.run(deliver(mail,{id:8,dest:'wallet'}))
  const initial = await observer.run(report)
  assert.deepEqual(initial,['7|mail|1|0|0|1|t','7|wallet|2|1|0|1|t','8|mail|0|0|0|0|f','8|wallet|1|0|0|1|t'])
  assert.deepEqual(await observer.run(compare),['0'])
  const mask = `SELECT id,bit_or(CASE WHEN acknowledged IS NULL THEN B'00'
      WHEN dest='mail' THEN B'01' ELSE B'10' END) FROM sandbox.c_job GROUP BY id ORDER BY id;`
  assert.deepEqual(await observer.run(mask),['7|11','8|10'])
  // Ошибка в ключе получателя. Обе попытки в wallet вытесняют первую доставку в mail.
  await b.run(`CREATE TABLE sandbox.c_bad(id int PRIMARY KEY,dest text);
    INSERT INTO sandbox.c_bad SELECT id,dest FROM sandbox.c_attempt ORDER BY attempt ON CONFLICT(id) DO NOTHING;`)
  const lost = await observer.run('SELECT id,dest FROM sandbox.c_receipt EXCEPT SELECT id,dest FROM sandbox.c_bad;')
  assert.deepEqual(lost,['7|mail'])
  assert.deepEqual(await observer.run(`SELECT count(*) FROM sandbox.c_results WHERE applied=0;
    SELECT count(*) FROM sandbox.c_results WHERE attempts>0 AND applied=0;`),['1','0'])

  const missing = await a.run("SELECT id,dest FROM sandbox.c_pending('mail'::text);")
  assert.deepEqual(missing,['8|mail'])
  await a.run(deliver({id:8,dest:'mail'}))
  await b.run(deliver({...wallet,change:{points:120}}))
  assert.deepEqual(await observer.run(mask),['7|11','8|11'])
  const final = await observer.run(report)
  assert.deepEqual(final,['7|mail|1|0|0|1|t','7|wallet|3|1|1|1|t','8|mail|1|0|0|1|t','8|wallet|1|0|0|1|t'])
  assert.deepEqual(await observer.run(compare),['0'])
  assert.deepEqual(await observer.run('SELECT id,buyer,code,points FROM sandbox.c_wallet ORDER BY id;'),['7|41|К7|100','8|42|К8|50'])
  assert.deepEqual(await observer.run("SELECT id,payload->>'code' FROM sandbox.c_mail ORDER BY id;"),['7|К7','8|К8'])
  const journal = await observer.run('SELECT attempt,at,id,dest,payload,outcome,acknowledged FROM sandbox.c_attempt ORDER BY attempt;')
  assert.equal(journal.length,6)
  assert.deepEqual(await observer.run(`SELECT id,outcome,acknowledged FROM sandbox.c_log('wallet','at');`),
    ['7|применено|f','7|повтор|t','8|применено|t','7|конфликт|f'])
  assert.deepEqual(await observer.run("SELECT id FROM sandbox.c_log('wallet','id');"),['7','7','7','8'])
  assert.deepEqual(await observer.run("SELECT id FROM sandbox.c_log('missing','id');"),[])
  assert.equal(await a.error("SELECT id FROM sandbox.c_log('mail','unknown');"),'22023')
  return {initial,final,lost,missing,journal}
}

export async function run({a,b,observer,snapshot}) {
  const handles = [a,b,observer]
  assert.equal(new Set(handles.map(c=>c.pid)).size,3)
  for (const c of handles) {
    assert.deepEqual(await c.run(`SELECT pg_backend_pid(),current_user,current_setting('TimeZone'),
      current_setting('lock_timeout')::interval=interval '8 seconds',current_setting('statement_timeout')::interval=interval '60 seconds';`),
      [c.pid+'|sql_student|UTC|t|t'])
  }
  await a.run(schema)
  const sent = await publish(a,b,observer)
  const format = await message(a)
  const leases = await claim(a,b,observer,snapshot)
  const rollback = await trial(a,observer)
  const replay = await series(a,b,observer)
  const [values] = await observer.run(`SELECT count(*) FILTER(WHERE applied=0),sum(repeats),sum(applied),sum(conflicts)
    FROM sandbox.c_results;`)
  const [missing,repeats,applied,conflicts] = values.split('|').map(Number)
  assert.deepEqual([missing,repeats,applied,conflicts],[0,1,4,1])
  const controls = await observer.run(`
    SELECT count(*) FILTER(WHERE amount=100)-1,count(*)-1 FROM (VALUES(100),(100),(100),(120)) t(amount);
    SELECT count(*) FILTER(WHERE inserted),count(*) FROM (VALUES(true),(false)) t(inserted);`)
  assert.deepEqual(controls,['2|3','1|2'])
  const lsn = await observer.run(`SELECT sent>=issue,flushed>=issue,replayed>=issue,other>=issue,
    pg_wal_lsn_diff(sent,replayed) FROM (VALUES ('0/96'::pg_lsn,'0/AA'::pg_lsn,'0/A0'::pg_lsn,
      '0/8C'::pg_lsn,'0/9B'::pg_lsn)) p(issue,sent,flushed,replayed,other);`)
  assert.deepEqual(lsn,['t|t|f|t|30'])
  await a.run('UNLISTEN *;')
  assert.deepEqual(await a.run('SELECT count(*) FROM pg_listening_channels();'),['0'])
  assert.ok((await snapshot()).every(p=>!p.blockers.length && !p.state.startsWith('idle in transaction')))
  return {
    summary:'После первой серии не хватало письма для К8. Вторая серия закрыла пропуск. У каждого получателя по одному применению каждого события. Попытка изменить сумму К7 на 120 баллов отклонена.',
    metrics:{missing,repeats,applied,conflicts},
    stages:{
      message:{...format,mask:'Для события 8 маска изменилась с 10 на 11. Два бита не показывают число попыток, конфликты и потерю ответа.'},
      write:{changes:sent.changes,rule:'При выдаче двух купонов триггер сработал дважды. При обновлении без изменения суммы он записал ещё две строки в журнал. Откат отменил все четыре записи. Функция STABLE возвращает строки для снимка запроса, при NULL возвращает пустой набор. Параллельное исполнение отключено.'},
      send:{...leases,received:sent.received,times:sent.delivery,note:'Первое время обозначает запись события, второе измерено в A после получения уведомления. Для К8 подписка уже не действовала.'},
      receive:rollback,
      replay:{...replay,controls,rule:'Журнал читает функция с правами вызвавшей роли. Путь поиска ограничен pg_catalog. Поле сортировки выбирается из двух имён, получатель передаётся параметром.'},
      failover:{lsn,analysis:'Модель без смены узла. Позиция 150 записана на первом резервном сервере, но при воспроизведении до 140 читатель её ещё не видит. Второй сервер воспроизвёл до 155. Перед его повышением нужно запретить запись на прежнем ведущем узле и проверить общую историю журнала. После переключения закрой старые соединения пула, проверь роль, сервер и режим чтения. Заново выполни LISTEN и сверь неподтверждённые пары. Слот отстающей реплики может удерживать журнал. Долгое чтение может задерживать воспроизведение или завершиться отменой.',
        replication:'Для логической репликации согласуй схему отдельно. Переноси купоны, события, выдачи заданий, регистрации, кошельки и очередь. Для первых двух и целевых таблиц ключом служит номер события, для выдач и регистраций нужна также служба. Проверь журнал попыток и его последовательность.'},
    },
    mistake:'Ключ без получателя потерял первое письмо о К7. Сверка только по попыткам пропустила отсутствие письма о К8.',
    limit:'Опыт проверяет запись в локальную очередь. Отправки внешнему адресату и реального переключения серверов нет.',
  }
}
