/**
 * Resumen por partes (lib/porParte.ts, 30/11/2026).
 * Ejecutar:  node --experimental-strip-types src/lib/porParte.test.ts
 *
 * Comprueba, con un partido inventado:
 *   · «Total» devuelve el partido tal cual (la vista de siempre no cambia).
 *   · Cada parte cuenta solo lo suyo y 1T + 2T = Total en cada bloque que
 *     enseña el resumen (disparos nuestros y del rival, pérdidas,
 *     recuperaciones, divididos, faltas, tarjetas, tiempos muertos, minutos,
 *     incorporaciones del portero rival, goles/asistencias/+−).
 *   · El portero que encaja un gol de la 2ª parte es el que estaba en pista
 *     entonces aunque el cambio fuera en la 1ª.
 *   · Las opciones del selector: solo partes jugadas, prórroga solo si hubo.
 *
 * Y, si se le da un partido REAL exportado del crono en la variable
 * `CRONO_PARTIDO_REAL` (ruta a su .json), repite la suma 1T + 2T (+ PR) =
 * Total sobre él. No escribe ningún nombre (el repositorio es público).
 */
import type { Partido, Evento, ParteId } from "./db";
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
const {
  partidoDeParte, opcionesFiltroParte, partesDelFiltro, resumenIndividual, incorporacionesDeParte,
} = await import("./porParte.ts");

let fallos = 0;
function ok(cond: boolean, msg: string) {
  if (cond) { console.log(`  ✅ ${msg}`); return; }
  console.log(`  ❌ ${msg}`); fallos += 1;
}

const PORTEROS = new Set(["REYES", "MORA"]);
const esPortero = (n: string) => PORTEROS.has(n);
const cero = () => ({ "1T": { inter: 0, rival: 0 }, "2T": { inter: 0, rival: 0 }, PR1: { inter: 0, rival: 0 }, PR2: { inter: 0, rival: 0 } });

let ts = 1000;
function ev(parcial: Record<string, unknown> & { tipo: Evento["tipo"]; parte: ParteId; segundosParte: number }): Evento {
  return {
    id: (parcial.id as string) ?? `e${ts}`,
    segundosPartido: parcial.segundosParte,
    timestampReal: ts++,
    marcador: { inter: 0, rival: 0 },
    ...parcial,
  } as unknown as Evento;
}
function tiempo(nombre: string, t1: number, t2: number) {
  return {
    nombre, totalSegundos: t1 + t2, porParte: { "1T": t1, "2T": t2, PR1: 0, PR2: 0 },
    segTurnoActual: null, turnoStart: null, ultimaSalida: null,
    segDescansoActual: null, descansoStart: null, segTurnoUltimo: null,
  };
}

const eventos: Evento[] = [
  // 1ª parte
  ev({ tipo: "disparo", parte: "1T", segundosParte: 30, equipo: "INTER", jugador: "A", resultado: "PUERTA" }),
  ev({ tipo: "disparo", parte: "1T", segundosParte: 40, equipo: "INTER", jugador: "B", resultado: "FUERA" }),
  ev({ tipo: "disparo", parte: "1T", segundosParte: 50, equipo: "RIVAL", resultado: "PUERTA" }),
  ev({ tipo: "accion_individual", parte: "1T", segundosParte: 60, jugador: "A", accion: "robos" }),
  ev({ tipo: "accion_individual", parte: "1T", segundosParte: 70, jugador: "C", accion: "pnf" }),
  ev({ tipo: "gol", parte: "1T", segundosParte: 100, equipo: "INTER", goleador: "A", asistente: "B" }),
  ev({ tipo: "falta", parte: "1T", segundosParte: 200, equipo: "INTER", jugador: "C" }),
  ev({ tipo: "amarilla", parte: "1T", segundosParte: 210, equipo: "RIVAL" }),
  ev({ tipo: "incorporacion_rival", parte: "1T", segundosParte: 300, conDisparo: true }),
  ev({ tipo: "cambio", parte: "1T", segundosParte: 600, entra: "MORA", sale: "REYES" }),
  ev({ tipo: "cambio", parte: "1T", segundosParte: 610, entra: "E", sale: "D" }),
  // 2ª parte
  ev({ tipo: "disparo", parte: "2T", segundosParte: 20, equipo: "INTER", jugador: "E", resultado: "BLOQUEADO" }),
  ev({ tipo: "disparo", parte: "2T", segundosParte: 25, equipo: "RIVAL", resultado: "PALO" }),
  ev({ tipo: "gol", parte: "2T", segundosParte: 90, equipo: "RIVAL" }),
  ev({ tipo: "accion_individual", parte: "2T", segundosParte: 95, jugador: "B", accion: "cortes" }),
  ev({ tipo: "accion_individual", parte: "2T", segundosParte: 96, jugador: "B", accion: "pf" }),
  ev({ tipo: "falta", parte: "2T", segundosParte: 120, equipo: "RIVAL" }),
  ev({ tipo: "tiempo_muerto", parte: "2T", segundosParte: 130, equipo: "INTER" }),
  ev({ tipo: "incorporacion_rival", parte: "2T", segundosParte: 140, conDisparo: false }),
  ev({ tipo: "incorporacion_rival", parte: "2T", segundosParte: 150, conDisparo: true }),
];

