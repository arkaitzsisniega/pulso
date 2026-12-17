/**
 * Test de la hoja de tiradores del crono (17/12/2026).
 * Ejecutar:  node --experimental-strip-types src/lib/hojaTiradores.test.ts
 *
 * Sin red ni navegador: un fetch de mentira que se porta como
 * `GET /v1/hojas/tiradores` del servidor del club y un almacén en memoria.
 *   1. SOLO el Inter lleva el botón (filial, juvenil, demo y clubes nuevos NO,
 *      aunque tengan servidor de partidos), y la pantalla lo cuelga de ahí.
 *   2. Qué hoja es la de este partido (id, jornada, rival; la otra vuelta no).
 *   3. Sincronizar: baja lo nuevo, no repite lo ya guardado, cambia lo cambiado,
 *      quita lo que el servidor ya no tiene… y SIN RED no toca nada (se ve la
 *      guardada).
 *   4. Un fichero que no es PNG no se guarda.
 *   5. Abrir/cerrar la hoja no toca el partido ni el tiempo: el componente no
 *      importa el store ni la base de partidos, su estado es local, va en un
 *      portal encima (el crono no se desmonta) y un toque la cierra.
 *   6. «sin hoja»: botón desactivado que no abre nada.
 */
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
const { hojaActiva, elegirHoja, sincronizarHojas } = await import("./hojaTiradores.ts");
type HojaServidor = import("./hojaTiradores.ts").HojaServidor;
type HojaGuardada = import("./hojaTiradores.ts").HojaGuardada;

let fallos = 0;
function ok(cond: boolean, msg: string) {
  if (cond) console.log(`  ✅ ${msg}`);
  else { fallos++; console.log(`  ❌ ${msg}`); }
}
const raiz = new URL("../../", import.meta.url);
const leer = (r: string) => readFileSync(new URL(r, raiz), "utf8");

// ── 1. Solo el Inter ──────────────────────────────────────────────────────
console.log("Solo el crono del Inter lleva el botón:");
ok(hojaActiva("inter", true), "inter con servidor: sí");
ok(!hojaActiva("inter", false), "inter sin servidor (sin llave): no");
for (const id of ["filial", "juvenil", "pulso", "alta-robledal", "demo", ""]) {
  ok(!hojaActiva(id, true), `${id || "(vacío)"}: no, ni con servidor de partidos`);
}
const cl = leer("src/lib/clientes.ts");
ok(/HOJA_TIRADORES_ACTIVA: boolean = hojaActiva\(CLIENTE_ID, SERVIDOR_ACTIVO\)/.test(cl), "clientes.ts: la constante sale de hojaActiva");
const comp = leer("src/components/HojaTiradores.tsx");
ok(/HOJA_TIRADORES_ACTIVA \? <BotonInterno \{\.\.\.props\} \/> : null/.test(comp), "el botón devuelve null fuera del Inter");
const sv = leer("src/lib/servidor.ts");
ok(/HOJA_TIRADORES_ACTIVA \? \(estado\.sesion \?\? leerSesionGuardada\(\)\) : null/.test(sv), "servidor.ts: fuera del Inter no se pide nada");
const alm = leer("src/lib/hojaTiradoresAlmacen.ts");
ok(/let base: HojasDB \| null = null;/.test(alm) && !/^const \w+ = new HojasDB/m.test(alm), "la base de hojas se abre al usarla, no al cargar (los demás clubes no la crean)");

// ── 2. Qué hoja es ────────────────────────────────────────────────────────
console.log("Elegir la hoja del partido:");
const h = (clave: string, rival: string, partido_id: string, jornada: string, codigo: string, actualizado = 1): HojaServidor =>
  ({ clave, rival, partido_id, jornada, codigo, sha: "s_" + clave + actualizado, bytes: 10, actualizado });
