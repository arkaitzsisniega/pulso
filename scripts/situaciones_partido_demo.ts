/**
 * situaciones_partido_demo.ts — Expulsiones y portero-jugador en el partido de
 * ejemplo de la demo (30/11/2026).
 *
 * Por qué: el informe y los totales tienen una parte de SITUACIONES (disparos con
 * portero-jugador y con cada expulsión, y CUÁNDO pasó), pero el partido de
 * ejemplo (`public/_demo_partido.json`, CD SERENO 5-3, todo inventado) no tenía
 * ni una, así que quien abría la demo veía esa parte vacía. Arkaitz decidió el
 * 30/11 ponerlas en la demo pública.
 *
 * Lo que se añade (todo inventado y coherente con el partido):
 *   · 2.ª parte 7:50 — roja al #7 del rival. Jugamos con uno más 2 minutos
 *     (no marcamos en ese rato). Es la que se ve en la barra del directo de las
 *     capturas (minuto 8:47).
 *   · 2.ª parte 11:09 — roja a ORTEGA, nuestro, que estaba en pista. Sale sin
 *     que entre nadie (4 en pista) y a los 2 minutos entra CALVO, que es quien
 *     entraba por él en el partido original. La falta que CALVO hizo en ese rato
 *     pasa a un compañero que sí estaba en pista.
 *   · 2.ª parte 13:30 — el rival saca portero-jugador (va perdiendo 5-2) hasta el
 *     final; su gol del 15:05 llega con él, así que ese gol pasa a «4x5»
 *     (siempre desde nuestro lado).
 * Nuestro portero-jugador NO se pone: íbamos ganando, y «si vamos ganando nunca
 * lo sacamos» (Arkaitz, 26/11).
 *
 * Los agregados (marcador, faltas, tarjetas, minutos) salen de los eventos con
 * `reconstruirAgregados` y `recomputarMinutos`, igual que en el editor.
 *
 * Uso (una sola vez: si el partido ya tiene rojas o portero-jugador, no hace nada):
 *   node scripts/situaciones_partido_demo.ts
 */
import { readFileSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import type { Partido, Evento } from "../src/lib/db";

registerHooks({
  resolve(esp, ctx, sig) {
    if (esp.startsWith(".") && !/\.[cm]?[jt]sx?$/.test(esp)) {
      try { return sig(`${esp}.ts`, ctx); } catch { /* tal cual */ }
    }
    return sig(esp, ctx);
  },
});
const { reconstruirAgregados, recomputarMinutos } = await import("../src/lib/reconstruir.ts");
const { ROSTER_DEMO } = await import("../src/lib/roster.ts");

const RAIZ = new URL("..", import.meta.url).pathname;
const RUTA = `${RAIZ}public/_demo_partido.json`;
const orig = JSON.parse(readFileSync(RUTA, "utf8")) as Partido;
const esPortero = (n: string) => ROSTER_DEMO.some((j) => j.nombre === n && j.posicion === "PORTERO");

if (orig.eventos.some((e) => e.tipo === "roja" || e.tipo === "portero_jugador")) {
  console.log("El partido de ejemplo ya tiene expulsiones o portero-jugador: no toco nada.");
  process.exit(0);
}

// ── Lo inventado ───────────────────────────────────────────────────────────
const ROJA_RIVAL = { seg: 470.0, dorsal: "#7" };
const ROJA_NUESTRA = { jugador: "ORTEGA", entra: "CALVO" };   // en su cambio del 2T
const INFERIORIDAD = 120;                                      // 2 minutos
const PJ_RIVAL = 810.0;
const GOL_CON_PJ = { seg: 905.559, accion: "4x5" };

const abs = (e: Evento) => e.segundosParte + (e.parte === "2T" ? 1200 : 0);
const clonar = <X,>(x: X): X => JSON.parse(JSON.stringify(x));
const p = clonar(orig);
let n = 0;

/** Un evento nuevo en la 2.ª parte con el marcador y la hora de lo de antes. */
function evento(seg: number, campos: Record<string, unknown>): Evento {
  const antes = p.eventos.filter((e) => abs(e) <= 1200 + seg).sort((a, b) => abs(a) - abs(b));
  const ref = antes[antes.length - 1];
  return {
    id: `sit${String(++n).padStart(2, "0")}${Math.round(seg * 1000).toString(36)}`,
    parte: "2T", segundosParte: seg, segundosPartido: seg,
    timestampReal: ref.timestampReal + Math.round((1200 + seg - abs(ref)) * 1000),
    marcador: { ...ref.marcador },
    ...campos,
  } as unknown as Evento;
}

/** Quién está en pista justo después del segundo absoluto `t`. */
function pistaEn(t: number): string[] {
  const ini = p.config.pista_inicial;
  let pista = [ini.portero, ini.pista1, ini.pista2, ini.pista3, ini.pista4];
  for (const e of [...p.eventos].sort((a, b) => abs(a) - abs(b))) {
    if (abs(e) > t) break;
    if (e.tipo !== "cambio") continue;
    if (e.entra === "") pista = pista.filter((x) => x !== e.sale);
    else if (e.sale === "") pista = [...pista, e.entra];
    else pista = pista.map((x) => (x === e.sale ? e.entra : x));
  }
  return pista;
}

// 1) Roja al rival.
p.eventos.push(evento(ROJA_RIVAL.seg, { tipo: "roja", equipo: "RIVAL", jugador: ROJA_RIVAL.dorsal }));

// 2) Roja nuestra: su cambio pasa a «sale sin que entre nadie» y el que entraba
//    lo hace a los 2 minutos.
const cambio = p.eventos.find((e) => e.tipo === "cambio" && e.parte === "2T"
  && e.sale === ROJA_NUESTRA.jugador && e.entra === ROJA_NUESTRA.entra);
if (!cambio || cambio.tipo !== "cambio") throw new Error("no encuentro el cambio de ORTEGA por CALVO");
const tRoja = cambio.segundosParte;
const tVuelta = tRoja + INFERIORIDAD;
const golRivalEnMedio = p.eventos.some((e) => e.tipo === "gol" && e.equipo === "RIVAL"
  && abs(e) > 1200 + tRoja && abs(e) < 1200 + tVuelta);
if (golRivalEnMedio) throw new Error("el rival marca durante la inferioridad: cambiar el momento");
const roja = evento(tRoja - 0.5, { tipo: "roja", equipo: "INTER", jugador: ROJA_NUESTRA.jugador });
p.eventos.push(roja);
cambio.entra = "";
p.eventos.push(evento(tVuelta, { tipo: "cambio", sale: "", entra: ROJA_NUESTRA.entra }));
// Lo que hizo el que entraba en esos 2 minutos, a un compañero que sí estaba.
const CAMPOS = ["jugador", "goleador", "asistente", "receptor"] as const;
for (const e of p.eventos) {
  const t = abs(e);
  if (t <= 1200 + tRoja || t >= 1200 + tVuelta || e.tipo === "cambio") continue;
  const r = e as unknown as Record<string, unknown>;
  for (const c of CAMPOS) {
    if (r[c] !== ROJA_NUESTRA.entra) continue;
    const otro = pistaEn(t).find((x) => !esPortero(x));
    console.log(`  · ${e.tipo} del ${Math.floor((t - 1200) / 60)}:${String(Math.floor((t - 1200) % 60)).padStart(2, "0")}: ${ROJA_NUESTRA.entra} → ${otro}`);
    r[c] = otro;
  }
}
// El expulsado no puede volver a salir en nada.
const despues = p.eventos.filter((e) => abs(e) > 1200 + tRoja && JSON.stringify(e).includes(`"${ROJA_NUESTRA.jugador}"`));
if (despues.length) throw new Error(`${ROJA_NUESTRA.jugador} sale después de su roja: ${despues.map((e) => e.id)}`);

// 3) Portero-jugador del rival hasta el final, y su gol con él.
p.eventos.push(evento(PJ_RIVAL, { tipo: "portero_jugador", equipo: "RIVAL", estado: "inicio" }));
const gol = p.eventos.find((e) => e.tipo === "gol" && e.equipo === "RIVAL" && e.parte === "2T"
  && Math.abs(e.segundosParte - GOL_CON_PJ.seg) < 1);
if (!gol || gol.tipo !== "gol") throw new Error("no encuentro el gol del rival del 15:05");
gol.accion = GOL_CON_PJ.accion;

// ── Agregados y comprobaciones ──────────────────────────────────────────────
let partido = reconstruirAgregados(p, esPortero);
partido.tiempos = recomputarMinutos(partido);
partido.enPista = pistaEn(2400 + 1);

if (partido.marcador.inter !== orig.marcador.inter || partido.marcador.rival !== orig.marcador.rival) {
  throw new Error(`el marcador ha cambiado: ${partido.marcador.inter}-${partido.marcador.rival}`);
}
for (let t = 0; t < 2400; t += 1) {
  const en = pistaEn(t + 0.001).length;
  const debe = t >= 1200 + tRoja && t < 1200 + tVuelta ? 4 : 5;
  if (en !== debe) throw new Error(`en el segundo ${t} hay ${en} en pista (deberían ser ${debe})`);
}
const ordenado = Object.fromEntries(Object.keys(orig).map((k) => [k, (partido as unknown as Record<string, unknown>)[k]]));
writeFileSync(RUTA, JSON.stringify(ordenado, null, 2) + "\n");
const cuenta = (tipo: string) => partido.eventos.filter((e) => e.tipo === tipo).length;
console.log(`Partido demo con situaciones: ${partido.marcador.inter}-${partido.marcador.rival}, `
  + `${partido.eventos.length} eventos (${cuenta("roja")} rojas, ${cuenta("portero_jugador")} portero-jugador).`);
