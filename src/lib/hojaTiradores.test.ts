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
const { hojaActiva, elegirHoja, sincronizarHojas, ordenadas, abrirCapa, cerrarCapa, capaPresente, CAPA_CERRADA, ESCUDO_MS } = await import("./hojaTiradores.ts");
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
const AHORA = 1_000_000_000_000;
const h = (clave: string, rival: string, partido_id: string, jornada: string, codigo: string, actualizado = AHORA - 1000, fecha = ""): HojaServidor =>
  ({ clave, rival, partido_id, jornada, codigo, fecha, sha: "s_" + clave + actualizado, bytes: 10, actualizado });
const lista = [
  h("j16.opa", "O Parrulo", "J16.OPA", "16", "OPA", AHORA - 1000, "2026-12-20"),
  h("j17.elp", "ElPozo Murcia", "J17.ELP", "17", "ELP"),
  h("j3.opa", "O Parrulo", "J3.OPA", "3", "OPA", AHORA - 5000),
];
ok(elegirHoja(lista, { partido_id: "J16.OPA", rival: "OPA" })?.clave === "j16.opa", "mismo id de partido");
ok(elegirHoja(lista, { partido_id: "j16.opa ", rival: "x" })?.clave === "j16.opa", "el id da igual en mayúsculas y espacios");
ok(elegirHoja(lista, { partido_id: "J16.PARRULO", rival: "O Parrulo" }, AHORA)?.clave === "j16.opa", "misma jornada y mismo rival");
ok(elegirHoja(lista, { partido_id: "J20.OPA", rival: "O Parrulo" }, AHORA) === null, "el mismo rival de OTRA jornada no vale");
ok(elegirHoja(lista, { partido_id: "AMISTOSO", rival: "Elpozo Murcia" }, AHORA)?.clave === "j17.elp", "amistoso sin jornada: por el nombre del rival");
ok(elegirHoja(lista, { partido_id: "AMISTOSO", rival: "elpozo" }, AHORA)?.clave === "j17.elp", "nombre parecido (uno contiene al otro)");
ok(elegirHoja(lista, { partido_id: "AMISTOSO", rival: "Jaén" }, AHORA) === null, "otro rival: ninguna");
ok(elegirHoja(lista, { partido_id: "", rival: "" }) === null, "partido sin datos: ninguna");
ok(elegirHoja(lista, { partido_id: "AMISTOSO", rival: "O Parrulo" }, AHORA)?.clave === "j16.opa" || elegirHoja(lista, { partido_id: "AMISTOSO", rival: "O Parrulo" }, AHORA)?.clave === "j3.opa", "empate de rival: una de las dos, no ninguna");
ok(elegirHoja([], { partido_id: "J1.X", rival: "X" }) === null, "sin hojas: ninguna");
ok(elegirHoja([h("a", "Ál", "J1.AL", "1", "AL")], { partido_id: "J2.AL", rival: "Ál" }, AHORA) === null, "jornadas distintas aunque coincida el código");

console.log("Emparejado por fecha, hojas viejas y lista de elegir:");
ok(elegirHoja(lista, { partido_id: "J16.BARCA", rival: "Barcelona", fecha: "2026-12-20" }, AHORA)?.clave === "j16.opa", "el nombre no coincide pero la FECHA sí: es esa");
ok(elegirHoja(lista, { partido_id: "J16.BARCA", rival: "Barcelona", fecha: "2026-12-21" }, AHORA) === null, "ni nombre ni fecha: ninguna segura (saldrá la lista)");
ok(elegirHoja(lista, { partido_id: "J16.OPA", rival: "O Parrulo", fecha: "2027-02-01" }, AHORA)?.clave === "j16.opa", "mismo id de partido manda sobre la fecha");
ok(elegirHoja([lista[0]], { partido_id: "COPA", rival: "O Parrulo", fecha: "2027-01-10" }, AHORA) === null, "mismo rival pero fecha distinta: es otro partido");
const sinNada = [h("v", "Jaén", "", "", "JAE", AHORA - 40 * 86400000), h("n", "Jaén", "", "", "JAE", AHORA - 3 * 86400000)];
ok(elegirHoja([sinNada[0]], { partido_id: "AMISTOSO", rival: "Jaén" }, AHORA) === null, "sin jornada ni fecha, una hoja de hace 40 días no vale");
ok(elegirHoja(sinNada, { partido_id: "AMISTOSO", rival: "Jaén" }, AHORA)?.clave === "n", "falta jornada: la más reciente");
ok(ordenadas(lista).map((x) => x.clave).join() === "j16.opa,j17.elp,j3.opa", "la lista de elegir: la más reciente arriba");

