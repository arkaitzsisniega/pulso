/**
 * competiciones.ts — La lista de competiciones que se eligen en el crono.
 *
 * Una sola lista para «Nuevo partido» (los dos aspectos) y para «Editar datos
 * del partido» (25/11/2026): así no puede pasar que en una pantalla esté
 * «Amistoso» y en otra no. Los presets de cada una (duración de las partes,
 * tanda) siguen en `PRESETS_COMPETICION` de db.ts.
 *
 * Sin Dexie ni React: la importan también los tests de node.
 */
export const COMPETICIONES = [
  "LIGA", "COPA_REY", "COPA_ESPANA", "COPA_MUNDO", "COPA_MADRID", "AMISTOSO", "PLAYOFF", "SUPERCOPA",
] as const;

/** Las competiciones propias de un club (7/12/2026): código → nombre que se ve.
 *  El código es lo que se guarda en el partido; la liga del club es siempre LIGA. */
export type CompeticionesClub = Record<string, string>;

/** La lista que se elige: la del club si tiene la suya; si no, la de siempre. */
export function listaCompeticiones(club?: CompeticionesClub): string[] {
  return club ? Object.keys(club) : [...COMPETICIONES];
}

/** ¿Se juega a eliminatoria (prórroga y tanda)? Para los códigos que no tienen
 *  preset: copas, supercopas y playoffs, sí; lo demás, como la liga. Es solo el
 *  valor de salida: en la pantalla se cambia. */
export function esEliminatoria(codigo: string): boolean {
  return /^(COPA|SUPERCOPA|PLAY_?OFF|CUP|SUPERCUP|COPPA|SUPERCOPPA)(_|$)|_(CUP|PLAY_?OFFS?)$/.test(codigo);
}

/** Las opciones del desplegable para un partido YA guardado: la lista de
 *  siempre y, si el partido trae otra (importado, de una versión vieja), esa
 *  también, para que el desplegable no la cambie sin que nadie la toque. */
export function opcionesCompeticion(actual: string | undefined | null, club?: CompeticionesClub): string[] {
  const lista = listaCompeticiones(club);
  const a = String(actual ?? "").trim();
  if (a && !lista.includes(a)) lista.push(a);
  return lista;
}
