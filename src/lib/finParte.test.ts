/**
 * Final real de una parte cerrada antes de tiempo (lib/finParte.ts, 10/12/2026).
 * Ejecutar:  node --experimental-strip-types src/lib/finParte.test.ts
 *
 * Una parte que se da por terminada con el reloj en 15:00 (no en 20:00) tiene
 * que acabar ahí en rotaciones, cuartetos y cronograma. Una parte que acaba
 * normal (20:00, o 19:58) no cambia nada.
 */
import type { Evento, Partido } from "./db.ts";
import { registerHooks } from "node:module";
registerHooks({
  resolve(especificador, contexto, siguiente) {
    if (especificador.startsWith(".") && !/\.[cm]?[jt]sx?$/.test(especificador)) {
      try { return siguiente(`${especificador}.ts`, contexto); } catch { /* tal cual */ }
    }
    return siguiente(especificador, contexto);
  },
});
const { reconstruirPista, offsetsDeParte } = await import("./informeCompleto.ts");
const { finDeParte } = await import("./finParte.ts");

let fallos = 0;
function igual(a: unknown, b: unknown, msg: string) {
  const c = JSON.stringify(a) === JSON.stringify(b);
  console.log(`  ${c ? "✅" : "❌"} ${msg}${c ? "" : ` (esperaba ${JSON.stringify(b)}, salió ${JSON.stringify(a)})`}`);
  if (!c) fallos += 1;
}

function ev(o: Record<string, unknown>): Evento {
  return { id: String(Math.random()), segundosPartido: o.segundosParte, timestampReal: 1,
    marcador: { inter: 0, rival: 0 }, ...o } as unknown as Evento;
}
function partido(cierre1T: number, cierre2T: number): Partido {
  return {
    id: "t", estado: "finalizado", modo: "video",
    config: {
      duracionParte: { "1T": 1200, "2T": 1200, PR1: 0, PR2: 0 },
      pista_inicial: { portero: "P", pista1: "A", pista2: "B", pista3: "C", pista4: "D" },
    },
    cronometro: { parteActual: "2T", segundosParte: cierre2T, ultimoStart: null,
      segundosGuardadosPorParte: { "1T": cierre1T, "2T": cierre2T, PR1: 0, PR2: 0 } },
    eventos: [
      ev({ tipo: "cambio", parte: "1T", segundosParte: 300, sale: "D", entra: "E" }),
      ev({ tipo: "disparo", parte: "2T", segundosParte: 60, equipo: "INTER", jugador: "A", resultado: "PUERTA" }),
    ],
  } as unknown as Partido;
}

console.log("Parte 1T cerrada a los 15:00 (900 s), 2T normal");
const corta = partido(900, 1200);
igual(finDeParte(corta, "1T"), 900, "fin del 1T = 900, no 1200");
igual(finDeParte(corta, "2T"), 1200, "fin del 2T = 1200");
igual(offsetsDeParte(corta)["2T"], 900, "la 2T empieza en el 900 absoluto");
const rec = reconstruirPista(corta);
igual(rec.intervalos["1T"]["A"], [[0, 900]], "A (sin cambio) acaba en 900, no en 1200");
igual(rec.intervalos["1T"]["E"], [[300, 900]], "E (entra al 300) acaba en 900");
igual(Math.max(...rec.segmentos.filter((s) => s.parte === "1T").map((s) => s.fin)), 900, "último cuarteto del 1T acaba en 900");

console.log("2T cerrada a los 12:00 (la parte en curso, sin guardar)");
const cortaUlt = partido(1200, 720);
cortaUlt.cronometro.segundosGuardadosPorParte = { "1T": 1200, "2T": 0, PR1: 0, PR2: 0 };
igual(finDeParte(cortaUlt, "2T"), 720, "fin del 2T = reloj en curso (720)");
igual(reconstruirPista(cortaUlt).intervalos["2T"]["A"], [[0, 720]], "A acaba en 720");

console.log("Partes que acaban normal: sin cambios");
igual(finDeParte(partido(1200, 1200), "1T"), 1200, "20:00 exacto");
igual(finDeParte(partido(1196, 1200), "1T"), 1200, "19:56 (dentro de la tolerancia) sigue siendo 1200");
const sinDato = partido(0, 0);
sinDato.cronometro = { parteActual: "2T", segundosParte: 0, ultimoStart: null } as never;
igual(finDeParte(sinDato, "1T"), 1200, "sin dato del reloj: la duración configurada");
igual(reconstruirPista(sinDato).intervalos["1T"]["A"], [[0, 1200]], "rotación igual que antes");

console.log("Nunca por debajo del último evento");
const c2 = partido(900, 1200);
c2.eventos.push(ev({ tipo: "disparo", parte: "1T", segundosParte: 950, equipo: "INTER", jugador: "A", resultado: "PUERTA" }));
igual(finDeParte(c2, "1T"), 950, "fin = 950 si hay un evento posterior al cierre guardado");

if (fallos) { console.log(`\n${fallos} fallo(s)`); process.exit(1); }
console.log("\nTodo en verde");
