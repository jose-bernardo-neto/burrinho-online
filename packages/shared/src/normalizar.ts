/**
 * Normalização de texto partilhada entre servidor e cliente.
 *
 * - A **mesa** só contém A–Z, Ç (quando a sala exige acentos), espaço e hífen.
 * - `dobrar` reduz uma grafia à forma comparável com a mesa.
 * - `formaExata` serve para comparar respostas quando a sala exige acentos.
 */

const LOCALE = 'pt-PT'
const MARCAS_COMBINANTES = /\p{M}/gu
const MARCADOR_CEDILHA = '\u0000'

export const SEPARADORES = [' ', '-'] as const
export const LETRAS_BASE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')

export type ErroLetra = 'LETRA_INVALIDA' | 'SEPARADOR_INVALIDO'

/** Tira espaços das pontas, colapsa espaços internos e remove espaços à volta de hífenes. */
export function limparEspacos(texto: string): string {
  return texto.trim().replace(/\s+/g, ' ').replace(/ ?- ?/g, '-')
}

/**
 * Maiúsculas sem diacríticos. Se `exigirAcentos`, o Ç é preservado (é tecla da mesa);
 * caso contrário vira C.
 */
export function dobrar(texto: string, exigirAcentos: boolean): string {
  const base = limparEspacos(texto).normalize('NFC').toLocaleUpperCase(LOCALE)
  if (!exigirAcentos) {
    return base.normalize('NFD').replace(MARCAS_COMBINANTES, '')
  }
  return base
    .replaceAll('Ç', MARCADOR_CEDILHA)
    .normalize('NFD')
    .replace(MARCAS_COMBINANTES, '')
    .replaceAll(MARCADOR_CEDILHA, 'Ç')
}

/** Maiúsculas com diacríticos preservados (comparação estrita). */
export function formaExata(texto: string): string {
  return limparEspacos(texto).normalize('NFC').toLocaleUpperCase(LOCALE)
}

export function eSeparador(caractere: string): boolean {
  return (SEPARADORES as readonly string[]).includes(caractere)
}

/** Teclas que a mesa aceita na configuração indicada. */
export function teclasPermitidas(exigirAcentos: boolean): string[] {
  return [...LETRAS_BASE, ...(exigirAcentos ? ['Ç'] : []), ...SEPARADORES]
}

/**
 * Verifica se `letra` pode ser acrescentada ao fim de `mesa`.
 * Devolve `null` quando é permitido.
 */
export function validarLetra(
  mesa: string,
  letra: string,
  exigirAcentos: boolean,
): ErroLetra | null {
  if (!teclasPermitidas(exigirAcentos).includes(letra)) return 'LETRA_INVALIDA'
  if (eSeparador(letra)) {
    const ultima = mesa.at(-1)
    if (ultima === undefined || eSeparador(ultima)) return 'SEPARADOR_INVALIDO'
  }
  return null
}
