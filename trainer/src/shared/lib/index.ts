export const bytes = (s: string) => new TextEncoder().encode(s).byteLength
export const pad = (n: number) => String(n).padStart(2, '0')
export const searchText = (s: string) => s.toLowerCase().replaceAll('ё', 'е')
export const words = (n: number, forms: [string, string, string]) =>
  forms[n % 100 >= 11 && n % 100 <= 14 ? 2 : n % 10 === 1 ? 0 : n % 10 >= 2 && n % 10 <= 4 ? 1 : 2]
export const rowText = (n: number) => `${n} ${words(n, ['строка', 'строки', 'строк'])}`
export const when = (at: number) => new Date(at).toLocaleString('ru-RU', {
  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
})

export function download(filename: string, text: string, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([text], {type: `${type};charset=utf-8`}))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 5000)
}
