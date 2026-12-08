/** Ninguna pantalla puede llamar «INTER» a otro club (8/12/2026, alta de prueba de Robledal):
 *  el nombre sale siempre de CLIENTE.nombreCorto, no de «demo ? nombre : "INTER"». */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

let fallos = 0;
for (const f of ["../app/partido/page.tsx", "../app/resumen/page.tsx"]) {
  const txt = readFileSync(fileURLToPath(new URL(f, import.meta.url)), "utf8");
  const malas = txt.split("\n").filter((l) => /\?[^:]*:\s*"(INTER|I)"/.test(l) && /CLIENTE/.test(l));
  if (malas.length || />\s*INTER\s*</.test(txt)) { fallos++; console.error("✗", f, malas); }
  else console.log("✓", f);
}
process.exit(fallos ? 1 : 0);
