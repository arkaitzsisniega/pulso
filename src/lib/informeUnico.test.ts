/**
 * El informe único (30/11/2026): lo nuevo de `construirInformeCompleto`.
 * Ejecutar:  node --experimental-strip-types src/lib/informeUnico.test.ts
 *
 * Con el partido de ejemplo de la demo (`public/_demo_partido.json`, nombres
 * inventados) y, si se le da en `CRONO_PARTIDO_REAL`, con un partido real
 * exportado (sin escribir ningún nombre en la salida):
 *   · cada jugador, parte a parte: las partes suman su total, cifra a cifra;
 *   · faltas, tarjetas y tiempos muertos del equipo: el reparto suma;
 *   · «El equipo con cada jugador en pista»: quien jugó todo el partido ve
 *     todos los disparos; nadie ve más de los que hubo;
 *   · «Quién mandó»: tramos y partes suman los disparos del partido;
 *   · quintetos solo si jugó más de un portero;
 *   · rotaciones: una entrada por turno, dentro de su parte.
 */
import type { Partido } from "./db";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
registerHooks({
  resolve(especificador, contexto, siguiente) {
    if (especificador.startsWith(".") && !/\.[cm]?[jt]sx?$/.test(especificador)) {
      try { return siguiente(`${especificador}.ts`, contexto); } catch { /* tal cual */ }
    }
    return siguiente(especificador, contexto);
  },
});
const { construirInformeCompleto, CAMPOS_PARTE } = await import("./informeCompleto.ts");

let fallos = 0;
function ok(cond: boolean, msg: string) {
  if (cond) { console.log(`  ✅ ${msg}`); return; }
  console.log(`  ❌ ${msg}`); fallos += 1;
}

function comprobar(p: Partido, etiqueta: string) {
  console.log(`\ninforme único — ${etiqueta}`);
  // Sin roster: portero = el que sale en portería y quien lo releva.
  const porteros = new Set<string>([p.config!.pista_inicial.portero]);
  for (const e of p.eventos) if (e.tipo === "cambio" && porteros.has(e.sale) && e.entra) porteros.add(e.entra);
  const roster = (p.config!.convocados ?? []).map((nombre, i) => ({
    nombre, dorsal: String(i + 1), posicion: porteros.has(nombre) ? "PORTERO" : "CAMPO",
  }));
  const inf = construirInformeCompleto(p, { nombreCorto: "NOS", nombreLargo: "NOSOTROS", roster })!;

  // 1 · Jugadores parte a parte
  const malJug: string[] = [];
  let conPartes = 0;
  for (const f of inf.jugadores) {
    if (!f.partes) continue;
    conPartes += 1;
    for (const k of CAMPOS_PARTE) {
      const total = k === "seg" ? f.segTotal : (f as unknown as Record<string, number>)[k];
      const suma = f.partes.reduce((a, x) => a + x[k], 0);
      if (Math.abs(total - suma) > (k === "seg" ? 1 : 0)) malJug.push(k);
    }
  }
  ok(conPartes > 0 && malJug.length === 0,
    `jugadores: las partes (${inf.partesCifras.join("/")}) suman el total en ${CAMPOS_PARTE.length} cifras × ${conPartes} jugadores`
    + (malJug.length ? ` (fallan: ${[...new Set(malJug)].join(", ")})` : ""));

  // 2 · Faltas, tarjetas, tiempos muertos
  const e = inf.equipo;
  const repartos = [e.faltas, e.faltasRival, e.amarillas, e.amarillasRival, e.rojas, e.rojasRival, e.tm, e.tmRival];
  ok(repartos.every((r) => r.partes !== null), "faltas, tarjetas y tiempos muertos: el reparto por partes cuadra");
  ok(inf.kpis.faltas.total === e.faltas.total && inf.kpis.faltasRival.total === e.faltasRival.total,
    "las faltas de la cabecera son las de la tabla del equipo");

  // 3 · Con cada jugador en pista
  const nos = inf.quienMando.tiros.filter((x) => x.nuestro).length;
  const riv = inf.quienMando.tiros.length - nos;
  ok(nos === e.dt.total && riv === e.dtRival.total, `quién mandó cuenta los mismos disparos que el equipo (${nos}-${riv})`);
  const entero = inf.enPista.filter((f) => f.portero && f.seg >= 2390);
  ok(entero.length === 0 || entero.every((f) => f.df === nos && f.dc === riv),
    "en pista: el portero que jugó todo ve todos los disparos");
  ok(inf.enPista.every((f) => f.df <= nos && f.dc <= riv && f.dfPuerta <= f.df && f.dcPuerta <= f.dc),
    "en pista: nadie ve más disparos de los que hubo, ni más a puerta que disparos");
  const sumaCampo = inf.enPista.filter((f) => !f.portero).reduce((a, f) => a + f.df, 0);
  ok(sumaCampo <= 4 * nos + 1e-9 && sumaCampo >= 3 * nos,
    "en pista: los de campo suman entre 3 y 4 veces los disparos (hay 4 en pista, o 3 con uno menos)");

  // 4 · Quién mandó
  const q = inf.quienMando;
  const sumT = q.tramos.reduce((a, x) => a + x.nos + x.riv, 0);
  const sumP = q.porParte.reduce((a, x) => a + x.nos + x.riv, 0);
  ok(sumT === q.tiros.length && sumP === q.tiros.length, "quién mandó: tramos de 5' y partes suman todos los disparos");
  ok(q.tramos.every((x) => x.nosPuerta <= x.nos && x.rivPuerta <= x.riv), "quién mandó: a puerta ≤ disparos en cada tramo");
  ok(q.goles.length === inf.goles.length, "quién mandó: todos los goles con su marcador");

  // 5 · Quintetos
  const porterosJugaron = inf.jugadores.filter((f) => f.portero && f.segTotal > 0).length;
  ok((porterosJugaron > 1) === (inf.quintetos !== null),
    `quintetos solo con cambio de portero (jugaron ${porterosJugaron})`);

  // 6 · Rotaciones
  ok(inf.rotaciones.every((r) => r.filas.every((f) => f.entradas.length === f.turnos.length
      && f.entradas.every((x, i) => x >= 0 && x + f.turnos[i] <= 1200 + 300))),
    "rotaciones: una entrada por turno y dentro de su parte");
}

