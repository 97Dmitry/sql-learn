import type {Cell, Grid} from '../../../shared/sql'

function encode(value: Cell, csv: boolean) {
  if (value === null) return '\\N'
  // Spreadsheet applications can execute formulas even inside quoted CSV fields.
  const risky = /^[\s\u0000-\u001f]*[=+\-@＠＝＋－]/.test(value) && !/^-?\d+(\.\d+)?$/.test(value)
  const s = risky ? "'" + value : value
  return csv || /["\t\r\n]/.test(s) || s === '\\N' ? '"' + s.replaceAll('"', '""') + '"' : s
}

export function exportText(grid: Grid, csv: boolean) {
  const rows = [grid.columns.map(c => c.name), ...grid.rows]
  return rows.map(r => r.map(v => encode(v, csv)).join(csv ? ',' : '\t')).join('\r\n')
}
