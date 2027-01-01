import type {Node} from './types'

// Only well-known PostgreSQL expressions for which a second evaluation
// against the same snapshot is safe. Unknown functions may be user-defined,
// volatile, SECURITY DEFINER, or access state outside the transaction.
const words = (s:string) => new Set(s.trim().split(/\s+/))
const functions = words(`
  abs age array_agg array_append array_cat array_dims array_length array_lower array_ndims
  array_position array_positions array_prepend array_remove array_replace array_to_json
  array_to_string array_upper array_fill array_reverse array_sort avg bit_count bit_length bit_and bit_or bit_xor
  bool_and bool_or btrim cardinality cbrt ceil ceiling char_length character_length chr concat concat_ws
  convert_to convert_from corr cos count covar_pop covar_samp cume_dist current_database current_setting current_schema current_schemas enum_range mxid_age
  date_add date_bin date_part date_trunc date_subtract daterange decode dense_rank encode every exp extract
  first_value floor format format_type generate_series generate_subscripts get_bit get_byte grouping
  has_database_privilege has_function_privilege has_schema_privilege has_table_privilege has_column_privilege
  host inet_client_addr inet_client_port initcap int4multirange int8multirange int4range int8range
  isempty isfinite json_agg json_agg_strict json_object_agg json_typeof json_build_array json_build_object
  json_array_elements json_array_elements_text json_array_length json_each json_each_text json_object_keys
  jsonb_agg jsonb_agg_strict jsonb_build_array jsonb_build_object jsonb_each jsonb_each_text jsonb_object_agg
  jsonb_path_exists jsonb_path_match jsonb_path_query jsonb_path_query_array jsonb_path_query_first jsonb_set
  jsonb_set_lax jsonb_strip_nulls jsonb_typeof jsonb_array_elements jsonb_array_elements_text jsonb_array_length
  jsonb_object_keys jsonb_pretty jsonb_to_record jsonb_to_recordset json_to_record json_to_recordset
  lag last_value lead left length like_escape ln log lower lower_inc lower_inf lpad ltrim
  make_date make_interval make_time make_timestamp make_timestamptz masklen max md5 min mod mode network
  normalize now nth_value ntile num_nonnulls num_nulls numnode numrange octet_length overlay
  percent_rank percentile_cont percentile_disc pg_backend_pid pg_column_size pg_current_snapshot
  pg_current_xact_id_if_assigned pg_get_constraintdef pg_get_expr pg_get_indexdef pg_get_userbyid pg_has_role
  pg_input_is_valid pg_size_pretty pg_snapshot_xmax pg_snapshot_xmin
  pg_typeof phraseto_tsquery plainto_tsquery point position power querytree quote_ident
  quote_literal quote_nullable range_agg range_intersect_agg range_merge rank regexp_count regexp_like regexp_match
  regexp_matches regexp_replace regexp_split_to_table regexp_split_to_array regexp_substr regr_count repeat replace
  reverse right round row_number row_security_active row_to_json rpad rtrim setweight sign similar_to_escape split_part
  sqrt stddev stddev_pop stddev_samp string_agg string_to_array string_to_table strip strpos substr substring sum
  timezone to_char to_date to_json to_jsonb to_regclass to_timestamp to_tsquery to_tsvector transaction_timestamp
  translate trim trunc ts_debug ts_rank ts_rank_cd tsrange tstzrange unnest upper upper_inc upper_inf uuid_extract_timestamp
  uuid_extract_version var_pop var_samp variance websearch_to_tsquery width_bucket xmlagg pi acos asin atan cosh sin sinh
  tan tanh degrees radians div factorial gcd lcm scale round trim_scale to_hex ascii
`)
// These read-only counters are VOLATILE. tracePlan must materialize them
// before compiling any logical stages.
export const counters = words('pg_relation_size pg_indexes_size pg_table_size pg_total_relation_size')
const types = words(`
  int integer int2 int4 int8 smallint bigint float4 float8 real decimal numeric varchar bpchar
  character text name char bool boolean jsonb json date time timetz timestamp timestamptz interval
  varbit bit bytea pg_lsn regclass regnamespace regprocedure regtype regrole oid money uuid cidr inet macaddr
  int4range int8range numrange daterange tsrange tstzrange int4multirange int8multirange nummultirange
  datemultirange tsmultirange tstzmultirange tsquery tsvector xid xid8 point line path circle box polygon record
`)
const operators = words(`
  + - * / % ^ = < > <= >= <> != # & | ~ !~ ~* !~* ~~ ~~* !~~ !~~* || && << >> <<= >>= <-> <=> <@ @> @? @@
  -> ->> #> #>> #- ? ?| ?& -|- @-@ <^ >^ <<| |>> &< &> &<| |&> <#> @ |/ ||/ !! #
`)
const volatile = words('random setseed clock_timestamp timeofday gen_random_uuid uuidv4 uuidv7 nextval currval lastval setval set_config pg_sleep pg_partition_tree pg_database_collation_actual_version pg_is_in_recovery pg_blocking_pids')
const schemas = words('pg_catalog information_schema academy sandbox')
const forbidden = new Set(['InsertStmt','UpdateStmt','DeleteStmt','MergeStmt','CallStmt','CopyStmt','RangeTableSample','NextValueExpr'])

function names(value:Node[]|undefined) {
  return (value ?? []).map(n => 'String' in n ? n.String.sval ?? '' : '')
}