const partido = {
  id: "t", estado: "finalizado", modo: "directo",
  config: {
    rival: "RIVAL FC", fecha: "2026-11-29", hora: "12:00", lugar: "X", competicion: "LIGA",
    local: true, partido_id: "T", convocados: ["REYES", "MORA", "A", "B", "C", "D", "E"],
    pista_inicial: { portero: "REYES", pista1: "A", pista2: "B", pista3: "C", pista4: "D" },
    duracionParte: { "1T": 1200, "2T": 1200, PR1: 0, PR2: 0 },
    permiteTanda: false, direccionInter1T: "der",
  },
  cronometro: { parteActual: "2T", segundosParte: 1200, ultimoStart: null },
  enPista: [], tiempos: {
    REYES: tiempo("REYES", 600, 0), MORA: tiempo("MORA", 600, 1200),
    A: tiempo("A", 1200, 1000), D: tiempo("D", 610, 0), E: tiempo("E", 590, 1200),
  },
  marcador: { inter: 1, rival: 1 },
  stats: { faltas: cero(), amarillas: cero(), tiemposMuerto: cero() },
  eventos, acciones: { porJugador: {} },
  disparosRival: { puerta: 0, fuera: 0, palo: 0, bloqueado: 0 },
  incorporacionesRival: { total: 3, conDisparo: 2, sinDisparo: 1 },
  tanda: { activa: false, tiros: [{ id: "x", orden: 1, equipo: "INTER", tirador: "A", resultado: "GOL" }], marcador: { inter: 1, rival: 0 } },
  actualizado: 0,
} as unknown as Partido;

// Los agregados «guardados», como los dejaría el motor en vivo.
const { reconstruirAgregados } = await import("./reconstruir.ts");
const guardado = { ...partido, ...(() => { const r = reconstruirAgregados(partido, esPortero); return { acciones: r.acciones, disparosRival: r.disparosRival, stats: r.stats }; })() };

/** Suma de cada número que enseña el resumen, para comparar partes y total. */
function numeros(p: Partido): Record<string, number> {
  const out: Record<string, number> = {};
  const sum = (k: string, v: number) => { out[k] = (out[k] ?? 0) + (v || 0); };
  for (const [n, c] of Object.entries(p.acciones.porJugador)) {
    for (const [k, v] of Object.entries(c)) sum(`acc.${n}.${k}`, v as number);
  }
  for (const [k, v] of Object.entries(p.disparosRival)) sum(`riv.${k}`, v);
  for (const bloque of ["faltas", "amarillas", "tiemposMuerto"] as const) {
    for (const parte of Object.keys(p.stats[bloque]) as ParteId[]) {
      sum(`${bloque}.inter`, p.stats[bloque][parte].inter);
      sum(`${bloque}.rival`, p.stats[bloque][parte].rival);
    }
  }
  for (const [n, t] of Object.entries(p.tiempos)) sum(`min.${n}`, t.totalSegundos);
  sum("inc.total", p.incorporacionesRival?.total ?? 0);
  sum("inc.con", p.incorporacionesRival?.conDisparo ?? 0);
  sum("eventos", p.eventos.length);
  for (const [n, r] of Object.entries(resumenIndividual(p))) {
    for (const [k, v] of Object.entries(r)) sum(`ind.${n}.${k}`, v);
  }
  return out;
}