const lista = [
  h("j16.opa", "O Parrulo", "J16.OPA", "16", "OPA"),
  h("j17.elp", "ElPozo Murcia", "J17.ELP", "17", "ELP"),
  h("j3.opa", "O Parrulo", "J3.OPA", "3", "OPA", 5),
];
ok(elegirHoja(lista, { partido_id: "J16.OPA", rival: "OPA" })?.clave === "j16.opa", "mismo id de partido");
ok(elegirHoja(lista, { partido_id: "j16.opa ", rival: "x" })?.clave === "j16.opa", "el id da igual en mayúsculas y espacios");
ok(elegirHoja(lista, { partido_id: "J16.PARRULO", rival: "O Parrulo" })?.clave === "j16.opa", "misma jornada y mismo rival");
ok(elegirHoja(lista, { partido_id: "J20.OPA", rival: "O Parrulo" }) === null, "el mismo rival de OTRA jornada no vale");
ok(elegirHoja(lista, { partido_id: "AMISTOSO", rival: "Elpozo Murcia" })?.clave === "j17.elp", "amistoso sin jornada: por el nombre del rival");
ok(elegirHoja(lista, { partido_id: "AMISTOSO", rival: "elpozo" })?.clave === "j17.elp", "nombre parecido (uno contiene al otro)");
ok(elegirHoja(lista, { partido_id: "AMISTOSO", rival: "Jaén" }) === null, "otro rival: ninguna");
ok(elegirHoja(lista, { partido_id: "", rival: "" }) === null, "partido sin datos: ninguna");
ok(elegirHoja(lista, { partido_id: "AMISTOSO", rival: "O Parrulo" })?.clave === "j3.opa", "empate de rival: la más reciente");
ok(elegirHoja([], { partido_id: "J1.X", rival: "X" }) === null, "sin hojas: ninguna");
ok(elegirHoja([h("a", "Ál", "J1.AL", "1", "AL")], { partido_id: "J2.AL", rival: "Ál" }) === null, "jornadas distintas aunque coincida el código");

// ── 3. Sincronizar ────────────────────────────────────────────────────────
console.log("Sincronizar con el servidor:");
const PNG = (n: number) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, n, n]).buffer;
function servidorFalso(estado: { hojas: HojaServidor[]; sinRed?: boolean; codigo?: number; malo?: boolean; pedidos: string[] }) {
  return async (url: string, init?: RequestInit): Promise<Response> => {
    estado.pedidos.push(url.replace("https://s.test", ""));
    if (estado.sinRed) throw new TypeError("Failed to fetch");
    const auth = (init?.headers as Record<string, string>)?.Authorization;
    if (auth !== "Bearer TOK") return new Response("{}", { status: 401 });
    if (estado.codigo) return new Response("{}", { status: estado.codigo });
    if (url.endsWith("/v1/hojas/tiradores")) return new Response(JSON.stringify({ hojas: estado.hojas }), { status: 200 });
    const clave = decodeURIComponent(url.split("/").pop()!.replace(/\.png$/, ""));
    const hoja = estado.hojas.find((x) => x.clave === clave);
    if (!hoja) return new Response("{}", { status: 404 });
    if (estado.malo) return new Response("%PDF-1.4", { status: 200 });
    return new Response(PNG(hoja.actualizado), { status: 200 });
  };
}
function almacenMemoria() {
  const m = new Map<string, HojaGuardada>();
  return {
    m,
    todas: async () => [...m.values()],
    poner: async (x: HojaGuardada) => { m.set(x.clave, x); },
    borrar: async (c: string) => { m.delete(c); },
  };
}
const sesion = { url: "https://s.test", token: "TOK" };
{
  const st = { hojas: lista.slice(0, 2), pedidos: [] as string[] };
  const a = almacenMemoria();
  const r = await sincronizarHojas({ fetch: servidorFalso(st), sesion, almacen: a });
  ok(r.bajadas === 2 && r.borradas === 0 && !r.fallo, "primera vez: baja las 2");
  ok(a.m.size === 2 && new Uint8Array(a.m.get("j16.opa")!.datos)[0] === 0x89, "las guarda con su imagen");
  st.pedidos.length = 0;
  const r2 = await sincronizarHojas({ fetch: servidorFalso(st), sesion, almacen: a });
  ok(r2.bajadas === 0 && st.pedidos.length === 1, "segunda vez: solo pregunta la lista, no repite imágenes");
  st.hojas = [h("j16.opa", "O Parrulo", "J16.OPA", "16", "OPA", 99), lista[1]];
  st.pedidos.length = 0;
  const r3 = await sincronizarHojas({ fetch: servidorFalso(st), sesion, almacen: a });
  ok(r3.bajadas === 1 && st.pedidos.some((p) => p.includes("j16.opa.png")), "una hoja que cambia (otro sha) se vuelve a bajar");
  st.hojas = [lista[1]];
  const r4 = await sincronizarHojas({ fetch: servidorFalso(st), sesion, almacen: a });
  ok(r4.borradas === 1 && !a.m.has("j16.opa") && a.m.has("j17.elp"), "lo que el servidor ya no tiene se quita del iPad");
  // SIN RED: se ve lo guardado
  const antes = [...a.m.keys()].sort().join();
  const r5 = await sincronizarHojas({ fetch: servidorFalso({ ...st, sinRed: true }), sesion, almacen: a });
  ok(r5.fallo === "sin_red" && r5.borradas === 0 && [...a.m.keys()].sort().join() === antes, "SIN RED no borra nada: la guardada sigue ahí");
  ok(elegirHoja([...a.m.values()], { partido_id: "J17.ELP", rival: "ElPozo Murcia" })?.clave === "j17.elp", "sin red, la guardada se elige y se enseña");
  const r6 = await sincronizarHojas({ fetch: servidorFalso({ ...st, codigo: 503 }), sesion, almacen: a });
  ok(r6.fallo === "http_503" && a.m.size === 1, "servidor caído: tampoco borra");
  const r7 = await sincronizarHojas({ fetch: servidorFalso(st), sesion: { url: sesion.url, token: "MALA" }, almacen: a });
  ok(r7.fallo === "sin_llave" && a.m.size === 1, "llave anulada: avisa y no borra");
}
{
  const st = { hojas: [lista[0]], malo: true, pedidos: [] as string[] };
  const a = almacenMemoria();
  const r = await sincronizarHojas({ fetch: servidorFalso(st), sesion, almacen: a });
  ok(r.bajadas === 0 && a.m.size === 0, "lo que no es un PNG no se guarda");
}