function checkName(path:string[], allowed:Set<string>, kind:string) {
  if (!path.length || path.length > 2 || path.length === 2 && path[0] !== 'pg_catalog' || !allowed.has(path.at(-1)!)) {
    throw Error('Для ' + kind + ' «' + path.join('.') + '» нельзя исключить побочные эффекты. Доступен разбор без запуска.')
  }
}

export function requireSafe(node:Node) {
  if (!('SelectStmt' in node)) throw Error('Промежуточные результаты доступны только для выборок.')
  inspect(node)
}

function inspect(value:unknown) {
  if (value === null || typeof value !== 'object') return
  const n = value as Node
  if ('SelectStmt' in n) {
    if (n.SelectStmt.lockingClause?.length) throw Error('Запрос блокирует строки. Убери условие блокировки, чтобы посмотреть промежуточные результаты.')
    if (n.SelectStmt.intoClause) throw Error('SELECT INTO создаёт таблицу. Доступен разбор без запуска.')
  }
  if ('RangeVar' in n && n.RangeVar.schemaname && !schemas.has(n.RangeVar.schemaname)) {
    throw Error('Таблица из схемы «' + n.RangeVar.schemaname + '» может обращаться к внешним данным. Доступен разбор без запуска.')
  }
  if ('FuncCall' in n) {
    const path = names(n.FuncCall.funcname)
    if (volatile.has(path.at(-1)!)) throw Error('Вызов ' + path.join('.') + ' может менять состояние сеанса или возвращать разные значения. Доступен разбор без запуска.')
    checkName(path,counters.has(path.at(-1)!) ? counters : functions,'функции')
    if (path.at(-1) === 'pg_input_is_valid') {
      const arg = n.FuncCall.args?.[1]
      const name = arg && 'A_Const' in arg && arg.A_Const.sval?.sval
      if (!name || !types.has(name.toLowerCase())) throw Error('Для проверки ввода укажи имя встроенного типа строковой константой.')
    }
  }
  if ('TypeCast' in n) checkName(names(n.TypeCast.typeName?.names),types,'типа')
  if ('A_Expr' in n && n.A_Expr.name && !n.A_Expr.kind?.includes('BETWEEN')) {
    checkName(names(n.A_Expr.name),operators,'оператора')
  }
  if ('SortBy' in n && n.SortBy.useOp) checkName(names(n.SortBy.useOp),operators,'оператора сортировки')
  for (const [key,item] of Object.entries(value)) {
    if (key === 'lockingClause' || key === 'intoClause') throw Error('Выборка запрашивает блокировку или создаёт таблицу.')
    if (forbidden.has(key)) throw Error(key === 'RangeTableSample'
      ? 'TABLESAMPLE может выбрать разные строки при повторном чтении. Доступен разбор без запуска.'
      : 'Вложенная команда изменяет данные. Доступен разбор без запуска.')
    if (typeof item === 'string' && /__slr_/i.test(item)) throw Error('Имя с началом __slr_ зарезервировано для разбора. Измени его в запросе.')
    inspect(item)
  }
}

// Inspect the actual classes resolved by this session, on the same snapshot
// as the trace. CASE keeps the entire measurement, including WITH clauses,
// in an unselected scalar subquery on refusal. A read-only transaction alone
// cannot prevent a user view from calling a volatile function.
export function guardTrace(text:string, relations:Set<string>) {
  const match = ' OPERATOR(pg_catalog.=) '
  const sources = [...relations].map(rel => "(pg_catalog.to_regclass(E'" +
    rel.replaceAll('\\','\\\\').replaceAll("'","''") + "')::pg_catalog.oid)")
  const guard = sources.length ? `
    WHEN NOT (
      WITH RECURSIVE objects(oid) AS (
        VALUES ${sources.join(',')}
        UNION
        SELECT i.inhrelid FROM pg_catalog.pg_inherits i JOIN objects o ON i.inhparent${match}o.oid
      )
      SELECT pg_catalog.bool_and(c.oid IS NOT NULL AND pg_catalog.has_table_privilege(c.oid,'SELECT')
        AND (ns.nspname${match}'pg_catalog' OR ns.nspname${match}'information_schema' OR (
          (c.relkind${match}'r' OR c.relkind${match}'p') AND NOT c.relrowsecurity AND NOT EXISTS (
            SELECT FROM pg_catalog.pg_attribute a JOIN pg_catalog.pg_type t ON t.oid${match}a.atttypid
            WHERE a.attrelid${match}c.oid AND NOT a.attisdropped AND
              (a.attgenerated${match}'v' OR NOT (t.typnamespace${match}'pg_catalog'::pg_catalog.regnamespace))
          )
        ))) FROM objects o LEFT JOIN pg_catalog.pg_class c ON c.oid${match}o.oid
        LEFT JOIN pg_catalog.pg_namespace ns ON ns.oid${match}c.relnamespace
    ) THEN '[{"step":-2}]'::pg_catalog.json` : ''
  return `SELECT * FROM pg_catalog.json_to_recordset(
    CASE WHEN NOT ((pg_catalog.current_schemas(true))[1]${match}'pg_catalog')
      THEN '[{"step":-1}]'::pg_catalog.json ${guard}
    ELSE (SELECT pg_catalog.json_agg(packet) FROM (${text}) AS packet)
    END
  ) AS trace(step pg_catalog.int4,total pg_catalog.int8,names pg_catalog.text,part pg_catalog.int4,payload pg_catalog.text)
  ORDER BY step,part`
}