function comprobarSuma(p: Partido, etiqueta: string, esP: (n: string) => boolean) {
  const partes = partesDelFiltro(p, "TOTAL");
  const total = numeros(partidoDeParte(p, "TOTAL", esP));
  // Para el +/- individual de una parte se usa resumenIndividual con el filtro
  // sobre el partido entero (es lo que hace la página).
  const suma: Record<string, number> = {};
  for (const parte of partes) {
    const v = partidoDeParte(p, parte, esP);
    const n = numeros({ ...v, eventos: v.eventos } as Partido);
    // numeros() recalcula el +/- sobre los eventos de la parte; lo sustituimos
    // por el bueno (pista seguida desde el principio).
    for (const k of Object.keys(n)) if (k.startsWith("ind.")) delete n[k];
    for (const [jug, r] of Object.entries(resumenIndividual(p, parte))) {
      for (const [k, val] of Object.entries(r)) n[`ind.${jug}.${k}`] = (n[`ind.${jug}.${k}`] ?? 0) + val;
    }
    for (const [k, val] of Object.entries(n)) suma[k] = (suma[k] ?? 0) + val;
  }
  const claves = new Set([...Object.keys(total), ...Object.keys(suma)]);
  // Los minutos van en segundos con decimales: se comparan al segundo, que es
  // lo que se ve (mm:ss). Lo demás, exacto.
  const distintas = [...claves].filter((k) => k.startsWith("min.")
    ? Math.abs((total[k] ?? 0) - (suma[k] ?? 0)) >= 0.5
    : (total[k] ?? 0) !== (suma[k] ?? 0));
  // Sin nombres en la salida (el partido real lleva la plantilla de verdad):
  // solo el dato que falla.
  const anonimo = (k: string) => k.replace(/^(acc|min|ind)\.[^.]+/, "$1.<jugador>");
  ok(distintas.length === 0,
    `${etiqueta}: ${partes.join(" + ")} = Total en los ${claves.size} números del resumen`
    + (distintas.length ? ` (distintos: ${distintas.slice(0, 8).map(anonimo).join(", ")})` : ""));
  return total;
}

console.log("\nporParte — partido inventado");
ok(partidoDeParte(guardado, "TOTAL", esPortero) === guardado, "«Total» devuelve el mismo partido (nada cambia)");
ok(JSON.stringify(opcionesFiltroParte(guardado)) === JSON.stringify(["TOTAL", "1T", "2T"]), "opciones: Total, 1T, 2T (sin prórroga)");
const conPr = { ...guardado, config: { ...guardado.config!, duracionParte: { "1T": 1200, "2T": 1200, PR1: 300, PR2: 300 } } };
ok(JSON.stringify(opcionesFiltroParte(conPr)) === JSON.stringify(["TOTAL", "1T", "2T", "PR1", "PR2"]), "con prórroga: también PR1 y PR2");
const unaParte = { ...guardado, config: { ...guardado.config!, duracionParte: { "1T": 1200, "2T": 0, PR1: 0, PR2: 0 } } };
ok(opcionesFiltroParte(unaParte).length === 0, "con una sola parte jugada no hay selector");

const p1 = partidoDeParte(guardado, "1T", esPortero);
const p2 = partidoDeParte(guardado, "2T", esPortero);
ok(p1.acciones.porJugador.A?.dpp === 2 && (p2.acciones.porJugador.A?.dpp ?? 0) === 0,
  "disparos a puerta de A: 2 en la 1T (disparo + gol), 0 en la 2T");
ok(p2.acciones.porJugador.E?.dpb === 1 && (p1.acciones.porJugador.E?.dpb ?? 0) === 0, "bloqueado de E solo en la 2T");
ok(p1.disparosRival.puerta === 1 && p2.disparosRival.puerta === 1 && p2.disparosRival.palo === 1,
  "disparos del rival por parte (el gol de la 2T cuenta a puerta)");
