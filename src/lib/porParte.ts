/**
 * porParte.ts — El resumen del partido visto por partes (30/11/2026).
 *
 * Pedido de Arkaitz (29/11/2026): «cuando acaba el partido, de todo lo que
 * vemos, poder ver el total, primera parte y segunda. Porque en disparos, por
 * ejemplo, solo veo el total». La pantalla de resumen saca casi todo de los
 * AGREGADOS del partido (`acciones.porJugador`, `disparosRival`,
 * `incorporacionesRival`), que solo guardan el total. Cada EVENTO, en cambio,
 * lleva su `parte`, así que lo de una parte se vuelve a contar desde los
 * eventos con las mismas reglas que el motor en vivo (reconstruir.ts).
 *
 *   · «TOTAL» devuelve el partido TAL CUAL: la vista de siempre no cambia ni
 *     un número.
 *   · Una parte devuelve una copia «vista» del partido: sus eventos, sus
 *     agregados recontados, los minutos de esa parte y las incorporaciones
 *     del portero rival de esa parte. La tanda de penaltis no es de ninguna
 *     parte: solo sale en el total.
 *
 * No escribe nada ni cambia el JSON guardado: es solo para enseñar.
 * Módulo PURO (sin React ni Dexie) para poder probarlo con
 * `node --experimental-strip-types src/lib/porParte.test.ts`.
 */
import type { Partido, ParteId } from "./db";
import { reconstruirAgregados } from "./reconstruir";

export type FiltroParte = "TOTAL" | ParteId;

const PARTES: ParteId[] = ["1T", "2T", "PR1", "PR2"];

/** Partes que se han jugado (las que tienen duración): PR1/PR2 solo si hubo
 *  prórroga. */
export function partesJugadas(p: Pick<Partido, "config">): ParteId[] {
  const d = p.config?.duracionParte;
  return d ? PARTES.filter((x) => (d[x] ?? 0) > 0) : [];
}

/** Opciones del selector: Total + cada parte jugada. Con una sola parte
 *  jugada no hay nada que elegir y no se ofrece selector (lista vacía). */
export function opcionesFiltroParte(p: Pick<Partido, "config">): FiltroParte[] {
  const ps = partesJugadas(p);
  return ps.length > 1 ? ["TOTAL", ...ps] : [];
}

/** Las partes que se enseñan con el filtro puesto. */
export function partesDelFiltro(p: Pick<Partido, "config">, f: FiltroParte): ParteId[] {
  return f === "TOTAL" ? partesJugadas(p) : [f];
}

/** Incorporaciones del portero rival en una parte, desde sus eventos. */
export function incorporacionesDeParte(p: Pick<Partido, "eventos">, parte: ParteId) {
  let con = 0, sin = 0;
  for (const e of p.eventos) {
    if (e.tipo !== "incorporacion_rival" || e.parte !== parte) continue;
    if (e.conDisparo) con += 1; else sin += 1;
  }
  return { con, sin };
}

/**
 * El partido «visto» con el filtro: TOTAL = el mismo objeto; una parte = una
 * copia con sus eventos, sus agregados, sus minutos y sus incorporaciones.
 * `marcador`, `config`, `cronometro`, `enPista`, `estado` se dejan como están
 * (son del partido, no de la parte: la cabecera sigue enseñando el resultado
 * final).
 */
export function partidoDeParte(
  partido: Partido,
  filtro: FiltroParte,
  esPortero: (nombre: string) => boolean,
): Partido {
  if (filtro === "TOTAL") return partido;
  const parte = filtro;
  const re = reconstruirAgregados(partido, esPortero, parte);

  const tiempos: Partido["tiempos"] = {};
  for (const [n, t] of Object.entries(partido.tiempos ?? {})) {
    const seg = t.porParte?.[parte] ?? 0;
    tiempos[n] = {
      ...t,
      totalSegundos: seg,
      porParte: { "1T": 0, "2T": 0, PR1: 0, PR2: 0, [parte]: seg },
    };
  }

  // Partidos de antes del desglose (20/8/2026) solo tienen el total de las
  // incorporaciones, sin eventos: en una parte no se puede saber → nada.
  const hayEventosInc = partido.eventos.some((e) => e.tipo === "incorporacion_rival");
  let incorporacionesRival = partido.incorporacionesRival;
  if (hayEventosInc) {
    const { con, sin } = incorporacionesDeParte(partido, parte);
    incorporacionesRival = { total: con + sin, conDisparo: con, sinDisparo: sin };
  } else if ((partido.incorporacionesRival?.total ?? 0) > 0) {
    incorporacionesRival = undefined;
  }

  return {
    ...partido,
    eventos: partido.eventos.filter((e) => e.parte === parte),
    tiempos,
    stats: re.stats,
    acciones: re.acciones,
    disparosRival: re.disparosRival,
    incorporacionesRival,
    tanda: { ...partido.tanda, tiros: [] },
  };
}

/** Resultado de una parte (goles de esa parte, con las reglas del motor en
 *  vivo: los penaltis/10 m/FSB enlazados a su gol no cuentan dos veces). */
export function marcadorDeParte(
  partido: Partido, parte: ParteId, esPortero: (nombre: string) => boolean,
): { inter: number; rival: number } {
  return reconstruirAgregados(partido, esPortero, parte).marcador;
}

/** Goles, asistencias y +/- (goles a favor y en contra vividos en pista) por
 *  jugador. Recorre TODOS los eventos para saber quién estaba en pista, pero
 *  solo cuenta los goles de la parte elegida. (Antes vivía dentro de la página
 *  de resumen como `calcularResumenIndividual`; mismas reglas.) */
export function resumenIndividual(partido: Partido, filtro: FiltroParte = "TOTAL") {
  const cfg = partido.config!;
  const pi = cfg.pista_inicial;
  const pista = new Set<string>([pi.portero, pi.pista1, pi.pista2, pi.pista3, pi.pista4]);

  type Reg = { gf: number; gc: number; goles: number; asistencias: number };
  const reg: Record<string, Reg> = {};
  for (const n of cfg.convocados) reg[n] = { gf: 0, gc: 0, goles: 0, asistencias: 0 };

  const eventosOrden = [...partido.eventos].sort(
    (a, b) => (a.timestampReal || 0) - (b.timestampReal || 0)
  );
  for (const ev of eventosOrden) {
    if (ev.tipo === "cambio") {
      pista.delete(ev.sale);
      pista.add(ev.entra);
    } else if (ev.tipo === "gol") {
      if (filtro !== "TOTAL" && ev.parte !== filtro) continue;
      for (const n of pista) {
        if (!reg[n]) continue;
        if (ev.equipo === "INTER") reg[n].gf += 1;
        else reg[n].gc += 1;
      }
      if (ev.equipo === "INTER") {
        if (ev.goleador && reg[ev.goleador]) reg[ev.goleador].goles += 1;
        if (ev.asistente && reg[ev.asistente]) reg[ev.asistente].asistencias += 1;
      }
    }
  }
  return reg;
}
