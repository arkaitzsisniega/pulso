/**
 * Test del icono de la app por cliente (1/12/2026).
 * Ejecutar:  node --experimental-strip-types src/lib/iconos.test.ts
 *
 * Decisión de Arkaitz: el icono de «Añadir a pantalla de inicio» y de la
 * pestaña es el ESCUDO VERDE del Inter SOLO en el crono del Inter; filial,
 * juvenil, la demo y los clubes nuevos llevan el logo de PULSO. (Cambia la
 * regla del 23-25/11, cuando todos llevaban el de PULSO.)
 *
 * - clientes.ts: solo el Inter declara `iconos: "icons-inter"`.
 * - layout.tsx: la carpeta de iconos sale de `CLIENTE.iconos` (por defecto
 *   icons-pulso), no de una ruta fija.
 * - Cada manifest apunta a la carpeta de SU cliente.
 * - Las dos carpetas tienen todos los tamaños, cuadrados y SIN canal alfa
 *   (iOS pinta de negro lo transparente).
 */
import { readFileSync, existsSync } from "node:fs";

let fallos = 0;
function ok(cond: boolean, msg: string) {
  if (cond) console.log(`  ✅ ${msg}`);
  else { fallos++; console.log(`  ❌ ${msg}`); }
}
const raiz = new URL("../../", import.meta.url);
const leer = (r: string) => readFileSync(new URL(r, raiz), "utf8");

const clientes = leer("src/lib/clientes.ts");
const bloque = clientes.slice(clientes.indexOf("const CLIENTES"), clientes.indexOf("const ROSTER_ACTIVO"));
const ids = [...bloque.matchAll(/^  (\w+): \{$/gm)].map((m) => m[1]);

function carpetaDe(id: string): string {
  const desde = bloque.indexOf(`  ${id}: {`);
  const hasta = bloque.indexOf("\n  },", desde);
  const m = bloque.slice(desde, hasta).match(/iconos: "([^"]+)"/);
  return m ? m[1] : "icons-pulso";
}

console.log("Carpeta de iconos de cada cliente:");
ok(ids.length >= 4, `clientes encontrados: ${ids.join(", ")}`);
for (const id of ids) {
  const esperado = id === "inter" ? "icons-inter" : "icons-pulso";
  ok(carpetaDe(id) === esperado, `${id}: ${carpetaDe(id)}`);
}

console.log("El layout usa la carpeta del cliente:");
const layout = leer("src/app/layout.tsx");
ok(layout.includes('const ICONOS = `${BP}/${CLIENTE.iconos ?? "icons-pulso"}`;'),
   "ICONOS = BP + CLIENTE.iconos (por defecto icons-pulso)");
ok(!/\$\{BP\}\/icons-pulso`/.test(layout), "sin ruta fija a icons-pulso");

console.log("Cada manifest con los iconos de su cliente:");
for (const id of ids) {
  const f = `public/manifest${id === "inter" ? "" : `-${id}`}.json`;
  if (!existsSync(new URL(f, raiz))) { ok(false, `${id}: falta ${f}`); continue; }
  const m = JSON.parse(leer(f)) as { icons?: { src: string }[] };
  const srcs = (m.icons ?? []).map((i) => i.src);
  const carpeta = carpetaDe(id);
  ok(srcs.length > 0 && srcs.every((s) => s.startsWith(`./${carpeta}/`)),
     `${id}: los ${srcs.length} iconos de ${f} en ./${carpeta}/`);
}

console.log("Los PNG, cuadrados y opacos:");
function cabecera(ruta: string): { ancho: number; alto: number; tipo: number } | null {
  const u = new URL(ruta, raiz);
  if (!existsSync(u)) return null;
  const b = readFileSync(u);
  return { ancho: b.readUInt32BE(16), alto: b.readUInt32BE(20), tipo: b[25] };
}
const TAMANOS: [string, number][] = [
  ["icon-120", 120], ["icon-152", 152], ["icon-167", 167], ["icon-180", 180],
  ["icon-192", 192], ["icon-512", 512], ["icon-512-maskable", 512],
];
for (const carpeta of ["icons-inter", "icons-pulso"]) {
  for (const [nombre, lado] of TAMANOS) {
    const c = cabecera(`public/${carpeta}/${nombre}.png`);
    ok(!!c && c.ancho === lado && c.alto === lado && c.tipo !== 4 && c.tipo !== 6,
       `${carpeta}/${nombre}.png ${c ? `${c.ancho}×${c.alto} tipo ${c.tipo}` : "NO EXISTE"}`);
  }
}

if (fallos) { console.log(`\n${fallos} fallo(s)`); process.exit(1); }
console.log("\nTodo bien");