ok((p1.acciones.porJugador.REYES?.paradas ?? 0) === 1 && (p2.acciones.porJugador.MORA?.golesEncajados ?? 0) === 1
  && (p2.acciones.porJugador.REYES?.golesEncajados ?? 0) === 0,
  "el gol de la 2T lo encaja MORA (entró en la 1T), no REYES");
ok(p1.stats.faltas["1T"].inter === 1 && p1.stats.faltas["2T"].rival === 0 && p2.stats.faltas["2T"].rival === 1,
  "faltas: cada parte solo las suyas");
ok(p2.stats.tiemposMuerto["2T"].inter === 1 && p1.stats.tiemposMuerto["2T"].inter === 0, "tiempo muerto solo en la 2T");
ok(p1.tiempos.A.totalSegundos === 1200 && p2.tiempos.A.totalSegundos === 1000 && p2.tiempos.A.porParte["1T"] === 0,
  "minutos: los de esa parte");
ok(p1.incorporacionesRival?.total === 1 && p2.incorporacionesRival?.total === 2 && p2.incorporacionesRival?.conDisparo === 1,
  "incorporaciones del portero rival por parte");
ok(incorporacionesDeParte(guardado, "2T").sin === 1, "incorporacionesDeParte cuenta las sin disparo");
ok(p1.tanda.tiros.length === 0 && guardado.tanda.tiros.length === 1, "la tanda solo sale en el total (y no se toca el partido)");
ok(p1.eventos.every((e) => e.parte === "1T") && p1.eventos.length === 11, "eventos: solo los de la parte");
ok(p1.marcador.inter === 1 && p1.marcador.rival === 1 && p1.estado === "finalizado", "cabecera (resultado, estado) sin tocar");
const i1 = resumenIndividual(guardado, "1T"), i2 = resumenIndividual(guardado, "2T");
ok(i1.A.goles === 1 && i1.B.asistencias === 1 && i1.D.gf === 1 && (i2.D.gc ?? 0) === 0 && i2.E.gc === 1,
  "goles, asistencias y +/− de la parte con la pista de ese momento");
comprobarSuma(guardado, "inventado", esPortero);

// ── El informe PDF por partes (construirInforme con `soloParte`) ──────────
const { construirInforme } = await import("./informe.ts");
type Inf = NonNullable<ReturnType<typeof construirInforme>>;
/** Todos los números sumables del informe: equipo, jugadores, porteros,
 *  quintetos, cuartetos, goles por jugada y resultado. */
function numerosInforme(i: Inf): Record<string, number> {
  const out: Record<string, number> = {};
  const sum = (k: string, v: number) => { out[k] = (out[k] ?? 0) + (v || 0); };
  sum("gf", i.cabecera.gf); sum("gc", i.cabecera.gc); sum("duracion", Math.round(i.cabecera.duracionTotal));
  for (const lado of ["nosotros", "rival"] as const) {
    for (const [k, v] of Object.entries(i[lado])) sum(`${lado}.${k}`, v as number);
  }
  [...i.jugadores, ...i.porteros].forEach((x, n) => {
    for (const k of ["goles", "asistencias", "aPuerta", "fuera", "palo", "bloqueados", "disparos", "robos",
      "cortes", "perdidas", "divididosGanados", "divididosPerdidos", "amarillas", "rojas", "faltas",
      "gfPista", "gcPista", "paradas", "golesEncajados"] as const) sum(`j.${x.nombre}.${k}`, x[k]);
    sum(`j.${x.nombre}.seg`, Math.round(x.segundos));
    void n;
  });
  for (const q of i.quintetos) { const c = q.jugadores.join("|"); sum(`q.${c}.gf`, q.gf); sum(`q.${c}.gc`, q.gc); sum(`q.${c}.seg`, Math.round(q.segundos)); }
  for (const q of i.cuartetos) { const c = q.jugadores.join("|"); sum(`c.${c}.gf`, q.gf); sum(`c.${c}.gc`, q.gc); sum(`c.${c}.seg`, Math.round(q.segundos)); }
  for (const g of i.golesPorJugada) { sum(`jug.${g.jugada}.n`, g.nuestros); sum(`jug.${g.jugada}.r`, g.rival); }
  return out;
}
function comprobarInforme(p: Partido, etiqueta: string, roster: { nombre: string; dorsal: string; posicion: string }[]) {
  const ctx = { nombreCorto: "NOS", roster };
  const total = numerosInforme(construirInforme(p, ctx)!);
  const partes = partesDelFiltro(p, "TOTAL");
  const suma: Record<string, number> = {};
  for (const parte of partes) {
    for (const [k, v] of Object.entries(numerosInforme(construirInforme(p, ctx, parte)!))) suma[k] = (suma[k] ?? 0) + v;
  }
  const claves = new Set([...Object.keys(total), ...Object.keys(suma)]);
  // Segundos redondeados por parte: ±1 s por parte de tolerancia.
  const distintas = [...claves].filter((k) => /seg$|duracion/.test(k)
    ? Math.abs((total[k] ?? 0) - (suma[k] ?? 0)) > partes.length
    : (total[k] ?? 0) !== (suma[k] ?? 0));
  const anonimo = (k: string) => k.replace(/^(j|q|c)\.[^.]+/, "$1.<jugadores>");
  ok(distintas.length === 0,
    `informe ${etiqueta}: ${partes.join(" + ")} = Total en los ${claves.size} números del PDF`
    + (distintas.length ? ` (distintos: ${distintas.slice(0, 8).map(anonimo).join(", ")})` : ""));
}

