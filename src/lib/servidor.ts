"use client";

/**
 * servidor.ts — El crono y el servidor de partidos del club (fase 2, 21/11/2026).
 *
 * Une la cola (lib/colaSubida.ts, sin React ni Dexie) con lo de verdad: la base
 * local (tabla `subidas`), la llave del aparato (localStorage) y los momentos
 * en que se intenta subir:
 *   · al abrir el crono;
 *   · al volver la red (evento `online`);
 *   · al volver a la app (`visibilitychange`; Safari en iPad no sube con la app
 *     cerrada: no tiene Background Sync);
 *   · cada ~10 s mientras la app está abierta y a la vista.
 *
 * Con `SERVIDOR_ACTIVO` en false (todos los clubes hoy) no hace NADA: ni lee
 * la base, ni pide nada a internet, ni pinta nada.
 */
import { useSyncExternalStore } from "react";
import { db } from "./db";
import { CLIENTE_ID, SERVIDOR_ACTIVO, URL_SERVIDOR, VERSION_CRONO, HOJA_TIRADORES_ACTIVA } from "./clientes";
import { sincronizarHojas, type ResumenHojas } from "./hojaTiradores";
import { almacenHojas } from "./hojaTiradoresAlmacen";
import { ID_PARTIDO_EJEMPLO } from "./partidoEjemplo";
import { ROSTER } from "./clientes";
import { validarArchivo } from "./importarPartido";
import { estadoFin, marcarFinalizado } from "./finPartido";
import { guardarPartidoImportado } from "./store";
import {
  MotorSubida, iniciarSesion, listarDelClub, bajarPartido, tomarControl, seguirPartido, soloMirar,
  decidirTraer,
  type AlmacenCola, type FichaSubida, type SesionServidor, type ResultadoSesion,
  type DuenoPartido,
} from "./colaSubida";
import type { Partido } from "./db";

export { SERVIDOR_ACTIVO };
export const INTERVALO_MS = 10_000;

const CLAVE_SESION = `${CLIENTE_ID}_servidor_sesion`;
const CLAVE_APARATO = `${CLIENTE_ID}_servidor_aparato`;

// ── Llave del aparato ─────────────────────────────────────────────────────

function leerSesionGuardada(): SesionServidor | null {
  if (typeof window === "undefined") return null;
  try {
    const s = JSON.parse(localStorage.getItem(CLAVE_SESION) || "null") as SesionServidor | null;
    if (!s || typeof s.token !== "string" || s.url !== URL_SERVIDOR || s.club !== CLIENTE_ID) return null;
    return s;
  } catch { return null; }
}

/** Nombre con el que se dio de alta este aparato la última vez («iPad banquillo»). */
export function nombreAparatoGuardado(): string {
  try { return localStorage.getItem(CLAVE_APARATO) || ""; } catch { return ""; }
}

// ── Estado para pintar (un solo objeto: se cambia entero en cada aviso) ──

export interface EstadoServidor {
  activo: boolean;
  sesion: SesionServidor | null;
  /** El servidor dijo que la llave ya no vale: hay que volver a conectar. */
  caducada: boolean;
  fichas: Record<string, FichaSubida>;
}

let estado: EstadoServidor = { activo: SERVIDOR_ACTIVO, sesion: null, caducada: false, fichas: {} };
let iniciado = false;
const subs = new Set<() => void>();
function publicar(cambios: Partial<EstadoServidor>) {
  estado = { ...estado, ...cambios };
  for (const f of subs) f();
}

const almacen: AlmacenCola = {
  async claves() {
    const out: { id: string; actualizado: number }[] = [];
    await db.partidos.orderBy("actualizado").eachKey((k, cur) => {
      out.push({ id: String(cur.primaryKey), actualizado: Number(k) });
    });
    return out;
  },
  leerPartido: (id) => db.partidos.get(id),
  fichas: () => db.subidas.toArray(),
  guardarFicha: async (f) => { await db.subidas.put(f); },
  borrarFicha: async (id) => { await db.subidas.delete(id); },
};

/** El servidor dice que la llave no vale (anulada, caducada o club con
 *  contraseña nueva): se olvida y se pide volver a conectar. */