console.log("La capa: solo «Volver» cierra y con escudo:");
const T = 10_000;
let c = abrirCapa(T);
ok(c.abierta && capaPresente(c, T), "abrir: la capa aparece");
ok(cerrarCapa(c, T + 100) === c && c.abierta, "un «Volver» dentro de los primeros 400 ms (el toque que abrió) no cierra");
const c2 = cerrarCapa(c, T + ESCUDO_MS + 1);
ok(!c2.abierta, "pasado el escudo, «Volver» cierra");
ok(capaPresente(c2, T + ESCUDO_MS + 100), "al cerrar queda el escudo transparente 400 ms: un segundo toque no llega al crono");
ok(!capaPresente(c2, T + 2 * ESCUDO_MS + 2), "pasado el escudo, el crono vuelve a recibir toques");
ok(cerrarCapa(CAPA_CERRADA, T) === CAPA_CERRADA && !capaPresente(CAPA_CERRADA, T), "cerrada de base: no hay capa ni escudo");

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
ok(/useState<EstadoCapa>/.test(comp) && /setCapa\(/.test(comp), "abrir/cerrar es un estado local");
ok(/createPortal\(/.test(comp) && /position: "fixed", inset: 0/.test(comp), "la hoja es una capa encima (portal): el crono sigue montado");
ok(/onClick: pararYAnular/.test(comp) && /e\.stopPropagation\(\)/.test(comp) && /preventDefault/.test(comp), "los toques de la capa se paran: no llegan al crono de debajo");
ok(!/onClick=\{(onCerrar|p\.onVolver)\}\s*\n?\s*style=\{\{\s*position: "fixed"/.test(comp) && /Volver al crono/.test(comp) && /← Volver/.test(comp), "se cierra solo con el botón «Volver», no con un toque cualquiera");
ok(/minHeight: 52/.test(comp) && /fontSize: 22/.test(comp) && /safe-area-inset-top/.test(comp), "el «Volver» es grande y va en su franja, bajo la barra de hora");
ok(/cerrarCapa\(capa, Date\.now\(\)\)/.test(comp) && /abrirCapa\(Date\.now\(\)\)/.test(comp), "usa el escudo de 400 ms al abrir y al cerrar");
ok(/¿De qué rival\?/.test(comp) && /ordenadas\(todas/.test(comp), "sin coincidencia segura: lista para elegir, la más reciente arriba");
ok(/EVENTO_HOJAS/.test(comp) && /visibilitychange/.test(comp) && /EVENTO_HOJAS/.test(sv), "se entera de las hojas bajadas al volver a la app");
ok(/setViendo\(h\)/.test(comp) && !/useEffect\(\(\) => \{[^}]*setViendo\(elegir/.test(comp), "la hoja que se ve es una copia: una descarga por detrás no la cambia ni la reabre");
ok(/revokeObjectURL/.test(comp), "libera la imagen al cerrar");
const pg = leer("src/app/partido/page.tsx");
ok(/<BotonTiradores partidoId=\{cfg\.partido_id\} rival=\{cfg\.rival\} fecha=\{cfg\.fecha\} \/>/.test(pg), "la pantalla del partido solo le pasa el id, el rival y la fecha");
ok(/mirar\.activo && <BotonTiradores flotante/.test(pg) && /mirar\.activo \? undefined/.test(pg), "en «solo mirar» el botón va suelto, fuera de la barra inerte");
ok(/if \(!t\.length\) return;/.test(comp), "sin hoja: no abre nada (y al tocar vuelve a mirar el iPad)");
ok(/"sin hoja"/.test(comp), "sin hoja: el botón dice «sin hoja»");
ok(/almacenHojas\.todas\(\)/.test(comp) && !/fetch\(/.test(comp), "la imagen sale de lo guardado en el iPad, no de la red");

console.log(fallos ? `\n❌ ${fallos} fallo(s)` : "\n✅ Todo bien");
process.exit(fallos ? 1 : 0);