console.log("\ninforme por partes — partido inventado");
const guardadoConReloj = { ...guardado, cronometro: { ...guardado.cronometro, segundosGuardadosPorParte: { "1T": 1200, "2T": 1200 } } } as Partido;
const rosterInv = guardado.config!.convocados.map((nombre, i) => ({ nombre, dorsal: String(i + 1), posicion: PORTEROS.has(nombre) ? "PORTERO" : "CAMPO" }));
const ctxInv = { nombreCorto: "NOS", roster: rosterInv };
const f1 = construirInforme(guardadoConReloj, ctxInv, "1T")!, f2 = construirInforme(guardadoConReloj, ctxInv, "2T")!;
ok(f1.cabecera.gf === 1 && f1.cabecera.gc === 0 && f2.cabecera.gf === 0 && f2.cabecera.gc === 1, "resultado de cada parte (1-0 y 0-1)");
ok(f2.goles[0]?.marcador === "1-1", "el gol de la 2T lleva el marcador del partido (1-1), no el de la parte");
ok(f1.tanda === null && f1.cabecera.duracionTotal === 1200, "parte: sin tanda y con su duración");
ok(f2.porteros.find((x) => x.nombre === "MORA")?.golesEncajados === 1, "el gol de la 2T lo encaja MORA también en el informe");
comprobarInforme(guardadoConReloj, "inventado", rosterInv);

// ── Rotaciones (duración de cada turno) y marcas del cronograma ──────────
const { turnosDeRotacion, marcasLineaTiempo } = await import("./informe.ts");
const infT = construirInforme(guardadoConReloj, ctxInv)!;
const tA = turnosDeRotacion([{ desde: 0, hasta: 1500 }, { desde: 1800, hasta: 2400 }], infT);
ok(tA.length === 3 && tA[0].dura === 1200 && tA[1].parte === "2T" && tA[1].entra === 0 && tA[1].dura === 300
  && tA[2].entra === 600 && tA[2].dura === 600,
  "turnos: un periodo que cruza el descanso son dos; duración y minuto de entrada de la parte");
