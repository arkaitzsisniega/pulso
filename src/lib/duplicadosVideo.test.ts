/**
 * Test de «el mismo partido en directo y en vídeo cuenta una vez» (20/11/2026).
 * Ejecutar:  node --experimental-strip-types src/lib/duplicadosVideo.test.ts
 *
 * Datos INVENTADOS: solo lo que mira la regla (config, modo, actualizado).
 */
import type { Partido } from "./db.ts";
import { mismoPartido, normalizarTexto, quitarDuplicadosVideo } from "./duplicadosVideo.ts";

let fallos = 0;
function ok(cond: boolean, msg: string) {
  if (cond) { console.log(`  ✅ ${msg}`); return; }
  fallos += 1;
  console.log(`  ❌ ${msg}`);
}

function partido(id: string, o: { modo?: "directo" | "video"; pid?: string; fecha: string; rival: string; act: number; comp?: string }): Partido {
  return {
    id, estado: "finalizado", modo: o.modo, actualizado: o.act,
    config: { partido_id: o.pid ?? "", fecha: o.fecha, rival: o.rival, competicion: o.comp ?? "LIGA" } as Partido["config"],
  } as Partido;
}
const ids = (ps: Partido[]) => ps.map((p) => p.id).sort().join(",");

console.log("Normalizar:");
ok(normalizarTexto(" Valdepeñas  FS ") === "valdepenas fs", "sin tildes, sin mayúsculas, espacios fuera");
ok(normalizarTexto("Jaén") === normalizarTexto("JAEN"), "Jaén = JAEN");

console.log("Directo + vídeo con el mismo partido_id:");
{
  const d = partido("d1", { modo: "directo", pid: "J5.RIVALA", fecha: "2026-10-01", rival: "Rival A", act: 1 });
  const v = partido("v1", { modo: "video", pid: "J5.RIVALA", fecha: "2026-10-02", rival: "Rival A (vídeo)", act: 2 });
  const r = quitarDuplicadosVideo([d, v]);
  ok(ids(r.cuentan) === "v1", "cuenta solo el de vídeo (aunque cambie la fecha o el texto del rival)");
  ok(ids(r.directosFuera) === "d1" && r.videosFuera.length === 0, "el directo queda fuera");
}

console.log("Sin partido_id: misma fecha y rival con tildes y mayúsculas:");
{
  const d = partido("d2", { fecha: "2026-10-08", rival: "Valdepeñas", act: 5 }); // sin modo = directo
  const v = partido("v2", { modo: "video", fecha: "2026-10-08", rival: "VALDEPENAS", act: 3 });
  const r = quitarDuplicadosVideo([d, v]);
  ok(ids(r.cuentan) === "v2", "cuenta el de vídeo aunque el directo se tocara después");
  ok(ids(r.directosFuera) === "d2", "el directo (sin campo modo) queda fuera");
  const otroDia = partido("v3", { modo: "video", fecha: "2026-10-09", rival: "Valdepeñas", act: 6 });
  ok(!mismoPartido(d, otroDia), "otra fecha = otro partido");
}

console.log("Distinto partido_id en los dos: son partidos distintos:");
{
  const a = partido("a", { modo: "directo", pid: "J1.X", fecha: "2026-10-15", rival: "X", act: 1 });
  const b = partido("b", { modo: "video", pid: "COPA.X", fecha: "2026-10-15", rival: "X", act: 2, comp: "COPA_MADRID" });
  ok(quitarDuplicadosVideo([a, b]).cuentan.length === 2, "los dos cuentan");
}