function perderSesion() {
  try { localStorage.removeItem(CLAVE_SESION); } catch { /* nada */ }
  publicar({ sesion: null, caducada: true });
}

let motor: MotorSubida | null = null;
function elMotor(): MotorSubida {
  if (!motor) {
    motor = new MotorSubida({
      almacen,
      fetch: (u, i) => fetch(u, i),
      sesion: () => estado.sesion,
      alPerderSesion: perderSesion,
      cliente: CLIENTE_ID,
      version: VERSION_CRONO,
      excluir: new Set([ID_PARTIDO_EJEMPLO]),
      alCambiar: (m) => publicar({ fichas: Object.fromEntries(m) }),
    });
  }
  return motor;
}

/** Una vuelta de la cola, sin que un fallo llegue nunca a la pantalla. */
export async function subirAhora(): Promise<void> {
  if (!SERVIDOR_ACTIVO || !estado.sesion) return;
  try { await elMotor().pasada(); } catch (e) { console.warn("[servidor] pasada", e); }
}

// ── La hoja de tiradores del rival (17/12/2026; lib/hojaTiradores.ts) ─────
//
// Solo el crono del Inter. Se baja al iPad cuando hay red (al abrir el crono,
// al volver la red y al volver a la app, no más de una vez cada 5 min) para
// verla después en el pabellón sin cobertura. Nunca toca los partidos.

/** Aviso a la pantalla de que las hojas guardadas han cambiado. */
export const EVENTO_HOJAS = "pulso-hojas";
export const ENTRE_HOJAS_MS = 5 * 60_000;
let ultimaHojas = 0;
let hojasEnMarcha: Promise<ResumenHojas | null> | null = null;

/** Pone al día las hojas guardadas. `forzar` = sin esperar los 5 min. null =
 *  no tocaba (otro club, sin llave, sin red o hace poco). Nunca lanza. */
export function traerHojas(forzar = false): Promise<ResumenHojas | null> {
  // Sin haber pasado por el inicio, la llave se lee de donde se guardó.
  const s = HOJA_TIRADORES_ACTIVA ? (estado.sesion ?? leerSesionGuardada()) : null;
  if (!s) return Promise.resolve(null);
  if (hojasEnMarcha) return hojasEnMarcha;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return Promise.resolve(null);
  if (!forzar && Date.now() - ultimaHojas < ENTRE_HOJAS_MS) return Promise.resolve(null);
  ultimaHojas = Date.now();
  hojasEnMarcha = sincronizarHojas({ fetch: (u, i) => fetch(u, i), sesion: { url: s.url, token: s.token }, almacen: almacenHojas })
    .then((r) => {
      if (r.fallo === "sin_llave" && estado.sesion?.token === s.token) perderSesion();
      if (r.bajadas + r.borradas > 0 && typeof window !== "undefined") window.dispatchEvent(new Event(EVENTO_HOJAS));
      return r;
    })
    .catch((e) => { console.warn("[servidor] hojas", e); return null; })
    .finally(() => { hojasEnMarcha = null; });
  return hojasEnMarcha;
}

/** Arranca la subida automática (una vez por pestaña). Devuelve cómo pararla. */
export function arrancarSincronizacion(): () => void {
  if (!SERVIDOR_ACTIVO || typeof window === "undefined" || iniciado) return () => {};
  iniciado = true;
  publicar({ sesion: leerSesionGuardada() });
  const m = elMotor();
  void m.cargar().then(subirAhora).catch(() => {});
  void traerHojas();
  const despierta = () => { m.despertar(); void subirAhora(); void traerHojas(); };
  const alVer = () => { if (document.visibilityState === "visible") despierta(); };
  window.addEventListener("online", despierta);
  document.addEventListener("visibilitychange", alVer);
  const reloj = window.setInterval(() => {
    if (document.visibilityState === "visible") void subirAhora();
  }, INTERVALO_MS);
  return () => {
    iniciado = false;
    window.removeEventListener("online", despierta);
    document.removeEventListener("visibilitychange", alVer);
    window.clearInterval(reloj);
  };
}

export function useServidor(): EstadoServidor {
  return useSyncExternalStore(
    (cb) => { subs.add(cb); return () => { subs.delete(cb); }; },
    () => estado,
    () => estado,
  );
}

