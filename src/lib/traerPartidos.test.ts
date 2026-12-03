/**
 * Test de «Traer todos» del servidor del club (3/12/2026).
 * Ejecutar:  node --experimental-strip-types src/lib/traerPartidos.test.ts
 *
 * En un aparato conectado al club, al abrir el inicio (y con el botón «Traer
 * todos» de «Partidos del club») se traen solos los partidos del servidor que
 * aquí no están, y se ponen al día las copias de SOLO MIRAR que se han quedado
 * viejas. Se vigila:
 *   1. La regla (`decidirTraer`): traer / actualizar / no tocar.
 *   2. Lo que apunta ESTE aparato o tiene algo apuntado aquí NO se toca nunca.
 *   3. Guardar lo bajado no deja colarse una pasada de subida en medio (que lo
 *      subiría como si fuera de aquí).
 *   4. Apagado (filial, juvenil) no hace nada; textos en es/en/it.
 */
import { readFileSync } from "node:fs";
import type { Partido } from "./db.ts";
import { registerHooks } from "node:module";
registerHooks({
  resolve(especificador, contexto, siguiente) {
    if (especificador.startsWith(".") && !/\.[cm]?[jt]sx?$/.test(especificador)) {
      try { return siguiente(`${especificador}.ts`, contexto); } catch { /* tal cual */ }
    }
    return siguiente(especificador, contexto);
  },
});
const { decidirTraer, MotorSubida } = await import("./colaSubida.ts");
type FichaSubida = import("./colaSubida.ts").FichaSubida;

let fallos = 0;
function ok(cond: boolean, msg: string) {
  if (cond) { console.log(`  ✅ ${msg}`); return; }
  fallos += 1;
  console.log(`  ❌ ${msg}`);
}
function igual(a: unknown, b: unknown, msg: string) {
  const s = JSON.stringify(a) === JSON.stringify(b);
  ok(s, `${msg}${s ? "" : ` (esperaba ${JSON.stringify(b)}, salió ${JSON.stringify(a)})`}`);
}
const leer = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");

// ── Datos inventados ──
const YO = "a_YO";
const remoto = (id: string, version: number, dueno = "a_OTRO", soyYo = false) =>
  ({ id, version, dueno: { id: dueno, nombre: "iPad banquillo", soy_yo: soyYo } });
const ficha = (id: string, extra: Partial<FichaSubida>): FichaSubida =>
  ({ id, estado: "ajeno", subidoActualizado: 1000, version: 3, intentos: 0, proximoIntento: 0, ...extra });
const opts = { yo: YO, excluir: new Set(["demo_partido_1"]) };
const d = (...a: Parameters<typeof decidirTraer>) => { const r = decidirTraer(...a); return `${r.decision}:${r.motivo}`; };

console.log("── 1 · Traer lo que aquí no está ──");
{
  igual(d(remoto("p_1", 4), undefined, undefined, opts), "traer:no_esta", "no está aquí y lo apunta otro → traer");
  igual(d(remoto("p_1", 4), undefined, undefined, { ...opts, borradosAqui: new Set(["p_1"]) }),
    "nada:borrado_aqui", "automático: lo borrado aquí a propósito no vuelve solo");
  igual(d(remoto("p_1", 4), undefined, undefined, { ...opts, borradosAqui: undefined }),
    "traer:no_esta", "con el botón (sin lista de borrados) sí vuelve");
  igual(d(remoto("demo_partido_1", 4), undefined, undefined, opts), "nada:excluido", "el partido de ejemplo de la demo, nunca");
  igual(d(remoto("../malo", 4), undefined, undefined, opts), "nada:id", "un id raro, nunca");
}

console.log("── 2 · Lo que apunta este aparato no se toca ──");
{
  igual(d(remoto("p_2", 9, YO, true), undefined, undefined, opts), "nada:mio", "el servidor dice «soy yo» (aunque aquí no esté)");
  igual(d(remoto("p_2", 9, YO, false), { actualizado: 1000 }, ficha("p_2", { estado: "subido" }), opts),
    "nada:mio", "el dueño es mi id de aparato");
  igual(d(remoto("p_2", 9, "a_VIEJO"), { actualizado: 1000 }, ficha("p_2", { estado: "subido", subidoPor: "a_VIEJO" }), opts),
    "nada:mio", "el dueño es mi llave de antes de volver a conectar");
  igual(d(remoto("p_2", 9), { actualizado: 1000 }, ficha("p_2", { estado: "subido" }), opts),
    "nada:no_ajeno", "aquí está subido (era mío y ahora lo tiene otro): no se pisa");
  for (const e of ["pendiente", "subiendo", "error", "omitido"] as const) {
    igual(d(remoto("p_2", 9), { actualizado: 1000 }, ficha("p_2", { estado: e }), opts), "nada:no_ajeno", `ficha «${e}»: no se toca`);
  }
  igual(d(remoto("p_2", 9), { actualizado: 1000 }, undefined, opts),
    "nada:sin_ficha", "aquí hay uno con ese id que nunca se subió ni se bajó: no se toca");
}

