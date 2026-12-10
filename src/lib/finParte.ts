/**
 * finParte.ts — Dónde acaba de verdad cada parte (10/12/2026).
 *
 * Fallo (8/12): una parte que se cierra ANTES de tiempo (vídeo cortado, cierre
 * a mano) salía en rotaciones, cuartetos y cronograma con la duración de la
 * CONFIGURACIÓN (20:00) como final, porque `finDeParte` solo miraba
 * `config.duracionParte`. El último turno de cada jugador se alargaba hasta
 * 20:00 y los minutos salían inflados.
 *
 * El momento real de cierre ya está guardado: `cronometro.segundosGuardadosPorParte`
 * (parte abandonada) o `cronometro.segundosParte` (la parte en curso al acabar).
 * Regla: si consta y es MENOR que la duración configurada (más una tolerancia
 * de unos segundos, para no tocar partes que acaban normal), el final es ese
 * momento, sin bajar nunca del último evento de la parte. Si no consta, o la
 * parte acabó completa, la duración configurada (como siempre).
 *
 * Módulo PURO. No cambia ningún dato guardado.
 */
import type { Partido } from "./db";

/** Segundos de margen: una parte con el reloj en 19:58 sigue siendo «completa». */
export const TOLERANCIA_FIN_SEG = 5;

function n(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}

export function finDeParte(p: Partido, parte: string): number {
  const conf = n((p.config?.duracionParte as Record<string, number> | undefined)?.[parte]);
  let ultimoEvento = 0;
  for (const e of p.eventos ?? []) {
    if (e.parte === parte) ultimoEvento = Math.max(ultimoEvento, n((e as { segundosParte?: number }).segundosParte));
  }
  if (!(conf > 0)) return ultimoEvento;

  const cron = p.cronometro as { parteActual?: string; segundosParte?: number;
    segundosGuardadosPorParte?: Record<string, number> } | undefined;
  let real = n(cron?.segundosGuardadosPorParte?.[parte]);
  if (!real && cron?.parteActual === parte) real = n(cron.segundosParte);

  if (real > 0 && real < conf - TOLERANCIA_FIN_SEG) return Math.max(real, ultimoEvento);
  return conf;
}