// ── Acciones de la pantalla ───────────────────────────────────────────────

export async function conectar(contrasena: string, nombreAparato: string): Promise<ResultadoSesion> {
  const nombre = nombreAparato.trim().slice(0, 60) || "iPad";
  const r = await iniciarSesion(fetch, URL_SERVIDOR, CLIENTE_ID, contrasena, nombre);
  if (r.ok) {
    try {
      localStorage.setItem(CLAVE_SESION, JSON.stringify(r.sesion));
      localStorage.setItem(CLAVE_APARATO, nombre);
    } catch { /* sin almacenamiento: vale para esta sesión */ }
    publicar({ sesion: r.sesion, caducada: false });
    elMotor().despertar();
    void subirAhora();
    void traerHojas(true);
  }
  return r;
}

/** Desconectar ESTE aparato: se olvida la llave. Los partidos se quedan aquí y
 *  en el servidor; lo pendiente se sube al volver a conectar. */
export function desconectar(): void {
  try { localStorage.removeItem(CLAVE_SESION); } catch { /* nada */ }
  publicar({ sesion: null, caducada: false });
}

export function partidosDelClub() {
  const s = estado.sesion;
  if (!s) return Promise.resolve({ ok: false as const, codigo: "sin_llave", estado: 401 });
  return listarDelClub(fetch, s).then((r) => { if (!r.ok && r.codigo === "sin_llave") perderSesion(); return r; });
}

export function bajarDelClub(id: string) {
  const s = estado.sesion;
  if (!s) return Promise.resolve({ ok: false as const, codigo: "sin_llave", estado: 401 });
  return bajarPartido(fetch, s, id);
}

/** «Tomar el control»: este aparato pasa a mandar y se queda con la ÚLTIMA
 *  versión del servidor (la del aparato que mandaba). Lo de aquí se sustituye
 *  sin más pregunta: ya lo dijo la confirmación. `yaAlDia` = aquí ya está esa
 *  misma versión (no hace falta traer nada). */
export async function tomarControlDe(id: string, yaAlDia: boolean):
    Promise<{ ok: true; traido: boolean } | { ok: false; codigo: string }> {
  const s = estado.sesion;
  if (!s) return { ok: false, codigo: "sin_llave" };
  const yo = { id: s.aparato.id, nombre: s.aparato.nombre };
  const r = await tomarControl(fetch, s, id);
  if (!r.ok) { if (r.codigo === "sin_llave") perderSesion(); return { ok: false, codigo: r.codigo }; }
  if (yaAlDia) { await elMotor().marcarDueno(id, r.datos.version, yo, true); return { ok: true, traido: false }; }
  const b = await bajarPartido(fetch, s, id);
  const v = b.ok ? validarArchivo(b.datos.texto, { cliente: CLIENTE_ID, roster: ROSTER.map((j) => j.nombre) }) : null;
  if (!b.ok || !v || !v.ok) {
    // Manda este aparato, pero no se pudo traer la última: lo de aquí no se
    // sube encima de ella; lo que se apunte desde ahora, sí.
    await elMotor().marcarDueno(id, r.datos.version, yo, false);
    return { ok: false, codigo: !b.ok ? b.codigo : "no_partido" };
  }
  let p = v.partido;
  if (p.estado !== "finalizado" && estadoFin(p).terminado) p = marcarFinalizado(p, "importar", Date.now());
  await guardarPartidoImportado(p, false);
  await elMotor().marcarBajado(id, p.actualizado, b.datos.version, yo, true);
  return { ok: true, traido: true };
}

/** Lo que se acaba de abrir desde el servidor ya está al día aquí. */
export async function marcarAbierto(id: string, actualizado: number, version: number, dueno: DuenoPartido, soyYo: boolean) {
  await elMotor().marcarBajado(id, actualizado, version, dueno, soyYo);
}

export async function reintentarSubida(id: string) {
  await elMotor().reintentar(id);
  void subirAhora();
}

// ── Seguir en directo (fase 3, 21/11/2026) ────────────────────────────────

