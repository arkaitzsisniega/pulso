/**
 * duplicadosVideo.ts — El mismo partido en DIRECTO y en VÍDEO cuenta una vez
 * (decisión de Arkaitz, 20/11/2026).
 *
 * Un partido se apunta en directo y, días después, se repasa con la grabación
 * en modo vídeo. Los dos se quedan en el aparato y la temporada los sumaba
 * dos veces (goles, minutos, disparos…). La regla:
 *   · MISMO partido = el mismo `config.partido_id` si los DOS lo tienen; si
 *     alguno no lo tiene, la misma fecha (`config.fecha`) y el mismo rival
 *     (sin tildes ni mayúsculas).
 *   · Y un DIRECTO y un VÍDEO con códigos distintos también son el mismo si
 *     coinciden competición, rival y día (21/12/2026: la J13 fue «APERTURA 13»
 *     · «O PARRULO» en directo y «J13APERTURA» · «OPARRULO» en vídeo, y salían
 *     dos partidos). Con el mismo número de jornada se admiten 3 días de
 *     diferencia. Los espacios y los puntos del código y del rival no cuentan.
 *   · Si de un partido hay versión de vídeo, cuenta SOLO la de vídeo. Con dos
 *     de vídeo, la última modificada (`actualizado`).
 *   · Un partido solo en directo cuenta tal cual.
 * No borra nada del aparato: solo decide qué entra en la suma. Recibe ya los
 * partidos que cuentan (finalizados); sin React ni Dexie (duplicadosVideo.test.ts).
 */
import type { Partido } from "./db";

/** «Valdepeñas » → «valdepenas»: sin tildes, sin mayúsculas, sin espacios de sobra. */
export function normalizarTexto(s: string | undefined | null): string {
  return (s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** «O Parrulo» = «OPARRULO», «J13 APERTURA» = «J13APERTURA»: sin nada que no sea letra o número. */
function compacto(s: string | undefined | null): string {
  return normalizarTexto(s).replace(/[^a-z0-9]/g, "");
}

/** El número de jornada del código («APERTURA 13», «J13APERTURA» → 13), si solo hay uno. */
function numeroDe(id: string): string | null {
  const n = id.match(/\d+/g);
  return n && n.length === 1 ? String(Number(n[0])) : null;
}

function diasEntre(a: string, b: string): number {
  const d = Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;
  return Number.isFinite(d) ? d : Infinity;
}

export function esVideo(p: Partido): boolean {
  return p.modo === "video";
}

/** ¿Son el mismo partido? (ver la regla arriba). */
export function mismoPartido(a: Partido, b: Partido): boolean {
  const ca = a.config, cb = b.config;
  if (!ca || !cb) return false;
  const ida = compacto(ca.partido_id), idb = compacto(cb.partido_id);
  if (ida && idb && ida === idb) return true;
  const fa = (ca.fecha ?? "").trim(), fb = (cb.fecha ?? "").trim();
  const ra = compacto(ca.rival), rb = compacto(cb.rival);
  if (!fa || !fb || !ra || ra !== rb) return false;
  if (!ida || !idb) return fa === fb;
  // Códigos distintos: solo si uno es el directo y el otro el vídeo.
  if (esVideo(a) === esVideo(b)) return false;
  if (compacto(ca.competicion) !== compacto(cb.competicion)) return false;
  const na = numeroDe(ida), nb = numeroDe(idb);
  if (na && nb && na !== nb) return false;
  return fa === fb || (!!na && na === nb && diasEntre(fa, fb) <= 3);
}

export interface SinDuplicados {
  /** Los que se suman, en el mismo orden en que llegaron. */
  cuentan: Partido[];
  /** Versiones en directo que no cuentan porque está su vídeo. */
  directosFuera: Partido[];
  /** Versiones de vídeo más antiguas que no cuentan (hay otra más reciente). */
  videosFuera: Partido[];
}

export function quitarDuplicadosVideo(partidos: Partido[]): SinDuplicados {
  // Grupos de «mismo partido» (unión de parejas: pocos partidos, n² sobra).
  const padre = partidos.map((_, i) => i);
  const raiz = (i: number): number => (padre[i] === i ? i : (padre[i] = raiz(padre[i])));
  for (let i = 0; i < partidos.length; i++) {
    for (let j = i + 1; j < partidos.length; j++) {
      if (mismoPartido(partidos[i], partidos[j])) padre[raiz(j)] = raiz(i);
    }
  }
  // De cada grupo con vídeo, el vídeo que se queda: el último modificado.
  const elegido = new Map<number, number>();
  partidos.forEach((p, i) => {
    if (!esVideo(p)) return;
    const r = raiz(i);
    const actual = elegido.get(r);
    if (actual === undefined || (p.actualizado ?? 0) > (partidos[actual].actualizado ?? 0)) elegido.set(r, i);
  });

  const res: SinDuplicados = { cuentan: [], directosFuera: [], videosFuera: [] };
  partidos.forEach((p, i) => {
    const video = elegido.get(raiz(i));
    if (video === undefined || video === i) res.cuentan.push(p);
    else if (esVideo(p)) res.videosFuera.push(p);
    else res.directosFuera.push(p);
  });
  return res;
}