const demo = JSON.parse(readFileSync(new URL("../../public/_demo_partido.json", import.meta.url), "utf8")) as Partido;
comprobar(demo, "partido de ejemplo de la demo");
// Con cambio de portero (inventado sobre el de la demo): ahí SÍ salen quintetos.
{
  const p2 = JSON.parse(JSON.stringify(demo)) as Partido;
  const port = p2.config!.pista_inicial.portero;
  const suplente = p2.config!.convocados.find((x) => x !== port && !Object.values(p2.config!.pista_inicial).includes(x))!;
  p2.eventos.push({ id: "cambio-portero", tipo: "cambio", parte: "2T", segundosParte: 600, segundosPartido: 1800,
    timestampReal: 9e15, marcador: { inter: 0, rival: 0 }, sale: port, entra: suplente } as unknown as Partido["eventos"][number]);
  const roster = p2.config!.convocados.map((nombre, i) => ({ nombre, dorsal: String(i + 1),
    posicion: nombre === port || nombre === suplente ? "PORTERO" : "CAMPO" }));
  // Los minutos del suplente los pone el crono; aquí se le dan para que «jugó».
  p2.tiempos[suplente] = { ...(p2.tiempos[suplente] ?? p2.tiempos[port]), totalSegundos: 600,
    porParte: { "1T": 0, "2T": 600, PR1: 0, PR2: 0 } } as Partido["tiempos"][string];
  const inf2 = construirInformeCompleto(p2, { nombreCorto: "NOS", nombreLargo: "NOSOTROS", roster })!;
  console.log("\ninforme único — con cambio de portero (inventado)");
  ok(inf2.quintetos !== null && inf2.quintetos.length > 0 && inf2.quintetos.every((x) => x.jugadores.length >= 3),
    "con dos porteros salen los quintetos (con el portero dentro)");
  // Desde el 30/11/2026 el partido de la demo tiene una roja nuestra: 2 minutos
  // con uno menos en pista. Esos bloques son los únicos más cortos, y no pasan
  // de los 2:00 de la inferioridad.
  const cortos = (inf2.quintetos ?? []).filter((x) => x.jugadores.length < 4);
  ok(cortos.reduce((a, x) => a + x.segundos, 0) <= 120 + 1,
    "los bloques con uno menos solo caben en los 2:00 de la expulsión");
}
if (process.env.CRONO_PARTIDO_REAL) {
  comprobar(JSON.parse(readFileSync(process.env.CRONO_PARTIDO_REAL, "utf8")) as Partido, "partido real (CRONO_PARTIDO_REAL)");
}

console.log(fallos ? `\n❌ ${fallos} fallo(s)` : "\n✅ Informe único: todo bien");
process.exit(fallos ? 1 : 0);