/** Una pregunta del que SOLO MIRA: ¿hay versión nueva en el servidor? Si la
 *  hay, la guarda aquí (en lugar de la que había) y devuelve "nuevo" para que
 *  la pantalla la vuelva a leer. Nunca pisa un partido que manda este aparato:
 *  si mientras tanto se ha tomado el control, no hace nada. */
export async function seguirUnaVez(id: string): Promise<"nuevo" | "igual" | "fallo" | "no"> {
  const s = estado.sesion;
  const f = estado.fichas[id];
  if (!SERVIDOR_ACTIVO || !s || !soloMirar(f)) return "no";
  const r = await seguirPartido(fetch, s, id, f.version ? `"v${f.version}"` : null);
  if (r.tipo === "igual") return "igual";
  if (r.tipo === "fallo") { if (r.codigo === "sin_llave") perderSesion(); return "fallo"; }
  // ¿Ya manda este aparato (se tomó el control con esta misma llave)? No pisar.
  if (r.dueno && r.dueno === s.aparato.id) return "no";
  const v = validarArchivo(r.texto, { cliente: CLIENTE_ID, roster: ROSTER.map((j) => j.nombre) });
  if (!v.ok) return "fallo";
  // Lo que se haya hecho aquí en el rato de la petición (tomar el control) manda.
  if (!soloMirar(estado.fichas[id])) return "no";
  let p = v.partido;
  if (p.estado !== "finalizado" && estadoFin(p).terminado) p = marcarFinalizado(p, "importar", Date.now());
  // Quién apunta: si ha cambiado (otro tomó el control), su nombre de la lista.
  let dueno: DuenoPartido = f.dueno ?? { id: r.dueno ?? "", nombre: null };
  if (r.dueno && r.dueno !== dueno.id) {
    dueno = { id: r.dueno, nombre: null };
    const l = await listarDelClub(fetch, s);
    if (l.ok) dueno.nombre = l.datos.find((x) => x.id === id)?.dueno.nombre ?? null;
  }
  await guardarPartidoImportado(p, false);
  await elMotor().marcarBajado(id, p.actualizado, r.version, dueno, false);
  return "nuevo";
}

/** «Seguir en directo» desde «Partidos del club»: guarda aquí la versión del
 *  servidor tal cual, para MIRAR (ficha «ajeno»). false = no es un partido. */
export async function guardarParaMirar(texto: string, version: number, dueno: DuenoPartido): Promise<boolean> {
  const v = validarArchivo(texto, { cliente: CLIENTE_ID, roster: ROSTER.map((j) => j.nombre) });
  if (!v.ok) return false;
  let p = v.partido;
  if (p.estado !== "finalizado" && estadoFin(p).terminado) p = marcarFinalizado(p, "importar", Date.now());
  await guardarPartidoImportado(p, false);
  await elMotor().marcarBajado(p.id, p.actualizado, version, dueno, false);
  return true;
}

// ── Traer los partidos del club (3/12/2026) ───────────────────────────────
//
// En un aparato conectado, al abrir el inicio (y con el botón «Traer todos»):
// lo que hay en el servidor y aquí no, se trae para MIRAR; y lo que aquí es una
// copia de solo mirar sin tocar, se pone al día. La regla, en
// `decidirTraer` (colaSubida.ts, con su test). Lo que apunta este aparato o
// tiene algo apuntado aquí no se toca nunca.

const CLAVE_BORRADOS = `${CLIENTE_ID}_servidor_borrados`;
const MAX_BORRADOS = 300;

function leerBorrados(): Set<string> {
  try {
    const a = JSON.parse(localStorage.getItem(CLAVE_BORRADOS) || "[]");
    return new Set(Array.isArray(a) ? a.filter((x) => typeof x === "string") : []);
  } catch { return new Set(); }
}

/** Se ha borrado un partido en este aparato: «traer» solo no lo devuelve
 *  (con «Abrir en este aparato» o «Traer todos», sí). */
export function anotarBorrado(id: string): void {
  if (!SERVIDOR_ACTIVO) return;
  try {
    const l = [...leerBorrados()].filter((x) => x !== id);
    l.push(id);
    localStorage.setItem(CLAVE_BORRADOS, JSON.stringify(l.slice(-MAX_BORRADOS)));
  } catch { /* sin almacenamiento: no pasa nada */ }
}

