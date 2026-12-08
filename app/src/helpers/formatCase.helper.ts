export type TextCase = 'upper' | 'lower' | 'capitalize'

export function formatCase(value: string | null | undefined, mode: TextCase = 'capitalize'): string {
  if (!value) return ''
  const text = String(value).trim()
  if (!text) return ''

  if (mode === 'upper') return text.toLocaleUpperCase('pt-PT')
  if (mode === 'lower') return text.toLocaleLowerCase('pt-PT')

  return text
    .toLocaleLowerCase('pt-PT')
    .replace(/\b\p{L}/gu, char => char.toLocaleUpperCase('pt-PT'))
}