// ── 5 y 6. El botón y la hoja ─────────────────────────────────────────────
console.log("Abrir y cerrar la hoja no toca el partido:");
ok(!/from "@\/lib\/(store|db|candado|reloj|acciones)"/.test(comp), "el componente no importa el store, la base de partidos ni el reloj");
ok(!/usePartido|guardarPartido|play\(|pausa\(/.test(comp), "no llama a nada del partido (ni play ni pausa)");
ok(/useState\(false\)/.test(comp) && /setAbierta\(true\)/.test(comp) && /onCerrar=\{\(\) => setAbierta\(false\)\}/.test(comp), "abrir/cerrar es un estado local");
ok(/createPortal\(/.test(comp) && /position: "fixed", inset: 0/.test(comp), "la hoja es una capa encima (portal): el crono sigue montado");
ok(/onClick=\{onCerrar\}/.test(comp), "un toque en cualquier sitio la cierra");
ok(/revokeObjectURL/.test(comp), "libera la imagen al cerrar");
const pg = leer("src/app/partido/page.tsx");
ok(/botonExtra=\{<BotonTiradores partidoId=\{cfg\.partido_id\} rival=\{cfg\.rival\} \/>\}/.test(pg), "la pantalla del partido solo le pasa el id y el rival");
ok(/disabled=\{!hay\}/.test(comp) && /if \(hay\) setAbierta\(true\)/.test(comp), "sin hoja: botón desactivado, no abre nada");
ok(/"sin hoja"/.test(comp), "sin hoja: el botón dice «sin hoja»");
ok(/almacenHojas\.todas\(\)/.test(comp) && !/fetch\(/.test(comp), "la imagen sale de lo guardado en el iPad, no de la red");

console.log(fallos ? `\n❌ ${fallos} fallo(s)` : "\n✅ Todo bien");
process.exit(fallos ? 1 : 0);