console.log("Código escrito de otra forma en directo y en vídeo (J12 y J13, 21/12/2026):");
{
  const d = partido("d", { modo: "directo", pid: "APERTURA 13", fecha: "2026-12-18", rival: "O RIVAL", act: 9 });
  const v = partido("v", { modo: "video", pid: "J13APERTURA", fecha: "2026-12-18", rival: "ORIVAL", act: 5 });
  ok(ids(quitarDuplicadosVideo([d, v]).cuentan) === "v", "cuenta una vez, el de vídeo");
  const v2 = partido("v2", { modo: "video", pid: "J13APERTURA", fecha: "2026-12-20", rival: "ORIVAL", act: 5 });
  ok(mismoPartido(d, v2), "misma jornada y rival, fecha del repaso: el mismo");
  const j14 = partido("j14", { modo: "video", pid: "J14 APERTURA", fecha: "2026-12-18", rival: "O RIVAL", act: 5 });
  ok(!mismoPartido(d, j14), "otra jornada = otro partido");
  const p1 = partido("p1", { modo: "directo", pid: "PLAYOFF 1", fecha: "2027-05-14", rival: "X", act: 1, comp: "PLAYOFF" });
  const p2 = partido("p2", { modo: "video", pid: "PLAYOFF 2", fecha: "2027-05-16", rival: "X", act: 2, comp: "PLAYOFF" });
  ok(!mismoPartido(p1, p2), "dos partidos de playoff contra el mismo rival no se juntan");
  const vuelta = partido("vt", { modo: "video", pid: "J13 CLAUSURA", fecha: "2027-04-10", rival: "O RIVAL", act: 2 });
  ok(!mismoPartido(d, vuelta), "la vuelta es otro partido");
  const d2 = partido("d2", { modo: "directo", pid: "OTRO", fecha: "2026-12-18", rival: "O RIVAL", act: 2 });
  ok(!mismoPartido(d, d2), "dos directos con código distinto no se juntan");
}

console.log("Dos vídeos del mismo partido (+ su directo):");
{
  const d = partido("d4", { modo: "directo", pid: "J7.RIVALB", fecha: "2026-11-01", rival: "Rival B", act: 10 });
  const v1 = partido("v4a", { modo: "video", pid: "J7.RIVALB", fecha: "2026-11-01", rival: "Rival B", act: 20 });
  const v2 = partido("v4b", { modo: "video", fecha: "2026-11-01", rival: "rival b", act: 30 });
  const r = quitarDuplicadosVideo([v2, d, v1]);
  ok(ids(r.cuentan) === "v4b", "cuenta el vídeo modificado más tarde");
  ok(ids(r.videosFuera) === "v4a" && ids(r.directosFuera) === "d4", "el vídeo viejo y el directo, fuera");
}

console.log("Solo en directo:");
{
  const d1 = partido("s1", { modo: "directo", pid: "J8.C", fecha: "2026-11-08", rival: "C", act: 1 });
  const d2 = partido("s2", { modo: "directo", fecha: "2026-11-15", rival: "D", act: 2 });
  const r = quitarDuplicadosVideo([d1, d2]);
  ok(ids(r.cuentan) === "s1,s2" && !r.directosFuera.length && !r.videosFuera.length, "cuentan tal cual");
}

console.log("Una temporada mezclada:");
{
  const lista = [
    partido("m1", { modo: "directo", pid: "J1.A", fecha: "2026-09-01", rival: "A", act: 1 }),
    partido("m2", { modo: "video", pid: "J1.A", fecha: "2026-09-01", rival: "A", act: 2 }),
    partido("m3", { modo: "directo", fecha: "2026-09-08", rival: "Bé", act: 3 }),
    partido("m4", { modo: "directo", fecha: "2026-09-15", rival: "C", act: 4 }),
    partido("m5", { modo: "video", fecha: "2026-09-08", rival: "BE", act: 5 }),
  ];
  const r = quitarDuplicadosVideo(lista);
  ok(ids(r.cuentan) === "m2,m4,m5", "3 partidos cuentan");
  ok(r.directosFuera.length === 2, "2 directos fuera");
  ok(r.cuentan[0].id === "m2", "se respeta el orden de llegada");
}

if (fallos) { console.log(`\n❌ ${fallos} fallo(s)`); process.exit(1); }
console.log("\n✅ Todo bien");
