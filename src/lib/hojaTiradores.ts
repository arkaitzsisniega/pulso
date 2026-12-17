/**
 * hojaTiradores.ts — La «hoja de tiradores» del rival en el crono del Inter
 * (17/12/2026). Sin React ni Dexie: se prueba en Node con
 *   node --experimental-strip-types src/lib/hojaTiradores.test.ts
 *
 * QUÉ ES: una imagen (PNG, una página) con los tiradores de penaltis y 10 m
 * del rival y sus porterías. Es scouting, y este repositorio es PÚBLICO, así
 * que la hoja NO viaja con el código: la deja el club en su servidor de
 * partidos (`/v1/hojas/tiradores`) y el crono la pide con la MISMA llave de
 * aparato con la que ya sube los partidos. Se guarda en el iPad (IndexedDB
 * aparte de la de los partidos) para verla en el pabellón SIN cobertura.
 *
 * SOLO EL INTER: el botón no existe en filial, juvenil, demo ni clubes nuevos
 * (`hojaActiva`). Ninguna petición, ninguna base: nada cambia para ellos.
 */

/** ¿Lleva este crono el botón «Tiradores»? Solo el del Inter, y solo si su
 *  servidor de partidos está encendido (de ahí sale la llave). */
export function hojaActiva(clienteId: string, servidorActivo: boolean): boolean {
  return clienteId === "inter" && servidorActivo;
}

/** Lo que el servidor cuenta de cada hoja (`GET /v1/hojas/tiradores`). */
export interface HojaServidor {
  clave: string;
  rival: string;
  partido_id: string;
  jornada: string;
  /** Fecha del partido (AAAA-MM-DD), si el club la sabía al subirla. */
  fecha?: string;
  codigo: string;
  sha: string;
  bytes: number;
  actualizado: number;
}

/** La hoja guardada en el iPad: lo del servidor + la imagen. */
export interface HojaGuardada extends HojaServidor {
  datos: ArrayBuffer;
}

export interface AlmacenHojas {
  todas(): Promise<HojaGuardada[]>;
  poner(h: HojaGuardada): Promise<void>;
  borrar(clave: string): Promise<void>;
}

export interface SesionHojas { url: string; token: string }
type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

const MAGIA_PNG = [0x89, 0x50, 0x4e, 0x47];
const sinAcentos = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");