/** Validar lo que llega del servidor como lo hace el importador (y cerrar el
 *  que llega con la última parte completa). null = no es un partido. */
function partidoDelServidor(texto: string): Partido | null {
  const v = validarArchivo(texto, { cliente: CLIENTE_ID, roster: ROSTER.map((j) => j.nombre) });
  if (!v.ok) return null;
  let p = v.partido;
  if (p.estado !== "finalizado" && estadoFin(p).terminado) p = marcarFinalizado(p, "importar", Date.now());
  return p;
}

export interface ResumenTraer {
  traidos: number;
  actualizados: number;
  fallidos: number;
  /** No se pudo pedir la lista (sin red, llave caducada…). */
  codigo?: string;
}

let traerEnMarcha: Promise<ResumenTraer | null> | null = null;
let ultimoAuto = 0;
/** Al volver al inicio no se pregunta más de una vez por minuto. */
export const ENTRE_TRAER_AUTO_MS = 60_000;

/** Trae del servidor lo que falta aquí y pone al día las copias de solo
 *  mirar. `auto` = el del inicio (respeta los borrados aquí y no se repite
 *  antes de un minuto). null = no tocaba (servidor apagado, sin conectar…). */
export function traerTodos(opts: { auto?: boolean } = {}): Promise<ResumenTraer | null> {
  if (!SERVIDOR_ACTIVO || !estado.sesion) return Promise.resolve(null);
  if (traerEnMarcha) return traerEnMarcha;
  if (opts.auto) {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return Promise.resolve(null);
    if (Date.now() - ultimoAuto < ENTRE_TRAER_AUTO_MS) return Promise.resolve(null);
    ultimoAuto = Date.now();
  }
  traerEnMarcha = traerTodosYa(!!opts.auto).finally(() => { traerEnMarcha = null; });
  return traerEnMarcha;
}

async function traerTodosYa(auto: boolean): Promise<ResumenTraer | null> {
  const s = estado.sesion;
  if (!s) return null;
  const res: ResumenTraer = { traidos: 0, actualizados: 0, fallidos: 0 };
  const m = elMotor();
  await m.asegurarCargada();
  const l = await listarDelClub(fetch, s);
  if (!l.ok) {
    if (l.codigo === "sin_llave") perderSesion();
    return { ...res, codigo: l.codigo };
  }
  const excluir = new Set([ID_PARTIDO_EJEMPLO]);
  const borrados = auto ? leerBorrados() : undefined;
  const decidir = async (r: (typeof l.datos)[number]) => {
    const yo = estado.sesion?.aparato.id ?? "";
    const aqui = await db.partidos.get(r.id);
    return decidirTraer(r, aqui ? { actualizado: aqui.actualizado } : undefined, m.fichas.get(r.id),
      { yo, excluir, borradosAqui: borrados });
  };
  for (const r of l.datos) {
    try {
      const d = await decidir(r);
      if (d.decision === "nada") continue;
      if (!estado.sesion) break;
      const b = await bajarPartido(fetch, s, r.id);
      if (!b.ok) {
        if (b.codigo === "sin_llave") { perderSesion(); break; }
        res.fallidos += 1; continue;
      }
      const p = partidoDelServidor(b.datos.texto);
      if (!p || p.id !== r.id) { res.fallidos += 1; continue; }
      const version = b.datos.version || r.version;
      const dueno: DuenoPartido = { id: r.dueno.id, nombre: r.dueno.nombre };
      const hecho = await m.enExclusiva(async () => {
        // Otra vez, ya sin nada que pueda cambiar en medio: en el rato de la
        // descarga se ha podido tomar el control, apuntar algo o abrirlo a mano.
        const otra = await decidir({ ...r, version });
        if (otra.decision !== d.decision) return false;
        await guardarPartidoImportado(p, false);
        await m.marcarBajado(r.id, p.actualizado, version, dueno, false);
        return true;
      });
      if (!hecho) continue;
      if (d.decision === "traer") res.traidos += 1; else res.actualizados += 1;
    } catch (e) {
      console.warn("[servidor] traer", r.id, e);
      res.fallidos += 1;
    }
  }
  return res;
}