ok(turnosDeRotacion([{ desde: 100, hasta: 100.4 }], infT).length === 0, "turnos: los trocitos de menos de 1 s no cuentan");
function comprobarMarcas(p: Partido, etiqueta: string, roster: { nombre: string; dorsal: string; posicion: string }[]) {
  const i = construirInforme(p, { nombreCorto: "NOS", roster })!;
  const m = marcasLineaTiempo(p);
  const cuenta = (carril: string, nuestro: boolean) => m.filter((x) => x.carril === carril && x.nuestro === nuestro).length;
  const golesInf = { nos: i.goles.filter((g) => g.nuestro).length, riv: i.goles.filter((g) => !g.nuestro).length };
  const okTodo = cuenta("gol", true) === golesInf.nos && cuenta("gol", false) === golesInf.riv
    && cuenta("gol", true) + cuenta("disparo", true) === i.nosotros.disparos
    && cuenta("gol", false) + cuenta("disparo", false) === i.rival.disparos
    && cuenta("falta", true) === i.nosotros.faltas && cuenta("falta", false) === i.rival.faltas
    && cuenta("tarjeta", true) === i.nosotros.amarillas + i.nosotros.rojas
    && cuenta("tarjeta", false) === i.rival.amarillas + i.rival.rojas
    && cuenta("tm", true) === i.nosotros.tiemposMuerto && cuenta("tm", false) === i.rival.tiemposMuerto;
  ok(okTodo, `cronograma ${etiqueta}: goles, disparos, faltas, tarjetas y tiempos muertos = los del informe`
    + ` (${m.length} marcas)`);
  // Partir en turnos no pierde tiempo: suman lo mismo que sus periodos en pista.
  const turnosOk = i.rotaciones.every((r) =>
    Math.abs(turnosDeRotacion(r.tramos, i).reduce((s2, x) => s2 + x.dura, 0)
      - r.tramos.reduce((s2, x) => s2 + (x.hasta - x.desde), 0)) <= r.tramos.length + 1);
  ok(turnosOk, `rotaciones ${etiqueta}: los turnos de cada jugador suman lo mismo que sus periodos en pista`);
}
comprobarMarcas(guardadoConReloj, "inventado", rosterInv);

// ── Partido real (opcional) ──────────────────────────────────────────────
const ruta = process.env.CRONO_PARTIDO_REAL;
if (ruta) {
  console.log("\nporParte — partido real (CRONO_PARTIDO_REAL)");
  const real = JSON.parse(readFileSync(ruta, "utf8")) as Partido;
  // Sin roster: se toma por portero a quien empieza en portería o lo releva
  // (basta para atribuir paradas y goles encajados igual en total y partes).
  const porteros = new Set<string>([real.config!.pista_inicial.portero]);
  for (const e of real.eventos) {
    if (e.tipo === "cambio" && porteros.has(e.sale) && e.entra) porteros.add(e.entra);
  }
  const esP = (n: string) => porteros.has(n);
  // El «Total» es lo GUARDADO; las partes, lo recontado. Que cuadren dice que
  // lo guardado sale de los eventos y que nada se pierde al partir.
  const total = comprobarSuma(real, "real", esP);
  const dispNos = Object.entries(total).filter(([k]) => /^acc\..*\.(dpp|dpa|dpf|dpb)$/.test(k)).reduce((s, [, v]) => s + v, 0);
  const porParte = partesDelFiltro(real, "TOTAL").map((parte) => {
    const v = partidoDeParte(real, parte, esP);
    const nos = Object.values(v.acciones.porJugador).reduce((s, c) => s + (c.dpp || 0) + (c.dpa || 0) + (c.dpf || 0) + (c.dpb || 0), 0);
    const riv = v.disparosRival.puerta + v.disparosRival.palo + v.disparosRival.fuera + v.disparosRival.bloqueado;
    return `${parte}: ${nos}-${riv}`;
  });
  // El informe, con la plantilla deducida de los porteros de arriba.
  const rosterReal = (real.config!.convocados ?? []).map((nombre) => ({ nombre, dorsal: "", posicion: esP(nombre) ? "PORTERO" : "CAMPO" }));
  comprobarInforme(real, "real", rosterReal);
  comprobarMarcas(real, "real", rosterReal);
  const rivT = real.disparosRival.puerta + real.disparosRival.palo + real.disparosRival.fuera + real.disparosRival.bloqueado;
  console.log(`     disparos (nos-rival) → ${porParte.join(" · ")} · Total: ${dispNos}-${rivT}`);
}

console.log(fallos ? `\n❌ ${fallos} fallo(s)` : "\n✅ porParte: todo bien");
process.exit(fallos ? 1 : 0);