console.log("── 3 · Copias de solo mirar ──");
{
  igual(d(remoto("p_3", 5), { actualizado: 1000 }, ficha("p_3", { version: 3 }), opts),
    "actualizar:mas_nuevo", "solo mirar, sin tocar y el servidor va por delante → actualizar");
  igual(d(remoto("p_3", 3), { actualizado: 1000 }, ficha("p_3", { version: 3 }), opts), "nada:al_dia", "misma versión → nada");
  igual(d(remoto("p_3", 2), { actualizado: 1000 }, ficha("p_3", { version: 3 }), opts), "nada:al_dia", "aquí más nueva (lista vieja) → nada");
  igual(d(remoto("p_3", 5), { actualizado: 2000 }, ficha("p_3", { version: 3 }), opts),
    "nada:cambios_aqui", "con algo cambiado aquí desde que se bajó → no se pisa");
  igual(d(remoto("p_3", 5), { actualizado: 1000 }, ficha("p_3", { version: 3, subidoActualizado: undefined }), opts),
    "nada:cambios_aqui", "sin saber qué se bajó → lo seguro: no tocar");
}

console.log("── 4 · Guardar lo bajado sin que una subida se cuele en medio ──");
{
  const partidos = new Map<string, Partido>();
  const fichas = new Map<string, FichaSubida>();
  const puts: string[] = [];
  const motor = new MotorSubida({
    almacen: {
      claves: async () => [...partidos.values()].map((p) => ({ id: p.id, actualizado: p.actualizado })),
      leerPartido: async (id) => partidos.get(id),
      fichas: async () => [...fichas.values()],
      guardarFicha: async (f) => { fichas.set(f.id, { ...f }); },
      borrarFicha: async (id) => { fichas.delete(id); },
    },
    fetch: async (url, init) => {
      if ((init?.method ?? "GET") === "PUT") puts.push(url);
      return new Response(JSON.stringify({ version: 1 }), { status: 201 });
    },
    sesion: () => ({ token: "t", club: "pulso", aparato: { id: YO, nombre: "Mac" }, url: "https://srv.test", el: 0 }),
    alPerderSesion: () => {},
    cliente: "pulso", version: "x",
  });
  await motor.asegurarCargada();
  const base = JSON.parse(leer("../../public/_demo_partido.json")) as Partido;
  let pasadaEnMedio: Promise<unknown> | null = null;
  await motor.enExclusiva(async () => {
    partidos.set("p_4", { ...base, id: "p_4", actualizado: 1000 });
    // Justo aquí, con el partido guardado y aún sin ficha, salta el reloj de subida.
    pasadaEnMedio = motor.pasada();
    await new Promise((r) => setTimeout(r, 5));
    await motor.marcarBajado("p_4", 1000, 7, { id: "a_OTRO", nombre: "iPad" }, false);
  });
  await pasadaEnMedio;
  await new Promise((r) => setTimeout(r, 5));
  igual(puts, [], "ninguna subida del partido traído");
  igual([motor.fichas.get("p_4")?.estado, motor.fichas.get("p_4")?.version], ["ajeno", 7], "queda de SOLO MIRAR, con la versión del servidor");
  // Y la cola sigue viva después: lo que es de aquí sí sube.
  partidos.set("p_5", { ...base, id: "p_5", actualizado: 2000 });
  await motor.pasada();
  igual(puts, ["https://srv.test/v1/partidos/p_5"], "después, un partido de aquí sube como siempre");
}

console.log("── 5 · Dónde actúa ──");
{
  const sv = leer("./servidor.ts");
  ok(/export function traerTodos[\s\S]*?if \(!SERVIDOR_ACTIVO \|\| !estado\.sesion\) return Promise\.resolve\(null\);/.test(sv),
    "servidor apagado (filial, juvenil) o aparato sin conectar: no hace nada");
  ok(/navigator\.onLine === false\) return Promise\.resolve\(null\)/.test(sv), "sin red, el automático ni lo intenta");
  ok(/m\.enExclusiva\([\s\S]*?decidir\(\{ \.\.\.r, version \}\)[\s\S]*?marcarBajado\([^)]*, false\)/.test(sv),
    "se vuelve a decidir justo antes de guardar, y queda como «solo mirar»");
  const sc = leer("../components/ServidorClub.tsx");
  ok(/traerTodos\(\{ auto: true \}\)/.test(sc), "el inicio lo lanza solo (automático)");
  ok(sc.includes("data-club-traer-todos") && /traerTodos\(\)/.test(sc), "botón «Traer todos» en «Partidos del club»");
  ok(leer("../app/page.tsx").includes("anotarBorrado(id)"), "borrar un partido lo apunta para no traerlo solo");
  const i18n = leer("./i18n.ts");
  for (const k of ["sv_traer_todos", "sv_traer_hecho", "sv_traer_nada", "sv_traer_fallos"]) {
    const l = i18n.match(new RegExp(`\\n  ${k}: \\{([^\\n]*)\\},`))?.[1] ?? "";
    ok(/\bes: "/.test(l) && /\ben: "/.test(l) && /\bit: "/.test(l), `${k}: en es, en e it`);
  }
  const hecho = i18n.match(/\n  sv_traer_hecho: \{([^\n]*)\},/)?.[1] ?? "";
  igual((hecho.match(/\{traidos\}/g) ?? []).length + (hecho.match(/\{actualizados\}/g) ?? []).length, 6,
    "sv_traer_hecho lleva {traidos} y {actualizados} en los tres idiomas");
}

console.log(fallos ? `\n❌ ${fallos} fallo(s)` : "\n✅ Todo bien");
process.exit(fallos ? 1 : 0);
