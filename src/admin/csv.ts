// Export CSV sûr : guillemets doublés, et protection contre l'injection de formules (=, +, -, @, tabulation, retour chariot) dans les chaînes.
export const csvCell = (v: string | number | boolean | null | undefined): string => {
  if (v === null || v === undefined) return ''
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : ''
  let t = String(v)
  if (/^[=+\-@\t\r]/.test(t)) t = "'" + t          // une cellule ne doit jamais être interprétée comme une formule par un tableur
  return /[",\n\r;]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t
}
export const toCsv = (rows: (string | number | boolean | null | undefined)[][]): string => rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n'
