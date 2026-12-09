/**
 * Otros clubes no ven el nombre de Arkaitz (decisión suya, 9/12/2026).
 * Ejecutar:  node --experimental-strip-types --no-warnings src/lib/sinNombreArkaitzEnOtrosClubes.test.ts
 *
 * Inter, filial y juvenil siguen EXACTAMENTE igual (regla de oro); el resto
 * (la demo y los clubes nuevos) ni «pregunta a Arkaitz» ni la autoría.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const leer = (f: string) => readFileSync(fileURLToPath(new URL(f, import.meta.url)), "utf8");
let fallos = 0;
function ok(c: boolean, m: string) { if (c) console.log("  ✅", m); else { fallos++; console.error("  ❌", m); } }

const clientes = leer("./clientes.ts");
ok(/ES_DEL_INTER: boolean = \["inter", "filial", "juvenil"\]\.includes\(CLIENTE\.id\)/.test(clientes),
  "ES_DEL_INTER = inter, filial y juvenil (y nada más)");

const i18n = leer("./i18n.ts");
const bloque = (clave: string) => i18n.match(new RegExp(`${clave}: \\{[^}]*\\}`))?.[0] ?? "";
ok(/Arkaitz/.test(bloque("login_olvidada")), "Inter: «pregunta a Arkaitz» sigue igual");
const club = bloque("login_olvidada_club");
ok(club !== "" && !/Arkaitz|Sisniega/.test(club), "otros clubes: el aviso de contraseña no lleva su nombre");
ok(/es:/.test(club) && /en:/.test(club) && /it:/.test(club), "otros clubes: aviso en es, en e it");

// Cada sitio que pinta el aviso o la autoría decide por ES_DEL_INTER.
for (const f of ["../components/AuthGate.tsx", "../components/PantallaVacia.tsx"]) {
  const txt = leer(f);
  ok(!/t\("login_olvidada"\)/.test(txt) && /ES_DEL_INTER \? "login_olvidada" : "login_olvidada_club"/.test(txt), `${f}: aviso según el club`);
}
const inf = leer("../components/InformeCompleto.tsx");
ok(/ES_DEL_INTER && <>.*ic_pie_origen/.test(inf.replace(/\n\s*/g, " ")), "informe: la autoría solo en los cronos del Inter");
ok(/origen: ES_DEL_INTER \? ORIGEN : ""/.test(leer("./marca.ts")), "marca: origen vacío fuera del Inter");

// Ningún texto que VE el usuario (cadenas, no comentarios) nombra a Arkaitz fuera de esas claves.
const permitidas = new Set(["login_olvidada", "ic_pie_origen"]);
for (const m of i18n.matchAll(/^\s{2}(\w+): (?:\{[^\n]*|\{\n(?:[^\n]*\n)*?\s{2}\},?)$/gm)) {
  if (/Arkaitz|Sisniega/.test(m[0]) && !permitidas.has(m[1])) { fallos++; console.error("  ❌ nombre en", m[1]); }
}
process.exit(fallos ? 1 : 0);