/** «Valdepeñas » → «valdepenas» (la misma idea que `normalizarTexto`). */
export function normalizar(s: string | undefined | null): string {
  return sinAcentos(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function jornadaDe(partidoId: string | undefined | null): string {
  return /^j\s*(\d{1,3})\b/i.exec((partidoId ?? "").trim())?.[1] ?? "";
}

function rivalCasa(a: string, b: string): boolean {
  const x = normalizar(a), y = normalizar(b);
  if (!x || !y) return false;
  if (x === y) return true;
  // «O Parrulo» / «Parrulo»: uno contiene al otro (y no son siglas de 2 letras).
  return Math.min(x.length, y.length) >= 4 && (x.includes(y) || y.includes(x));
}

/** Una hoja sin jornada ni fecha en un lado solo vale si es reciente. */
export const MAX_EDAD_SIN_FECHA_MS = 14 * 24 * 3600 * 1000;

export interface DatosPartido { partido_id?: string; rival?: string; fecha?: string }

/**
 * ¿Cuál es la hoja del partido que se está jugando? Por orden de seguridad:
 *   3. mismo `partido_id` (J16.OPA);
 *   2,5. misma FECHA (el club sabe cuándo se juega; el crono, también);
 *   2. misma jornada Y mismo rival;
 *   1. mismo rival, solo si NO consta que sean jornadas ni fechas distintas y
 *      la hoja no es vieja (la de la ida no vale en la vuelta).
 * Empatadas, la más reciente. null = ninguna es SEGURA: la pantalla enseña
 * entonces la lista de las guardadas para que él elija (`ordenadas`).
 */
export function elegirHoja<T extends HojaServidor>(
  hojas: T[], partido: DatosPartido, ahora: number = Date.now(),
): T | null {
  const id = normalizar(partido.partido_id);
  const jn = jornadaDe(partido.partido_id).replace(/^0+/, "");
  const fq = (partido.fecha ?? "").trim();
  let mejor: { h: T; nota: number } | null = null;
  for (const h of hojas) {
    const fh = (h.fecha ?? "").trim();
    const jh = (h.jornada || jornadaDe(h.partido_id)).replace(/^0+/, "");
    let nota = 0;
    if (id && normalizar(h.partido_id) === id) nota = 3;
    else if (fq && fh && fq === fh) nota = 2.5;
    else {
      const rival = rivalCasa(h.rival, partido.rival ?? "")
        || (!!h.codigo && normalizar(partido.partido_id).split(" ").pop() === normalizar(h.codigo));
      if (!rival) continue;
      if (fq && fh) continue;                       // fechas distintas: es otro partido
      if (jh && jn) nota = jh === jn ? 2 : 0;       // jornadas distintas: la otra vuelta
      else nota = ahora - h.actualizado <= MAX_EDAD_SIN_FECHA_MS ? 1 : 0;
    }
    if (nota === 0) continue;
    if (!mejor || nota > mejor.nota || (nota === mejor.nota && h.actualizado > mejor.h.actualizado)) {
      mejor = { h, nota };
    }
  }
  return mejor ? mejor.h : null;
}

/** Las hojas guardadas, la más reciente arriba (para la lista de elegir). */
export function ordenadas<T extends HojaServidor>(hojas: T[]): T[] {
  return [...hojas].sort((a, b) => b.actualizado - a.actualizado);
}

// ── La capa a pantalla completa: sin que un toque llegue al crono de debajo ──
//
// Un toque que cierra la hoja y un segundo toque seguido caerían sobre el crono
// (un cambio, un gol…). Se cierra SOLO con el botón «Volver»; y tras abrir y
// tras cerrar la capa (o un escudo transparente) se queda ESCUDO_MS absorbiendo
// toques.

export const ESCUDO_MS = 400;
export interface EstadoCapa { abierta: boolean; bloqueadaHasta: number }
export const CAPA_CERRADA: EstadoCapa = { abierta: false, bloqueadaHasta: 0 };
export const abrirCapa = (ahora: number): EstadoCapa => ({ abierta: true, bloqueadaHasta: ahora + ESCUDO_MS });
/** «Volver» pulsado: dentro de los primeros ESCUDO_MS tras abrir no hace nada
 *  (el toque que abrió puede repetirse sobre el botón). */
export function cerrarCapa(e: EstadoCapa, ahora: number): EstadoCapa {
  if (!e.abierta || ahora < e.bloqueadaHasta) return e;
  return { abierta: false, bloqueadaHasta: ahora + ESCUDO_MS };
}
/** ¿Hay que pintar algo encima del crono (la hoja o su escudo)? */
export const capaPresente = (e: EstadoCapa, ahora: number): boolean => e.abierta || ahora < e.bloqueadaHasta;

export interface ResumenHojas {
  /** Hojas descargadas ahora. */
  bajadas: number;
  /** Hojas quitadas del iPad porque el servidor ya no las tiene. */
  borradas: number;
  /** No se pudo preguntar (sin red, llave caducada…): no se toca nada. */
  fallo?: string;
}

const cab = (s: SesionHojas) => ({ Authorization: `Bearer ${s.token}` });
const unir = (url: string, ruta: string) => url.replace(/\/+$/, "") + ruta;

/**
 * Pone al día lo guardado en el iPad con lo que hay en el servidor. Si NO se
 * puede preguntar, no borra NADA (sin red, lo guardado es lo que vale). Solo
 * baja la imagen de las hojas nuevas o cambiadas (por su `sha`).
 */
export async function sincronizarHojas(d: {
  fetch: Fetch; sesion: SesionHojas; almacen: AlmacenHojas;
}): Promise<ResumenHojas> {
  const res: ResumenHojas = { bajadas: 0, borradas: 0 };
  let lista: HojaServidor[];
  try {
    const r = await d.fetch(unir(d.sesion.url, "/v1/hojas/tiradores"), { headers: cab(d.sesion) });
    if (!r.ok) return { ...res, fallo: r.status === 401 ? "sin_llave" : `http_${r.status}` };
    const j = await r.json() as { hojas?: HojaServidor[] };
    if (!Array.isArray(j.hojas)) return { ...res, fallo: "respuesta" };
    lista = j.hojas.filter((h) => h && typeof h.clave === "string" && typeof h.sha === "string");
  } catch {
    return { ...res, fallo: "sin_red" };
  }
  const guardadas = new Map((await d.almacen.todas()).map((h) => [h.clave, h]));
  for (const h of lista) {
    if (guardadas.get(h.clave)?.sha === h.sha) continue;
    try {
      const r = await d.fetch(unir(d.sesion.url, `/v1/hojas/tiradores/${encodeURIComponent(h.clave)}.png`),
        { headers: cab(d.sesion) });
      if (!r.ok) continue;
      const datos = await r.arrayBuffer();
      const b = new Uint8Array(datos, 0, 4);
      if (b.length < 4 || MAGIA_PNG.some((v, i) => b[i] !== v)) continue;   // no es una imagen: no se guarda
      await d.almacen.poner({ ...h, datos });
      res.bajadas += 1;
    } catch { /* esa no; las demás siguen */ }
  }
  const enServidor = new Set(lista.map((h) => h.clave));
  for (const clave of guardadas.keys()) {
    if (!enServidor.has(clave)) { await d.almacen.borrar(clave); res.borradas += 1; }
  }
  return res;
}
