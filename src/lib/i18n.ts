"use client";

/**
 * i18n.ts — Motor de catálogos multi-idioma para el CRONO de PULSO.
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * QUÉ ES
 * ═══════════════════════════════════════════════════════════════════════════
 * El texto que ve el cuerpo técnico (botones, modales, avisos, tablas) deja de
 * estar "pegado" al código JSX y pasa a vivir en un CATÁLOGO: un diccionario de
 * frases por idioma. El código referencia CLAVES estables (p.ej. "btn_gol"), no
 * la frase literal. Añadir un idioma nuevo = añadir su sub-diccionario; CERO
 * tocar la lógica de los componentes.
 *
 *   • Idioma por defecto = **español** ("es"). Si NEXT_PUBLIC_IDIOMA no está
 *     definido o vale "es", el comportamiento es EXACTAMENTE el de antes
 *     (mismas frases ES, palabra por palabra). El crono del Inter NO cambia.
 *   • El nombre del equipo NO se traduce: es el NOMBRE PROPIO del club y viene
 *     de la config por cliente (CLIENTE.marcaTitulo / nombreLargo / nombreCorto),
 *     inyectado como parámetro {marca}/{club}/{corto} en las claves de título.
 *     Para el Inter da "Inter FS" / "Inter JP Financial" / "INTER" (texto idéntico
 *     al de antes); la demo da "CD Pulso" / "PULSO". El rival viene de cfg.rival.
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * CÓMO SE USA
 * ═══════════════════════════════════════════════════════════════════════════
 *     import { t, useIdioma } from "@/lib/i18n";
 *
 *     // En el cuerpo de un COMPONENTE de página (una vez, arriba del todo)
 *     // para que el selector de la demo re-renderice al cambiar idioma:
 *     useIdioma();
 *
 *     // frase fija:
 *     <button>{t("btn_iniciar")}</button>
 *
 *     // frase con variables (placeholders {var} en el catálogo):
 *     <p>{t("aviso_porteros_dos", { n: 2, lista: "DIDAC, PACO" })}</p>
 *
 * Reglas de t():
 *   - Devuelve la frase del idioma activo.
 *   - FALLBACK en cascada: idioma activo → "es" → la propia clave (nunca peta).
 *   - Si se pasan params, sustituye {var} por su valor (string/number).
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * SELECTOR DE IDIOMA (según el cliente)
 * ═══════════════════════════════════════════════════════════════════════════
 *   - Idioma INICIAL = CLIENTE.idiomaFijo si está definido; si no, la env
 *     NEXT_PUBLIC_IDIOMA (default "es"). Ver idiomaInicial().
 *   - Si CLIENTE.idiomaFijo === null (demo) se renderiza <SelectorIdioma/> y el
 *     usuario cambia a EN/IT en caliente; setIdioma() avisa a los componentes
 *     suscritos vía useIdioma() y re-renderizan con el nuevo texto.
 *   - Si CLIENTE.idiomaFijo tiene valor (el Inter = "es") el selector NO aparece
 *     y el idioma queda fijo. Comportamiento idéntico al de antes de i18n.
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * CÓMO AÑADIR UN IDIOMA NUEVO  (lo hace Claude solo)
 * ═══════════════════════════════════════════════════════════════════════════
 * 1. En cada entrada del CATALOGO de abajo, añade la clave bajo el nuevo código
 *    de idioma. Ejemplo para italiano ("it"):
 *        btn_gol: { ico: "⚽", es: "GOL", en: "GOAL", it: "GOL" },
 *    (No hace falta traducir TODAS de golpe: lo que falte cae a "es".)
 * 2. Añade el código a IDIOMAS_DISPONIBLES para que salga en el selector demo.
 * 3. Activa por defecto poniendo NEXT_PUBLIC_IDIOMA=<código> en el entorno.
 *
 * Los placeholders {var} deben quedar EXACTAMENTE igual en todas las
 * traducciones de una misma clave.
 */
import { useSyncExternalStore } from "react";
import { CLIENTE } from "@/lib/clientes";
import { ALIAS_ACCION_GOL, CLAVE_ACCION_GOL } from "./situaciones";

export type Idioma = "es" | "en" | "it";

// Idioma base / clave. Todo recae aquí si falta una traducción.
export const IDIOMA_BASE: Idioma = "es";

// Idiomas que ofrece el selector de la demo. El español siempre primero.
export const IDIOMAS_DISPONIBLES: { codigo: Idioma; etiqueta: string; bandera: string }[] = [
  { codigo: "es", etiqueta: "Español", bandera: "🇪🇸" },
  { codigo: "en", etiqueta: "English", bandera: "🇬🇧" },
  { codigo: "it", etiqueta: "Italiano", bandera: "🇮🇹" },
];

function normaliza(val: string | undefined | null): Idioma {
  const v = (val || "").trim().toLowerCase();
  if (!v) return IDIOMA_BASE;
  if (v === "español" || v === "espanol" || v === "castellano" || v.startsWith("es")) return "es";
  if (v === "inglés" || v === "ingles" || v === "english" || v.startsWith("en")) return "en";
  if (v === "italiano" || v === "italian" || v.startsWith("it")) return "it";
  return IDIOMA_BASE;
}

// ─────────────────────────────────────────────────────────────────────────────
// Estado del idioma activo + suscripción (para que el selector demo re-renderice
// los componentes en caliente). En el Inter (sin selector) nunca cambia.
// ─────────────────────────────────────────────────────────────────────────────
/**
 * Idioma con el que arranca la app. Si el cliente tiene idioma fijo
 * (CLIENTE.idiomaFijo; p.ej. el Inter en "es"), arranca en ese y sin selector.
 * Si es null (demo), cae al de la env NEXT_PUBLIC_IDIOMA (default "es") y el
 * usuario puede cambiarlo en caliente con <SelectorIdioma/>.
 */
function idiomaInicial(): Idioma {
  return CLIENTE.idiomaFijo ?? normaliza(process.env.NEXT_PUBLIC_IDIOMA);
}

let _idioma: Idioma = idiomaInicial();
const _subs = new Set<() => void>();

export function idiomaActivo(): Idioma {
  return _idioma;
}

// El idioma que eligió quien usa la demo. Antes vivía solo en memoria, así que
// cada carga completa (abrir el informe, recargar, volver a la app en el iPad)
// devolvía la pantalla al español a un entrenador que la estaba leyendo en inglés.
const CLAVE_IDIOMA = `${CLIENTE.id}_crono_idioma`;

function pintaIdiomaDocumento(idioma: Idioma): void {
  if (typeof document !== "undefined") document.documentElement.lang = idioma;
}

/**
 * Solo en los clientes con selector (la demo): recupera el idioma elegido y, la
 * primera vez, adivina por el del aparato (español si lo tiene en español,
 * italiano si en italiano, y si no inglés). Con idioma fijo no hace nada.
 */
export function restaurarIdioma(): void {
  if (CLIENTE.idiomaFijo !== null) return;
  let guardado: string | null = null;
  try { guardado = localStorage.getItem(CLAVE_IDIOMA); } catch { /* sin almacenamiento */ }
  const aparato = (navigator.language || "").slice(0, 2).toLowerCase();
  const idioma = guardado ? normaliza(guardado)
    : aparato === "es" || aparato === "it" ? (aparato as Idioma) : "en";
  pintaIdiomaDocumento(idioma);
  if (idioma === _idioma) return;
  _idioma = idioma;
  for (const fn of _subs) fn();
}

export function setIdioma(idioma: Idioma): void {
  if (idioma === _idioma) return;
  _idioma = idioma;
  if (CLIENTE.idiomaFijo === null) {
    pintaIdiomaDocumento(idioma);
    try { localStorage.setItem(CLAVE_IDIOMA, idioma); } catch { /* sin almacenamiento */ }
  }
  for (const fn of _subs) fn();
}

/**
 * Hook React: suscribe el componente a los cambios de idioma y devuelve el
 * idioma activo. Llámalo UNA vez en el cuerpo de cada componente de página;
 * así, cuando el selector de la demo cambie el idioma, el árbol re-renderiza
 * y todas las llamadas a t() devuelven el texto nuevo.
 *
 * Usa useSyncExternalStore con getServerSnapshot = idioma de la env para que
 * SSR y primer render cliente coincidan (sin mismatch de hidratación).
 */
export function useIdioma(): Idioma {
  return useSyncExternalStore(
    (cb) => {
      _subs.add(cb);
      return () => {
        _subs.delete(cb);
      };
    },
    () => _idioma,
    () => idiomaInicial(),
  );
}

/**
 * t(clave, params?) — traduce una clave del catálogo al idioma activo.
 * Cascada: idioma activo → IDIOMA_BASE (es) → la propia clave.
 * params sustituye {var} por su valor.
 */
export function t(clave: string, params?: Record<string, string | number>): string {
  const entrada = CATALOGO[clave];
  // Clave no catalogada: devolvemos la clave (visible en QA, nunca rompe).
  let frase = entrada ? componer(entrada, entrada[_idioma] ?? entrada.es) : clave;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      frase = frase.split(`{${k}}`).join(String(v));
    }
  }
  return frase;
}

/**
 * Una entrada del catálogo. Los TEXTOS van sin emojis (tanda 5 del rediseño,
 * 18/11/2026): el emoji que llevaba delante vive aparte, en `ico`, y el que iba
 * en medio de la frase es un marcador `{@nombre}` (ver EMOJI_TEXTO).
 *
 * t() los vuelve a poner donde estaban, así que lo que devuelve es EXACTAMENTE
 * la frase de siempre («⚽ GOL»): el aspecto clásico y el informe salen igual,
 * y el aspecto nuevo sigue cambiando ese emoji por su icono SVG al dibujar
 * (conIconos / sinEmojis / iconoDeTexto de components/DirectoNuevo.tsx).
 */
type Entrada = Partial<Record<Idioma, string>> & { es: string; ico?: string };

/** Los emojis que van en MEDIO de una frase, por nombre: «usa el botón {@gol} GOL». */
export const EMOJI_TEXTO: Record<string, string> = {
  gol: "⚽",
  amarilla: "🟨",
  parte: "⏭",
};

/** La frase tal como se ha visto siempre: emoji de delante + texto, con los
 *  marcadores {@…} cambiados por su emoji. */
function componer(entrada: Entrada, texto: string): string {
  let f = texto;
  if (f.includes("{@")) f = f.replace(/\{@(\w+)\}/g, (m, n: string) => EMOJI_TEXTO[n] ?? m);
  return entrada.ico ? `${entrada.ico} ${f}` : f;
}
/** El texto de una clave en el idioma activo (con su emoji, como t() sin
 *  parámetros), o undefined si no está catalogada. */
function texto(clave: string): string | undefined {
  const e = CATALOGO[clave];
  const tx = e?.[_idioma];
  return e && tx !== undefined ? componer(e, tx) : undefined;
}

// ─────────────────────────────────────────────────────────────────────────────
// CATÁLOGO DE FRASES
// Estructura:  clave -> { es: "...", en: "...", [otros idiomas] }
// Los {placeholders} se rellenan con los params de t().
//
// Terminología futsal (EN): match, goal, foul, yellow/red card, sending-off,
// bench, line-up, penalty shootout, timer, period, shot, save, opponent.
// "rival" → "opponent". "parte" → "period/half". "tanda" → "shootout".
// ─────────────────────────────────────────────────────────────────────────────
export const CATALOGO: Record<string, Entrada> = {
  // ── Informe de partido (completado 1/9/2026: todo lo del informe
  //    del club salvo lo que necesita GPS) ──
  inf_cargando: { es: "Cargando…", en: "Loading…", it: "Caricamento…" },
  inf_sin_partido: { es: "No hay ningún partido abierto.", en: "No match is open.", it: "Non c'è nessuna partita aperta." },
  inf_volver: { es: "Volver", en: "Back", it: "Indietro" },
  inf_guardar_pdf: { es: "Guardar como PDF", en: "Save as PDF", it: "Salva come PDF" },
  inf_aviso_imprimir: { es: "Se abrirá el cuadro de imprimir del iPad. Ahí eliges Guardar en Archivos, o lo compartes por correo o WhatsApp desde el mismo sitio.", en: "The iPad print dialog will open. Choose Save to Files there, or share it by email or WhatsApp from the same place.", it: "Si aprirà la finestra di stampa dell'iPad. Da lì scegli Salva su File, oppure lo condividi per email o WhatsApp dallo stesso posto." },
  inf_titulo: { es: "Informe de partido", en: "Match report", it: "Report della partita" },
  inf_local: { es: "Local", en: "Home", it: "In casa" },
  inf_visitante: { es: "Visitante", en: "Away", it: "In trasferta" },
  inf_con_video: { es: "revisado con vídeo", en: "reviewed on video", it: "rivisto con il video" },
  inf_en_directo: { es: "apuntado en directo", en: "recorded live", it: "registrato dal vivo" },
  inf_sec_goles: { es: "Goles", en: "Goals", it: "Gol" },
  inf_sin_goles: { es: "Sin goles.", en: "No goals.", it: "Nessun gol." },
  inf_asist: { es: "asist.", en: "assist", it: "assist" },
  inf_sec_equipo: { es: "Estadísticas del partido", en: "Match statistics", it: "Statistiche della partita" },
  inf_disparos: { es: "Disparos", en: "Shots", it: "Tiri" },
  inf_a_puerta: { es: "A puerta", en: "On target", it: "In porta" },
  inf_fuera: { es: "Fuera", en: "Off target", it: "Fuori" },
  inf_palo: { es: "Al palo", en: "Woodwork", it: "Sul palo" },
  inf_bloqueados: { es: "Bloqueados", en: "Blocked", it: "Murati" },
  inf_faltas: { es: "Faltas", en: "Fouls", it: "Falli" },
  inf_amarillas: { es: "Amarillas", en: "Yellow cards", it: "Ammonizioni" },
  inf_tm: { es: "Tiempos muertos", en: "Time-outs", it: "Time out" },
  inf_robos: { es: "Robos", en: "Steals", it: "Recuperi" },
  inf_cortes: { es: "Cortes", en: "Interceptions", it: "Intercetti" },
  inf_perdidas: { es: "Pérdidas", en: "Turnovers", it: "Palle perse" },
  inf_divididos: { es: "Divididos", en: "50-50s", it: "Palle contese" },
  inf_sec_jugadores: { es: "Jugadores de campo", en: "Outfield players", it: "Giocatori di movimento" },
  inf_jugador: { es: "Jugador", en: "Player", it: "Giocatore" },
  inf_min: { es: "Min", en: "Min", it: "Min" },
  inf_asist_col: { es: "Asist.", en: "Ast.", it: "Assist" },
  inf_disp: { es: "Disp.", en: "Sh.", it: "Tiri" },
  inf_pta: { es: "A pta.", en: "On tgt.", it: "In porta" },
  inf_perd: { es: "Pérd.", en: "TO", it: "Perse" },
  inf_bd: { es: "Divid.", en: "50-50", it: "Contese" },
  inf_nota_masmenos: { es: "± = goles a favor menos goles en contra con ese jugador en pista.", en: "± = goals for minus goals against while that player was on court.", it: "± = gol fatti meno gol subiti con quel giocatore in campo." },
  inf_sec_porteros: { es: "Porteros", en: "Goalkeepers", it: "Portieri" },
  inf_portero: { es: "Portero", en: "Goalkeeper", it: "Portiere" },
  inf_paradas: { es: "Paradas", en: "Saves", it: "Parate" },
  inf_encajados: { es: "Encajados", en: "Conceded", it: "Subiti" },
  inf_pct_parada: { es: "% parada", en: "Save %", it: "% parate" },
  inf_sec_cronograma: { es: "Rotaciones", en: "Rotations", it: "Rotazioni" },
  inf_nota_cronograma: { es: "Cada barra son los tramos que ese jugador estuvo en pista, de principio a fin del partido.", en: "Each bar shows the spells that player spent on court, from start to end of the match.", it: "Ogni barra sono i tratti in cui quel giocatore è stato in campo, dall'inizio alla fine della partita." },
  inf_sec_quintetos: { es: "Rendimiento por quinteto", en: "Performance by lineup", it: "Rendimento per quintetto" },
  inf_titulares: { es: "Quinteto inicial", en: "Starting five", it: "Quintetto iniziale" },
  inf_kpi_disparos: { es: "Disparos", en: "Shots", it: "Tiri" },
  inf_kpi_apuerta: { es: "A puerta", en: "On target", it: "In porta" },
  inf_kpi_faltas: { es: "Faltas", en: "Fouls", it: "Falli" },
  inf_kpi_duracion: { es: "Duración", en: "Duration", it: "Durata" },
  inf_leyenda_partes: {
    es: "Cada cifra es la del partido; debajo, en pequeño, la de cada parte ({partes}).",
    en: "Each figure is the full-match one; below, in small print, each half ({partes}).",
    it: "Ogni cifra è quella della partita; sotto, in piccolo, quella di ogni tempo ({partes}).",
  },
  inf_kpi_efectividad: { es: "Efectividad", en: "Conversion", it: "Efficacia" },
  inf_sec_valoracion: { es: "Valoración del partido", en: "Match rating", it: "Valutazione della partita" },
  inf_val: { es: "Val.", en: "Rating", it: "Val." },
  inf_val_40: { es: "Val./40'", en: "Rating/40'", it: "Val./40'" },
  inf_val_video: { es: "De vídeo", en: "From video", it: "Da video" },
  inf_nota_val: {
    es: "La valoración es la SUMA de puntos por acción, sin techo: un partidazo puede ser 20 y un mal partido, negativo. Val./40' es el ritmo, para comparar a quien juega 12 minutos con quien juega 40. Gol +3 · asistencia +2 · robo +1 · corte +0,75 · dividido ganado +0,5 / perdido −0,25 · disparo a puerta +0,4 · palo +0,3 · bloqueado +0,1 · fuera +0,05 · pérdida forzada −0,75 / no forzada −1,5 · gol a favor en pista +1 / en contra −1 · falta −0,25 · amarilla −0,5 · roja −2. Porteros: parada +0,8 · gol encajado −1,5 · portería a cero (≥20') +2. La columna «De vídeo» son los duelos, 1x1, anticipaciones, pases de gol (+2, como una asistencia), coberturas, saques y pases, que solo se cogen revisando la grabación.",
    en: "The rating is the SUM of points per action, with no cap: a great match can be 20 and a poor one, negative. Rating/40' is the rate, so a player with 12 minutes can be compared with one who played 40. Goal +3 · assist +2 · steal +1 · interception +0.75 · loose ball won +0.5 / lost −0.25 · shot on target +0.4 · post +0.3 · blocked +0.1 · off target +0.05 · forced turnover −0.75 / unforced −1.5 · goal for while on court +1 / against −1 · foul −0.25 · yellow −0.5 · red −2. Goalkeepers: save +0.8 · goal conceded −1.5 · clean sheet (≥20') +2. The «From video» column is duels, one-on-ones, anticipations, key passes (+2, like an assist), covers, throws and passes, which only come from reviewing the footage.",
    it: "La valutazione è la SOMMA dei punti per azione, senza tetto: una grande partita può valere 20 e una brutta, negativo. Val./40' è il ritmo, per confrontare chi gioca 12 minuti con chi ne gioca 40. Gol +3 · assist +2 · recupero +1 · intercetto +0,75 · palla contesa vinta +0,5 / persa −0,25 · tiro in porta +0,4 · palo +0,3 · murato +0,1 · fuori +0,05 · palla persa forzata −0,75 / non forzata −1,5 · gol a favore in campo +1 / contro −1 · fallo −0,25 · giallo −0,5 · rosso −2. Portieri: parata +0,8 · gol subito −1,5 · porta inviolata (≥20') +2. La colonna «Da video» sono duelli, uno contro uno, anticipi, passaggi chiave (+2, come un assist), coperture, rilanci e passaggi, che si raccolgono solo rivedendo la registrazione.",
  },
  inf_nota_val_directo: {
    es: "Este partido se apuntó en directo, así que la nota no incluye lo que solo se coge revisando el vídeo (duelos, 1x1, anticipaciones, pases de gol, coberturas, saques). Al rehacerlo con el vídeo, la valoración cambia.",
    en: "This match was recorded live, so the rating leaves out everything that only comes from reviewing the footage (duels, one-on-ones, anticipations, key passes, covers, throws). Redo it with video and the rating changes.",
    it: "Questa partita è stata registrata dal vivo, quindi la valutazione non include ciò che si ricava solo rivedendo il video (duelli, uno contro uno, anticipi, passaggi chiave, coperture, rilanci). Rifacendola con il video, la valutazione cambia.",
  },
  inf_sec_rotaciones: { es: "Rotaciones individuales", en: "Individual rotations", it: "Rotazioni individuali" },
  inf_periodos: { es: "Periodos en pista", en: "Spells on court", it: "Periodi in campo" },
  inf_veces: { es: "Veces", en: "Spells", it: "Volte" },
  inf_nota_rotaciones: {
    es: "Cada cifra es lo que duró un turno en pista; debajo, en pequeño, el minuto de la parte en que entró. Un turno que cruza el descanso cuenta como dos. En gris, los de menos de 15 s (casi siempre un cambio corregido): no cuentan en «Veces» ni en el turno medio.",
    en: "Each figure is how long one spell on court lasted; below, in small print, the minute of the half when he went on. A spell across half-time counts as two. In grey, spells under 15 s (usually a corrected substitution): left out of «Spells» and the average.",
    it: "Ogni cifra è la durata di un turno in campo; sotto, in piccolo, il minuto del tempo in cui è entrato. Un turno a cavallo dell'intervallo conta come due. In grigio, quelli sotto i 15 s (di solito un cambio corretto): non contano nelle «Volte» né nella media.",
  },
  inf_turnos_parte: { es: "Turnos {parte}", en: "Spells {parte}", it: "Turni {parte}" },
  inf_turno_medio: { es: "Turno medio", en: "Avg. spell", it: "Turno medio" },
  inf_cr_goles: { es: "Goles", en: "Goals", it: "Gol" },
  inf_cr_disparos: { es: "Disparos", en: "Shots", it: "Tiri" },
  inf_cr_faltas: { es: "Faltas", en: "Fouls", it: "Falli" },
  inf_cr_tarjetas: { es: "Tarjetas", en: "Cards", it: "Cartellini" },
  inf_cr_tm: { es: "Tiempos muertos", en: "Time-outs", it: "Time-out" },
  inf_cr_situaciones: { es: "Portero-jugador / expulsión", en: "Fly keeper / sending-off", it: "Portiere di movimento / espulsione" },
  inf_cr_ley_filas: { es: "En cada carril: arriba {nos}, abajo {rival}.", en: "In each lane: {nos} on top, {rival} below.", it: "In ogni corsia: sopra {nos}, sotto {rival}." },
  inf_cr_ley_gol: { es: "gol", en: "goal", it: "gol" },
  inf_cr_ley_puerta: { es: "a puerta", en: "on target", it: "in porta" },
  inf_cr_ley_otro: { es: "fuera, palo o bloqueado", en: "off target, post or blocked", it: "fuori, palo o respinto" },
  inf_cr_ley_falta: { es: "falta", en: "foul", it: "fallo" },
  inf_cr_ley_acumulada: { es: "6ª falta o más (doble penalti)", en: "6th foul or more (10 m)", it: "6º fallo o più (tiro libero)" },
  inf_cr_ley_tarjetas: { es: "amarilla · roja", en: "yellow · red", it: "giallo · rosso" },
  inf_cr_ley_tm: { es: "tiempo muerto", en: "time-out", it: "time-out" },
  inf_cr_ley_pj: { es: "portero-jugador", en: "fly keeper", it: "portiere di movimento" },
  inf_cr_ley_exp: { es: "con uno menos por expulsión", en: "a player down (sending-off)", it: "in inferiorità (espulsione)" },
  inf_sec_cuartetos: { es: "Rendimiento por cuarteto", en: "Performance by outfield four", it: "Rendimento per quartetto" },
  inf_cuarteto: { es: "Cuarteto", en: "Outfield four", it: "Quartetto" },
  inf_nota_cuartetos: {
    es: "El cuarteto son los cuatro de campo, sin el portero: el portero cambia por motivos que no son de juego y ensuciaría la comparación.",
    en: "The four outfield players, goalkeeper excluded: the keeper changes for reasons unrelated to play and would blur the comparison.",
    it: "Il quartetto sono i quattro di movimento, senza il portiere: il portiere cambia per motivi che non riguardano il gioco e falserebbe il confronto.",
  },
  inf_sec_tramos: { es: "Cuándo se marcaron los goles", en: "When the goals came", it: "Quando sono arrivati i gol" },
  inf_sec_situaciones: { es: "Disparos por situación", en: "Shots by game state", it: "Tiri per situazione" },
  sit_situacion: { es: "Situación", en: "Situation", it: "Situazione" },
  sit_tiempo: { es: "Tiempo", en: "Time", it: "Tempo" },
  sit_favor: { es: "A favor", en: "For", it: "A favore" },
  sit_contra: { es: "En contra", en: "Against", it: "Contro" },
  sit_cab_disp: { es: "Disp.", en: "Shots", it: "Tiri" },
  sit_cab_puerta: { es: "A puerta", en: "On target", it: "In porta" },
  sit_cab_goles: { es: "Goles", en: "Goals", it: "Gol" },
  sit_pj_nuestro: { es: "Nuestro portero-jugador", en: "Our flying goalkeeper", it: "Nostro portiere di movimento" },
  sit_pj_rival: { es: "Portero-jugador rival", en: "Opponent flying goalkeeper", it: "Portiere di movimento avversario" },
  sit_exp_nuestra: { es: "Con uno menos (expulsión nuestra)", en: "Down a player (our red card)", it: "In inferiorità (nostra espulsione)" },
  sit_exp_rival: { es: "Con uno más (expulsión suya)", en: "Up a player (their red card)", it: "In superiorità (loro espulsione)" },
  sit_resto: { es: "Resto del partido", en: "Rest of the match", it: "Resto della partita" },
  sit_nota: {
    es: "Tiempo: lo que duró cada situación. Portero-jugador nuestro, solo el rato sin portero en pista; el suyo, lo marcado con el botón PJ RIVAL. Expulsión: 2 minutos o hasta el gol del que tiene uno más.",
    en: "Time: how long each situation lasted. Our flying goalkeeper counts only the time with no keeper on court; theirs, what was marked with the OPP. 5v4 button. Red card: 2 minutes or until the side with the extra player scores.",
    it: "Tempo: quanto è durata ogni situazione. Il nostro portiere di movimento conta solo il tempo senza portiere in campo; il loro, quanto segnato col pulsante PORT. MOV. AVV. Espulsione: 2 minuti o fino al gol di chi è in superiorità.",
  },
  sit_nota_solape: {
    es: "Hubo situaciones a la vez: un disparo en ese rato cuenta en las dos filas.",
    en: "Some situations overlapped: a shot in that spell counts in both rows.",
    it: "Alcune situazioni si sono sovrapposte: un tiro in quel momento conta in entrambe le righe.",
  },
  sit_nota_cuando: {
    es: "Cuándo: lo que quedaba en la parte (reloj en cuenta atrás); del portero-jugador, la 1.ª vez que se sacó en cada parte.",
    en: "When: time left in the half (countdown clock); for the flying goalkeeper, the first time it was used in each half.",
    it: "Quando: il tempo che mancava nel tempo di gioco (cronometro alla rovescia); per il portiere di movimento, la 1ª volta in ogni tempo.",
  },
  inf_nota_tramos: {
    es: "Goles por tramos de cinco minutos. En verde los nuestros, en rojo los del rival.",
    en: "Goals in five-minute blocks. Ours in green, the opponent's in red.",
    it: "Gol in blocchi di cinque minuti. In verde i nostri, in rosso quelli avversari.",
  },
  inf_sec_tanda: { es: "Tanda de penaltis", en: "Penalty shootout", it: "Serie di rigori" },
  inf_equipo: { es: "Equipo", en: "Team", it: "Squadra" },
  inf_tirador: { es: "Tirador", en: "Taker", it: "Tiratore" },
  inf_resultado: { es: "Resultado", en: "Result", it: "Esito" },
  inf_nota_campo: {
    es: "Cada zona lleva el número de disparos que salieron de ahí; cuanto más intenso, más se tiró. Cada equipo ataca hacia la portería que tiene enfrente: los nuestros hacia la derecha y los suyos hacia la izquierda.",
    en: "Each zone shows how many shots came from there; the darker, the more shots. Each side attacks the goal in front of it: ours to the right, theirs to the left.",
    it: "Ogni zona riporta quanti tiri sono partiti da lì; più è intensa, più si è tirato. Ogni squadra attacca la porta che ha davanti: noi verso destra, loro verso sinistra.",
  },
  inf_sec_mapas_juego: { es: "Dónde se recupera y dónde se pierde", en: "Where the ball is won and lost", it: "Dove si recupera e dove si perde" },
  inf_m_recuperaciones: { es: "Recuperaciones", en: "Ball recoveries", it: "Recuperi" },
  inf_m_perdidas: { es: "Pérdidas", en: "Turnovers", it: "Palle perse" },
  inf_m_faltas: { es: "Faltas cometidas", en: "Fouls conceded", it: "Falli commessi" },
  inf_nota_mapas_juego: {
    es: "Solo salen en los partidos revisados con vídeo: en directo no da tiempo a marcar el sitio de cada acción, así que el mapa saldría vacío en vez de equivocado.",
    en: "Only in matches reviewed on video: live there is no time to mark where each action happened, so the map would come out empty rather than wrong.",
    it: "Solo nelle partite riviste con il video: dal vivo non c'è tempo per segnare dove avviene ogni azione, quindi la mappa resterebbe vuota invece che sbagliata.",
  },
  inf_quinteto: { es: "Quinteto", en: "Lineup", it: "Quintetto" },
  inf_gf: { es: "GF", en: "GF", it: "GF" },
  inf_gc: { es: "GC", en: "GA", it: "GS" },
  inf_nota_quintetos: { es: "Los diez quintetos con más minutos. ± = goles a favor menos en contra con ellos en pista.", en: "The ten lineups with most minutes. ± = goals for minus against while on court.", it: "I dieci quintetti con più minuti. ± = gol fatti meno subiti con loro in campo." },
  inf_sec_jugadas: { es: "Goles por tipo de jugada", en: "Goals by type of play", it: "Gol per tipo di azione" },
  inf_jugada: { es: "Jugada", en: "Play", it: "Azione" },
  inf_sec_zonas: { es: "Mapas de zona", en: "Zone maps", it: "Mappe di zona" },
  inf_z_porteria_favor: { es: "Portería · a favor", en: "Goal mouth · for", it: "Porta · a favore" },
  inf_z_campo_favor: { es: "Zonas de disparo · a favor", en: "Shooting zones · for", it: "Zone di tiro · a favore" },
  inf_z_porteria_contra: { es: "Portería · en contra", en: "Goal mouth · against", it: "Porta · contro" },
  inf_z_campo_contra: { es: "Zonas de disparo · en contra", en: "Shooting zones · against", it: "Zone di tiro · contro" },
  inf_sec_video: { es: "Duelos y uno contra uno", en: "Duels and one-on-ones", it: "Duelli e uno contro uno" },
  inf_video_porteros: { es: "Porteros", en: "Goalkeepers", it: "Portieri" },
  inf_saques: { es: "Saques", en: "Throws", it: "Rilanci" },
  inf_achiques: { es: "Achiques", en: "Closing down", it: "Uscite" },
  inf_cob_balon: { es: "Cob. balón", en: "Ball cover", it: "Cop. palla" },
  inf_cob_hombre: { es: "Cob. hombre", en: "Man cover", it: "Cop. uomo" },
  inf_pases: { es: "Pases", en: "Passes", it: "Passaggi" },
  inf_sec_otros: { es: "Penaltis, 10 metros, FSB y tarjetas", en: "Penalties, 10m, no-wall free kicks and cards", it: "Rigori, 10 metri, tiri liberi senza barriera e cartellini" },
  inf_penaltis: { es: "Penaltis, 10 metros y FSB", en: "Penalties, 10m and no-wall free kicks", it: "Rigori, 10 metri e tiri liberi senza barriera" },
  inf_tarjetas: { es: "Tarjetas", en: "Cards", it: "Cartellini" },
  inf_duelo_c: { es: "Duelo cierre", en: "Defender duel", it: "Duello difensore" },
  inf_duelo_p: { es: "Duelo pívot", en: "Pivot duel", it: "Duello pivot" },
  inf_1x1_atq: { es: "1x1 atq.", en: "1v1 att.", it: "1c1 att." },
  inf_1x1_def: { es: "1x1 def.", en: "1v1 def.", it: "1c1 dif." },
  inf_anticipacion: { es: "Anticip.", en: "Anticip.", it: "Anticipi" },
  inf_pase_gol: { es: "P. gol", en: "Key p.", it: "P. chiave" },
  inf_ult_cob: { es: "Últ. cob.", en: "Last cover", it: "Ult. cop." },
  inf_corte_conex: { es: "Cortes conex.", en: "Conn. cuts", it: "Intercetti conn." },
  inf_conex_pivot: { es: "Conex. pívot", en: "To pivot", it: "Conn. pivot" },
  inf_recibe_pivot: { es: "Recibe pívot", en: "As pivot", it: "Riceve da pivot" },
  inf_nota_video: { es: "Ganados/intentos; en anticipaciones, buenas/total; P. gol, pases de gol (ocasión clara que no acabó en gol). Solo se cuenta en los partidos revisados con vídeo: en directo no da tiempo.", en: "Won/attempts; for anticipations, good/total; Key p., key passes (a clear chance that did not end in a goal). Only recorded in matches reviewed on video: there is no time live.", it: "Vinti/tentativi; negli anticipi, buoni/totale; P. chiave, passaggi chiave (occasione netta non finita in gol). Si conta solo nelle partite riviste con il video: dal vivo non c'è tempo." },
  // ══════════════════ GENÉRICOS / COMUNES ══════════════════
  cargando: { es: "Cargando…", en: "Loading…", it: "Caricamento…" },
  inicio: { ico: "🏠", es: "Inicio", en: "Home", it: "Home" },
  atras: { es: "← Atrás", en: "← Back", it: "← Indietro" },
  guardar: { es: "GUARDAR", en: "SAVE", it: "SALVA" },
  cancelar: { es: "Cancelar", en: "Cancel", it: "Annulla" },
  reiniciar: { es: "Reiniciar", en: "Reset", it: "Reimposta" },
  sin_asignar: { es: "SIN ASIGNAR", en: "UNASSIGNED", it: "NON ASSEGNATO" },
  sin_asignar_min: { es: "Sin asignar", en: "Unassigned", it: "Non assegnato" },
  saltar_zona_guardar: { es: "Saltar zona y guardar", en: "Skip zone and save", it: "Salta zona e salva" },
  saltar_zona_campo: { es: "Saltar zona del campo", en: "Skip pitch zone", it: "Salta zona del campo" },
  saltar_zona_campo_corto: { es: "Saltar zona campo", en: "Skip pitch zone", it: "Salta zona campo" },
  saltar_zona_porteria: { es: "Saltar zona portería", en: "Skip goal zone", it: "Salta zona porta" },
  saltar_zona_porteria_guardar: { es: "Saltar zona portería y guardar", en: "Skip goal zone and save", it: "Salta zona porta e salva" },
  cuerpo_tecnico: { ico: "🧠", es: "Cuerpo técnico (CT)", en: "Coaching staff (CS)", it: "Staff tecnico (ST)" },

  // ══════════════════ HOME (page.tsx) ══════════════════
  home_titulo: { ico: "⚽", es: "Crono {marca}", en: "{marca} Timer", it: "Cronometro {marca}" },
  home_subtitulo: {
    es: "Cronómetro y registro en directo para el banquillo del {club}.",
    en: "Live match timer and event tracker for the {club} bench.",
    it: "Cronometro e registro in diretta per la panchina del {club}.",
  },
  home_partido_en_curso: { ico: "⏳", es: "Hay un partido en curso", en: "A match is in progress", it: "C'è una partita in corso" },
  home_continuar: { ico: "⏯", es: "Continuar", en: "Resume", it: "Riprendi" },
  home_nuevo: { ico: "🏁", es: "Nuevo partido", en: "New match", it: "Nuova partita" },
  home_guardados: { ico: "📋", es: "Partidos guardados", en: "Saved matches", it: "Partite salvate" },
  home_sin_partidos: { es: "Aún no hay partidos guardados. Crea uno con «Nuevo partido».", en: "No saved matches yet. Create one with “New match”.", it: "Ancora nessuna partita salvata. Creane una con «Nuova partita»." },
  home_ver_stats: { ico: "📊", es: "Estadísticas", en: "Stats", it: "Statistiche" },
  home_rehacer: { ico: "🎥", es: "Rehacer con vídeo", en: "Redo with video", it: "Rifai col video" },
  home_rehacer_explica: { es: "Se creará un partido NUEVO desde cero, en modo vídeo, con la misma alineación y datos del encuentro, para rehacerlo viendo el vídeo. El del directo se conserva.", en: "A brand-new match will be created from scratch, in video mode, with the same lineup and match info, to redo it while watching the video. The live one is kept.", it: "Verrà creata una partita NUOVA da zero, in modalità video, con la stessa formazione e dati, per rifarla guardando il video. Quella in diretta si conserva." },
  home_rehacer_donde: { es: "¿Jugamos en casa o fuera?", en: "Did we play at home or away?", it: "Abbiamo giocato in casa o in trasferta?" },
  home_rehacer_casa: { ico: "🏠", es: "En casa", en: "Home", it: "In casa" },
  home_rehacer_fuera: { ico: "✈️", es: "Fuera", en: "Away", it: "In trasferta" },
  home_rehacer_nota: { es: "Viene marcado lo que tenía el partido original. Si estaba mal, tócalo aquí.", en: "It comes set as in the original match. If that was wrong, change it here.", it: "È già impostato come nella partita originale. Se era sbagliato, cambialo qui." },
  home_rehacer_ok: { ico: "🎥", es: "Rehacer", en: "Redo", it: "Rifai" },
  home_rehacer_creando: { es: "Creando…", en: "Creating…", it: "Creazione…" },
  home_borrar: { es: "Borrar partido", en: "Delete match", it: "Elimina partita" },
  home_borrar_confirm: { es: "¿Borrar este partido? No se puede deshacer.", en: "Delete this match? This can't be undone.", it: "Eliminare questa partita? Non è reversibile." },
  home_modo_directo: { ico: "🔴", es: "Directo", en: "Live", it: "Diretta" },
  home_modo_video: { ico: "🎥", es: "Vídeo", en: "Video", it: "Video" },
  home_estado_curso: { es: "En curso", en: "In progress", it: "In corso" },
  home_estado_fin: { es: "Finalizado", en: "Finished", it: "Finita" },
  home_totales: { ico: "📊", es: "Totales de la temporada", en: "Season totals",
                  it: "Totali della stagione" },
  res_informe_pdf: { ico: "📄", es: "Informe PDF", en: "PDF report",
                     it: "Report PDF" },
  home_offline: {
    es: "Funciona offline. Instala en el iPad como app: Compartir → Añadir a pantalla inicio.",
    en: "Works offline. Install on the iPad as an app: Share → Add to Home Screen.",
    it: "Funziona offline. Installa sull'iPad come app: Condividi → Aggiungi a Home.",
  },

  // ══════════════════ LOGIN (AuthGate.tsx) ══════════════════
  login_titulo: { es: "Crono {marca}", en: "{marca} Timer", it: "Cronometro {marca}" },
  login_subtitulo: {
    es: "Acceso restringido al cuerpo técnico. Introduce la contraseña.",
    en: "Restricted access for the coaching staff. Enter the password.",
    it: "Accesso riservato allo staff tecnico. Inserisci la password.",
  },
  login_placeholder: { es: "Contraseña", en: "Password", it: "Password" },
  login_incorrecta: { es: "Contraseña incorrecta.", en: "Incorrect password.", it: "Password errata." },
  login_error_validar: { es: "Error al validar: {detalle}", en: "Validation error: {detalle}", it: "Errore di convalida: {detalle}" },
  login_comprobando: { es: "Comprobando…", en: "Checking…", it: "Verifica in corso…" },
  login_entrar: { es: "Entrar", en: "Enter", it: "Entra" },
  login_olvidada: {
    es: "Si la has olvidado, pregunta a Arkaitz.",
    en: "If you forgot it, ask Arkaitz.",
    it: "Se l'hai dimenticata, chiedi ad Arkaitz.",
  },
  // Para los clubes que NO son el Inter (9/12/2026): sin nombre propio.
  login_olvidada_club: {
    es: "Si la has olvidado, pregúntale al administrador de tu club.",
    en: "If you forgot it, ask your club's administrator.",
    it: "Se l'hai dimenticata, chiedi all'amministratore del tuo club.",
  },
  // Plantilla cifrada (25/11/2026): el aparato ya estaba dentro, pero esta
  // versión trae la plantilla cifrada y hay que abrirla una vez.
  plant_titulo: { es: "Una sola vez: escribe la contraseña", en: "Just once: enter the password", it: "Una sola volta: inserisci la password" },
  plant_explica: {
    es: "Esta versión del crono guarda la plantilla protegida. Escribe la contraseña de siempre para cargarla en este aparato: después funciona sin conexión y no se vuelve a pedir.",
    en: "This version of the timer keeps the squad protected. Enter the usual password to load it on this device: after that it works offline and is not asked again.",
    it: "Questa versione del cronometro tiene la rosa protetta. Inserisci la solita password per caricarla su questo dispositivo: poi funziona senza connessione e non viene più chiesta.",
  },
  plant_cargar: { es: "Cargar la plantilla", en: "Load the squad", it: "Carica la rosa" },
  plant_partido_titulo: { es: "Hay un partido a medias", en: "There is a match in progress", it: "C'è una partita in corso" },
  plant_partido_explica: {
    es: "Contra {rival}. Puedes seguirlo ahora sin contraseña, con los jugadores convocados de ese partido. Escribe la contraseña cuando acabe.",
    en: "Against {rival}. You can carry on now without the password, with that match's squad. Enter the password when it ends.",
    it: "Contro {rival}. Puoi continuare ora senza password, con i convocati di quella partita. Inserisci la password alla fine.",
  },
  plant_partido_seguir: { es: "Seguir el partido sin contraseña", en: "Carry on without the password", it: "Continua senza password" },
  plant_aviso_vieja: {
    es: "Hay una plantilla nueva en esta versión. Escribe la contraseña para cargarla (mientras, sigue la de antes).",
    en: "This version has a new squad. Enter the password to load it (until then, the previous one is used).",
    it: "Questa versione ha una nuova rosa. Inserisci la password per caricarla (nel frattempo resta quella precedente).",
  },
  plant_aviso_provisional: {
    es: "Plantilla provisional: solo los convocados del partido a medias, sin dorsales. Escribe la contraseña para cargar la de verdad.",
    en: "Temporary squad: only the players of the match in progress, without numbers. Enter the password to load the real one.",
    it: "Rosa provvisoria: solo i convocati della partita in corso, senza numeri. Inserisci la password per caricare quella vera.",
  },
  plant_aviso_boton: { es: "Escribir la contraseña", en: "Enter the password", it: "Inserisci la password" },
  plant_cerrar: { es: "Ahora no", en: "Not now", it: "Non ora" },
  // Pantalla de contraseña con el aspecto nuevo (23/11/2026).
  login_reintentar: {
    es: "Revisa mayúsculas y números y vuelve a probar.",
    en: "Check capitals and numbers and try again.",
    it: "Controlla maiuscole e numeri e riprova.",
  },
  login_mostrar: { es: "Mostrar contraseña", en: "Show password", it: "Mostra password" },
  login_ocultar: { es: "Ocultar contraseña", en: "Hide password", it: "Nascondi password" },
  login_sin_red: {
    es: "Funciona sin conexión: la contraseña se comprueba en este aparato.",
    en: "Works offline: the password is checked on this device.",
    it: "Funziona offline: la password viene verificata su questo dispositivo.",
  },

  // ══════════════════ NUEVO PARTIDO (nuevo/page.tsx) ══════════════════
  nuevo_titulo: { ico: "⚽", es: "Nuevo partido", en: "New match", it: "Nuova partita" },
  nuevo_modo: { es: "¿Cómo vas a cronometrar este partido?", en: "How will you track this match?", it: "Come cronometrerai questa partita?" },
  nuevo_modo_directo: { es: "DIRECTO", en: "LIVE", it: "DIRETTA" },
  nuevo_modo_directo_sub: { es: "En el banquillo · rápido, sin zonas", en: "On the bench · fast, no zones", it: "In panchina · veloce, senza zone" },
  nuevo_modo_video: { es: "VÍDEO", en: "VIDEO", it: "VIDEO" },
  nuevo_modo_video_sub: { es: "Revisión con grabación · todo el detalle", en: "Reviewing footage · full detail", it: "Revisione col video · tutto il dettaglio" },
  nuevo_rival: { es: "Rival", en: "Opponent", it: "Avversario" },
  // Demo (12/11/2026): sin rivales reales ni en los ejemplos; el resto de clientes, igual.
  nuevo_rival_ph: { es: process.env.NEXT_PUBLIC_CLIENTE === "pulso" ? "Ej: ALMENDRO" : "Ej: VALDEPEÑAS", en: "e.g. TIGERS", it: process.env.NEXT_PUBLIC_CLIENTE === "pulso" ? "Es: ALMENDRO" : "Es: VALDEPEÑAS" },
  nuevo_id_partido: { es: "ID partido", en: "Match ID", it: "ID partita" },
  nuevo_fecha: { es: "Fecha", en: "Date", it: "Data" },
  nuevo_hora: { es: "Hora", en: "Time", it: "Ora" },
  nuevo_lugar: { es: "Lugar", en: "Venue", it: "Luogo" },
  nuevo_lugar_ph: { es: "Pabellón...", en: "Arena...", it: "Palazzetto..." },
  nuevo_competicion: { es: "Competición", en: "Competition", it: "Competizione" },
  nuevo_inter_local: { es: "{equipo} juega como LOCAL", en: "{equipo} plays at HOME", it: "{equipo} gioca in CASA" },
  nuevo_duracion_titulo: { es: "Duración por parte (min) — preset:", en: "Half length (min) — preset:", it: "Durata per tempo (min) — preset:" },
  nuevo_1a_parte: { es: "1ª parte", en: "1st half", it: "1º tempo" },
  nuevo_2a_parte: { es: "2ª parte", en: "2nd half", it: "2º tempo" },
  nuevo_prorroga1_no: { es: "Prórroga 1 (0 = no)", en: "Extra time 1 (0 = none)", it: "Supplementare 1 (0 = no)" },
  nuevo_prorroga2_no: { es: "Prórroga 2 (0 = no)", en: "Extra time 2 (0 = none)", it: "Supplementare 2 (0 = no)" },
  nuevo_permite_tanda: {
    es: "Permite tanda de penaltis si hay empate (eliminatoria)",
    en: "Allow penalty shootout if drawn (knockout)",
    it: "Consenti serie di rigori in caso di pareggio (eliminazione diretta)",
  },
  // {equipo} y no "INTER" fijo: esta misma pantalla la ven la demo comercial y
  // el filial, y preguntaba por el Inter en los tres builds (visto 28/8 al
  // montar el crono del filial).
  nuevo_direccion_pregunta: {
    es: "¿Hacia dónde ataca {equipo} en la 1ª parte? (vista del banquillo)",
    en: "Which way does {equipo} attack in the 1st half? (bench view)",
    it: "Verso dove attacca {equipo} nel 1º tempo? (vista dalla panchina)",
  },
  nuevo_izquierda: { es: "← Izquierda", en: "← Left", it: "← Sinistra" },
  nuevo_derecha: { es: "Derecha →", en: "Right →", it: "Destra →" },
  nuevo_direccion_nota: {
    es: "En 2ª parte cambian de campo automáticamente. El rival siempre ataca en sentido contrario a {equipo}.",
    en: "In the 2nd half they switch ends automatically. The opponent always attacks the opposite way to {equipo}.",
    it: "Nel 2º tempo cambiano campo automaticamente. L'avversario attacca sempre nel senso opposto a {equipo}.",
  },
  nuevo_convocados: { es: "Convocados (toca para conmutar)", en: "Squad (tap to toggle)", it: "Convocati (tocca per cambiare)" },
  nuevo_convocados_count: { es: "{n} convocados", en: "{n} called up", it: "{n} convocati" },
  nuevo_aviso_14: { es: "Hay {n} convocados: lo habitual son 14.", en: "{n} players called up: the usual squad is 14.", it: "{n} convocati: di solito sono 14." },
  nuevo_confirm_14: { es: "Hay {n} convocados y lo habitual son 14.\n\nAceptar: empezar el partido así.\nCancelar: volver para corregir la convocatoria.", en: "{n} players are called up and the usual squad is 14.\n\nOK: start the match like this.\nCancel: go back and fix the squad.", it: "Ci sono {n} convocati e di solito sono 14.\n\nOK: inizia la partita così.\nAnnulla: torna a correggere i convocati." },
  nuevo_jugamos_como: { es: "Jugamos como", en: "We play", it: "Giochiamo" },
  nuevo_local: { es: "Local", en: "Home", it: "In casa" },
  nuevo_visitante: { es: "Visitante", en: "Away", it: "In trasferta" },
  nuevo_pista_inicial: { es: "Pista inicial", en: "Starting lineup", it: "Formazione iniziale" },
  nuevo_portero: { ico: "🥅", es: "Portero", en: "Goalkeeper", it: "Portiere" },
  nuevo_pista_n: { ico: "⚽", es: "Pista {n}", en: "Court {n}", it: "Campo {n}" },
  nuevo_elige: { es: "— elige —", en: "— choose —", it: "— scegli —" },
  nuevo_empezar: { ico: "🏁", es: "EMPEZAR PARTIDO", en: "START MATCH", it: "INIZIA PARTITA" },
  nuevo_iniciando: { ico: "⏳", es: "Iniciando…", en: "Starting…", it: "Avvio…" },
  // alerts de validación
  nuevo_alert_rival: { es: "Pon el nombre del rival", en: "Enter the opponent's name", it: "Inserisci il nome dell'avversario" },
  nuevo_alert_id: {
    es: process.env.NEXT_PUBLIC_CLIENTE === "pulso" ? "Pon el ID del partido (ej: J29.ALMENDRO)" : "Pon el ID del partido (ej: J29.VALDEPEÑAS)",
    en: "Enter the match ID (e.g. MD29.TIGERS)",
    it: process.env.NEXT_PUBLIC_CLIENTE === "pulso" ? "Inserisci l'ID della partita (es: J29.ALMENDRO)" : "Inserisci l'ID della partita (es: J29.VALDEPEÑAS)",
  },
  nuevo_alert_cinco: {
    es: "Selecciona los 5 jugadores en pista (portero + 4 campo)",
    en: "Select the 5 players on court (goalkeeper + 4 outfield)",
    it: "Seleziona i 5 giocatori in campo (portiere + 4 di movimento)",
  },
  nuevo_alert_distintos: {
    es: "Los 5 jugadores deben ser distintos",
    en: "The 5 players must be different",
    it: "I 5 giocatori devono essere diversi",
  },
  nuevo_alert_no_convocados: {
    es: "Estos jugadores en pista NO están convocados:\n  · {lista}\n\nMárcalos como convocados arriba o cambia el select por uno que sí esté.",
    en: "These players on court are NOT in the squad:\n  · {lista}\n\nAdd them to the squad above or pick one that is.",
    it: "Questi giocatori in campo NON sono convocati:\n  · {lista}\n\nSegnali come convocati sopra o cambia la selezione con uno che lo sia.",
  },
  nuevo_alert_no_inicio: {
    es: "No pude iniciar el partido. Mira la consola.",
    en: "Couldn't start the match. Try again.",
    it: "Non sono riuscito ad avviare la partita. Controlla la console.",
  },

  // ══════════════════ PARTIDO — HEADER / CONTROLES ══════════════════
  part_cargando: { es: "Cargando…", en: "Loading…", it: "Caricamento…" },
  part_no_en_curso: { es: "No hay partido en curso.", en: "No match in progress.", it: "Nessuna partita in corso." },
  part_crear_nuevo: { ico: "🏁", es: "Crear partido nuevo", en: "Create new match", it: "Crea nuova partita" },
  // Pantallas vacías con el aspecto nuevo (components/PantallaVacia.tsx, 23/11/2026).
  vac_empezar: { es: "Empezar partido", en: "Start a match", it: "Inizia partita" },
  vac_part_ayuda: { es: "Empieza uno nuevo o vuelve al inicio para seguir con uno guardado.", en: "Start a new one or go back home to continue a saved match.", it: "Iniziane una nuova o torna alla home per continuarne una salvata." },
  vac_res_ayuda: { es: "Vuelve al inicio y elige un partido guardado para ver sus estadísticas.", en: "Go back home and pick a saved match to see its stats.", it: "Torna alla home e scegli una partita salvata per vederne le statistiche." },
  vac_inf_ayuda: { es: "Vuelve al inicio y elige un partido guardado para ver su informe.", en: "Go back home and pick a saved match to see its report.", it: "Torna alla home e scegli una partita salvata per vederne il report." },
  part_fin_parte: { ico: "⏱️", es: "Fin de parte", en: "End of half", it: "Fine tempo" },
  part_saca_badge: { ico: "⚽", es: "Saca {equipo}", en: "{equipo} kicks off", it: "Batte {equipo}" },
  part_iniciar: { ico: "▶", es: "INICIAR", en: "START", it: "AVVIA" },
  part_pausar: { ico: "⏸", es: "PAUSAR", en: "PAUSE", it: "PAUSA" },
  part_volver_parte_confirm: {
    es: "¿Volver a la parte anterior? (estás en {parte})",
    en: "Go back to the previous half? (you're in {parte})",
    it: "Tornare al tempo precedente? (sei nel {parte})",
  },
  part_volver_parte_title: {
    es: "Volver a la parte anterior (deshacer {@parte})",
    en: "Go back to the previous half (undo {@parte})",
    it: "Torna al tempo precedente (annulla {@parte})",
  },
  part_parte_btn: { ico: "⏭", es: "parte", en: "half", it: "tempo" },

  // ══════════════════ PARTIDO — BANNERS INFERIORIDAD / SUPERIORIDAD ══════════════════
  part_inferioridad: { es: "INFERIORIDAD · expulsado {jugador}", en: "DOWN A PLAYER · sent off {jugador}", it: "INFERIORITÀ NUMERICA · espulso {jugador}" },
  part_inferioridad_nota: {
    es: "Acaba a los 2 min o si el rival mete gol.",
    en: "Ends after 2 min or if the opponent scores.",
    it: "Termina dopo 2 min o se l'avversario segna.",
  },
  part_superioridad: { es: "SUPERIORIDAD · rival {jugador} fuera", en: "UP A PLAYER · opponent {jugador} off", it: "SUPERIORITÀ NUMERICA · avversario {jugador} fuori" },
  part_pj_rival: {
    es: "{rival} juega con PORTERO-JUGADOR — toca «PJ RIVAL» cuando vuelva a poner portero",
    en: "{rival} is playing with a FLYING GOALKEEPER — tap «OPP. 5v4» when the keeper is back",
    it: "{rival} gioca con il PORTIERE DI MOVIMENTO — tocca «PORT. MOV. AVV.» quando rimette il portiere",
  },
  part_superioridad_nota: {
    es: "Acaba a los 2 min o si nosotros metemos gol.",
    en: "Ends after 2 min or if we score.",
    it: "Termina dopo 2 min o se segniamo noi.",
  },
  // Minuto del reloj en que puede volver el expulsado (25/11/2026). {min} es
  // lo que marcará el reloj grande; {parte}, cuando ya es la parte siguiente.
  part_vuelve: { es: "vuelve en el {min}", en: "back at {min}", it: "rientra al {min}" },
  part_vuelve_parte: { es: "vuelve en el {min} del {parte}", en: "back at {min} ({parte})", it: "rientra al {min} ({parte})" },
  part_inf_terminada: {
    es: "Inferioridad terminada — mete a un jugador",
    en: "Back to even — put a player on",
    it: "Inferiorità terminata — inserisci un giocatore",
  },
  part_inf_huecos: { es: " ({n} huecos)", en: " ({n} slots)", it: " ({n} posti)" },
  part_inf_toca_entra: {
    es: "Toca a quien entra. Vuelves a 5 en pista.",
    en: "Tap who comes on. Back to 5 on court.",
    it: "Tocca chi entra. Torni a 5 in campo.",
  },
  part_inf_nadie: {
    es: "No queda nadie disponible en el banquillo.",
    en: "No one left available on the bench.",
    it: "Non resta nessuno disponibile in panchina.",
  },

  // ══════════════════ PARTIDO — AVISOS PORTEROS ══════════════════
  part_porteros_dos: {
    es: "Hay {n} porteros en pista ({lista}). Revísalo: solo uno puede estar.",
    en: "There are {n} goalkeepers on court ({lista}). Check it: only one is allowed.",
    it: "Ci sono {n} portieri in campo ({lista}). Controlla: solo uno è consentito.",
  },
  part_sin_portero: { es: "Sin portero en pista (portero-jugador).", en: "No goalkeeper on court (flying goalkeeper).", it: "Nessun portiere in campo (portiere di movimento)." },

  // ══════════════════ PARTIDO — AJUSTE RELOJ ══════════════════
  part_ajustar_reloj: { es: "Ajustar reloj:", en: "Adjust clock:", it: "Regola cronometro:" },
  part_modo: { es: "Modo:", en: "Mode:", it: "Modalità:" },
  part_modo_directo: { es: "DIRECTO", en: "LIVE", it: "DIRETTA" },
  part_modo_video: { es: "VÍDEO", en: "VIDEO", it: "VIDEO" },
  part_modo_confirm: {
    es: "¿Cambiar a {modo} con el partido empezado?\n\nCambia lo que se te "
      + "pide al apuntar y lo que sale en el resumen.",
    en: "Switch to {modo} with the match under way?\n\nIt changes what you "
      + "are asked to log and what the summary shows.",
    it: "Passare a {modo} a partita iniziata?\n\nCambia cosa ti viene chiesto "
      + "e cosa mostra il riepilogo.",
  },
  part_modo_directo_nota: { es: "rápido · sin zonas", en: "fast · no zones", it: "veloce · senza zone" },
  part_modo_video_nota: { es: "detalle completo · con zonas", en: "full detail · with zones", it: "dettaglio completo · con zone" },
  part_ajustar_nota: {
    es: "(ajusta también tiempo de jugadores en pista)",
    en: "(also adjusts on-court players' time)",
    it: "(regola anche il tempo dei giocatori in campo)",
  },

  // ══════════════════ PARTIDO — PISTA / BANQUILLO ══════════════════
  part_en_pista: { es: "EN PISTA (toca un jugador para apuntar acciones)", en: "ON COURT (tap a player to log actions)", it: "IN CAMPO (tocca un giocatore per registrare azioni)" },
  part_banquillo: {
    es: "BANQUILLO (toca un jugador para amarilla / falta / cambiar)",
    en: "BENCH (tap a player for yellow / foul / sub)",
    it: "PANCHINA (tocca un giocatore per giallo / fallo / cambio)",
  },
  part_expulsado_sin_nombre: { es: "expulsado", en: "player", it: "espulso" },
  part_expulsado: { es: "EXPULSADO", en: "SENT OFF", it: "ESPULSO" },
  part_expulsado_title: { es: "Expulsado", en: "Sent off", it: "Espulso" },
  part_amarilla_title: { es: "Amarilla", en: "Yellow card", it: "Giallo" },
  part_sin_dorsal: { es: "—", en: "—", it: "—" },
  part_parte_corto: { es: "parte {tiempo}", en: "half {tiempo}", it: "tempo {tiempo}" },

  // ══════════════════ PARTIDO — BOTONES ACCIÓN COLECTIVA ══════════════════
  btn_gol: { ico: "⚽", es: "GOL", en: "GOAL", it: "GOL" },
  btn_disp_rival: { ico: "🎯", es: "DISP. RIVAL", en: "OPP. SHOT", it: "TIRO AVV." },
  btn_incorporacion: { ico: "🧤", es: "INCORP.", en: "KEEPER UP", it: "PORT. ALTO" },
  // Portero-jugador del RIVAL (24/11/2026): se enciende al sacarlo y se apaga
  // al volver a poner portero. Guarda `portero_jugador` inicio / fin.
  btn_pj_rival: { ico: "🧍", es: "PJ RIVAL", en: "OPP. 5v4", it: "PORT. MOV. AVV." },
  btn_pj_rival_on: { ico: "🧍", es: "PJ RIVAL · {min}", en: "OPP. 5v4 · {min}", it: "PORT. MOV. AVV. · {min}" },
  part_direccion: { es: "Atacamos", en: "Attacking", it: "Attacchiamo" },
  part_direccion_nota: {
    es: "Hacia dónde ataca el equipo en ESTA parte. Tócalo para cambiarlo (en la 2ª parte se invierte solo).",
    en: "Which way the team attacks in THIS half. Tap to switch (it flips on its own in the 2nd half).",
    it: "Verso dove attacca la squadra in QUESTO tempo. Tocca per cambiare (nel 2º si inverte da solo).",
  },
  res_incorporaciones: { es: "Incorporaciones del portero", en: "Keeper-up plays",
                          it: "Incorporazioni del portiere" },
  res_disparos_de_incorporacion: {
    es: "{n} de los {total} disparos fueron de incorporación",
    en: "{n} of the {total} shots came from a keeper-up play",
    it: "{n} dei {total} tiri sono arrivati da un'incorporazione",
  },
  res_incorporaciones_total: {
    es: "{n} incorporaciones en total",
    en: "{n} keeper-up plays in total",
    it: "{n} incorporazioni in totale",
  },
  res_incorporaciones_titulo: { ico: "🧤", es: "Incorporaciones del portero rival",
                                en: "Opponent flying goalkeeper",
                                it: "Portiere di movimento avversario" },
  res_inc_con: { es: "con disparo", en: "with shot", it: "con tiro" },
  res_inc_sin: { es: "sin disparo", en: "no shot", it: "senza tiro" },
  res_inc_con_disparo: { es: "· con disparo", en: "· with shot", it: "· con tiro" },
  res_inc_sin_disparo: { es: "· sin disparo", en: "· without shot", it: "· senza tiro" },
  inc_titulo: { es: "Incorporación del portero rival",
                en: "Opponent keeper joins the attack",
                it: "Incorporazione del portiere avversario" },
  inc_sub: { es: "¿Esa incorporación acabó en disparo?",
             en: "Did it end in a shot?",
             it: "È finita con un tiro?" },
  inc_con_disparo: { ico: "🎯", es: "Con disparo", en: "With shot", it: "Con tiro" },
  inc_sin_disparo: { es: "Sin disparo", en: "No shot", it: "Senza tiro" },
  saque_titulo: { es: "¿Quién saca?", en: "Who kicks off?", it: "Chi batte?" },
  saque_sub: { es: "Se anota para saber a quién le toca en la 2ª parte.",
               en: "Recorded so the app knows who kicks off the 2nd half.",
               it: "Si annota per sapere a chi tocca nel 2º tempo." },
  saque_sin_anotar: { es: "Empezar sin anotarlo",
                       en: "Start without recording it",
                       it: "Inizia senza annotarlo" },
  aviso_saca: { es: "Saca {equipo}", en: "{equipo} kicks off", it: "Batte {equipo}" },
  aviso_deshecho: { es: "Deshecho: {que}", en: "Undone: {que}", it: "Annullato: {que}" },
  aviso_pase_gol: { es: "Pase de gol de {jugador} ({origen} → {destino})", en: "Key pass by {jugador} ({origen} → {destino})", it: "Passaggio chiave di {jugador} ({origen} → {destino})" },
  aviso_pase_gol_quitado: { es: "Pase de gol de {jugador} quitado", en: "Key pass by {jugador} removed", it: "Passaggio chiave di {jugador} tolto" },
  aviso_nada_deshacer: { es: "No había nada que deshacer",
                          en: "Nothing to undo", it: "Niente da annullare" },
  aviso_incorporacion: { es: "Incorporación apuntada",
                          en: "Keeper-up recorded",
                          it: "Incorporazione registrata" },
  aviso_perdida_equipo: { es: "Pérdida de equipo apuntada",
                           en: "Team turnover recorded",
                           it: "Palla persa di squadra registrata" },
  aviso_recuperacion_equipo: { es: "Recuperación de equipo apuntada",
                                en: "Team recovery recorded",
                                it: "Recupero di squadra registrato" },
  btn_falta: { ico: "⚠️", es: "FALTA", en: "FOUL", it: "FALLO" },
  btn_amarilla: { ico: "🟨", es: "AMARILLA", en: "YELLOW", it: "GIALLO" },
  btn_roja: { ico: "🟥", es: "ROJA", en: "RED", it: "ROSSO" },
  btn_cambio: { ico: "🔄", es: "CAMBIO", en: "SUB", it: "CAMBIO" },
  btn_tm: { ico: "🛑", es: "T.M.", en: "T.O.", it: "T.O." },
  btn_pen10m: { ico: "🎯", es: "PEN/10M/FSB", en: "PEN/10M/FSB", it: "PEN/10M/FSB" },
  btn_recuperacion_equipo: { ico: "🟢", es: "REC. EQUIPO", en: "TEAM STEAL", it: "REC. SQUADRA" },
  btn_perdida_equipo: { ico: "🔴", es: "PÉRD. EQUIPO", en: "TEAM LOSS", it: "PERD. SQUADRA" },
  btn_deshacer: { es: "↶ Deshacer", en: "↶ Undo", it: "↶ Annulla" },
  btn_tiempos: { ico: "📊", es: "TIEMPOS", en: "TIMES", it: "TEMPI" },
  btn_tanda: { ico: "🥇", es: "TANDA", en: "SHOOTOUT", it: "RIGORI" },
  btn_resumen: { ico: "🏁", es: "RESUMEN", en: "SUMMARY", it: "RIEPILOGO" },

  // ══════════════════ PARTIDO — STATS COMPACTAS ══════════════════
  part_stats_parte: { es: "Stats {parte}", en: "Stats {parte}", it: "Stat {parte}" },
  part_faltas: { es: "Faltas", en: "Fouls", it: "Falli" },
  part_ama_rival: { ico: "🟨", es: "{rival}:", en: "{rival}:", it: "{rival}:" },
  part_roja_rival_exp: { ico: "🟥", es: "{rival} expulsado:", en: "{rival} sent off:", it: "{rival} espulso:" },
  part_inter_4falta: { ico: "⚠️", es: "{equipo}: 4ª falta. Ojo.", en: "{equipo}: 4th foul. Careful.", it: "{equipo}: 4º fallo. Attenzione." },
  part_inter_5falta: { ico: "⚠️",
    es: "{equipo}: 5ª falta. La siguiente es 10 m.",
    en: "{equipo}: 5th foul. The next one is a 10 m.",
    it: "{equipo}: 5º fallo. Il prossimo è un tiro libero dai 10 m.",
  },
  part_inter_6falta: { ico: "⚠️",
    es: "{equipo} {n}ª falta → 10 m a favor del rival",
    en: "{equipo} {n}th foul → 10 m for the opponent",
    it: "{equipo} {n}º fallo → 10 m a favore dell'avversario",
  },
  part_rival_4falta: { ico: "⚠️", es: "Rival: 4ª falta. Ojo.", en: "Opponent: 4th foul. Careful.", it: "Avversario: 4º fallo. Attenzione." },
  part_rival_5falta: { ico: "⚠️",
    es: "Rival: 5ª falta. La siguiente es 10 m.",
    en: "Opponent: 5th foul. The next one is a 10 m.",
    it: "Avversario: 5º fallo. Il prossimo è un tiro libero dai 10 m.",
  },
  part_rival_6falta: { ico: "⚠️",
    es: "Rival {n}ª falta → 10 m a favor del {equipo}",
    en: "Opponent {n}th foul → 10 m for {equipo}",
    it: "Avversario {n}º fallo → 10 m a favore di {equipo}",
  },

  // ══════════════════ MODAL CONFIRMACIONES (expulsión rival / falta CT) ══════════════════
  conf_2a_ama_rival_titulo: { ico: "🟥", es: "2ª amarilla del rival", en: "Opponent's 2nd yellow", it: "2º giallo dell'avversario" },
  conf_2a_ama_rival_texto: {
    es: "El dorsal {dorsal} del {rival} ya tenía una amarilla. ¿Se queda el rival con uno menos?",
    en: "Opponent number {dorsal} ({rival}) already had a yellow. Do they go down a player?",
    it: "Il numero {dorsal} del {rival} aveva già un giallo. L'avversario resta in inferiorità?",
  },
  conf_2a_ama_rival_nota: {
    es: "(Sí = expulsión + crono de 2 min de superioridad para nosotros.)",
    en: "(Yes = sending-off + 2-min power-play timer for us.)",
    it: "(Sì = espulsione + cronometro di 2 min di superiorità per noi.)",
  },
  conf_si_uno_menos: { es: "Sí, uno menos", en: "Yes, down a player", it: "Sì, uno in meno" },
  conf_no_siguen: { es: "No, siguen igual", en: "No, unchanged", it: "No, restano uguali" },
  conf_ama_ct_titulo: { ico: "🟨", es: "Amarilla al cuerpo técnico", en: "Yellow to the coaching staff", it: "Giallo allo staff tecnico" },
  conf_ama_ct_texto: {
    es: "Tarjeta al banquillo de {equipo}. ¿Conlleva falta de equipo (suma a las acumuladas de la parte)?",
    en: "Card to the {equipo} bench. Does it count as a team foul (adds to the half's accumulated fouls)?",
    it: "Cartellino alla panchina del {equipo}. Conta come fallo di squadra (si somma a quelli accumulati nel tempo)?",
  },
  conf_si_suma_falta: { es: "Sí, suma falta", en: "Yes, count foul", it: "Sì, conta come fallo" },
  conf_no: { es: "No", en: "No", it: "No" },

  // ══════════════════ MODAL ACCIÓN BANQUILLO ══════════════════
  mab_titulo: { ico: "🪑", es: "{jugador} (banquillo)", en: "{jugador} (bench)", it: "{jugador} (panchina)" },
  mab_amarilla: { ico: "🟨", es: "Amarilla", en: "Yellow", it: "Giallo" },
  mab_roja: { ico: "🟥", es: "Roja", en: "Red", it: "Rosso" },
  mab_falta: { ico: "⚠️", es: "Falta", en: "Foul", it: "Fallo" },
  mab_entra_por: { ico: "🔄", es: "…o entra por (sale de pista):", en: "…or comes on for (leaves court):", it: "…oppure entra al posto di (esce dal campo):" },

  // ══════════════════ MODAL CAMBIO ══════════════════
  mc_titulo: { ico: "🔄", es: "Cambio", en: "Substitution", it: "Cambio" },
  mc_sale: { es: "SALE de pista", en: "OFF the court", it: "ESCE dal campo" },
  mc_entra: { es: "ENTRA por {sale} (tap = aplicar)", en: "ON for {sale} (tap = apply)", it: "ENTRA al posto di {sale} (tocca = applica)" },
  mc_slot_vacio_title: {
    es: "Dejar slot vacío en pista (inferioridad numérica)",
    en: "Leave an empty slot on court (playing short)",
    it: "Lascia un posto vuoto in campo (inferiorità numerica)",
  },

  // ══════════════════ MODAL FALTA ══════════════════
  mf_titulo: { ico: "⚠️", es: "Falta", en: "Foul", it: "Fallo" },
  mf_que_equipo: { es: "¿Qué equipo la comete?", en: "Which team commits it?", it: "Quale squadra lo commette?" },
  mf_la_cometemos: { es: "La COMETEMOS nosotros", en: "WE commit it", it: "Lo commettiamo NOI" },
  mf_la_comete_rival: { es: "La COMETE {rival}", en: "{rival} commits it", it: "Lo commette il {rival}" },
  mf_jugador_comete: {
    es: "¿Qué jugador la comete? (o sin asignar / RIVAL-MANO)",
    en: "Which player commits it? (or unassigned / OPP-HANDBALL)",
    it: "Quale giocatore lo commette? (o non assegnato / AVV-MANO)",
  },
  mf_quien_recibe: { es: "¿Quién la recibe? (o sin asignar)", en: "Who is fouled? (or unassigned)", it: "Chi lo subisce? (o non assegnato)" },
  mf_rival_mano: { es: "RIVAL / MANO", en: "OPP / HANDBALL", it: "AVV / MANO" },
  mf_jugador_banquillo_title: { es: "Jugador en banquillo", en: "Player on bench", it: "Giocatore in panchina" },
  mf_zona_produce: {
    es: "Zona del campo donde se produce (tap = aplicar)",
    en: "Pitch zone where it happens (tap = apply)",
    it: "Zona del campo dove avviene (tocca = applica)",
  },

  // ══════════════════ MODAL AMARILLA ══════════════════
  mam_titulo: { ico: "🟨", es: "Tarjeta amarilla", en: "Yellow card", it: "Cartellino giallo" },
  mam_equipo: { es: "Equipo", en: "Team", it: "Squadra" },
  mam_jugador_saltar: { es: "Jugador (tap = aplicar) o saltar", en: "Player (tap = apply) or skip", it: "Giocatore (tocca = applica) o salta" },
  mam_dorsal_rival: { es: "Dorsal del rival que recibe la amarilla", en: "Opponent number who gets the yellow", it: "Numero dell'avversario che riceve il giallo" },

  // ══════════════════ MODAL ROJA ══════════════════
  mroja_titulo: { ico: "🟥", es: "Tarjeta roja (expulsión)", en: "Red card (sending-off)", it: "Cartellino rosso (espulsione)" },
  mroja_jugador_expulsado: { es: "Jugador expulsado (tap = aplicar)", en: "Player sent off (tap = apply)", it: "Giocatore espulso (tocca = applica)" },
  mroja_dorsal_rival: { es: "Dorsal del rival expulsado", en: "Opponent number sent off", it: "Numero dell'avversario espulso" },

  // ══════════════════ TECLADO DORSAL RIVAL ══════════════════
  tdr_dorsal_sel: { es: "Dorsal seleccionado:", en: "Selected number:", it: "Numero selezionato:" },

  // ══════════════════ MODAL TM (tiempo muerto) ══════════════════
  mtm_titulo: { ico: "🛑", es: "Tiempo muerto", en: "Time-out", it: "Time-out" },
  mtm_prorroga: { es: "En la prórroga no hay tiempos muertos.", en: "There are no time-outs in extra time.", it: "Nei supplementari non ci sono time-out." },
  mtm_usado: { es: " ✓ usado", en: " ✓ used", it: " ✓ usato" },
  mtm_nota: {
    es: "Cada equipo tiene 1 tiempo muerto por parte. El que ya lo gastó queda deshabilitado.",
    en: "Each team has 1 time-out per half. It is greyed out once used.",
    it: "Ogni squadra ha 1 time-out per tempo. Quella che l'ha già usato resta disabilitata.",
  },

  // ══════════════════ MODAL GOL ══════════════════
  mg_titulo: { ico: "⚽", es: "GOL", en: "GOAL", it: "GOL" },
  mg_goleador: { es: "Goleador (tap)", en: "Scorer (tap)", it: "Marcatore (tocca)" },
  mg_asistente: { es: "Asistente (tap o saltar)", en: "Assist (tap or skip)", it: "Assist (tocca o salta)" },
  mg_sin_asistente: { es: "sin asistente", en: "no assist", it: "senza assist" },
  mg_en_propia: { ico: "🙃", es: "En propia del rival (no la marca nadie nuestro)",
                  en: "Opponent own goal (none of ours scored it)",
                  it: "Autorete avversaria (nessuno dei nostri)" },

  mg_accion_gol: { es: "Acción del gol", en: "Type of goal", it: "Azione del gol" },
  mg_zona_tira: { es: "Zona desde donde se REMATÓ", en: "Zone the goal was SHOT from", it: "Zona da cui si è TIRATO" },
  // Flecha de la asistencia (22/9/2026, solo vídeo): sustituye a la zona de la
  // asistencia. De dónde sale el pase del gol y a dónde llega.
  mg_flecha_asistencia: {
    es: "Flecha de la ASISTENCIA ({asistente} → {goleador}): de dónde sale el pase y a dónde llega",
    en: "ASSIST arrow ({asistente} → {goleador}): where the pass starts and where it arrives",
    it: "Freccia dell'ASSIST ({asistente} → {goleador}): da dove parte il passaggio e dove arriva",
  },
  mg_sin_flecha: { es: "Sin flecha", en: "No arrow", it: "Senza freccia" },
  mg_asist_resumen: { es: "Asistencia {origen} → {destino}", en: "Assist {origen} → {destino}", it: "Assist {origen} → {destino}" },
  mg_asist_sin_flecha: { es: "Asistencia sin flecha", en: "Assist without arrow", it: "Assist senza freccia" },
  mg_porteria_entra_accion: {
    es: "Portería: ¿dónde entra el {accion}? (tap = guardar)",
    en: "Goal: where does the {accion} go in? (tap = save)",
    it: "Porta: dove entra il {accion}? (tocca = salva)",
  },
  mg_porteria_entra: { es: "Portería: ¿dónde entra? (tap = guardar)", en: "Goal: where does it go in? (tap = save)", it: "Porta: dove entra? (tocca = salva)" },
  mg_portero_rival_ph: {
    es: "Portero rival (opcional, p.ej. 'DIDAC')",
    en: "Opponent goalkeeper (optional, e.g. 'DIDAC')",
    it: "Portiere avversario (facoltativo, es. 'DIDAC')",
  },
  // Acciones de gol (ACCIONES_GOL). Identificadores cortos de jugada.
  acc_corner: { es: "Córner", en: "Corner", it: "Calcio d'angolo" },
  acc_banda: { es: "Banda", en: "Kick-in", it: "Rimessa laterale" },
  acc_falta: { es: "Falta", en: "Free kick", it: "Punizione" },
  acc_5x4: { es: "5x4", en: "5x4", it: "5x4" },
  acc_4x5: { es: "4x5", en: "4x5", it: "4x5" },
  acc_4x3: { es: "4x3", en: "4x3", it: "4x3" },
  acc_3x4: { es: "3x4", en: "3x4", it: "3x4" },
  acc_contraataque: { es: "Contraataque", en: "Counterattack", it: "Contropiede" },
  acc_robo_zona_alta: { es: "Robo zona alta", en: "High-press steal", it: "Recupero zona alta" },
  acc_2a_jugada: { es: "Segunda jugada", en: "Second phase", it: "Seconda giocata" },
  acc_salida_presion: { es: "Salida de presión", en: "Press break", it: "Uscita dalla pressione" },
  // La pareja de acc_robo_zona_alta, vista desde el que ENCAJA (28/9/2026): el
  // rival nos roba arriba y marca. La etiqueta va corta para que entre en el
  // botón; el VALOR guardado es el largo, «Pérdida en salida de presión».
  acc_perdida_salida_presion: { es: "Pérdida salida presión", en: "Press-break turnover", it: "Perdita in uscita" },
  acc_1x1_banda: { es: "1x1 banda", en: "1v1 wing", it: "1v1 sulla fascia" },
  acc_ataque_posicional: { es: "Ataque posicional", en: "Positional attack", it: "Attacco posizionale" },
  acc_10m: { es: "10m", en: "10m", it: "10m" },
  acc_fsb: { es: "FSB", en: "No-wall free kick", it: "Tiro libero senza barriera" },
  acc_penalti: { es: "Penalti", en: "Penalty", it: "Rigore" },
  acc_incorporacion_portero: { es: "Incorporación de portero",
                               en: "Flying goalkeeper", it: "Portiere di movimento" },
  acc_defensa_incorporacion: { es: "Defensa de incorporación",
                               en: "Defending flying GK", it: "Difesa del portiere di movimento" },
  // La pareja de acc_defensa_incorporacion, vista desde el que ENCAJA
  // (28/9/2026): subimos al portero, nos roban el balón y marcan. La etiqueta
  // va corta para que entre en el botón (como la de acc_perdida_salida_presion);
  // el VALOR guardado es el largo, «Pérdida en incorporación de portero».
  acc_perdida_incorporacion: { es: "Pérdida incorporación",
                               en: "Flying GK turnover", it: "Perdita col portiere" },
  acc_otra: { es: "Otra", en: "Other", it: "Altro" },

  // ══════════════════ MODAL DISPARO RIVAL ══════════════════
  mdr_titulo: { ico: "🎯", es: "Disparo del {rival}", en: "{rival} shot", it: "Tiro del {rival}" },
  mdr_intro: {
    es: "Para apuntar un disparo del rival que NO fue gol. Si fue gol del rival, usa el botón {@gol} GOL.",
    en: "To log an opponent shot that was NOT a goal. If it was an opponent goal, use the {@gol} GOAL button.",
    it: "Per registrare un tiro dell'avversario che NON è stato gol. Se è stato gol dell'avversario, usa il pulsante {@gol} GOL.",
  },
  mdr_como_acabo: { es: "¿Cómo acabó el disparo?", en: "How did the shot end?", it: "Come è finito il tiro?" },
  mdr_puerta_nota: {
    es: "PUERTA = a puerta pero parado por nuestro portero.",
    en: "ON TARGET = on goal but saved by our goalkeeper.",
    it: "IN PORTA = verso la porta ma parato dal nostro portiere.",
  },
  mdr_zona_campo: { es: "Zona del campo (desde donde tira el rival)", en: "Pitch zone (where the opponent shoots from)", it: "Zona del campo (da cui tira l'avversario)" },
  mdr_zona_porteria_portero: { es: "Zona de portería (a dónde tiró) + portero nuestro", en: "Goal zone (where it went) + our goalkeeper", it: "Zona di porta (dove ha tirato) + nostro portiere" },
  mdr_portero_paro: { es: "Portero nuestro (el que paró)", en: "Our goalkeeper (the one who saved)", it: "Nostro portiere (quello che ha parato)" },
  mdr_guarda_auto_porteria: {
    es: "Se guardará automáticamente al marcar la zona de portería.",
    en: "It saves automatically once you mark the goal zone.",
    it: "Verrà salvato automaticamente quando segni la zona di porta.",
  },
  mdr_guarda_auto_campo: {
    es: "Se guardará automáticamente al marcar la zona del campo.",
    en: "It saves automatically once you mark the pitch zone.",
    it: "Verrà salvato automaticamente quando segni la zona del campo.",
  },

  // ══════════════════ MODAL PENALTI / 10M ══════════════════
  mp_titulo: { ico: "🎯", es: "Penalti / 10 metros / FSB", en: "Penalty / 10 metres / no-wall free kick", it: "Rigore / 10 metri / tiro libero senza barriera" },
  mp_tipo: { es: "Tipo", en: "Type", it: "Tipo" },
  mp_penalti_6m: { es: "Penalti (6m)", en: "Penalty (6m)", it: "Rigore (6m)" },
  mp_10m: { es: "10 metros", en: "10 metres", it: "10 metri" },
  mp_fsb: { es: "FSB (sin barrera)", en: "No-wall free kick", it: "Tiro libero senza barriera" },
  mp_fsb_nota: { es: "FSB = falta sin barrera: desde la 6.ª falta, la que se tira desde donde fue, más cerca que el punto de 10 m.", en: "No-wall free kick: from the 6th foul on, taken from where the foul was, closer than the 10 m mark.", it: "Tiro libero senza barriera: dal 6º fallo in poi, si batte dal punto del fallo, più vicino del punto dei 10 m." },
  mp_favor_contra: { es: "¿A favor o en contra?", en: "For or against?", it: "A favore o contro?" },
  mp_a_favor: { es: "A FAVOR (lo tira {equipo})", en: "FOR ({equipo} takes it)", it: "A FAVORE (lo tira {equipo})" },
  mp_en_contra: { es: "EN CONTRA (lo tira {rival})", en: "AGAINST ({rival} takes it)", it: "CONTRO (lo tira il {rival})" },
  mp_tirador_nuestro: { es: "Tirador nuestro (tap)", en: "Our taker (tap)", it: "Nostro tiratore (tocca)" },
  mp_portero_rival_ph: { es: "Portero rival (opcional)", en: "Opponent goalkeeper (optional)", it: "Portiere avversario (facoltativo)" },
  mp_portero_nuestro: { es: "Portero nuestro (tap)", en: "Our goalkeeper (tap)", it: "Nostro portiere (tocca)" },
  mp_tirador_rival_ph: { es: "Tirador rival (texto, opcional)", en: "Opponent taker (text, optional)", it: "Tiratore avversario (testo, facoltativo)" },
  mp_resultado: { es: "Resultado", en: "Outcome", it: "Esito" },
  mp_zona_no_aplica: {
    es: "Zona portería (no aplica) — pulsa GUARDAR",
    en: "Goal zone (n/a) — tap SAVE",
    it: "Zona di porta (non applicabile) — premi SALVA",
  },
  mp_zona_guardar: { es: "Zona de portería (tap = guardar)", en: "Goal zone (tap = save)", it: "Zona di porta (tocca = salva)" },

  // ══════════════════ MODAL ACCIÓN INDIVIDUAL ══════════════════
  mai_titulo: { ico: "📊", es: "{jugador}", en: "{jugador}", it: "{jugador}" },
  mai_intro: {
    es: "Todas las acciones abren el mapa para situar la zona del campo.",
    en: "Every action opens the map to place the pitch zone.",
    it: "Tutte le azioni aprono la mappa per individuare la zona del campo.",
  },
  mai_intro_directo: {
    es: "Toca la acción y se guarda al momento (en directo no hay zonas).",
    en: "Tap the action and it is saved instantly (no zones in live mode).",
    it: "Tocca l'azione e si salva subito (in diretta niente zone).",
  },
  mai_disparo: { ico: "🎯", es: "DISPARO", en: "SHOT", it: "TIRO" },
  mai_cambio_rapido: { ico: "🔄",
    es: "Cambio rápido — toca al jugador de banquillo que entra:",
    en: "Quick sub — tap the bench player coming on:",
    it: "Cambio rapido — tocca il giocatore in panchina che entra:",
  },
  mai_no_banquillo: { es: "No hay jugadores en banquillo.", en: "No players on the bench.", it: "Nessun giocatore in panchina." },
  // Partido en dos trozos para conservar el <strong> alrededor del nombre.
  mai_sale_pre: { es: "Sale ", en: "", it: "Esce " },
  mai_sale_post: { es: ", entra el que pulses.", en: " goes off, whoever you tap comes on.", it: ", entra quello che tocchi." },
  mai_en_que_zona: { es: "¿En qué zona del campo? (tap = guardar)", en: "Which pitch zone? (tap = save)", it: "In quale zona del campo? (tocca = salva)" },
  mai_disparo_de: { ico: "🎯", es: "Disparo de {jugador}", en: "{jugador} shot", it: "Tiro di {jugador}" },
  mai_resultado_disparo: { es: "Resultado del disparo (tap)", en: "Shot outcome (tap)", it: "Esito del tiro (tocca)" },
  mai_zona_dispara: { es: "Zona del campo desde donde se dispara (tap)", en: "Pitch zone the shot is taken from (tap)", it: "Zona del campo da cui si tira (tocca)" },
  mai_zona_porteria_tap: { es: "Zona de portería (tap = guardar)", en: "Goal zone (tap = save)", it: "Zona di porta (tocca = salva)" },
  mai_disparo_flecha: { ico: "🎯", es: "{jugador} → {res}", en: "{jugador} → {res}", it: "{jugador} → {res}" },
  mai_disparo_puerta_desde: { ico: "🎯", es: "{jugador} → PUERTA desde {zona}", en: "{jugador} → ON TARGET from {zona}", it: "{jugador} → IN PORTA da {zona}" },
  // Etiquetas de acción individual (LBL_ACCION en partido)
  lblacc_pf: { ico: "❌", es: "Pérdida forzada", en: "Forced turnover", it: "Palla persa forzata" },
  lblacc_pnf: { ico: "❌", es: "Pérdida NO forzada", en: "Unforced turnover", it: "Palla persa NON forzata" },
  lblacc_robos: { ico: "🔁", es: "Robo", en: "Steal", it: "Recupero palla" },
  lblacc_cortes: { ico: "✂️", es: "Corte", en: "Interception", it: "Intercetto" },
  lblacc_bdg: { ico: "🥇", es: "Bal. dividido ganado", en: "Loose ball won", it: "Contrasto vinto" },
  lblacc_bdp: { ico: "🥈", es: "Bal. dividido perdido", en: "Loose ball lost", it: "Contrasto perso" },
  // ── Estadísticas de VÍDEO ──
  vid_menu_btn: { ico: "📹", es: "STATS DE VÍDEO", en: "VIDEO STATS", it: "STATISTICHE VIDEO" },
  vid_menu_intro: { es: "Estadísticas del análisis de vídeo. Se sitúan en el campo.", en: "Video-analysis stats. Placed on the pitch.", it: "Statistiche dell'analisi video. Si posizionano nel campo." },
  vid_duelC: { es: "Duelo cierre-pívot", en: "Last man vs pivot", it: "Duello ultimo-pivot" },
  vid_duelP: { es: "Duelo pívot-cierre", en: "Pivot vs last man", it: "Duello pivot-ultimo" },
  vid_unoAtq: { es: "1x1 ataque", en: "1v1 attack", it: "1v1 attacco" },
  vid_unoDef: { es: "1x1 defensa", en: "1v1 defense", it: "1v1 difesa" },
  vid_conexPivot: { ico: "🎯", es: "Conexión con pívot", en: "Pass to pivot", it: "Connessione col pivot" },
  vid_corteConex: { ico: "✂️", es: "Corte tras conexión", en: "Cut after pivot pass", it: "Taglio dopo connessione" },
  vid_ultCob: { ico: "🛡️", es: "Última cobertura", en: "Last cover", it: "Ultima copertura" },
  vid_anticipacion: { es: "Anticipación", en: "Anticipation", it: "Anticipo" },
  // Pase de gol (18/9/2026): el pase que deja a un compañero en ocasión clara y
  // la ocasión NO acaba en gol. Fuera se entiende como «key pass» / «passaggio
  // chiave». En UNA línea: la lee acciones.test.ts.
  vid_pase_gol: { es: "Pase de gol", en: "Key pass", it: "Passaggio chiave" },
  vid_portero: { ico: "🥅", es: "Portero", en: "Goalkeeper", it: "Portiere" },
  vid_saque: { es: "Saque", en: "Goal throw", it: "Rimessa" },
  vid_pase: { es: "Pase con el pie", en: "Pass with foot", it: "Passaggio col piede" },
  vid_cob: { es: "Cobertura", en: "Cover", it: "Copertura" },
  vid_achique: { es: "Achique", en: "Closing down", it: "Uscita" },
  vid_ganado: { ico: "✅", es: "Ganado", en: "Won", it: "Vinto" },
  vid_perdido: { ico: "❌", es: "Perdido", en: "Lost", it: "Perso" },
  vid_bueno: { ico: "✅", es: "Bueno", en: "Good", it: "Buono" },
  vid_malo: { ico: "❌", es: "Malo", en: "Bad", it: "Cattivo" },
  // En femenino por «la anticipación»; en italiano es «l'anticipo», masculino.
  vid_buena: { ico: "✅", es: "Buena", en: "Good", it: "Buono" },
  vid_mala: { ico: "❌", es: "Mala", en: "Bad", it: "Cattivo" },
  vid_cob_br: { es: "Buena + recupera", en: "Good + recover", it: "Buona + recupero" },
  vid_cob_bn: { es: "Buena, no recupera", en: "Good, no recover", it: "Buona, no recupero" },
  vid_cob_mr: { es: "Mala + recupera", en: "Bad + recover", it: "Cattiva + recupero" },
  vid_cob_mn: { es: "Mala, no recupera", en: "Bad, no recover", it: "Cattiva, no recupero" },
  vid_elige_resultado: { es: "¿Cómo acabó?", en: "How did it end?", it: "Com'è finita?" },
  vid_conex_receptor: { es: "¿Quién recibe (el pívot)?", en: "Who receives (the pivot)?", it: "Chi riceve (il pivot)?" },
  // Botones grandes del menú de acción individual
  mai_btn_robo: { ico: "🔁", es: "Robo", en: "Steal", it: "Recupero" },
  mai_btn_corte: { ico: "✂️", es: "Corte", en: "Interception", it: "Intercetto" },
  mai_btn_pf: { ico: "❌", es: "PF", en: "FT", it: "PF" },
  mai_btn_pf_sub: { es: "forzada", en: "forced", it: "forzata" },
  mai_btn_pnf: { ico: "❌", es: "PNF", en: "UT", it: "PNF" },
  mai_btn_pnf_sub: { es: "no forzada", en: "unforced", it: "non forzata" },
  mai_btn_bdg: { ico: "🥇", es: "BDG", en: "LBW", it: "CV" },
  mai_btn_bdg_sub: { es: "dividido ganado", en: "loose ball won", it: "contrasto vinto" },
  mai_btn_bdp: { ico: "🥈", es: "BDP", en: "LBL", it: "CP" },
  mai_btn_bdp_sub: { es: "dividido perdido", en: "loose ball lost", it: "contrasto perso" },
  mai_btn_pase_gol: { ico: "➡️", es: "PASE DE GOL", en: "KEY PASS", it: "PASSAGGIO CHIAVE" },
  mai_btn_pase_gol_sub: { es: "ocasión clara que no acabó en gol", en: "clear chance that did not end in a goal", it: "occasione netta non finita in gol" },
  pg_titulo: { es: "Pase de gol · {jugador}", en: "Key pass · {jugador}", it: "Passaggio chiave · {jugador}" },
  pg_aviso: { es: "Solo si la ocasión NO acabó en gol. Si acabó en gol, apúntalo como asistencia en el gol", en: "Only if the chance did NOT end in a goal. If it did, record it as the assist on the goal", it: "Solo se l'occasione NON è finita in gol. Se è finita in gol, segnalo come assist nel gol" },
  pg_instrucciones: { es: "Arrastra desde donde sale el pase hasta donde llega, o toca primero el origen y luego el destino.", en: "Drag from where the pass starts to where it arrives, or tap the start and then the end.", it: "Trascina da dove parte il passaggio a dove arriva, oppure tocca prima l'origine e poi la destinazione." },
  pg_toca_destino: { es: "Ahora toca dónde llega el pase.", en: "Now tap where the pass arrives.", it: "Ora tocca dove arriva il passaggio." },
  pg_muy_corta: { es: "Muy corta: la flecha tiene que medir al menos 1 metro.", en: "Too short: the arrow must be at least 1 metre long.", it: "Troppo corta: la freccia deve misurare almeno 1 metro." },
  pg_otra_vez: { es: "Toca otra vez para empezar de nuevo.", en: "Tap again to start over.", it: "Tocca di nuovo per ricominciare." },
  pg_guardar: { es: "Guardar pase de gol", en: "Save key pass", it: "Salva passaggio chiave" },
  pg_conf_titulo: { es: "¿Es la misma jugada?", en: "Is it the same move?", it: "È la stessa azione?" },
  pg_conf_gol_texto: { es: "{jugador} tiene un pase de gol a las {minuto}. Si es la jugada de este gol, sobra: con gol solo cuenta la asistencia.", en: "{jugador} has a key pass at {minuto}. If it is the move of this goal, it should go: with a goal only the assist counts.", it: "{jugador} ha un passaggio chiave al {minuto}. Se è l'azione di questo gol, va tolto: con il gol conta solo l'assist." },
  pg_quitar: { es: "Quitar el pase de gol", en: "Remove the key pass", it: "Togli il passaggio chiave" },
  pg_distintas: { es: "Son jugadas distintas", en: "They are different moves", it: "Sono azioni diverse" },
  pg_conf_pase_texto: { es: "Hay un gol nuestro a las {minuto} ({quien}). Si este pase acabó en ese gol, no es pase de gol: con gol solo cuenta la asistencia.", en: "There is a goal of ours at {minuto} ({quien}). If this pass ended in that goal, it is not a key pass: with a goal only the assist counts.", it: "C'è un nostro gol al {minuto} ({quien}). Se questo passaggio è finito in quel gol, non è un passaggio chiave: con il gol conta solo l'assist." },
  pg_otra_jugada: { es: "Es otra jugada: guardar", en: "Different move: save", it: "È un'altra azione: salva" },
  pg_en_propia: { es: "en propia puerta", en: "own goal", it: "autogol" },

  // ══════════════════ MODAL TIEMPOS (en partido) ══════════════════
  mt_titulo: { ico: "📊", es: "Tiempo jugado por jugador", en: "Minutes played per player", it: "Minuti giocati per giocatore" },
  mt_jugador: { es: "Jugador", en: "Player", it: "Giocatore" },
  mt_total: { es: "Total", en: "Total", it: "Totale" },
  mt_en_pista: { es: "EN PISTA", en: "ON COURT", it: "IN CAMPO" },
  mt_total_minutos: { es: "Total minutos jugados", en: "Total minutes played", it: "Totale minuti giocati" },
  mt_nota: {
    es: "El valor de la parte actual incluye los segundos en vivo (se actualiza con el reloj). Los porteros marcados en amarillo.",
    en: "The current half's value includes live seconds (updates with the clock). Goalkeepers shown in yellow.",
    it: "Il valore del tempo attuale include i secondi in diretta (si aggiorna con il cronometro). I portieri sono evidenziati in giallo.",
  },

  // ══════════════════ MODAL TANDA ══════════════════
  mta_titulo: { ico: "🥇", es: "Tanda de penaltis · {inter} - {rival}", en: "Penalty shootout · {inter} - {rival}", it: "Serie di rigori · {inter} - {rival}" },
  mta_tiros_realizados: { es: "Tiros realizados ({n})", en: "Shots taken ({n})", it: "Tiri effettuati ({n})" },
  mta_ninguno: { es: "— ninguno aún —", en: "— none yet —", it: "— nessuno ancora —" },
  mta_deshacer: { es: "↶ Deshacer último tiro", en: "↶ Undo last shot", it: "↶ Annulla ultimo tiro" },
  mta_apuntar_tiro: { es: "Apuntar tiro #{n}", en: "Log shot #{n}", it: "Registra tiro #{n}" },
  mta_quien_lanza: { es: "¿Quién lanza?", en: "Who takes it?", it: "Chi tira?" },
  mta_tirador: { es: "Tirador (tap)", en: "Taker (tap)", it: "Tiratore (tocca)" },
  mta_portero_nuestro: { es: "Portero nuestro (tap)", en: "Our goalkeeper (tap)", it: "Nostro portiere (tocca)" },
  mta_tirador_rival_ph: { es: "Tirador rival (texto, opcional)", en: "Opponent taker (text, optional)", it: "Tiratore avversario (testo, facoltativo)" },
  mta_resultado: { es: "Resultado", en: "Outcome", it: "Esito" },
  mta_zona_fuera: { es: "Guardar (FUERA)", en: "Save (WIDE)", it: "Salva (FUORI)" },
  mta_zona_porteria: { es: "Zona portería (tap = guardar)", en: "Goal zone (tap = save)", it: "Zona di porta (tocca = salva)" },
  mta_cerrar: { es: "Cerrar tanda", en: "Close shootout", it: "Chiudi serie di rigori" },

  // ══════════════════ MODAL CAMBIO DE PARTE ══════════════════
  mcp_titulo_1t: { ico: "🔵", es: "Final de 1ª parte", en: "End of 1st half", it: "Fine del 1º tempo" },
  mcp_titulo_2t: { ico: "🏁", es: "Final del partido (2ª parte)", en: "End of match (2nd half)", it: "Fine della partita (2º tempo)" },
  mcp_titulo_pr1: { ico: "🟣", es: "Final de prórroga 1", en: "End of extra time 1", it: "Fine del supplementare 1" },
  mcp_titulo_pr2: { ico: "🏁", es: "Final de prórroga 2", en: "End of extra time 2", it: "Fine del supplementare 2" },
  mcp_empate: { ico: "⚠️", es: "Empate · hay que decidir cómo seguir", en: "Draw · decide how to continue", it: "Pareggio · bisogna decidere come proseguire" },
  mcp_empezar_2a: { es: "Empezar 2ª parte", en: "Start 2nd half", it: "Inizia 2º tempo" },
  mcp_empezar_pr2: { es: "Empezar prórroga 2", en: "Start extra time 2", it: "Inizia supplementare 2" },
  mcp_disparos: { ico: "🎯", es: "Disparos", en: "Shots", it: "Tiri" },
  mcp_total: { es: "total", en: "total", it: "totale" },
  mcp_puerta: { es: "Puerta", en: "On target", it: "In porta" },
  mcp_palo: { es: "Palo", en: "Post", it: "Palo" },
  mcp_fuera: { es: "Fuera", en: "Wide", it: "Fuori" },
  mcp_bloq: { es: "Bloq.", en: "Block.", it: "Murati" },
  mcp_perdidas: { ico: "❌", es: "Pérdidas", en: "Turnovers", it: "Palle perse" },
  mcp_forzada: { es: "Forzada", en: "Forced", it: "Forzata" },
  mcp_no_forzada: { es: "No forzada", en: "Unforced", it: "Non forzata" },
  mcp_total_lbl: { es: "Total", en: "Total", it: "Totale" },
  mcp_recuperaciones: { ico: "✅", es: "Recuperaciones", en: "Recoveries", it: "Recuperi" },
  mcp_robos: { es: "Robos", en: "Steals", it: "Recuperi palla" },
  mcp_cortes: { es: "Cortes", en: "Interceptions", it: "Intercetti" },
  mcp_incorporaciones: { ico: "🧤", es: "Incorporaciones rival", en: "Opp. flying goalkeeper", it: "Portiere di movimento" },
  mcp_inc_con: { es: "Con disparo", en: "With shot", it: "Con tiro" },
  mcp_inc_sin: { es: "Sin disparo", en: "No shot", it: "Senza tiro" },
  mcp_divididos: { ico: "⚖️", es: "Balones divididos", en: "Loose balls", it: "Contrasti" },
  mcp_ganados: { es: "Ganados", en: "Won", it: "Vinti" },
  mcp_no_ganados: { es: "No ganados", en: "Lost", it: "Persi" },
  mcp_ratio: { es: "Ratio", en: "Ratio", it: "Rapporto" },
  mcp_tiempos_jugador: { ico: "⏱", es: "Tiempos por jugador ({parte})", en: "Times per player ({parte})", it: "Tempi per giocatore ({parte})" },
  mcp_total_partido: { es: "Total partido", en: "Match total", it: "Totale partita" },
  mcp_acciones_indiv: { ico: "👤", es: "Acciones individuales (jugadores con stats)", en: "Individual actions (players with stats)", it: "Azioni individuali (giocatori con statistiche)" },
  mcp_disp: { es: "Disp", en: "Shots", it: "Tiri" },
  mcp_perd: { es: "Pérd", en: "TO", it: "PP" },
  mcp_recup: { es: "Recup", en: "Rec", it: "Rec" },
  mcp_divid: { es: "Divid", en: "Loose", it: "Contr" },
  mcp_como_seguimos: { es: "¿Cómo seguimos?", en: "How do we continue?", it: "Come proseguiamo?" },
  mcp_hay_prorroga: { ico: "🟣", es: "Hay prórroga de", en: "Extra time of", it: "C'è un supplementare di" },
  mcp_min_cada_parte: { es: "min cada parte", en: "min each half", it: "min per tempo" },
  mcp_empezar_prorroga: { ico: "▶", es: "Empezar prórroga ({a}+{b} min)", en: "Start extra time ({a}+{b} min)", it: "Inizia supplementare ({a}+{b} min)" },
  mcp_directo_tanda: { ico: "🥇", es: "Pasar directo a tanda de penaltis", en: "Go straight to penalty shootout", it: "Vai direttamente alla serie di rigori" },
  mcp_finalizar_resumen: { ico: "🏁", es: "Finalizar partido y ver resumen", en: "Finish match and view summary", it: "Termina partita e vedi riepilogo" },
  mcp_tanda: { ico: "🥇", es: "Tanda de penaltis", en: "Penalty shootout", it: "Serie di rigori" },

  // ══════════════════ RESUMEN — CABECERA / TABS ══════════════════
  res_no_partido: { es: "No hay partido para resumir.", en: "No match to summarise.", it: "Nessuna partita da riepilogare." },
  res_volver_partido: { es: "← Volver al partido", en: "← Back to match", it: "← Torna alla partita" },
  res_titulo: { ico: "🏁", es: "Resumen del partido", en: "Match summary", it: "Riepilogo della partita" },
  res_inicio_flecha: { es: "Inicio →", en: "Home →", it: "Home →" },
  res_tanda_penaltis: { ico: "🥇", es: "Tanda penaltis:", en: "Penalty shootout:", it: "Serie di rigori:" },
  res_tiros: { es: "({n} tiros)", en: "({n} shots)", it: "({n} tiri)" },
  res_estado: { es: "Estado:", en: "Status:", it: "Stato:" },
  // Cerrar el partido DESDE EL RESUMEN (27/10/2026). Hasta hoy el único sitio
  // donde se podía era el modal de «⏭ parte», y el botón grande y verde
  // «🏁 RESUMEN» de la pantalla del partido traía aquí SIN cerrar nada: el
  // entrenador del filial sacaba su informe, se iba, y el partido se quedaba
  // «en curso» para siempre — y un partido sin cerrar no entra en los totales
  // de la temporada. Lleva confirmación porque al resumen también se entra en
  // el descanso.
  res_finalizar: { ico: "🏁", es: "Finalizar partido", en: "Finish match", it: "Termina la partita" },
  res_finalizar_confirm: {
    es: "¿Cerrar el partido? Después ya no se puede seguir cronometrando. El informe y las estadísticas se mantienen.",
    en: "Finish the match? The clock cannot be resumed afterwards. The report and stats are kept.",
    it: "Terminare la partita? Dopo non si può più cronometrare. Il referto e le statistiche restano." },
  res_partes_jugadas: { es: "Partes jugadas:", en: "Halves played:", it: "Tempi giocati:" },
  res_tab_general: { ico: "📊", es: "General", en: "Overview", it: "Generale" },
  res_tab_tiempos: { ico: "⏱", es: "Tiempos", en: "Times", it: "Tempi" },
  res_tab_individual: { ico: "👤", es: "Individual", en: "Individual", it: "Individuale" },
  res_tab_cronograma: { ico: "📅", es: "Cronograma", en: "Timeline", it: "Cronologia" },
  res_tab_disparos: { ico: "🎯", es: "Disparos", en: "Shots", it: "Tiri" },
  res_tab_analisis: { ico: "🧠", es: "Análisis", en: "Analysis", it: "Analisi" },
  res_tab_editar: { ico: "✏️", es: "Editar", en: "Edit", it: "Modifica" },

  // ══════════════════ EDICIÓN POST-PARTIDO (EditorEventos.tsx) ══════════════════
  ed_titulo: { ico: "✏️", es: "Editar acciones", en: "Edit events", it: "Modifica azioni" },
  ed_nota: { es: "Al editar, el marcador y las estadísticas se recalculan solos.", en: "Editing recalculates the score and stats automatically.", it: "Le modifiche ricalcolano punteggio e statistiche." },
  ed_nota_min_cambio: { ico: "⚠️", es: "Editar sustituciones aún no recalcula los minutos por jugador (en camino).", en: "Editing substitutions doesn't recompute player minutes yet (coming).", it: "Modificare le sostituzioni non ricalcola ancora i minuti (in arrivo)." },
  ed_anadir: { ico: "➕", es: "Añadir acción", en: "Add event", it: "Aggiungi azione" },
  ed_sin_acciones: { es: "No hay acciones registradas.", en: "No events recorded.", it: "Nessuna azione registrata." },
  ed_editar_accion: { es: "Editar acción", en: "Edit event", it: "Modifica azione" },
  ed_nueva_accion: { es: "Nueva acción", en: "New event", it: "Nuova azione" },
  ed_tipo: { es: "Tipo de acción", en: "Event type", it: "Tipo di azione" },
  ed_minuto: { es: "Minuto (mm:ss)", en: "Minute (mm:ss)", it: "Minuto (mm:ss)" },
  ed_parte: { es: "Parte", en: "Half", it: "Tempo" },
  ed_equipo: { es: "Equipo", en: "Team", it: "Squadra" },
  ed_goleador: { es: "Goleador", en: "Scorer", it: "Marcatore" },
  ed_asistente: { es: "Asistente", en: "Assist", it: "Assist" },
  ed_tipo_gol: { es: "Tipo de gol", en: "Goal type", it: "Tipo di gol" },
  ed_jugador: { es: "Jugador", en: "Player", it: "Giocatore" },
  ed_resultado: { es: "Resultado", en: "Result", it: "Risultato" },
  ed_tirador: { es: "Tirador", en: "Taker", it: "Tiratore" },
  ed_portero: { es: "Portero", en: "Goalkeeper", it: "Portiere" },
  ed_sale: { es: "Sale", en: "Out", it: "Esce" },
  ed_entra: { es: "Entra", en: "In", it: "Entra" },
  ed_accion_tipo: { es: "Acción", en: "Action", it: "Azione" },
  ed_acc_basicas: { es: "Acciones básicas", en: "Basic actions", it: "Azioni di base" },
  ed_zona_campo: { es: "Zona del campo", en: "Pitch zone", it: "Zona del campo" },
  // Fase 2 del desglose de disparos (13/10/2026).
  ed_origen: { es: "De dónde sale", en: "Where it came from", it: "Da dove nasce" },
  ed_origen_vacio: { es: "— sin marcar —", en: "— not marked —", it: "— non indicato —" },
  ed_pj_estado: { es: "Empieza o acaba", en: "Starts or ends", it: "Inizia o finisce" },
  ed_pj_inicio: { es: "Empieza (sale el portero)", en: "Starts (keeper off)", it: "Inizia (portiere fuori)" },
  ed_pj_fin: { es: "Acaba (vuelve el portero)", en: "Ends (keeper back)", it: "Finisce (portiere rientra)" },
  ev_portero_jugador: { es: "Portero-jugador", en: "Flying goalkeeper", it: "Portiere di movimento" },
  ed_zona_porteria: { es: "Zona portería", en: "Goal zone", it: "Zona porta" },
  ed_cambiar: { es: "Cambiar", en: "Change", it: "Cambia" },
  ed_borrar: { ico: "🗑", es: "Borrar", en: "Delete", it: "Elimina" },
  ed_borrar_confirm: { es: "¿Borrar esta acción? Se recalcula todo.", en: "Delete this event? Everything recalculates.", it: "Eliminare questa azione? Si ricalcola tutto." },
  ed_guardar: { es: "Guardar", en: "Save", it: "Salva" },
  ed_cancelar: { es: "Cancelar", en: "Cancel", it: "Annulla" },
  ed_confirmar_borrar: { es: "Sí, borrar", en: "Yes, delete", it: "Sì, elimina" },
  // Editar los datos del partido (cabecera), 25/11/2026.
  edc_boton: { ico: "✏", es: "Editar datos del partido", en: "Edit match details", it: "Modifica dati della partita" },
  edc_titulo: { es: "Datos del partido", en: "Match details", it: "Dati della partita" },
  edc_explica: { es: "Corrige lo que se apuntó mal al crear el partido. Las acciones, los minutos y el marcador no cambian.", en: "Fix anything entered wrongly when the match was created. Events, minutes and score stay the same.", it: "Correggi quello che è stato inserito male creando la partita. Azioni, minuti e risultato non cambiano." },
  edc_duraciones_nota: { es: "Cambiar la competición no cambia la duración de las partes: el partido ya se jugó. Si hace falta, cámbiala aquí.", en: "Changing the competition does not change the length of the halves: the match has been played. Change it here if needed.", it: "Cambiare la competizione non cambia la durata dei tempi: la partita è già stata giocata. Se serve, cambiala qui." },
  edc_modo_nota: { es: "En vídeo se piden zonas y se ven las pestañas de vídeo. Si hay otra versión del mismo partido, en Totales cuenta la de vídeo.", en: "Video mode asks for zones and shows the video tabs. If there is another version of the same match, Totals counts the video one.", it: "In video si chiedono le zone e si vedono le schede video. Se c'è un'altra versione della stessa partita, nei Totali conta quella video." },
  edc_aviso_mismo: { es: "Con estos datos es el mismo partido que: {lista}. En Totales, de un partido en directo y en vídeo solo cuenta el de vídeo.", en: "With these details it is the same match as: {lista}. In Totals, of a live and a video version only the video one counts.", it: "Con questi dati è la stessa partita di: {lista}. Nei Totali, tra diretta e video conta solo il video." },
  edc_aviso_codigo: { es: "Si este partido ya se pasó a la base del club, cambiar el código puede hacer que allí entre como un partido nuevo.", en: "If this match was already sent to the club's database, changing the code may make it arrive there as a new match.", it: "Se la partita è già stata inviata al database del club, cambiare il codice può farla arrivare come una partita nuova." },
  edc_err_fecha: { es: "La fecha no es válida", en: "The date is not valid", it: "La data non è valida" },
  edc_err_parte_cero: { es: "La {parte} tiene acciones o minutos apuntados: no puede quedarse en 0", en: "{parte} has events or minutes recorded: it cannot be set to 0", it: "{parte} ha azioni o minuti registrati: non può restare a 0" },
  edc_err_parte_corta: { es: "La {parte} tiene cosas apuntadas hasta el {min}: no puede durar menos", en: "{parte} has data up to {min}: it cannot be shorter", it: "{parte} ha dati fino al {min}: non può durare meno" },
  edc_guardado: { es: "Datos del partido guardados", en: "Match details saved", it: "Dati della partita salvati" },
  ed_sin_zona: { es: "(sin zona)", en: "(no zone)", it: "(senza zona)" },
  ed_flecha: { es: "Flecha del pase", en: "Pass arrow", it: "Freccia del passaggio" },
  ed_sin_flecha: { es: "(sin flecha)", en: "(no arrow)", it: "(senza freccia)" },
  ed_falta_flecha: { es: "Un pase de gol se guarda con su flecha: dibújala antes de guardar.", en: "A key pass is saved with its arrow: draw it before saving.", it: "Un passaggio chiave si salva con la sua freccia: disegnala prima di salvare." },
  // Flecha de la asistencia en el editor (22/9/2026): para dibujar las de los
  // partidos ya revisados con vídeo.
  ed_flecha_asist: { es: "Flecha de la asistencia", en: "Assist arrow", it: "Freccia dell'assist" },
  ed_asist_titulo: { es: "Asistencia de {asistente} a {goleador}", en: "Assist from {asistente} to {goleador}", it: "Assist di {asistente} per {goleador}" },
  ed_asist_sin_flecha: { es: "asist. sin flecha", en: "assist, no arrow", it: "assist senza freccia" },
  ed_asist_faltan: { es: "Asistencias sin flecha: {n} de {total}", en: "Assists without an arrow: {n} of {total}", it: "Assist senza freccia: {n} su {total}" },
  ed_asist_todas: { es: "Todas las asistencias tienen su flecha ({total})", en: "Every assist has its arrow ({total})", it: "Tutti gli assist hanno la loro freccia ({total})" },
  ed_ver_solo_faltan: { es: "Ver solo esas", en: "Show only those", it: "Mostra solo quelli" },
  ed_ver_todas: { es: "Ver todas las acciones", en: "Show all events", it: "Mostra tutte le azioni" },
  ed_quitar_flecha: { es: "Quitar flecha", en: "Remove arrow", it: "Togli freccia" },
  ed_pg_gol_cerca: { es: "Ojo: hay un gol nuestro a las {minuto} ({quien}). Si este pase acabó en ese gol, no es pase de gol: con gol solo cuenta la asistencia.", en: "Careful: there is a goal of ours at {minuto} ({quien}). If this pass ended in that goal, it is not a key pass: with a goal only the assist counts.", it: "Attenzione: c'è un nostro gol al {minuto} ({quien}). Se questo passaggio è finito in quel gol, non è un passaggio chiave: con il gol conta solo l'assist." },
  ed_t_gol: { es: "Gol", en: "Goal", it: "Gol" },
  ed_t_falta: { es: "Falta", en: "Foul", it: "Fallo" },
  ed_t_amarilla: { es: "Amarilla", en: "Yellow card", it: "Gialla" },
  ed_t_roja: { es: "Roja", en: "Red card", it: "Rossa" },
  ed_t_tiempo_muerto: { es: "Tiempo muerto", en: "Time-out", it: "Timeout" },
  ed_t_disparo: { es: "Disparo", en: "Shot", it: "Tiro" },
  ed_t_cambio: { es: "Cambio", en: "Substitution", it: "Sostituzione" },
  ed_t_accion_individual: { es: "Acción individual", en: "Individual action", it: "Azione individuale" },
  ed_t_penalti: { es: "Penalti", en: "Penalty", it: "Rigore" },
  ed_t_diezm: { es: "10 metros", en: "10 metres", it: "10 metri" },
  ed_t_fsb: { es: "FSB (falta sin barrera)", en: "No-wall free kick", it: "Tiro libero senza barriera" },
  ed_t_portero_jugador: { es: "Portero-jugador (5x4/4x5)", en: "Flying goalkeeper (5v4)", it: "Portiere di movimento (5v4)" },
  ed_min_titulo: { ico: "⏱", es: "Minutos por jugador", en: "Minutes per player", it: "Minuti per giocatore" },
  ed_min_recalcular: { ico: "🔄", es: "Recalcular (aprox.)", en: "Recompute (approx.)", it: "Ricalcola (appross.)" },
  ed_min_nota: { es: "Recálculo aproximado (ignora pausas). Ajusta a mano lo que haga falta.", en: "Approximate recompute (ignores pauses). Adjust by hand as needed.", it: "Ricalcolo approssimato (ignora le pause). Regola a mano se serve." },
  ed_min_total: { es: "Total", en: "Total", it: "Totale" },

  // ══════════════════ RESUMEN — GENERAL ══════════════════
  res_disparos: { ico: "🎯", es: "Disparos", en: "Shots", it: "Tiri" },
  res_puerta: { es: "Puerta", en: "On target", it: "In porta" },
  res_palo: { es: "Palo", en: "Post", it: "Palo" },
  res_fuera: { es: "Fuera", en: "Wide", it: "Fuori" },
  res_bloqueados: { es: "Bloqueados", en: "Blocked", it: "Murati" },
  res_total: { es: "Total", en: "Total", it: "Totale" },
  res_stats_inter: { ico: "📊", es: "Stats {corto}", en: "{corto} stats", it: "Statistiche {corto}" },
  res_perdidas: { ico: "❌", es: "Pérdidas", en: "Turnovers", it: "Palle perse" },
  res_forzada: { es: "Forzada", en: "Forced", it: "Forzata" },
  res_no_forzada: { es: "No forzada", en: "Unforced", it: "Non forzata" },
  res_recuperaciones: { ico: "✅", es: "Recuperaciones", en: "Recoveries", it: "Recuperi" },
  res_robos: { es: "Robos", en: "Steals", it: "Recuperi palla" },
  res_de_equipo: { es: "De equipo", en: "Team", it: "Di squadra" },
  res_cortes: { es: "Cortes", en: "Interceptions", it: "Intercetti" },
  res_divididos: { ico: "⚖️", es: "Balones divididos", en: "Loose balls", it: "Contrasti" },
  res_ganados: { es: "Ganados", en: "Won", it: "Vinti" },
  res_no_ganados: { es: "No ganados", en: "Lost", it: "Persi" },
  res_ratio: { es: "Ratio", en: "Ratio", it: "Rapporto" },
  res_goles_partido: { ico: "⚽", es: "Goles del partido", en: "Match goals", it: "Gol della partita" },
  res_sin_goles: { es: "Aún no hay goles registrados.", en: "No goals logged yet.", it: "Ancora nessun gol registrato." },
  res_orden_faltas: { ico: "⚠️", es: "Orden de faltas (quién comete cada una)", en: "Foul order (who commits each)", it: "Ordine dei falli (chi commette ciascuno)" },
  res_sin_faltas: { es: "Aún no hay faltas del equipo registradas.", en: "No team fouls logged yet.", it: "Ancora nessun fallo di squadra registrato." },
  res_stats_video: { es: "Estadísticas de vídeo", en: "Video stats", it: "Statistiche video" },
  res_video_leyenda: { es: "Duelos y 1x1 = ganados-perdidos · Anticipación = buenas-malas · P. gol = pases de gol (ocasión clara sin gol) · Conexión con pívot = dadas/recibidas · Saque y pase = buenos-malos", en: "Duels & 1v1 = won-lost · Anticipation = good-bad · Key p. = key passes (clear chance, no goal) · Pivot connection = given/received · Throw & pass = good-bad", it: "Duelli e 1v1 = vinti-persi · Anticipo = buoni-cattivi · P. chiave = passaggi chiave (occasione netta senza gol) · Connessione col pivot = dati/ricevuti · Rimessa e passaggio = buoni-cattivi" },
  res_video_conex: { es: "Conex. (da/rec)", en: "Conn. (giv/rec)", it: "Conn. (dati/ric)" },
  res_gol_rival: { ico: "⚽", es: "Gol del rival", en: "Opponent goal", it: "Gol dell'avversario" },
  res_asist: { es: "asist.", en: "assist", it: "assist" },
  res_desde: { es: "desde {zona}", en: "from {zona}", it: "da {zona}" },
  res_a_zona: { es: "a {zona}", en: "to {zona}", it: "a {zona}" },
  res_en_pista: { es: "En pista:", en: "On court:", it: "In campo:" },
  res_tanda_titulo: { ico: "🥇", es: "Tanda de penaltis", en: "Penalty shootout", it: "Serie di rigori" },

  // ══════════════════ RESUMEN — TIEMPOS ══════════════════
  res_tiempo_jugado: { ico: "⏱", es: "Tiempo jugado por jugador", en: "Minutes played per player", it: "Minuti giocati per giocatore" },
  res_tiempo_nota: {
    es: "Color de fila según minutos jugados (rojo = más, verde = menos). Porteros sin código de color.",
    en: "Row colour by minutes played (red = more, green = less). Goalkeepers have no colour code.",
    it: "Colore della riga in base ai minuti giocati (rosso = di più, verde = di meno). I portieri non hanno codice colore.",
  },
  res_jugador: { es: "Jugador", en: "Player", it: "Giocatore" },
  res_tiempos_total: { es: "Total", en: "Total", it: "Totale" },
  res_filtro_parte: { es: "Ver", en: "Show", it: "Vedi" },
  res_filtro_parte_nota: {
    es: "Solo lo de la {parte}. El resultado de arriba es el del partido.",
    en: "{parte} only. The score above is the full-match score.",
    it: "Solo il {parte}. Il risultato in alto è quello della partita.",
  },
  res_en_pista_badge: { es: "EN PISTA", en: "ON COURT", it: "IN CAMPO" },
  res_total_acumulado: { es: "Total acumulado", en: "Cumulative total", it: "Totale accumulato" },

  // ══════════════════ RESUMEN — INDIVIDUAL ══════════════════
  res_stats_indiv: { ico: "👤", es: "Stats individuales por jugador", en: "Individual stats per player", it: "Statistiche individuali per giocatore" },
  res_indiv_nota: {
    es: "Disparos (azul) · Pérdidas (rojo) · Recuperaciones (verde) · Balones divididos (morado) · Presencia en goles (dorado). Desliza horizontalmente si no entra todo en la pantalla.",
    en: "Shots (blue) · Turnovers (red) · Recoveries (green) · Loose balls (purple) · Goal presence (gold). Scroll horizontally if it doesn't all fit.",
    it: "Tiri (blu) · Palle perse (rosso) · Recuperi (verde) · Contrasti (viola) · Presenza nei gol (oro). Scorri orizzontalmente se non entra tutto nello schermo.",
  },
  res_col_jug: { es: "Jug.", en: "Plr.", it: "Gioc." },
  res_col_disparos: { ico: "🎯", es: "DISPAROS", en: "SHOTS", it: "TIRI" },
  res_col_perd: { ico: "❌", es: "PÉRD.", en: "TURN.", it: "P.P." },
  res_col_recup: { ico: "✅", es: "RECUP.", en: "REC.", it: "REC." },
  res_col_div: { ico: "⚖️", es: "DIV.", en: "LOOSE", it: "CONTR." },
  res_col_goles: { ico: "⚽", es: "GOLES", en: "GOALS", it: "GOL" },
  res_th_puer: { es: "Puer.", en: "Tgt.", it: "Porta" },
  res_th_palo: { es: "Palo", en: "Post", it: "Palo" },
  res_th_fuera: { es: "Fuera", en: "Wide", it: "Fuori" },
  res_th_bloq: { es: "Bloq.", en: "Blk.", it: "Mur." },
  res_th_robos: { es: "Robos", en: "Steals", it: "Recuperi" },
  res_th_cortes: { es: "Cortes", en: "Int.", it: "Interc." },
  res_title_puerta: { es: "Puerta", en: "On target", it: "In porta" },
  res_title_palo: { es: "Palo", en: "Post", it: "Palo" },
  res_title_fuera: { es: "Fuera", en: "Wide", it: "Fuori" },
  res_title_bloqueado: { es: "Bloqueado", en: "Blocked", it: "Murato" },
  res_title_total_disp: { es: "Total disparos", en: "Total shots", it: "Totale tiri" },
  res_title_forzada: { es: "Forzada", en: "Forced", it: "Forzata" },
  res_title_no_forzada: { es: "No forzada", en: "Unforced", it: "Non forzata" },
  res_title_ganados: { es: "Ganados", en: "Won", it: "Vinti" },
  res_title_perdidos: { es: "Perdidos", en: "Lost", it: "Persi" },
  res_title_goles_marcados: { es: "Goles marcados", en: "Goals scored", it: "Gol segnati" },
  res_title_asistencias: { es: "Asistencias", en: "Assists", it: "Assist" },
  res_title_gf: { es: "Goles a favor con él en pista", en: "Goals for while on court", it: "Gol fatti con lui in campo" },
  res_title_gc: { es: "Goles en contra con él en pista", en: "Goals against while on court", it: "Gol subiti con lui in campo" },
  res_indiv_leyenda: {
    es: "+GF / −GC: goles a favor y en contra mientras el jugador estaba EN PISTA (cuenta presencia en cada gol, no solo participación directa). Para porteros, GC = goles encajados estando él bajo palos.",
    en: "+GF / −GA: goals for and against while the player was ON COURT (counts presence at each goal, not just direct involvement). For goalkeepers, GA = goals conceded while in goal.",
    it: "+GF / −GS: gol fatti e subiti mentre il giocatore era IN CAMPO (conta la presenza a ogni gol, non solo il coinvolgimento diretto). Per i portieri, GS = gol subiti mentre era tra i pali.",
  },
  // abreviaturas de gol (cabecera tabla individual)
  res_abbr_g: { es: "G", en: "G", it: "G" },
  res_abbr_a: { es: "A", en: "A", it: "A" },
  res_abbr_gf: { es: "+GF", en: "+GF", it: "+GF" },
  res_abbr_gc: { es: "-GC", en: "-GA", it: "-GS" },

  // ══════════════════ RESUMEN — CRONOGRAMA ══════════════════
  res_crono_titulo: { ico: "📅", es: "Cronograma del partido", en: "Match timeline", it: "Cronologia della partita" },
  res_crono_sin_partes: { es: "Aún no hay partes jugadas para mostrar.", en: "No halves played to show yet.", it: "Ancora nessun tempo giocato da mostrare." },
  res_crono_todo: { es: "Todo", en: "All", it: "Tutto" },
  res_crono_eventos: { es: "EVENTOS", en: "EVENTS", it: "EVENTI" },
  res_crono_tramo_pista: { es: "Tramo EN PISTA", en: "ON COURT spell", it: "Periodo IN CAMPO" },
  res_crono_leyenda_iconos: {
    es: "· {@gol} goles · {@amarilla} tarjetas · F faltas · • disparos",
    en: "· {@gol} goals · {@amarilla} cards · F fouls · • shots",
    it: "· {@gol} gol · {@amarilla} cartellini · F falli · • tiri",
  },
  res_crono_nota: {
    es: "Pasa el dedo / cursor por encima de cada marca o tramo para ver el detalle. Los tramos verdes son minutos EN PISTA del jugador (amarillo si es portero).",
    en: "Tap or hover over each marker or spell for details. Green spells are the player's ON COURT minutes (yellow if goalkeeper).",
    it: "Passa il dito / cursore su ogni marca o periodo per vedere il dettaglio. I tratti verdi sono i minuti IN CAMPO del giocatore (gialli se portiere).",
  },
  // tooltips del cronograma (descripciones cortas)
  res_crono_tt_gol: { es: "GOL", en: "GOAL", it: "GOL" },
  res_crono_tt_falta: { es: "Falta", en: "Foul", it: "Fallo" },
  res_crono_tt_disparo: { es: "Disparo", en: "Shot", it: "Tiro" },

  // ══════════════════ RESUMEN — DISPAROS (pestaña) ══════════════════
  resd_disparos_lbl: { es: "disparos", en: "shots", it: "tiri" },
  resd_resumen_parte: { ico: "📊", es: "Resumen por parte y resultado", en: "Summary by half and outcome", it: "Riepilogo per tempo ed esito" },
  resd_parte: { es: "Parte", en: "Half", it: "Tempo" },
  resd_total: { es: "Total", en: "Total", it: "Totale" },
  resd_leyenda: {
    es: "Gol = a puerta y entró. Parada = a puerta pero la atajó el portero. Palo = al poste o travesaño. Bloqueado = lo cortó un defensor antes del marco. Fuera = ni a puerta ni bloqueado.",
    en: "Goal = on target and in. Save = on target but stopped by the goalkeeper. Post = hit the post or crossbar. Blocked = cut off by a defender before the goal. Wide = neither on target nor blocked.",
    it: "Gol = in porta ed è entrato. Parata = in porta ma parato dal portiere. Palo = sul palo o sulla traversa. Murato = bloccato da un difensore prima della porta. Fuori = né in porta né murato.",
  },
  resd_mapa_campo: { ico: "📍", es: "Mapa del campo — desde dónde tira", en: "Pitch map — where shots are taken from", it: "Mappa del campo — da dove si tira" },
  resd_mapa_campo_nota: {
    es: "Intensidad del verde = nº de disparos en esa zona. Cada zona muestra el total y desglose: Goles · Paradas · Palo · Bloqueados · Fuera. La dirección de ataque coincide con la configurada para la 1ª parte. Los tiros desde la propia mitad cuentan todos en la zona grande.",
    en: "Green intensity = number of shots in that zone. Each zone shows the total and breakdown: Goals · Saves · Post · Blocked · Wide. The attack direction matches the one set for the 1st half. Shots from a team's own half all count in the big zone.",
    it: "Intensità del verde = nº di tiri in quella zona. Ogni zona mostra il totale e il dettaglio: Gol · Parate · Palo · Murati · Fuori. La direzione d'attacco coincide con quella impostata per il 1º tempo. I tiri dalla propria metà campo contano tutti nella zona grande.",
  },
  resd_sin_zona_campo: {
    es: "{n} disparos sin zona del campo apuntada (no se eligió zona al registrarlos).",
    en: "{n} shots with no pitch zone logged (no zone was chosen when recording them).",
    it: "{n} tiri senza zona del campo registrata (non è stata scelta la zona al momento della registrazione).",
  },
  resd_mapa_porteria: { ico: "🥅", es: "Zona de portería a la que tira", en: "Goal zone shots are aimed at", it: "Zona di porta verso cui si tira" },
  resd_mapa_porteria_nota: {
    es: "P1–P3 arriba (escuadras y centro alto), P4–P6 media, P7–P9 ras de suelo. Color = nº de disparos dirigidos ahí.",
    en: "P1–P3 top (top corners and high centre), P4–P6 mid, P7–P9 along the ground. Colour = number of shots aimed there.",
    it: "P1–P3 in alto (incroci e centro alto), P4–P6 a mezza altezza, P7–P9 a terra. Colore = nº di tiri indirizzati lì.",
  },
  resd_sin_disparos_zona: { es: "Sin disparos a esta zona", en: "No shots to this zone", it: "Nessun tiro verso questa zona" },
  resd_sin_zona_porteria: {
    es: "{n} disparos sin zona de portería apuntada{extra}.",
    en: "{n} shots with no goal zone logged{extra}.",
    it: "{n} tiri senza zona di porta registrata{extra}.",
  },
  resd_sin_zona_porteria_rival: {
    es: " (normal en disparos del rival si no se registró el destino)",
    en: " (normal for opponent shots if the destination wasn't recorded)",
    it: " (normale nei tiri dell'avversario se non è stata registrata la destinazione)",
  },
  // Etiquetas de resultado de disparo (LABEL_RES)
  resd_res_gol: { es: "Gol", en: "Goal", it: "Gol" },
  resd_res_parada: { es: "Parada", en: "Save", it: "Parata" },
  resd_res_palo: { es: "Palo", en: "Post", it: "Palo" },
  resd_res_bloqueado: { es: "Bloqueado", en: "Blocked", it: "Murato" },
  resd_res_fuera: { es: "Fuera", en: "Wide", it: "Fuori" },

  // ══════════════════ RESUMEN — ANÁLISIS ══════════════════
  resa_quintetos: { ico: "🟢", es: "Quintetos iniciales", en: "Starting fives", it: "Quintetti iniziali" },
  resa_quintetos_nota: {
    es: "Con qué 5 jugadores empezamos cada parte (incluido el portero).",
    en: "Which 5 players we started each half with (goalkeeper included).",
    it: "Con quali 5 giocatori abbiamo iniziato ogni tempo (portiere incluso).",
  },
  resa_sin_datos: { es: "Sin datos", en: "No data", it: "Nessun dato" },
  resa_asistencias: { ico: "🎯", es: "Asistencias", en: "Assists", it: "Assist" },
  resa_sin_asistencias: { es: "Sin asistencias registradas todavía.", en: "No assists logged yet.", it: "Ancora nessun assist registrato." },
  resa_parejas: { es: "Parejas asistente → goleador", en: "Assist → scorer pairs", it: "Coppie assist → marcatore" },
  resa_eficiencia: { ico: "🎯", es: "Eficiencia ofensiva", en: "Attacking efficiency", it: "Efficienza offensiva" },
  resa_sin_disparos: { es: "Sin disparos registrados todavía.", en: "No shots logged yet.", it: "Ancora nessun tiro registrato." },
  resa_disparos: { es: "Disparos", en: "Shots", it: "Tiri" },
  resa_a_puerta: { es: "A puerta", en: "On target", it: "In porta" },
  resa_goles: { es: "Goles", en: "Goals", it: "Gol" },
  resa_pct_gol: { es: "% gol", en: "% goal", it: "% gol" },
  resa_pct_puerta: { es: "% puerta", en: "% on target", it: "% in porta" },
  resa_title_pct_gol: { es: "% goles / disparos", en: "% goals / shots", it: "% gol / tiri" },
  resa_title_pct_puerta: { es: "% disparos a puerta / total", en: "% on-target shots / total", it: "% tiri in porta / totale" },
  resa_cuartetos: { ico: "⚔️", es: "Cuartetos por +/-", en: "Outfield fours by +/-", it: "Quartetti per +/-" },
  resa_sin_cuartetos: {
    es: "Sin goles asociados a cuartetos todavía. Se calculan a partir del cuarteto en pista cuando cae cada gol.",
    en: "No goals tied to outfield fours yet. They're computed from the four on court when each goal is scored.",
    it: "Ancora nessun gol associato ai quartetti. Si calcolano dal quartetto in campo nel momento di ogni gol.",
  },
  resa_transiciones: { ico: "⚡", es: "Transiciones (ventana 20s)", en: "Transitions (20s window)", it: "Transizioni (finestra 20s)" },
  resa_transiciones_nota: {
    es: "% recuperaciones que acaban en gol nuestro (transición ofensiva efectiva) · % pérdidas que acaban en gol del rival (vulnerabilidad post-pérdida). Ambas miradas dentro de los siguientes 20 segundos.",
    en: "% of recoveries that end in a goal for us (effective attacking transition) · % of turnovers that end in an opponent goal (post-turnover vulnerability). Both measured within the next 20 seconds.",
    it: "% recuperi che finiscono in un nostro gol (transizione offensiva efficace) · % palle perse che finiscono in un gol dell'avversario (vulnerabilità dopo la perdita). Entrambe misurate nei 20 secondi successivi.",
  },
  resa_recup_gol: { ico: "↗️", es: "Recuperación → Gol", en: "Recovery → Goal", it: "Recupero → Gol" },
  resa_recup_de: { es: "{a} / {b} recuperaciones", en: "{a} / {b} recoveries", it: "{a} / {b} recuperi" },
  resa_perdida_gol: { ico: "↘️", es: "Pérdida → Gol rival", en: "Turnover → Opponent goal", it: "Palla persa → Gol avversario" },
  resa_perdidas_de: { es: "{a} / {b} pérdidas", en: "{a} / {b} turnovers", it: "{a} / {b} palle perse" },

  // ══════════════════ RESUMEN — FOOTER / EXPORT ══════════════════
  res_exportar_json: { ico: "📤", es: "Exportar JSON", en: "Export JSON", it: "Esporta JSON" },
  res_footer_json: {
    es: "El JSON contiene todo el partido (config + eventos + tiempos + acciones + tanda). Útil para archivar, hacer merge entre iPads o importar a Google Sheets después.",
    en: "The JSON holds the whole match (config + events + times + actions + shootout). Useful to archive, merge between iPads or import to Google Sheets later.",
    it: "Il JSON contiene l'intera partita (config + eventi + tempi + azioni + serie di rigori). Utile per archiviare, unire tra iPad o importare in Google Sheets in seguito.",
  },
  res_export_error: { es: "No he podido exportar el JSON: {detalle}", en: "Couldn't export the JSON: {detalle}", it: "Non sono riuscito a esportare il JSON: {detalle}" },

  // ══════════════════ NOMBRES DE PARTE (NOMBRE_PARTE) ══════════════════
  parte_1t: { es: "1ª parte", en: "1st half", it: "1º tempo" },
  parte_2t: { es: "2ª parte", en: "2nd half", it: "2º tempo" },
  parte_pr1: { es: "Prórroga 1", en: "Extra time 1", it: "Supplementare 1" },
  parte_pr2: { es: "Prórroga 2", en: "Extra time 2", it: "Supplementare 2" },

  // ══════════════════ CAMPO / PORTERÍA (componentes) ══════════════════
  campo_atacante: { es: "Atacante", en: "Attacker", it: "Attaccante" },
  campo_ataca_der: { es: "{nombre} ataca →", en: "{nombre} attacks →", it: "{nombre} attacca →" },
  campo_ataca_izq: { es: "← {nombre} ataca", en: "← {nombre} attacks", it: "← {nombre} attacca" },

  // ══════════════════ PRESETS DE COMPETICIÓN (etiqueta visible) ══════════════════
  // OJO: las CLAVES de competición (LIGA, COPA_REY…) son identificadores y NO
  // se traducen. Solo su etiqueta visible. db.ts mantiene el label español como
  // origen; aquí va la traducción que muestra nuevo/page.tsx.
  comp_LIGA: { es: "Liga (2×20')", en: "League (2×20')", it: "Campionato (2×20')" },
  comp_COPA_REY: { es: "Copa del Rey (2×20' + 2×5' + tanda)", en: "Copa del Rey (2×20' + 2×5' + shootout)", it: "Copa del Rey (2×20' + 2×5' + rigori)" },
  comp_COPA_ESPANA: { es: "Copa de España (2×20' + 2×5' + tanda)", en: "Copa de España (2×20' + 2×5' + shootout)", it: "Copa de España (2×20' + 2×5' + rigori)" },
  comp_COPA_MUNDO: { es: "Copa del Mundo (2×20' + 2×5' + tanda)", en: "World Cup (2×20' + 2×5' + shootout)", it: "Coppa del Mondo (2×20' + 2×5' + rigori)" },
  comp_COPA_MADRID: { es: "Copa de Madrid (2×20' + 2×5' + tanda)", en: "Copa de Madrid (2×20' + 2×5' + shootout)", it: "Copa de Madrid (2×20' + 2×5' + rigori)" },
  comp_AMISTOSO: { es: "Amistoso (2×20')", en: "Friendly (2×20')", it: "Amichevole (2×20')" },
  comp_PLAYOFF: { es: "Playoff (2×20' + 2×5' + tanda)", en: "Playoff (2×20' + 2×5' + shootout)", it: "Playoff (2×20' + 2×5' + rigori)" },
  comp_SUPERCOPA: { es: "Supercopa (2×20' + 2×5' + tanda)", en: "Supercup (2×20' + 2×5' + shootout)", it: "Supercoppa (2×20' + 2×5' + rigori)" },

  // ══════════════════ CÓDIGOS DE RESULTADO DE DISPARO (botones modales) ══════════════════
  // El VALOR almacenado es siempre el código ES (PUERTA/PALO/FUERA/BLOQUEADO,
  // GOL/PARADA/POSTE). Aquí solo la etiqueta visible del botón.
  disp_PUERTA: { es: "PUERTA", en: "ON TGT", it: "IN PORTA" },
  disp_PALO: { es: "PALO", en: "POST", it: "PALO" },
  disp_FUERA: { es: "FUERA", en: "WIDE", it: "FUORI" },
  disp_BLOQUEADO: { es: "BLOQUEADO", en: "BLOCK", it: "MURATO" },
  disp_GOL: { es: "GOL", en: "GOAL", it: "GOL" },
  disp_PARADA: { es: "PARADA", en: "SAVE", it: "PARATA" },
  disp_POSTE: { es: "POSTE", en: "POST", it: "PALO" },

  // ══════════════════ INFORME COMPLETO (PULSO, 9/11/2026) ══════════════════
  // components/InformeCompleto.tsx: la hoja del club sin la carga física.
  // Terminología de futsal: kick-in, fixo, pivot, fly goalkeeper, turnover.
  ic_parte_1T: { es: "1ª", en: "1st", it: "1º" },
  ic_parte_2T: { es: "2ª", en: "2nd", it: "2º" },
  ic_parte_PR1: { es: "PR1", en: "ET1", it: "TS1" },
  ic_parte_PR2: { es: "PR2", en: "ET2", it: "TS2" },
  ic_cab_partido: { es: "PARTIDO", en: "MATCH", it: "PARTITA" },
  ic_cab_categoria: { es: "CATEGORÍA", en: "COMPETITION", it: "COMPETIZIONE" },
  ic_cab_lugar: { es: "LUGAR", en: "VENUE", it: "IMPIANTO" },
  ic_cab_hora: { es: "HORA", en: "TIME", it: "ORA" },
  ic_cab_fecha: { es: "FECHA", en: "DATE", it: "DATA" },
  ic_local: { es: "LOCAL", en: "HOME", it: "CASA" },
  ic_visitante: { es: "VISITANTE", en: "AWAY", it: "TRASFERTA" },
  ic_partido_id: { es: "Partido: {id}", en: "Match: {id}", it: "Partita: {id}" },
  ic_kpi_dt: { es: "Disparos totales a favor", en: "Total shots for", it: "Tiri totali a favore" },
  ic_kpi_dp: { es: "Disp. a puerta a favor", en: "Shots on target for", it: "Tiri in porta a favore" },
  ic_kpi_dt_rival: { es: "Disparos en contra", en: "Shots against", it: "Tiri subiti" },
  ic_kpi_dp_rival: { es: "Disp. a puerta en contra", en: "Shots on target against", it: "Tiri in porta subiti" },
  ic_kpi_pf: { es: "Pérdidas forzadas", en: "Forced turnovers", it: "Palle perse forzate" },
  ic_kpi_pnf: { es: "Pérdidas no forzadas", en: "Unforced turnovers", it: "Palle perse non forzate" },
  ic_kpi_robos: { es: "Robos", en: "Steals", it: "Recuperi" },
  ic_kpi_cortes: { es: "Cortes", en: "Interceptions", it: "Intercetti" },
  ic_kpi_faltas: { es: "Faltas (nosotros · ellos)", en: "Fouls (us · them)", it: "Falli (noi · loro)" },
  ic_kpi_efect: { es: "Efectividad (goles / tiros a puerta)", en: "Conversion (goals / shots on target)", it: "Efficacia (gol / tiri in porta)" },
  ic_kpi_efect_de: { es: "{g} de {p}", en: "{g} of {p}", it: "{g} su {p}" },
  ic_eq_faltas: { es: "Faltas", en: "Fouls", it: "Falli" },
  ic_eq_amarillas: { es: "Amarillas", en: "Yellow cards", it: "Cartellini gialli" },
  ic_eq_rojas: { es: "Rojas", en: "Red cards", it: "Cartellini rossi" },
  ic_eq_tm: { es: "Tiempos muertos", en: "Time-outs", it: "Time-out" },
  ic_partes_nota: { es: "Entre paréntesis, lo de cada parte ({partes}).", en: "In brackets, each half ({partes}).", it: "Tra parentesi, ogni tempo ({partes})." },
  ic_rot_entrada: { es: "Debajo de cada turno, en pequeño, el minuto de la parte en que entró. En gris, los de menos de 15 s (casi siempre un cambio corregido): no cuentan en «Veces» ni en el turno medio.", en: "Under each spell, in small print, the minute of the half he went on. In grey, spells under 15 s (usually a corrected substitution): left out of «Spells» and the average.", it: "Sotto ogni turno, in piccolo, il minuto del tempo in cui è entrato. In grigio, quelli sotto i 15 s (di solito un cambio corretto): non contano nelle «Volte» né nella media." },
  ic_rot_veces: { es: "Veces", en: "Spells", it: "Volte" },
  ic_rot_medio: { es: "Turno medio", en: "Avg. spell", it: "Turno medio" },
  ic_ley_disp_puerta: { es: "disparo a puerta", en: "shot on target", it: "tiro in porta" },
  ic_ley_disp_otro: { es: "fuera, palo o bloqueado", en: "off target, post or blocked", it: "fuori, palo o respinto" },
  ic_ley_tm: { es: "tiempo muerto", en: "time-out", it: "time-out" },
  ic_ley_pj: { es: "portero-jugador", en: "fly goalkeeper", it: "portiere di movimento" },
  ic_ley_exp: { es: "con uno menos (expulsión)", en: "a player down (sending-off)", it: "in inferiorità (espulsione)" },
  ic_carril_disp_nos: { es: "Disparos {corto}", en: "{corto} shots", it: "Tiri {corto}" },
  ic_carril_disp_rival: { es: "Disparos rival", en: "Opposition shots", it: "Tiri avversari" },
  ic_carril_otros_nos: { es: "T. muerto / PJ {corto}", en: "Time-out / FG {corto}", it: "Time-out / PM {corto}" },
  ic_carril_otros_rival: { es: "T. muerto / PJ rival", en: "Time-out / FG opp.", it: "Time-out / PM avv." },
  ic_crono_extra: { es: "Debajo, los *disparos* de cada equipo (punto relleno = a puerta; hueco = fuera, palo o bloqueado; los goles ya van arriba), los *tiempos muertos* (rombo) y, si los hubo, los ratos con *portero-jugador* (banda) o *con uno menos* por expulsión (banda rayada).", en: "Below, each team's *shots* (filled dot = on target; hollow = off target, post or blocked; goals are already above), the *time-outs* (diamond) and, if any, the spells with a *fly goalkeeper* (band) or *a player down* after a sending-off (striped band).", it: "Sotto, i *tiri* di ogni squadra (punto pieno = in porta; vuoto = fuori, palo o respinto; i gol sono già sopra), i *time-out* (rombo) e, se ci sono stati, i tratti con *portiere di movimento* (banda) o *in inferiorità* per espulsione (banda a righe)." },
  ic_sec_quintetos: { es: "Rendimiento por quinteto (con portero)", en: "Performance by five (with goalkeeper)", it: "Rendimento per quintetto (con portiere)" },
  ic_quint_txt: { es: "Sale porque jugó más de un portero: los cinco que estuvieron juntos al menos 30 s, con los goles a favor y en contra.", en: "Shown because more than one goalkeeper played: the five who were together at least 30 s, with goals for and against.", it: "Compare perché ha giocato più di un portiere: i cinque rimasti insieme almeno 30 s, con i gol fatti e subiti." },
  ic_quint_col: { es: "Quinteto en pista", en: "Five on court", it: "Quintetto in campo" },
  ic_sec_enpista: { es: "El equipo con cada jugador en pista", en: "The team with each player on court", it: "La squadra con ogni giocatore in campo" },
  ic_enp_txt: { es: "Lo que hizo *el equipo* mientras cada uno estaba en pista, lo haga él o no: goles y disparos a favor y en contra (entre paréntesis, los que fueron a puerta o gol). La *diferencia por 40'* es la de disparos a ritmo de partido entero.", en: "What *the team* did while each player was on court, whether he did it or not: goals and shots for and against (in brackets, those on target or goals). *Difference per 40'* is the shot difference at full-match pace.", it: "Quello che ha fatto *la squadra* mentre ognuno era in campo, che sia lui o no: gol e tiri fatti e subiti (tra parentesi, quelli in porta o gol). La *differenza ogni 40'* è quella dei tiri a ritmo di partita intera: verde = con lui la squadra tira più dell'avversario; rosso = meno." },
  ic_enp_turnos: { es: "Turnos", en: "Spells", it: "Turni" },
  ic_enp_gfgc: { es: "Goles F/C", en: "Goals F/A", it: "Gol F/S" },
  ic_enp_df: { es: "Disparos a favor", en: "Shots for", it: "Tiri fatti" },
  ic_enp_dc: { es: "Disparos en contra", en: "Shots against", it: "Tiri subiti" },
  ic_enp_dif: { es: "Dif. disparos", en: "Shot diff.", it: "Diff. tiri" },
  ic_enp_dif40: { es: "Dif. por 40'", en: "Diff. per 40'", it: "Diff. ogni 40'" },
  ic_enp_vs: { es: "{v} vs equipo", en: "{v} vs team", it: "{v} vs squadra" },
  ic_enp_equipo: { es: "El equipo en todo el partido: {v} disparos por 40'. El color de «Dif. por 40'» compara a cada uno con esa cifra (verde = el equipo mejoró con él; rojo = empeoró).", en: "The team over the whole match: {v} shots per 40'. The colour of «Diff. per 40'» compares each player with that figure (green = the team did better with him; red = worse).", it: "La squadra in tutta la partita: {v} tiri ogni 40'. Il colore di «Diff. ogni 40'» confronta ognuno con questa cifra (verde = la squadra è migliorata con lui; rosso = peggiorata)." },
  ic_enp_poco: { es: "Menos de 2' en pista: la diferencia por 40' no sale (sería un disparate).", en: "Under 2' on court: no per-40' figure (it would be meaningless).", it: "Meno di 2' in campo: niente dato ogni 40' (non avrebbe senso)." },
  ic_sec_quien: { es: "Quién mandó", en: "Who was on top", it: "Chi ha comandato" },
  ic_quien_txt: { es: "Arriba, la *diferencia de disparos acumulada* minuto a minuto (goles incluidos): cuando la mancha sube, disparábamos más que ellos; cuando baja, al revés. Abajo, los *disparos de cada tramo de 5'* (los nuestros hacia arriba, los del rival hacia abajo; la parte oscura, a puerta o gol). Juntos dicen si el resultado se corresponde con el juego.", en: "Top, the *cumulative shot difference* minute by minute (goals included): when the area rises we were outshooting them; when it falls, the other way round. Bottom, the *shots in each 5' spell* (ours up, theirs down; the dark part, on target or goals). Together they tell whether the score matches the play.", it: "Sopra, la *differenza di tiri cumulata* minuto per minuto (gol compresi): quando l'area sale tiravamo più di loro; quando scende, il contrario. Sotto, i *tiri di ogni tratto di 5'* (i nostri in su, quelli avversari in giù; la parte scura, in porta o gol). Insieme dicono se il risultato corrisponde al gioco." },
  ic_quien_mejor: { es: "Mejor tramo: *{a}* ({d} en disparos). Peor: *{b}* ({e}).", en: "Best spell: *{a}* ({d} in shots). Worst: *{b}* ({e}).", it: "Tratto migliore: *{a}* ({d} nei tiri). Peggiore: *{b}* ({e})." },
  ic_quien_total: { es: "Disparos: *{a}* nuestros y *{b}* del rival (diferencia {d}).", en: "Shots: *{a}* ours and *{b}* theirs (difference {d}).", it: "Tiri: *{a}* nostri e *{b}* avversari (differenza {d})." },
  ic_quien_partes: { es: "Por partes", en: "By half", it: "Per tempi" },
  ic_quien_disp: { es: "Disparos {corto}", en: "{corto} shots", it: "Tiri {corto}" },
  ic_quien_disp_r: { es: "Disparos rival", en: "Opposition shots", it: "Tiri avversari" },
  ic_quien_puerta: { es: "· a puerta o gol", en: "· on target or goal", it: "· in porta o gol" },
  ic_quien_dif: { es: "Diferencia", en: "Difference", it: "Differenza" },
  ic_quien_acum: { es: "Diferencia de disparos acumulada (arriba = nosotros por delante)", en: "Cumulative shot difference (up = us ahead)", it: "Differenza di tiri cumulata (sopra = noi avanti)" },
  ic_quien_5: { es: "Disparos cada 5 minutos: total (a puerta o gol); oscuro = a puerta", en: "Shots every 5 minutes: total (on target or goal); dark = on target", it: "Tiri ogni 5 minuti: totale (in porta o gol); scuro = in porta" },
  ic_kpi_inc: { es: "Incorporaciones del portero rival", en: "Opposition goalkeeper joining the attack", it: "Portiere avversario in attacco" },
  ic_inc_parte: { es: "{parte} parte: {con} con / {sin} sin disparo", en: "{parte} half: {con} with / {sin} without a shot", it: "{parte} tempo: {con} con / {sin} senza tiro" },
  ic_inc_total: { es: "({con} con disparo / {sin} sin)", en: "({con} with a shot / {sin} without)", it: "({con} con tiro / {sin} senza)" },
  ic_tit_victoria: { es: "*Victoria {gf}-{gc}* ante {rival}.", en: "*Win {gf}-{gc}* against {rival}.", it: "*Vittoria {gf}-{gc}* contro {rival}." },
  ic_tit_empate: { es: "*Empate {gf}-{gc}* ante {rival}.", en: "*Draw {gf}-{gc}* against {rival}.", it: "*Pareggio {gf}-{gc}* contro {rival}." },
  ic_tit_derrota: { es: "*Derrota {gf}-{gc}* ante {rival}.", en: "*Defeat {gf}-{gc}* against {rival}.", it: "*Sconfitta {gf}-{gc}* contro {rival}." },
  ic_tit_se_escapo: { es: "Llegamos a ir *+{dif}* y se escapó (final {gf}-{gc}).", en: "We led by *+{dif}* and let it slip (final score {gf}-{gc}).", it: "Siamo stati a *+{dif}* e ci è sfuggita (finale {gf}-{gc})." },
  ic_tit_remontada: { es: "*Remontada*: llegamos a ir -{dif} abajo y acabamos {gf}-{gc}.", en: "*Comeback*: we were {dif} goals down and finished {gf}-{gc}.", it: "*Rimonta*: eravamo sotto di {dif} e abbiamo chiuso {gf}-{gc}." },
  ic_tit_dominio: { es: "Dominio en disparos: *{a}* a {b}.", en: "Dominant on shots: *{a}* to {b}.", it: "Dominio nei tiri: *{a}* a {b}." },
  ic_tit_superados: { es: "Nos superaron en disparos: {a} a *{b}*.", en: "Outshot by the opposition: {a} to *{b}*.", it: "Superati nei tiri: {a} a *{b}*." },
  ic_sec_equipo: { es: "Estadísticas del partido (equipo)", en: "Match statistics (team)", it: "Statistiche della partita (squadra)" },
  ic_eq_goles: { es: "Goles", en: "Goals", it: "Gol" },
  ic_eq_dt: { es: "Disparos totales", en: "Total shots", it: "Tiri totali" },
  ic_eq_dp: { es: "A puerta", en: "On target", it: "In porta" },
  ic_eq_palo: { es: "Al palo", en: "Woodwork", it: "Pali" },
  ic_eq_bloq: { es: "Bloqueados", en: "Blocked", it: "Respinti" },
  ic_eq_fuera: { es: "Fuera", en: "Off target", it: "Fuori" },
  ic_eq_perdidas: { es: "Pérdidas (F + NF)", en: "Turnovers (F + U)", it: "Palle perse (F + NF)" },
  ic_eq_robos: { es: "Robos", en: "Steals", it: "Recuperi" },
  ic_eq_cortes: { es: "Cortes", en: "Interceptions", it: "Intercetti" },
  ic_eq_balance: { es: "Recuperaciones - Pérdidas", en: "Recoveries - Turnovers", it: "Recuperi - Palle perse" },
  ic_eq_bd: { es: "Balones divididos (G/P)", en: "50/50 balls (W/L)", it: "Palle contese (V/P)" },
  ic_eq_1x1a: { es: "1x1 ataque (G/P)", en: "1v1 attacking (W/L)", it: "1v1 attacco (V/P)" },
  ic_eq_1x1d: { es: "1x1 defensa (G/P)", en: "1v1 defending (W/L)", it: "1v1 difesa (V/P)" },
  ic_eq_dcp: { es: "Duelo cierre-pívot (G/P)", en: "Fixo vs pivot duel (W/L)", it: "Duello centrale-pivot (V/P)" },
  ic_eq_dpc: { es: "Duelo pívot-cierre (G/P)", en: "Pivot vs fixo duel (W/L)", it: "Duello pivot-centrale (V/P)" },
  ic_eq_conex: { es: "Conexión con pívot (dadas)", en: "Passes into the pivot (made)", it: "Servizi al pivot (dati)" },
  ic_eq_antic: { es: "Anticipaciones (B/M)", en: "Anticipations (G/B)", it: "Anticipi (B/M)" },
  ic_eq_pasegol: { es: "Pases de gol (ocasión clara sin gol)", en: "Key passes (clear chance, no goal)", it: "Passaggi chiave (occasione netta senza gol)" },
  ic_eq_nota: { es: "Del rival solo hay disparos; el resto son de {equipo}. Entre paréntesis, el reparto por partes (1ª / 2ª).", en: "Only shots are recorded for the opposition; the rest are {equipo}'s. In brackets, the split by half (1st / 2nd).", it: "Dell'avversario ci sono solo i tiri; il resto è di {equipo}. Tra parentesi, la divisione per tempi (1º / 2º)." },
  ic_eq_nota_pr: { es: "Con prórroga, un tercer número.", en: "With extra time, a third figure.", it: "Con i supplementari, un terzo numero." },
  ic_eq_nota_video: { es: "Métricas de vídeo en formato Ganados/Perdidos.", en: "Video metrics shown as Won/Lost.", it: "Metriche video nel formato Vinti/Persi." },
  ic_sec_minutos: { es: "Minutos por jugador", en: "Minutes per player", it: "Minuti per giocatore" },
  ic_num: { es: "Nº", en: "No.", it: "N." },
  ic_jugador: { es: "Jugador", en: "Player", it: "Giocatore" },
  ic_portero: { es: "Portero", en: "Goalkeeper", it: "Portiere" },
  ic_min: { es: "Min", en: "Min", it: "Min" },
  ic_total: { es: "Total", en: "Total", it: "Totale" },
  ic_tot: { es: "TOT", en: "TOT", it: "TOT" },
  ic_total_may: { es: "TOTAL", en: "TOTAL", it: "TOTALE" },
  ic_1a_parte: { es: "1ª parte", en: "1st half", it: "1º tempo" },
  ic_2a_parte: { es: "2ª parte", en: "2nd half", it: "2º tempo" },
  ic_prorroga: { es: "Prórroga", en: "Extra time", it: "Supplementari" },
  ic_semaforo: { es: "Semáforo de minutos (solo jugadores de campo):", en: "Minutes colour scale (outfield players only):", it: "Scala dei minuti (solo giocatori di movimento):" },
  ic_sem_pocos: { es: "pocos", en: "few", it: "pochi" },
  ic_sem_medios: { es: "medios", en: "medium", it: "medi" },
  ic_sem_muchos: { es: "muchos", en: "many", it: "molti" },
  ic_sem_porteros: { es: "Los porteros no se colorean.", en: "Goalkeepers are not coloured.", it: "I portieri non sono colorati." },
  ic_sec_individuales: { es: "Métricas individuales (campo)", en: "Individual metrics (outfield)", it: "Metriche individuali (movimento)" },
  ic_c_pf: { es: "PF", en: "FT", it: "PF" },
  ic_c_pnf: { es: "PNF", en: "UT", it: "PNF" },
  ic_c_rob: { es: "Rob", en: "Stl", it: "Rec" },
  ic_c_cor: { es: "Cor", en: "Int", it: "Int" },
  ic_c_bdg: { es: "BDG", en: "50W", it: "PCV" },
  ic_c_bdp: { es: "BDP", en: "50L", it: "PCP" },
  ic_c_dp: { es: "DP", en: "SoT", it: "TP" },
  ic_c_dpalo: { es: "DPalo", en: "Post", it: "Palo" },
  ic_c_db: { es: "DB", en: "Blk", it: "TR" },
  ic_c_df: { es: "DF", en: "Off", it: "TF" },
  ic_c_fc: { es: "FC", en: "FC", it: "FC" },
  ic_c_fr: { es: "FR", en: "FS", it: "FS" },
  ic_c_ta: { es: "TA", en: "YC", it: "CG" },
  ic_c_tr: { es: "TR", en: "RC", it: "CR" },
  ic_c_g: { es: "G", en: "G", it: "G" },
  ic_c_a: { es: "A", en: "A", it: "A" },
  ic_guia_ind: { es: "PF/PNF = pérdidas forzadas/no forzadas · Rob = robos · Cor = cortes · DP = disp. a puerta · DPalo = al palo · DB = bloqueados · DF = fuera · FC/FR = faltas cometidas/recibidas · TA/TR = tarjetas amarillas/rojas · G = goles · A = asistencias.", en: "FT/UT = forced/unforced turnovers · Stl = steals · Int = interceptions · SoT = shots on target · Post = woodwork · Blk = blocked · Off = off target · FC/FS = fouls committed/suffered · YC/RC = yellow/red cards · G = goals · A = assists.", it: "PF/PNF = palle perse forzate/non forzate · Rec = recuperi · Int = intercetti · TP = tiri in porta · Palo = pali · TR = respinti · TF = fuori · FC/FS = falli commessi/subiti · CG/CR = cartellini gialli/rossi · G = gol · A = assist." },
  ic_guia_ind_bd: { es: "PF/PNF = pérdidas forzadas/no forzadas · Rob = robos · Cor = cortes · BDG/BDP = balones divididos ganados/perdidos · DP = disp. a puerta · DPalo = al palo · DB = bloqueados · DF = fuera · FC/FR = faltas cometidas/recibidas · TA/TR = tarjetas amarillas/rojas · G = goles · A = asistencias.", en: "FT/UT = forced/unforced turnovers · Stl = steals · Int = interceptions · 50W/50L = 50/50 balls won/lost · SoT = shots on target · Post = woodwork · Blk = blocked · Off = off target · FC/FS = fouls committed/suffered · YC/RC = yellow/red cards · G = goals · A = assists.", it: "PF/PNF = palle perse forzate/non forzate · Rec = recuperi · Int = intercetti · PCV/PCP = palle contese vinte/perse · TP = tiri in porta · Palo = pali · TR = respinti · TF = fuori · FC/FS = falli commessi/subiti · CG/CR = cartellini gialli/rossi · G = gol · A = assist." },
  ic_sec_video: { es: "Métricas de vídeo por jugador", en: "Video metrics per player", it: "Metriche video per giocatore" },
  ic_v_1at: { es: "1x1 At", en: "1v1 Att", it: "1v1 At" },
  ic_v_1df: { es: "1x1 Df", en: "1v1 Def", it: "1v1 Df" },
  ic_v_dcp: { es: "Duel C-P", en: "Fx v Pv", it: "Duel C-P" },
  ic_v_dpc: { es: "Duel P-C", en: "Pv v Fx", it: "Duel P-C" },
  ic_v_cxp: { es: "Cx.pív", en: "Piv.P", it: "Serv.P" },
  ic_v_ccx: { es: "Cort.cx", en: "Cut.P", it: "Int.S" },
  ic_v_uco: { es: "Ú.cob", en: "L.cov", it: "U.cop" },
  ic_v_ant: { es: "Antic.", en: "Antic.", it: "Antic." },
  ic_v_pg: { es: "P.gol", en: "K.P", it: "P.ch" },
  ic_guia_video: { es: "Guía: 1x1 At/Df = 1x1 ataque/defensa (Ganados/Perdidos) · Duel C-P = duelo cierre-pívot · Duel P-C = duelo pívot-cierre (G/P) · Cx.pív = conexiones con pívot dadas/recibidas · Cort.cx = cortes tras conexión · Ú.cob = últimas coberturas · Antic. = anticipaciones (Buenas/Malas).", en: "Guide: 1v1 Att/Def = 1v1 attacking/defending (Won/Lost) · Fx v Pv = our fixo against their pivot · Pv v Fx = our pivot against their fixo (W/L) · Piv.P = passes into the pivot made/received · Cut.P = interceptions after a pass into the pivot · L.cov = last-man covers · Antic. = anticipations (Good/Bad).", it: "Guida: 1v1 At/Df = 1v1 attacco/difesa (Vinti/Persi) · Duel C-P = duello centrale-pivot · Duel P-C = duello pivot-centrale (V/P) · Serv.P = servizi al pivot dati/ricevuti · Int.S = intercetti dopo il servizio · U.cop = ultime coperture · Antic. = anticipi (Buoni/Cattivi)." },
  ic_guia_video_pg: { es: "P.gol = pases de gol (ocasión clara que no acabó en gol).", en: "K.P = key passes (clear chance that did not end in a goal).", it: "P.ch = passaggi chiave (occasione netta non finita in gol)." },
  ic_sec_video_porteros: { es: "Métricas de vídeo de los porteros", en: "Goalkeeper video metrics", it: "Metriche video dei portieri" },
  ic_g_saques: { es: "Saques B/M", en: "Throws G/B", it: "Rimesse B/C" },
  ic_g_pases: { es: "Pases B/M", en: "Passes G/B", it: "Passaggi B/C" },
  ic_g_cbr: { es: "Cob B+R", en: "Cov G+R", it: "Cop B+R" },
  ic_g_cb: { es: "Cob B", en: "Cov G", it: "Cop B" },
  ic_g_cmr: { es: "Cob M+R", en: "Cov B+R", it: "Cop C+R" },
  ic_g_cm: { es: "Cob M", en: "Cov B", it: "Cop C" },
  ic_g_achiques: { es: "Achiques", en: "Rush-outs", it: "Uscite" },
  ic_guia_porteros: { es: "Guía: Saques/Pases B/M = con el pie, buenos/malos · Cob = coberturas: B+R buena y recupera · B buena sin recuperar · M+R mala pero recupera · M mala · Achiques = salidas de achique.", en: "Guide: Throws/Passes G/B = good/bad distribution · Cov = covers: G+R good and regains the ball · G good without regaining · B+R bad but regains · B bad · Rush-outs = coming off the line to close down.", it: "Guida: Rimesse/Passaggi B/C = buoni/cattivi · Cop = coperture: B+R buona con recupero · B buona senza recupero · C+R cattiva con recupero · C cattiva · Uscite = uscite dalla porta." },
  ic_sec_porteria: { es: "Portería", en: "Goalkeeping", it: "Porta" },
  ic_p_paradas: { es: "Paradas", en: "Saves", it: "Parate" },
  ic_p_goles: { es: "Goles enc.", en: "Goals conc.", it: "Gol subiti" },
  ic_p_bloqueos: { es: "Bloqueos", en: "Blocks", it: "Respinti" },
  ic_p_postes: { es: "Postes", en: "Woodwork", it: "Pali" },
  ic_p_disparos: { es: "Disp. total", en: "Total shots", it: "Tiri tot." },
  ic_p_pct: { es: "% Paradas", en: "Save %", it: "% Parate" },
  ic_p_letra: { es: "P", en: "GK", it: "P" },
  ic_no_jugo: { es: "no jugó", en: "did not play", it: "non ha giocato" },
  ic_sec_valoracion: { es: "Valoración del partido", en: "Match rating", it: "Valutazione della partita" },
  ic_val_txt: { es: "*La valoración es la suma de puntos, sin techo*, como en baloncesto: un partidazo puede ser 20 y un mal partido, negativo. *Val/40'* es el ritmo: lo que haría jugando el partido entero, para poder comparar a quien juega 12 minutos con quien juega 40. Puntos por acción: gol +3 · asistencia +2 · robo +1 · corte +0,75 · balón dividido G +0,5 / P -0,25 · disparo a puerta +0,4 · palo +0,3 · bloqueado +0,1 · fuera +0,05 · pérdida forzada -0,75 · pérdida NO forzada -1,5 · gol a favor en pista +1 · gol en contra en pista -1 · falta cometida -0,25 · amarilla -0,5 · roja -2. Porteros: además parada +0,8 · gol encajado -1,5 · portería a cero (20' o más) +2.", en: "*The rating is the sum of points, with no ceiling*, as in basketball: a great game can reach 20 and a bad one can be negative. *Rtg/40'* is the rate: what the player would produce over a full game, so someone who plays 12 minutes can be compared with someone who plays 40. Points per action: goal +3 · assist +2 · steal +1 · interception +0.75 · 50/50 ball W +0.5 / L -0.25 · shot on target +0.4 · woodwork +0.3 · blocked +0.1 · off target +0.05 · forced turnover -0.75 · unforced turnover -1.5 · goal for while on court +1 · goal against while on court -1 · foul committed -0.25 · yellow -0.5 · red -2. Goalkeepers, in addition: save +0.8 · goal conceded -1.5 · clean sheet (20' or more) +2.", it: "*La valutazione è la somma dei punti, senza tetto*, come nel basket: una grande partita può valere 20 e una brutta essere negativa. *Val/40'* è il ritmo: quanto produrrebbe giocando tutta la partita, per confrontare chi gioca 12 minuti con chi ne gioca 40. Punti per azione: gol +3 · assist +2 · recupero +1 · intercetto +0,75 · palla contesa V +0,5 / P -0,25 · tiro in porta +0,4 · palo +0,3 · respinto +0,1 · fuori +0,05 · palla persa forzata -0,75 · palla persa NON forzata -1,5 · gol fatto in campo +1 · gol subito in campo -1 · fallo commesso -0,25 · giallo -0,5 · rosso -2. Portieri, inoltre: parata +0,8 · gol subito -1,5 · porta inviolata (20' o più) +2." },
  ic_val_video: { es: "*Del análisis de vídeo* (columna «De vídeo»): 1x1 en defensa G +0,5 / P -0,5 · 1x1 en ataque G +0,5 / P -0,25 · duelo del cierre G +0,5 / P -0,4 · duelo del pívot G +0,5 / P -0,4 · última cobertura +0,6 · corte tras conexión +0,5 · conexión con el pívot +0,25 · recibir de pívot +0,15 · anticipación buena +0,5 / mala -0,25 · pase de gol (ocasión clara que no acabó en gol) +2. Porteros: achique +0,4 · cobertura buena +0,5 (si recupera) / +0,25 · cobertura mala -0,1 (si recupera) / -0,4 · saque bueno +0,2 / malo -0,4 · pase bueno +0,15 / malo -0,4.", en: "*From video analysis* («Video» column): 1v1 defending W +0.5 / L -0.5 · 1v1 attacking W +0.5 / L -0.25 · fixo duel W +0.5 / L -0.4 · pivot duel W +0.5 / L -0.4 · last-man cover +0.6 · interception after a pass into the pivot +0.5 · pass into the pivot +0.25 · receiving as pivot +0.15 · good anticipation +0.5 / bad -0.25 · key pass (clear chance that did not end in a goal) +2. Goalkeepers: rush-out +0.4 · good cover +0.5 (if the ball is regained) / +0.25 · bad cover -0.1 (if regained) / -0.4 · good throw +0.2 / bad -0.4 · good pass +0.15 / bad -0.4.", it: "*Dall'analisi video* (colonna «Da video»): 1v1 difesa V +0,5 / P -0,5 · 1v1 attacco V +0,5 / P -0,25 · duello del centrale V +0,5 / P -0,4 · duello del pivot V +0,5 / P -0,4 · ultima copertura +0,6 · intercetto dopo il servizio +0,5 · servizio al pivot +0,25 · ricezione da pivot +0,15 · anticipo buono +0,5 / cattivo -0,25 · passaggio chiave (occasione netta non finita in gol) +2. Portieri: uscita +0,4 · copertura buona +0,5 (con recupero) / +0,25 · copertura cattiva -0,1 (con recupero) / -0,4 · rimessa buona +0,2 / cattiva -0,4 · passaggio buono +0,15 / cattivo -0,4." },
  ic_val_directo: { es: "Este partido se apuntó *en directo*, así que la nota no incluye lo que solo se coge revisando el vídeo (duelos, 1x1, anticipaciones, pases de gol, coberturas, saques). Al rehacerlo con el vídeo, la valoración cambia.", en: "This match was logged *live*, so the rating does not include what is only captured by reviewing the video (duels, 1v1s, anticipations, key passes, covers, throws). Redoing it from video changes the rating.", it: "Questa partita è stata registrata *dal vivo*, quindi il voto non include ciò che si rileva solo rivedendo il video (duelli, 1v1, anticipi, passaggi chiave, coperture, rimesse). Rifacendola dal video, la valutazione cambia." },
  ic_v_gfgc: { es: "GF/GC en pista", en: "GF/GA on court", it: "GF/GS in campo" },
  ic_v_devideo: { es: "De vídeo", en: "Video", it: "Da video" },
  ic_v_val: { es: "Valoración", en: "Rating", it: "Valutazione" },
  ic_v_val40: { es: "Val/40'", en: "Rtg/40'", it: "Val/40'" },
  ic_sec_goles: { es: "Goles del partido", en: "Match goals", it: "Gol della partita" },
  ic_g_marcador: { es: "Marcador", en: "Score", it: "Risultato" },
  ic_g_equipo: { es: "Equipo", en: "Team", it: "Squadra" },
  ic_g_accion: { es: "Acción", en: "Play type", it: "Azione" },
  ic_g_goleador: { es: "Goleador", en: "Scorer", it: "Marcatore" },
  ic_g_asistente: { es: "Asistente", en: "Assist", it: "Assist" },
  ic_cuarteto: { es: "Cuarteto", en: "Quartet", it: "Quartetto" },
  ic_rival: { es: "RIVAL", en: "OPP", it: "AVV" },
  ic_en_propia: { es: "(en propia)", en: "(own goal)", it: "(autogol)" },
  ic_sec_5min: { es: "Goles por tramos de 5 minutos", en: "Goals in 5-minute intervals", it: "Gol per intervalli di 5 minuti" },
  ic_a_favor: { es: "a favor", en: "for", it: "a favore" },
  ic_en_contra: { es: "en contra", en: "against", it: "contro" },
  ic_sec_matriz: { es: "Goles por tipo de jugada", en: "Goals by play type", it: "Gol per tipo di azione" },
  ic_a_favor_cap: { es: "A favor", en: "For", it: "A favore" },
  ic_en_contra_cap: { es: "En contra (todos los que estaban en pista)", en: "Against (everyone on court)", it: "Contro (tutti quelli in campo)" },
  ic_sin_goles_favor: { es: "Sin goles a favor en este partido.", en: "No goals scored in this match.", it: "Nessun gol fatto in questa partita." },
  ic_mx_nota: { es: "Cada gol encajado se le apunta a los CINCO que estaban en pista: el cuarteto y el portero. Por eso la fila TOTAL (goles del partido) es menor que la suma de la columna.", en: "Each goal conceded is assigned to the FIVE players on court: the quartet and the goalkeeper. That is why the TOTAL row (goals in the match) is lower than the sum of the column.", it: "Ogni gol subito è assegnato ai CINQUE in campo: il quartetto e il portiere. Per questo la riga TOTALE (gol della partita) è inferiore alla somma della colonna." },
  ic_mx_ban: { es: "BAN", en: "KIN", it: "LAT" },
  ic_mx_cor: { es: "COR", en: "COR", it: "ANG" },
  ic_mx_sqc: { es: "SQC", en: "KOF", it: "CIN" },
  ic_mx_fal: { es: "FAL", en: "FK", it: "PUN" },
  ic_mx_2ab: { es: "2ªA", en: "2SP", it: "2ªP" },
  ic_mx_10m: { es: "10M", en: "10M", it: "10M" },
  ic_mx_pen: { es: "PEN", en: "PEN", it: "RIG" },
  ic_mx_fsb: { es: "FSB", en: "FNW", it: "PSB" },
  ic_mx_sal: { es: "SAL", en: "PBR", it: "USC" },
  ic_mx_4x4: { es: "4x4", en: "4v4", it: "4x4" },
  ic_mx_1x1: { es: "1x1", en: "1v1", it: "1x1" },
  ic_mx_2ju: { es: "2ª", en: "2B", it: "2ª" },
  ic_mx_ipo: { es: "IPO", en: "FLY", it: "PMO" },
  ic_mx_rip: { es: "RIP", en: "SFL", it: "RPM" },
  ic_mx_pip: { es: "PIP", en: "TFL", it: "PPM" },
  ic_mx_5x4: { es: "5x4", en: "5v4", it: "5x4" },
  ic_mx_4x3: { es: "4x3", en: "4v3", it: "4x3" },
  ic_mx_4x5: { es: "4x5", en: "4v5", it: "4x5" },
  ic_mx_3x4: { es: "3x4", en: "3v4", it: "3x4" },
  ic_mx_ctr: { es: "CTR", en: "CTR", it: "CPD" },
  ic_mx_rza: { es: "RZA", en: "HPS", it: "RZA" },
  ic_mx_psp: { es: "PSP", en: "PBT", it: "PUS" },
  ic_mx_nc: { es: "N/C", en: "N/C", it: "N/C" },
  ic_mxl_ban: { es: "Banda", en: "Kick-in", it: "Rimessa laterale" },
  ic_mxl_cor: { es: "Córner", en: "Corner", it: "Calcio d'angolo" },
  ic_mxl_sqc: { es: "Saque de centro", en: "Kick-off", it: "Calcio d'inizio" },
  ic_mxl_fal: { es: "Falta", en: "Free kick", it: "Punizione" },
  ic_mxl_2ab: { es: "2ª jugada de ABP", en: "Second phase from set piece", it: "Seconda palla da palla inattiva" },
  ic_mxl_10m: { es: "10 metros", en: "10 m kick", it: "Tiro libero dai 10 m" },
  ic_mxl_pen: { es: "Penalti", en: "Penalty", it: "Rigore" },
  ic_mxl_fsb: { es: "Falta sin barrera", en: "Free kick without wall", it: "Punizione senza barriera" },
  ic_mxl_sal: { es: "Salida de presión", en: "Press break", it: "Uscita dalla pressione" },
  ic_mxl_4x4: { es: "Ataque posicional 4x4", en: "Positional attack 4v4", it: "Attacco posizionale 4x4" },
  ic_mxl_1x1: { es: "1x1 en banda", en: "1v1 on the flank", it: "1v1 sulla fascia" },
  ic_mxl_2ju: { es: "2ª jugada", en: "Second phase", it: "Seconda palla" },
  ic_mxl_ipo: { es: "Incorporación del portero", en: "Fly goalkeeper", it: "Portiere di movimento" },
  ic_mxl_rip: { es: "Robo en incorporación de portero", en: "Steal against fly goalkeeper", it: "Recupero sul portiere di movimento" },
  ic_mxl_pip: { es: "Pérdida en incorporación de portero", en: "Turnover with fly goalkeeper", it: "Palla persa col portiere di movimento" },
  ic_mxl_5x4: { es: "5x4", en: "5v4", it: "5x4" },
  ic_mxl_4x3: { es: "4x3", en: "4v3", it: "4x3" },
  ic_mxl_4x5: { es: "4x5", en: "4v5", it: "4x5" },
  ic_mxl_3x4: { es: "3x4", en: "3v4", it: "3x4" },
  ic_mxl_ctr: { es: "Contraataque", en: "Counter-attack", it: "Contropiede" },
  ic_mxl_rza: { es: "Robo en zona alta", en: "High-press steal", it: "Recupero in zona alta" },
  ic_mxl_psp: { es: "Pérdida en salida de presión", en: "Press-break turnover", it: "Palla persa in uscita" },
  ic_mxl_nc: { es: "No calificado", en: "Unclassified", it: "Non classificato" },
  // ── Informe con el aspecto nuevo (23/11/2026): goles y mapas como el PDF del club ──
  in_desc: { es: "al descanso {a}–{b}", en: "half-time {a}–{b}", it: "all'intervallo {a}–{b}" },
  in_a_favor_n: { es: "a favor {n}", en: "for {n}", it: "a favore {n}" },
  in_en_contra_n: { es: "en contra {n}", en: "against {n}", it: "contro {n}" },
  in_goles_de: { es: "Goles de {equipo}", en: "{equipo} goals", it: "Gol di {equipo}" },
  in_no_marco: { es: "no marcó", en: "did not score", it: "non ha segnato" },
  in_descanso: { es: "Descanso", en: "Half-time", it: "Intervallo" },
  in_col_min: { es: "Min", en: "Min", it: "Min" },
  in_col_marcador: { es: "Marcador", en: "Score", it: "Risultato" },
  in_col_gol: { es: "Gol", en: "Goal", it: "Gol" },
  in_col_situacion: { es: "Situación", en: "Situation", it: "Situazione" },
  in_col_portero: { es: "Portero", en: "Goalkeeper", it: "Portiere" },
  in_col_en_pista: { es: "En pista", en: "On court", it: "In campo" },
  in_asist: { es: "asist. {n}", en: "assist {n}", it: "assist {n}" },
  in_gol_rival: { es: "Gol rival", en: "Opponent goal", it: "Gol avversario" },
  in_marcador_tit: { es: "El marcador a lo largo del partido", en: "The score through the match", it: "Il risultato durante la partita" },
  in_marcador_sub: { es: "Diferencia de goles en cada minuto: por encima de la línea, ganando; por debajo, perdiendo", en: "Goal difference minute by minute: above the line, winning; below, losing", it: "Differenza reti minuto per minuto: sopra la linea, in vantaggio; sotto, in svantaggio" },
  in_por_delante: { es: "{equipo} por delante", en: "{equipo} ahead", it: "{equipo} in vantaggio" },
  in_gol_1: { es: "1 gol", en: "1 goal", it: "1 gol" },
  in_goles_n: { es: "{n} goles", en: "{n} goals", it: "{n} gol" },
  in_mapa_favor: { es: "A favor", en: "For", it: "A favore" },
  in_mapa_contra: { es: "En contra", en: "Against", it: "Contro" },
  in_a_puerta_n: { es: "{n} a puerta", en: "{n} on target", it: "{n} in porta" },
  in_a_puerta: { es: "a puerta", en: "on target", it: "in porta" },
  in_mapa_eq: { es: "Goles de {equipo}: desde dónde se tiró y por dónde entró", en: "{equipo} goals: where the shot came from and where it went in", it: "Gol di {equipo}: da dove si è tirato e dove è entrato" },
  in_desde_campo: { es: "Desde su campo: {n}", en: "From own half: {n}", it: "Dalla propria metà: {n}" },
  in_no_marco_eq: { es: "{equipo} no marcó", en: "{equipo} did not score", it: "{equipo} non ha segnato" },
  in_mapa_nota: { es: "Medio campo con la portería arriba: el color, más intenso donde más goles hubo; las zonas sin gol se quedan en blanco. En la portería, cada cuadrante con gol lleva su número y su % del total, y en gris los disparos a puerta a ese cuadrante (goles incluidos).", en: "Half court with the goal at the top: the colour is stronger where more goals came from; zones without a goal stay white. In the goal, each quadrant with a goal shows its number and its % of the total, and in grey the shots on target to that quadrant (goals included).", it: "Metà campo con la porta in alto: il colore è più intenso dove ci sono stati più gol; le zone senza gol restano bianche. Nella porta, ogni settore con gol porta il suo numero e la sua % sul totale, e in grigio i tiri in porta in quel settore (gol inclusi)." },
  in_burbujas_tit: { es: "Desde dónde se marcó, los dos equipos", en: "Where the goals came from, both teams", it: "Da dove si è segnato, le due squadre" },
  in_burbujas_nota: { es: "Burbuja = zona desde la que se marcó; más grande, más goles. Las del centro del campo, goles desde campo propio.", en: "Bubble = zone the goal came from; bigger, more goals. Those in the centre circle are goals from the own half.", it: "Bolla = zona da cui si è segnato; più grande, più gol. Quelle a centrocampo sono gol dalla propria metà." },
  ic_sec_mapas: { es: "Mapas de zona del partido", en: "Match zone maps", it: "Mappe delle zone" },
  ic_mapa_fc: { es: "Goles a favor — zona de campo", en: "Goals for — court zone", it: "Gol fatti — zona del campo" },
  ic_mapa_fp: { es: "Goles a favor — portería", en: "Goals for — goal", it: "Gol fatti — porta" },
  ic_mapa_cc: { es: "Goles en contra — zona de campo", en: "Goals against — court zone", it: "Gol subiti — zona del campo" },
  ic_mapa_cp: { es: "Goles en contra — portería", en: "Goals against — goal", it: "Gol subiti — porta" },
  ic_sec_pases: { es: "Pases de gol y asistencias", en: "Key passes and assists", it: "Passaggi chiave e assist" },
  ic_pases_ley: { es: "Negras: pases de gol · Verdes: asistencias · Atacamos hacia la derecha", en: "Black: key passes · Green: assists · Attacking to the right", it: "Nere: passaggi chiave · Verdi: assist · Attacchiamo verso destra" },
  ic_rec_pase: { es: "pase de gol", en: "key pass", it: "passaggio chiave" },
  ic_rec_pases: { es: "pases de gol", en: "key passes", it: "passaggi chiave" },
  ic_rec_asist: { es: "asistencia con flecha", en: "assist with arrow", it: "assist con freccia" },
  ic_rec_asists: { es: "asistencias con flecha", en: "assists with arrow", it: "assist con freccia" },
  ic_rec_sin: { es: "asistencia sin flecha (no se dibujó en el vídeo)", en: "assist without arrow (not drawn on video)", it: "assist senza freccia (non disegnato nel video)" },
  ic_rec_sins: { es: "asistencias sin flecha (no se dibujaron en el vídeo)", en: "assists without arrow (not drawn on video)", it: "assist senza freccia (non disegnati nel video)" },
  ic_pa_tipo: { es: "Tipo", en: "Type", it: "Tipo" },
  ic_pa_parte: { es: "Parte", en: "Half", it: "Tempo" },
  ic_pa_pasa: { es: "Pasa", en: "Passer", it: "Passa" },
  ic_pa_recibe: { es: "Recibe", en: "Receiver", it: "Riceve" },
  ic_pa_zonas: { es: "Zonas", en: "Zones", it: "Zone" },
  ic_pa_asistencia: { es: "Asistencia", en: "Assist", it: "Assist" },
  ic_pa_pasegol: { es: "Pase de gol", en: "Key pass", it: "Passaggio chiave" },
  ic_pa_a: { es: "a", en: "to", it: "a" },
  ic_pa_sin_flecha: { es: "sin flecha", en: "no arrow", it: "senza freccia" },
  ic_pases_nota: { es: "Una asistencia «sin flecha» es un gol con asistente cuya flecha no se ha dibujado todavía: se pinta reabriendo la edición de vídeo de este partido.", en: "An assist with «no arrow» is a goal with an assist whose arrow has not been drawn yet: it can be added by reopening the video edit of this match.", it: "Un assist «senza freccia» è un gol con assist la cui freccia non è ancora stata disegnata: si aggiunge riaprendo la modifica video di questa partita." },
  ic_sec_crono: { es: "Cronograma de minutos por jugador", en: "Playing-time timeline per player", it: "Cronologia dei minuti per giocatore" },
  ic_crono_txt: { es: "Cada barra es un jugador colocado en su *minuto real* de entrada y salida. En cualquier instante solo hay 5 en pista (portero + 4). Líneas discontinuas = goles (verde a favor · rojo en contra). Abajo, dos carriles con las *faltas* (círculo con el nº de falta; rojo = 6ª o más, 10 m) y las *tarjetas* (amarilla/roja) de cada equipo; las de nuestros jugadores se marcan además sobre su barra.", en: "Each bar is a player placed at the *real minute* they came on and off. At any moment there are only 5 on court (goalkeeper + 4). Dashed lines = goals (green for · red against). Below, two lanes show each team's *fouls* (circle with the foul number; red = 6th or later, 10 m kick) and *cards* (yellow/red); our players' are also marked on their bar.", it: "Ogni barra è un giocatore collocato nel suo *minuto reale* di entrata e uscita. In ogni istante ci sono solo 5 in campo (portiere + 4). Linee tratteggiate = gol (verde fatti · rosso subiti). Sotto, due corsie con i *falli* (cerchio col numero del fallo; rosso = 6º o oltre, tiro dai 10 m) e i *cartellini* (giallo/rosso) di ogni squadra; quelli dei nostri giocatori sono segnati anche sulla loro barra." },
  ic_carril_nos: { es: "Faltas/tarj. {corto}", en: "Fouls/cards {corto}", it: "Falli/cart. {corto}" },
  ic_carril_rival: { es: "Faltas/tarj. RIVAL", en: "Fouls/cards OPP", it: "Falli/cart. AVV" },
  ic_crono_gol: { es: "GOL", en: "GF", it: "GOL" },
  ic_crono_gc: { es: "GC", en: "GA", it: "GS" },
  ic_1a_portero: { es: "1ª (portero)", en: "1st (goalkeeper)", it: "1º (portiere)" },
  ic_2a_portero: { es: "2ª (portero)", en: "2nd (goalkeeper)", it: "2º (portiere)" },
  ic_ley_falta: { es: "Falta (nº de falta; rojo = 6ª+, 10 m)", en: "Foul (foul number; red = 6th+, 10 m kick)", it: "Fallo (numero; rosso = 6º+, tiro dai 10 m)" },
  ic_ley_amarilla: { es: "Amarilla", en: "Yellow", it: "Giallo" },
  ic_ley_roja: { es: "Roja", en: "Red", it: "Rosso" },
  ic_sec_rotaciones: { es: "Rotaciones individuales", en: "Individual rotations", it: "Rotazioni individuali" },
  ic_rot_color: { es: "Color por duración:", en: "Colour by shift length:", it: "Colore per durata:" },
  ic_rot_1T: { es: "1ª parte", en: "1st half", it: "1º tempo" },
  ic_rot_2T: { es: "2ª parte", en: "2nd half", it: "2º tempo" },
  ic_rot_PR1: { es: "Prórroga, 1ª parte", en: "Extra time, 1st half", it: "Supplementari, 1º tempo" },
  ic_rot_PR2: { es: "Prórroga, 2ª parte", en: "Extra time, 2nd half", it: "Supplementari, 2º tempo" },
  ic_sec_cuartetos: { es: "Rendimiento por cuarteto y quinteto en pista", en: "Performance by quartet and five on court", it: "Rendimento per quartetto e quintetto in campo" },
  ic_cua_txt: { es: "Minutos que jugaron juntos y qué pasó con ese bloque en pista. *4 nombres* = cuarteto (portero + estos 4) · *5 (quinteto)* = juego sin portero (portero-jugador). *Pérd* = pérdidas (F+NF) · *Rec* = recuperaciones (robos+cortes) · *Bal R-P* = recuperaciones - pérdidas. Todos los bloques de al menos 30 s juntos, ordenados por minutos.", en: "Minutes played together and what happened with that unit on court. *4 names* = quartet (goalkeeper + these 4) · *5 (five)* = playing without a goalkeeper (fly goalkeeper). *TO* = turnovers (F+U) · *Rec* = recoveries (steals + interceptions) · *Bal R-T* = recoveries - turnovers. All units of at least 30 s together, sorted by minutes.", it: "Minuti giocati insieme e cosa è successo con quel blocco in campo. *4 nomi* = quartetto (portiere + questi 4) · *5 (quintetto)* = gioco senza portiere (portiere di movimento). *PP* = palle perse (F+NF) · *Rec* = recuperi (recuperi + intercetti) · *Bil R-P* = recuperi - palle perse. Tutti i blocchi di almeno 30 s insieme, ordinati per minuti." },
  ic_cua_col: { es: "Cuarteto / Quinteto en pista", en: "Quartet / Five on court", it: "Quartetto / Quintetto in campo" },
  ic_cua_per: { es: "Pérd", en: "TO", it: "PP" },
  ic_cua_rec: { es: "Rec", en: "Rec", it: "Rec" },
  ic_cua_bd: { es: "BD G/P", en: "50 W/L", it: "PC V/P" },
  ic_cua_goles: { es: "Gol F/C", en: "GF/GA", it: "Gol F/S" },
  ic_cua_bal: { es: "Bal R-P", en: "Bal R-T", it: "Bil R-P" },
  ic_quinteto: { es: "quinteto", en: "five", it: "quintetto" },
  ic_cua_cubre: { es: "Minutos cubiertos por el cuadro: {min} de {total} de partido", en: "Minutes covered by the table: {min} of {total} of the match", it: "Minuti coperti dalla tabella: {min} di {total} di partita" },
  ic_cua_otros: { es: "(otros {min} en bloques de menos de 30 s, no listados)", en: "(another {min} in units of less than 30 s, not listed)", it: "(altri {min} in blocchi di meno di 30 s, non elencati)" },
  ic_sec_tanda: { es: "Tanda de penaltis", en: "Penalty shoot-out", it: "Tiri di rigore" },
  ic_tanda_txt: { es: "Resultado de la tanda: *{a}-{b}*. {quien}. El marcador de la derecha es el acumulado tras cada tiro.", en: "Shoot-out result: *{a}-{b}*. {quien}. The score on the right is the running total after each kick.", it: "Risultato dei rigori: *{a}-{b}*. {quien}. Il risultato a destra è il progressivo dopo ogni tiro." },
  ic_tanda_gana: { es: "Gana {equipo}", en: "{equipo} win", it: "Vince {equipo}" },
  ic_tanda_gana_rival: { es: "Gana el rival", en: "The opposition win", it: "Vince l'avversario" },
  ic_tanda_sin: { es: "Tanda sin resolver", en: "Shoot-out not decided", it: "Rigori non decisi" },
  ic_tanda_tirador: { es: "Tirador", en: "Taker", it: "Tiratore" },
  ic_tanda_res: { es: "Resultado", en: "Result", it: "Esito" },
  ic_res_GOL: { es: "GOL", en: "GOAL", it: "GOL" },
  ic_res_PARADA: { es: "Parada", en: "Saved", it: "Parato" },
  ic_res_POSTE: { es: "Poste", en: "Woodwork", it: "Palo" },
  ic_res_FUERA: { es: "Fuera", en: "Off target", it: "Fuori" },
  ic_sec_tm: { es: "Tiempos muertos", en: "Time-outs", it: "Time-out" },
  ic_tm_txt: { es: "Minuto de cada parte en que se pidió y cómo iba el marcador en ese momento.", en: "Minute of each half when it was called and the score at that moment.", it: "Minuto di ogni tempo in cui è stato chiesto e il risultato in quel momento." },
  ic_tm_pide: { es: "Lo pide", en: "Called by", it: "Chiesto da" },
  ic_pie: { es: "Generado el {fecha} con PULSO desde el crono del banquillo", en: "Generated on {fecha} with PULSO from the bench timer", it: "Generato il {fecha} con PULSO dal cronometro della panchina" },
  ic_pie_origen: { es: "Creado por Arkaitz Sisniega (preparador físico de Inter JP Financial)", en: "Created by Arkaitz Sisniega (strength and conditioning coach at Inter JP Financial)", it: "Creato da Arkaitz Sisniega (preparatore atletico dell'Inter JP Financial)" },

  // ══════════════════ TOTALES, ESTADOS Y DESHACER (9/11/2026) ══════════════════
  tot_titulo: { ico: "📊", es: "Totales de la temporada", en: "Season totals", it: "Totali della stagione" },
  tot_sin_cerrar_1: { ico: "⚠️", es: "Hay *1 partido sin finalizar* en este aparato y aquí no cuenta. Ábrelo desde el inicio y dale a *Finalizar partido* para que entre en la temporada.", en: "*1 unfinished match* on this device does not count here. Open it from Home and tap *Finish match* to add it to the season.", it: "*1 partita non terminata* su questo dispositivo non viene contata qui. Aprila dalla home e tocca *Termina la partita* per aggiungerla alla stagione." },
  tot_sin_cerrar_n: { ico: "⚠️", es: "Hay *{n} partidos sin finalizar* en este aparato y aquí no cuentan. Ábrelo desde el inicio y dale a *Finalizar partido* para que entre en la temporada.", en: "*{n} unfinished matches* on this device do not count here. Open each one from Home and tap *Finish match* to add it to the season.", it: "*{n} partite non terminate* su questo dispositivo non vengono contate qui. Aprile dalla home e tocca *Termina la partita* per aggiungerle alla stagione." },
  // El mismo partido en directo y en vídeo cuenta una vez, el de vídeo (20/11/2026, lib/duplicadosVideo.ts).
  tot_dup_directo_1: { ico: "ℹ️", es: "*1 partido en directo* no cuenta porque ya está su versión de vídeo.", en: "*1 live match* is not counted because its video version is already here.", it: "*1 partita dal vivo* non viene contata perché c'è già la sua versione video." },
  tot_dup_directo_n: { ico: "ℹ️", es: "*{n} partidos en directo* no cuentan porque ya está su versión de vídeo.", en: "*{n} live matches* are not counted because their video version is already here.", it: "*{n} partite dal vivo* non vengono contate perché c'è già la loro versione video." },
  tot_dup_video_1: { ico: "ℹ️", es: "*1 versión de vídeo antigua* no cuenta: hay otra más reciente del mismo partido.", en: "*1 older video version* is not counted: there is a newer one of the same match.", it: "*1 versione video più vecchia* non viene contata: ce n'è una più recente della stessa partita." },
  tot_dup_video_n: { ico: "ℹ️", es: "*{n} versiones de vídeo antiguas* no cuentan: hay otra más reciente del mismo partido.", en: "*{n} older video versions* are not counted: there is a newer one of the same match.", it: "*{n} versioni video più vecchie* non vengono contate: ce n'è una più recente della stessa partita." },
  // ── Filtro de Totales: qué competiciones y partidos entran (25/11/2026, lib/filtroTotales.ts) ──
  tot_filtro_titulo: { es: "Qué partidos entran", en: "Which matches count", it: "Quali partite contano" },
  tot_filtro_todas: { es: "Todas", en: "All", it: "Tutte" },
  tot_filtro_solo_liga: { es: "Solo liga", en: "League only", it: "Solo campionato" },
  tot_filtro_elegir: { es: "Elegir partidos ({n} de {total})", en: "Choose matches ({n} of {total})", it: "Scegli le partite ({n} di {total})" },
  tot_filtro_fuera_directo: { es: "no cuenta: está su vídeo", en: "not counted: its video is here", it: "non conta: c'è il suo video" },
  tot_filtro_fuera_video: { es: "no cuenta: hay un vídeo más reciente", en: "not counted: there is a newer video", it: "non conta: c'è un video più recente" },
  tot_filtro_ninguno: { es: "No hay ningún partido marcado. Marca alguna competición o algún partido.", en: "No match is selected. Tick a competition or a match.", it: "Nessuna partita selezionata. Seleziona una competizione o una partita." },
  tot_filtro_sin_comp: { es: "Sin competición", en: "No competition", it: "Senza competizione" },
  tot_filtro_todas_comp: { es: "Todas las competiciones", en: "All competitions", it: "Tutte le competizioni" },
  tot_filtro_n_1: { es: "1 partido", en: "1 match", it: "1 partita" },
  tot_filtro_n: { es: "{n} partidos", en: "{n} matches", it: "{n} partite" },
  tot_filtro_manual: { es: "selección a mano", en: "hand-picked", it: "selezione manuale" },
  tot_filtro_dup: { es: "Si un partido está en directo y en vídeo, cuenta solo el de vídeo.", en: "If a match is saved both live and from video, only the video version counts.", it: "Se una partita è sia dal vivo sia da video, conta solo la versione video." },
  // ── Fin de partido (20/11/2026, lib/finPartido.ts) ──
  fin_titulo: { ico: "🏁", es: "Partido terminado", en: "Match over", it: "Partita finita" },
  fin_titulo_empate: { ico: "⏱️", es: "Fin del tiempo · empate", en: "Full time · draw", it: "Fine del tempo · pareggio" },
  fin_texto: { es: "Se ha acabado el tiempo de la última parte. Finalízalo y entra en los totales de la temporada. Si aún tienes algo que apuntar, sigue: al volver al inicio se dará por terminado.", en: "Time is up in the last half. Finish it and it goes into the season totals. If you still have something to record, carry on: it will be finished when you go back to Home.", it: "Il tempo dell'ultimo periodo è finito. Terminala ed entra nei totali della stagione. Se hai ancora qualcosa da segnare, continua: tornando alla home verrà data per terminata." },
  fin_texto_tanda: { es: "La tanda de penaltis ya tiene ganador. Finalízalo y entra en los totales de la temporada.", en: "The penalty shootout has a winner. Finish the match and it goes into the season totals.", it: "La serie di rigori ha un vincitore. Termina la partita ed entra nei totali della stagione." },
  fin_texto_empate: { es: "Van empatados y en esta competición puede haber prórroga o penaltis. Si no los hay, finalízalo.", en: "It is a draw and this competition may have extra time or penalties. If not, finish the match.", it: "È pareggio e in questa competizione possono esserci supplementari o rigori. Se non ci sono, termina la partita." },
  fin_btn_seguir: { ico: "✏️", es: "Seguir apuntando", en: "Keep recording", it: "Continua a segnare" },
  fin_btn_prorroga: { ico: "⏭", es: "Prórroga o penaltis", en: "Extra time or penalties", it: "Supplementari o rigori" },
  home_finalizar: { ico: "🏁", es: "Finalizar", en: "Finish", it: "Termina" },
  home_finalizar_confirm: { es: "¿Dar por terminado {partido}? Entra en los totales de la temporada y ya no se puede seguir cronometrando. No se borra nada: el resumen, el informe y la edición de acciones siguen igual.", en: "Finish {partido}? It goes into the season totals and the clock cannot be resumed. Nothing is deleted: the summary, the report and action editing stay the same.", it: "Dare per terminata {partido}? Entra nei totali della stagione e non si può più cronometrare. Non si cancella nulla: riepilogo, referto e modifica delle azioni restano uguali." },
  home_finalizar_abierto: { es: "Ojo: según el reloj no ha terminado ({motivo}).", en: "Note: according to the clock it has not ended ({motivo}).", it: "Attenzione: secondo il cronometro non è finita ({motivo})." },
  tot_cerrar_btn: { ico: "🏁", es: "Dar por terminados los que ya acabaron ({n})", en: "Finish the ones that already ended ({n})", it: "Chiudi quelle già finite ({n})" },
  tot_cerrar_explica: { es: "Solo los que tienen la última parte completa en el reloj. Los interrumpidos se quedan abiertos. No se borra nada.", en: "Only those whose last half is complete on the clock. Interrupted ones stay open. Nothing is deleted.", it: "Solo quelle con l'ultimo periodo completo sul cronometro. Quelle interrotte restano aperte. Non si cancella nulla." },
  tot_cerrar_hecho: { ico: "✅", es: "Dados por terminados: {n}.", en: "Finished: {n}.", it: "Chiuse: {n}." },
  tot_cerrar_ninguno: { es: "Ninguno tenía la última parte completa: no se ha cerrado nada.", en: "None had the last half complete: nothing was finished.", it: "Nessuna aveva l'ultimo periodo completo: non si è chiuso nulla." },
  tot_cerrar_abiertos: { es: "Siguen abiertos ({n}), ábrelos desde el inicio si de verdad acabaron:", en: "Still open ({n}); open them from Home if they really ended:", it: "Restano aperte ({n}); aprile dalla home se sono davvero finite:" },
  fin_motivo_reloj_en_marcha: { es: "el reloj está en marcha", en: "the clock is running", it: "il cronometro è in corso" },
  fin_motivo_en_1t: { es: "se quedó en la 1ª parte", en: "it stopped in the 1st half", it: "si è fermata nel 1º tempo" },
  fin_motivo_en_pr1: { es: "se quedó en la 1ª parte de la prórroga", en: "it stopped in the 1st half of extra time", it: "si è fermata nel 1º supplementare" },
  fin_motivo_parte_sin_acabar: { es: "el reloj de la {parte} se quedó en {seg} de {dur}", en: "the {parte} clock stopped at {seg} of {dur}", it: "il cronometro del {parte} si è fermato a {seg} di {dur}" },
  fin_motivo_sin_duracion: { es: "la parte no tiene duración", en: "the half has no set length", it: "il periodo non ha durata" },
  fin_motivo_empate_pendiente: { es: "empate en una competición con prórroga o penaltis", en: "a draw in a competition with extra time or penalties", it: "pareggio in una competizione con supplementari o rigori" },
  fin_motivo_tanda_abierta: { es: "la tanda de penaltis está sin decidir", en: "the penalty shootout is undecided", it: "la serie di rigori non è decisa" },
  fin_motivo_sin_config: { es: "no tiene cabecera", en: "it has no header", it: "non ha intestazione" },
  tot_vacio: { es: "Aún no hay ningún partido terminado en este aparato. En cuanto cierres uno, aparece aquí.", en: "No finished matches on this device yet. Finish one and it will appear here.", it: "Ancora nessuna partita terminata su questo dispositivo. Appena ne chiudi una, compare qui." },
  tot_partidos: { es: "Partidos", en: "Matches", it: "Partite" },
  tot_gep: { es: "G · E · P", en: "W · D · L", it: "V · N · P" },
  tot_goles: { es: "Goles", en: "Goals", it: "Gol" },
  tot_goles_val: { es: "{f} a favor · {c} en contra", en: "{f} for · {c} against", it: "{f} fatti · {c} subiti" },
  tot_disparos: { es: "Disparos", en: "Shots", it: "Tiri" },
  tot_disparos_val: { es: "{d} ({p} a puerta)", en: "{d} ({p} on target)", it: "{d} ({p} in porta)" },
  tot_por_jugador: { es: "Por jugador", en: "By player", it: "Per giocatore" },
  tot_th_num: { es: "Nº", en: "No.", it: "N." },
  tot_th_jugador: { es: "Jugador", en: "Player", it: "Giocatore" },
  tot_th_pj: { es: "PJ", en: "MP", it: "PG" },
  tot_th_min: { es: "Min", en: "Min", it: "Min" },
  tot_th_asist: { es: "Asist.", en: "Ast.", it: "Assist" },
  tot_th_disp: { es: "Disp.", en: "Shots", it: "Tiri" },
  tot_th_robos: { es: "Robos", en: "Steals", it: "Recuperi" },
  tot_th_cortes: { es: "Cortes", en: "Int.", it: "Intercetti" },
  tot_th_perd: { es: "Pérd.", en: "TO", it: "Perse" },
  tot_nota_pj: { es: "PJ = partidos en los que llegó a saltar a pista. Solo cuentan los partidos terminados.", en: "MP = matches in which the player got on court. Only finished matches count.", it: "PG = partite in cui è sceso in campo. Contano solo le partite terminate." },
  tot_porteros: { es: "Porteros", en: "Goalkeepers", it: "Portieri" },
  tot_th_portero: { es: "Portero", en: "Goalkeeper", it: "Portiere" },
  tot_th_paradas: { es: "Paradas", en: "Saves", it: "Parate" },
  tot_th_encajados: { es: "Encajados", en: "Conceded", it: "Subiti" },
  tot_th_pct: { es: "% parada", en: "Save %", it: "% parate" },
  tot_por_partido: { es: "Partido a partido", en: "Match by match", it: "Partita per partita" },
  tot_res_G: { es: "G", en: "W", it: "V" },
  tot_res_E: { es: "E", en: "D", it: "N" },
  tot_res_P: { es: "P", en: "L", it: "P" },
  tot_copia: { es: "Copia de seguridad", en: "Backup", it: "Copia di sicurezza" },
  tot_copia_txt: { es: "Los partidos se guardan *solo en este aparato*. Guarda una copia de vez en cuando: es lo único que hace falta para pasarlo todo a otro iPad.", en: "Matches are saved *only on this device*. Make a backup from time to time: it is all you need to move everything to another iPad.", it: "Le partite sono salvate *solo su questo dispositivo*. Fai una copia ogni tanto: è tutto ciò che serve per passare a un altro iPad." },
  tot_guardar: { ico: "💾", es: "Guardar copia", en: "Save backup", it: "Salva copia" },
  tot_restaurar: { ico: "📂", es: "Restaurar copia", en: "Restore backup", it: "Ripristina copia" },
  tot_copia_ok: { es: "Copia con {n} partido(s). Guárdala en Archivos o mándatela a ti mismo: es lo que hay que abrir en el iPad nuevo.", en: "Backup with {n} match(es). Save it in Files or send it to yourself: open this file on the new iPad.", it: "Copia con {n} partita/e. Salvala in File o inviala a te stesso: è ciò che va aperto sul nuovo iPad." },
  tot_copia_error: { es: "No he podido hacer la copia: {detalle}", en: "Could not make the backup: {detalle}", it: "Impossibile fare la copia: {detalle}" },
  tot_no_es_copia: { es: "Ese fichero no parece una copia del crono.", en: "That file does not look like a backup of this app.", it: "Quel file non sembra una copia di questa app." },
  tot_otro_equipo: { es: "Esa copia es de otro equipo ({equipo}). No la abro.", en: "That backup belongs to another team ({equipo}). It was not opened.", it: "Quella copia è di un'altra squadra ({equipo}). Non è stata aperta." },
  tot_restaurados: { es: "Restaurados {n} partido(s) (ya había {antes}).", en: "Restored {n} match(es) ({antes} already here).", it: "Ripristinate {n} partita/e (ce n'erano già {antes})." },
  tot_nada_nuevo: { es: "Esa copia no traía ningún partido que no estuviera ya aquí.", en: "That backup has no match that is not already here.", it: "Quella copia non contiene partite che non siano già qui." },
  tot_error_fichero: { es: "No he podido leer el fichero: {detalle}", en: "Could not read the file: {detalle}", it: "Impossibile leggere il file: {detalle}" },
  // ── Totales ampliados por jugador (25/11/2026, components/TotalesAmpliados.tsx) ──
  ta_p_resumen: { es: "Resumen", en: "Summary", it: "Riepilogo" },
  ta_p_ataque: { es: "Ataque", en: "Attack", it: "Attacco" },
  ta_p_defensa: { es: "Defensa", en: "Defence", it: "Difesa" },
  ta_p_porteros: { es: "Porteros", en: "Goalkeepers", it: "Portieri" },
  ta_p_disciplina: { es: "Disciplina", en: "Discipline", it: "Disciplina" },
  ta_p_situaciones: { es: "Situaciones", en: "Situations", it: "Situazioni" },
  ta_modo: { es: "Cómo se cuenta", en: "How it is counted", it: "Come si conta" },
  ta_modo_total: { es: "Total", en: "Total", it: "Totale" },
  ta_modo_partido: { es: "Por partido", en: "Per match", it: "Per partita" },
  ta_modo_p40: { es: "Por 40′", en: "Per 40′", it: "Per 40′" },
  ta_equipo: { es: "Equipo", en: "Team", it: "Squadra" },
  ta_sin_filas: { es: "Nadie tiene datos en esta pestaña con los partidos marcados.", en: "Nobody has data in this tab for the selected matches.", it: "Nessuno ha dati in questa scheda con le partite selezionate." },
  ta_conv: { es: "Conv.", en: "Sq.", it: "Conv." },
  ta_conv_t: { es: "Partidos convocado", en: "Matches in the squad", it: "Partite da convocato" },
  ta_pj_t: { es: "Partidos jugados: los que llegó a saltar a pista", en: "Matches played: those in which he got on court", it: "Partite giocate: quelle in cui è sceso in campo" },
  ta_tit: { es: "Tit.", en: "St.", it: "Tit." },
  ta_tit_t: { es: "Partidos de titular (en el quinteto inicial)", en: "Matches as a starter (in the starting five)", it: "Partite da titolare (nel quintetto iniziale)" },
  ta_minpj: { es: "Min/PJ", en: "Min/MP", it: "Min/PG" },
  ta_minpj_t: { es: "Minutos de media por partido jugado", en: "Average minutes per match played", it: "Minuti di media per partita giocata" },
  ta_g: { es: "G", en: "G", it: "G" },
  ta_ga: { es: "G+A", en: "G+A", it: "G+A" },
  ta_ga_t: { es: "Goles más asistencias", en: "Goals plus assists", it: "Gol più assist" },
  ta_gf: { es: "GF", en: "GF", it: "GF" },
  ta_gf_t: { es: "Goles a favor con él en pista", en: "Goals for with him on court", it: "Gol fatti con lui in campo" },
  ta_gc: { es: "GC", en: "GA", it: "GS" },
  ta_gc_t: { es: "Goles en contra con él en pista", en: "Goals against with him on court", it: "Gol subiti con lui in campo" },
  ta_mm: { es: "+/-", en: "+/-", it: "+/-" },
  ta_mm_t: { es: "Goles a favor menos en contra con él en pista (el ± del informe)", en: "Goals for minus against with him on court (the report's ±)", it: "Gol fatti meno subiti con lui in campo (il ± del report)" },
  ta_val: { es: "Val.", en: "Rat.", it: "Val." },
  ta_val_t: { es: "Valoración: la suma de la valoración del informe de cada partido", en: "Rating: the sum of the rating in each match report", it: "Valutazione: la somma della valutazione del report di ogni partita" },
  ta_valpj: { es: "Val/PJ", en: "Rat/MP", it: "Val/PG" },
  ta_valpj_t: { es: "Valoración media por partido jugado", en: "Average rating per match played", it: "Valutazione media per partita giocata" },
  ta_disp_t: { es: "Disparos (todos: a puerta, fuera, palo y bloqueados)", en: "Shots (all: on target, off target, post and blocked)", it: "Tiri (tutti: in porta, fuori, palo e respinti)" },
  ta_puerta: { es: "Puerta", en: "On tgt", it: "In porta" },
  ta_puerta_t: { es: "Disparos a puerta (los goles incluidos)", en: "Shots on target (goals included)", it: "Tiri in porta (gol inclusi)" },
  ta_fuera: { es: "Fuera", en: "Off", it: "Fuori" },
  ta_palo: { es: "Palo", en: "Post", it: "Palo" },
  ta_bloq: { es: "Bloq.", en: "Blk.", it: "Resp." },
  ta_bloq_t: { es: "Disparos bloqueados", en: "Blocked shots", it: "Tiri respinti" },
  ta_ppuerta: { es: "% puerta", en: "% on tgt", it: "% porta" },
  ta_ppuerta_t: { es: "Disparos a puerta sobre el total", en: "Shots on target out of all shots", it: "Tiri in porta sul totale" },
  ta_pgol: { es: "% gol", en: "% goal", it: "% gol" },
  ta_pgol_t: { es: "Goles sobre disparos", en: "Goals per shot", it: "Gol sui tiri" },
  ta_pen: { es: "Pen.", en: "Pen.", it: "Rig." },
  ta_pen_t: { es: "Penaltis: metidos / lanzados", en: "Penalties: scored / taken", it: "Rigori: segnati / tirati" },
  ta_10m: { es: "10 m", en: "10 m", it: "10 m" },
  ta_10m_t: { es: "Dobles penaltis (10 m): metidos / lanzados", en: "10 m penalties: scored / taken", it: "Tiri liberi (10 m): segnati / tirati" },
  ta_fsb: { es: "FSB", en: "DFK", it: "PSB" },
  ta_fsb_t: { es: "Faltas sin barrera: metidas / lanzadas", en: "Direct free kicks without wall: scored / taken", it: "Punizioni senza barriera: segnate / tirate" },
  ta_pasegol: { es: "P. gol", en: "Key p.", it: "P. gol" },
  ta_pasegol_t: { es: "Pases de gol: dejan a un compañero solo y no acaban en gol", en: "Key passes: clear chances that did not end in a goal", it: "Passaggi da gol: occasioni nette non finite in gol" },
  ta_1x1g: { es: "1x1 G", en: "1v1 W", it: "1v1 V" },
  ta_1x1p: { es: "1x1 P", en: "1v1 L", it: "1v1 P" },
  ta_1x1atq_g_t: { es: "1x1 en ataque ganados", en: "Attacking 1v1 won", it: "1v1 in attacco vinti" },
  ta_1x1atq_p_t: { es: "1x1 en ataque perdidos", en: "Attacking 1v1 lost", it: "1v1 in attacco persi" },
  ta_duelp_g: { es: "Pív. G", en: "Piv. W", it: "Piv. V" },
  ta_duelp_g_t: { es: "Duelos como pívot ganados (contra su cierre)", en: "Duels as pivot won (against their defender)", it: "Duelli da pivot vinti (contro il loro centrale)" },
  ta_duelp_p: { es: "Pív. P", en: "Piv. L", it: "Piv. P" },
  ta_duelp_p_t: { es: "Duelos como pívot perdidos", en: "Duels as pivot lost", it: "Duelli da pivot persi" },
  ta_conex: { es: "Conex.", en: "Piv. p.", it: "Conn." },
  ta_conex_t: { es: "Conexiones con el pívot dadas", en: "Passes into the pivot", it: "Passaggi al pivot" },
  ta_dfpista: { es: "DF pista", en: "SF court", it: "TF campo" },
  ta_dfpista_t: { es: "Disparos del equipo con él en pista", en: "Team shots with him on court", it: "Tiri della squadra con lui in campo" },
  ta_dfpuerta: { es: "DF puerta", en: "SF tgt", it: "TF porta" },
  ta_dfpuerta_t: { es: "Disparos a puerta del equipo con él en pista", en: "Team shots on target with him on court", it: "Tiri in porta della squadra con lui in campo" },
  ta_cortes_t: { es: "Cortes (interceptaciones)", en: "Interceptions", it: "Intercetti" },
  ta_recup: { es: "Recup.", en: "Recov.", it: "Recup." },
  ta_recup_t: { es: "Recuperaciones: robos más cortes", en: "Recoveries: steals plus interceptions", it: "Recuperi: recuperi più intercetti" },
  ta_pf: { es: "Pérd. F", en: "TO F", it: "Perse F" },
  ta_pf_t: { es: "Pérdidas forzadas (las provoca el rival)", en: "Forced turnovers (caused by the opponent)", it: "Palle perse forzate (provocate dall'avversario)" },
  ta_pnf: { es: "Pérd. NF", en: "TO U", it: "Perse NF" },
  ta_pnf_t: { es: "Pérdidas no forzadas (error propio)", en: "Unforced turnovers (own error)", it: "Palle perse non forzate (errore proprio)" },
  ta_perd_t: { es: "Pérdidas, forzadas y no forzadas", en: "Turnovers, forced and unforced", it: "Palle perse, forzate e non forzate" },
  ta_balance: { es: "Bal.", en: "Bal.", it: "Bil." },
  ta_balance_t: { es: "Balance: recuperaciones menos pérdidas", en: "Balance: recoveries minus turnovers", it: "Bilancio: recuperi meno palle perse" },
  ta_bdg: { es: "Div. G", en: "50/50 W", it: "Cont. V" },
  ta_bdg_t: { es: "Balones divididos ganados", en: "50/50 balls won", it: "Palloni contesi vinti" },
  ta_bdp: { es: "Div. P", en: "50/50 L", it: "Cont. P" },
  ta_bdp_t: { es: "Balones divididos perdidos", en: "50/50 balls lost", it: "Palloni contesi persi" },
  ta_1x1def_g_t: { es: "1x1 en defensa ganados", en: "Defensive 1v1 won", it: "1v1 in difesa vinti" },
  ta_1x1def_p_t: { es: "1x1 en defensa perdidos", en: "Defensive 1v1 lost", it: "1v1 in difesa persi" },
  ta_duelc_g: { es: "Cie. G", en: "Def. W", it: "Cen. V" },
  ta_duelc_g_t: { es: "Duelos como cierre ganados (contra su pívot)", en: "Duels as defender won (against their pivot)", it: "Duelli da centrale vinti (contro il loro pivot)" },
  ta_duelc_p: { es: "Cie. P", en: "Def. L", it: "Cen. P" },
  ta_duelc_p_t: { es: "Duelos como cierre perdidos", en: "Duels as defender lost", it: "Duelli da centrale persi" },
  ta_antb: { es: "Ant. B", en: "Ant. G", it: "Ant. B" },
  ta_antb_t: { es: "Anticipaciones buenas", en: "Good anticipations", it: "Anticipi buoni" },
  ta_antm: { es: "Ant. M", en: "Ant. B", it: "Ant. C" },
  ta_antm_t: { es: "Anticipaciones malas", en: "Bad anticipations", it: "Anticipi cattivi" },
  ta_ultcob: { es: "Últ. cob.", en: "Last cov.", it: "Ult. cop." },
  ta_ultcob_t: { es: "Últimas coberturas sin balón", en: "Last-man covers without the ball", it: "Ultime coperture senza palla" },
  ta_dcpista: { es: "DC pista", en: "SA court", it: "TS campo" },
  ta_dcpista_t: { es: "Disparos del rival con él en pista", en: "Opponent shots with him on court", it: "Tiri avversari con lui in campo" },
  ta_dcpuerta: { es: "DC puerta", en: "SA tgt", it: "TS porta" },
  ta_dcpuerta_t: { es: "Disparos a puerta del rival con él en pista", en: "Opponent shots on target with him on court", it: "Tiri in porta avversari con lui in campo" },
  ta_enc_t: { es: "Goles encajados", en: "Goals conceded", it: "Gol subiti" },
  ta_tirpuerta: { es: "Tiros", en: "Shots", it: "Tiri" },
  ta_tirpuerta_t: { es: "Tiros a puerta recibidos: paradas más encajados", en: "Shots on target faced: saves plus goals conceded", it: "Tiri in porta ricevuti: parate più gol subiti" },
  ta_cero: { es: "A cero", en: "Clean sh.", it: "Inviolata" },
  ta_cero_t: { es: "Porterías a cero (jugando 20′ o más)", en: "Clean sheets (playing 20′ or more)", it: "Porta inviolata (giocando 20′ o più)" },
  ta_lanzpar: { es: "Pen. par.", en: "Pen. saved", it: "Rig. par." },
  ta_lanzpar_t: { es: "Penaltis, 10 m y FSB del rival: parados / recibidos", en: "Opponent penalties, 10 m and free kicks: saved / faced", it: "Rigori, 10 m e punizioni avversari: parati / ricevuti" },
  ta_saqueb: { es: "Saq. B", en: "Thr. G", it: "Rim. B" },
  ta_saqueb_t: { es: "Saques buenos", en: "Good throws", it: "Rimesse buone" },
  ta_saquem: { es: "Saq. M", en: "Thr. B", it: "Rim. C" },
  ta_saquem_t: { es: "Saques malos", en: "Bad throws", it: "Rimesse cattive" },
  ta_paseb: { es: "Pase B", en: "Pass G", it: "Pass. B" },
  ta_paseb_t: { es: "Pases con el pie buenos", en: "Good passes with the foot", it: "Passaggi di piede buoni" },
  ta_pasem: { es: "Pase M", en: "Pass B", it: "Pass. C" },
  ta_pasem_t: { es: "Pases con el pie malos", en: "Bad passes with the foot", it: "Passaggi di piede cattivi" },
  ta_achique: { es: "Achiq.", en: "Rush", it: "Uscite" },
  ta_achique_t: { es: "Achiques", en: "Rushing out", it: "Uscite" },
  ta_cobb: { es: "Cob. B", en: "Cov. G", it: "Cop. B" },
  ta_cobb_t: { es: "Coberturas buenas (recupere o no)", en: "Good covers (recovering the ball or not)", it: "Coperture buone (con o senza recupero)" },
  ta_cobm: { es: "Cob. M", en: "Cov. B", it: "Cop. C" },
  ta_cobm_t: { es: "Coberturas malas (recupere o no)", en: "Bad covers (recovering the ball or not)", it: "Coperture cattive (con o senza recupero)" },
  ta_fc: { es: "FC", en: "FC", it: "FC" },
  ta_fc_t: { es: "Faltas cometidas", en: "Fouls committed", it: "Falli commessi" },
  ta_fr: { es: "FR", en: "FS", it: "FS" },
  ta_fr_t: { es: "Faltas recibidas", en: "Fouls suffered", it: "Falli subiti" },
  ta_fdif: { es: "FR-FC", en: "FS-FC", it: "FS-FC" },
  ta_fdif_t: { es: "Faltas recibidas menos cometidas", en: "Fouls suffered minus committed", it: "Falli subiti meno commessi" },
  ta_ama: { es: "Amar.", en: "Yel.", it: "Amm." },
  ta_roja: { es: "Rojas", en: "Red", it: "Esp." },
  ta_roja_t: { es: "Tarjetas rojas (expulsiones)", en: "Red cards (sendings-off)", it: "Cartellini rossi (espulsioni)" },
  ta_sit_situacion: { es: "Situación", en: "Situation", it: "Situazione" },
  ta_sit_min: { es: "Tiempo", en: "Time", it: "Tempo" },
  ta_sit_min_t: { es: "Tiempo en pista en esta situación", en: "Time on court in this situation", it: "Tempo in campo in questa situazione" },
  ta_sit_pct: { es: "% del total", en: "% of total", it: "% del totale" },
  ta_sit_pct_t: { es: "Qué parte del tiempo del equipo en esta situación estuvo él en pista", en: "Share of the team's time in this situation that he was on court", it: "Quota del tempo della squadra in questa situazione in cui era in campo" },
  ta_sit_df: { es: "DF", en: "SF", it: "TF" },
  ta_sit_df_t: { es: "Disparos a favor con él en pista en esta situación", en: "Shots for with him on court in this situation", it: "Tiri a favore con lui in campo in questa situazione" },
  ta_sit_df_eq_t: { es: "Disparos a favor en esta situación", en: "Shots for in this situation", it: "Tiri a favore in questa situazione" },
  ta_sit_dfp: { es: "DF puerta", en: "SF tgt", it: "TF porta" },
  ta_sit_dfp_t: { es: "Disparos a puerta a favor con él en pista en esta situación", en: "Shots on target for with him on court in this situation", it: "Tiri in porta a favore con lui in campo in questa situazione" },
  ta_sit_gf_t: { es: "Goles a favor con él en pista en esta situación", en: "Goals for with him on court in this situation", it: "Gol fatti con lui in campo in questa situazione" },
  ta_sit_dc: { es: "DC", en: "SA", it: "TS" },
  ta_sit_dc_t: { es: "Disparos en contra con él en pista en esta situación", en: "Shots against with him on court in this situation", it: "Tiri contro con lui in campo in questa situazione" },
  ta_sit_dc_eq_t: { es: "Disparos en contra en esta situación", en: "Shots against in this situation", it: "Tiri contro in questa situazione" },
  ta_sit_dcp: { es: "DC puerta", en: "SA tgt", it: "TS porta" },
  ta_sit_dcp_t: { es: "Disparos a puerta en contra con él en pista en esta situación", en: "Shots on target against with him on court in this situation", it: "Tiri in porta contro con lui in campo in questa situazione" },
  ta_sit_gc_t: { es: "Goles en contra con él en pista en esta situación", en: "Goals against with him on court in this situation", it: "Gol subiti con lui in campo in questa situazione" },
  ta_sit_mm_t: { es: "Goles a favor menos en contra con él en pista en esta situación", en: "Goals for minus against with him on court in this situation", it: "Gol fatti meno subiti con lui in campo in questa situazione" },
  ta_nota_resumen: { es: "PJ = partidos en los que saltó a pista. +/- = goles a favor menos en contra con él en pista. Valoración = la del informe de cada partido, sumada.", en: "MP = matches in which he got on court. +/- = goals for minus against with him on court. Rating = the one in each match report, added up.", it: "PG = partite in cui è sceso in campo. +/- = gol fatti meno subiti con lui in campo. Valutazione = quella del report di ogni partita, sommata." },
  ta_nota_ataque: { es: "Disparos a puerta incluye los goles. Penaltis, 10 m y FSB: metidos / lanzados. DF pista = disparos del equipo con él en pista.", en: "Shots on target include goals. Penalties, 10 m and free kicks: scored / taken. SF court = team shots with him on court.", it: "I tiri in porta includono i gol. Rigori, 10 m e punizioni: segnati / tirati. TF campo = tiri della squadra con lui in campo." },
  ta_nota_defensa: { es: "Recuperaciones = robos + cortes; balance = recuperaciones − pérdidas. DC pista = disparos del rival con él en pista.", en: "Recoveries = steals + interceptions; balance = recoveries − turnovers. SA court = opponent shots with him on court.", it: "Recuperi = recuperi + intercetti; bilancio = recuperi − palle perse. TS campo = tiri avversari con lui in campo." },
  ta_nota_porteros: { es: "% parada = paradas / (paradas + encajados). A cero = partidos sin encajar jugando 20′ o más.", en: "Save % = saves / (saves + goals conceded). Clean sheet = matches without conceding, playing 20′ or more.", it: "% parate = parate / (parate + gol subiti). Inviolata = partite senza subire gol, giocando 20′ o più." },
  ta_nota_disciplina: { es: "Faltas recibidas = faltas del rival en las que se apuntó a quién se la hicieron.", en: "Fouls suffered = opponent fouls where the fouled player was recorded.", it: "Falli subiti = falli avversari in cui è stato annotato chi li ha subiti." },
  ta_nota_situaciones: { es: "Toca una situación para ver a los jugadores. Los tramos son los del informe: el portero-jugador por los cambios (el suyo, con el botón) y las expulsiones, 2′ o hasta el gol.", en: "Tap a situation to see the players. The periods are those of the report: flying goalkeeper from the substitutions (theirs, with the button) and sendings-off, 2′ or until a goal.", it: "Tocca una situazione per vedere i giocatori. I periodi sono quelli del report: portiere di movimento dai cambi (il loro, con il pulsante) ed espulsioni, 2′ o fino al gol." },
  ta_nota_partido: { es: "Por partido = entre los partidos jugados.", en: "Per match = divided by matches played.", it: "Per partita = diviso le partite giocate." },
  ta_nota_p40: { es: "Por 40′ = a ritmo de un partido entero en pista (no se da con menos de 2′ jugados).", en: "Per 40′ = at the rate of a full match on court (not shown under 2′ played).", it: "Per 40′ = al ritmo di una partita intera in campo (non indicato sotto i 2′ giocati)." },
  ta_nota_video: { es: "* Solo se apunta revisando el vídeo.", en: "* Only recorded when reviewing the video.", it: "* Si annota solo rivedendo il video." },
  ta_nota_orden: { es: "Toca una cabecera para ordenar.", en: "Tap a header to sort.", it: "Tocca un'intestazione per ordinare." },
  // Estado de un partido (labelEstadoPartido). Antes, fuera de la demo salía el
  // código tal cual («en_curso», «finalizado»).
  estado_finalizado: { es: "Finalizado", en: "Finished", it: "Terminata" },
  estado_en_curso: { es: "En curso", en: "In progress", it: "In corso" },
  estado_configurando: { es: "Sin empezar", en: "Not started", it: "Non iniziata" },
  home_ejemplo: { es: "Ejemplo", en: "Example", it: "Esempio" },
  // «Importar partido» (19/11/2026, lib/importarPartido.ts): cargar en este
  // aparato el JSON que saca «Exportar JSON» en otro.
  home_importar: { ico: "📥", es: "Importar partido", en: "Import match", it: "Importa partita" },
  home_importado: { es: "Importado", en: "Imported", it: "Importata" },
  home_importado_copia: { es: "(importado)", en: "(imported)", it: "(importata)" },
  imp_leyendo: { es: "Leyendo el archivo…", en: "Reading the file…", it: "Lettura del file…" },
  imp_ok: { ico: "✅", es: "Partido importado", en: "Match imported", it: "Partita importata" },
  imp_ok_detalle: { es: "{acciones} acciones guardadas en este aparato. Ya está en la lista de partidos guardados.", en: "{acciones} actions saved on this device. It is now in the saved matches list.", it: "{acciones} azioni salvate su questo dispositivo. Ora è nell'elenco delle partite salvate." },
  imp_ok_copia: { es: "Se ha guardado junto al que ya tenías, marcado «(importado)».", en: "It was saved next to the one you already had, marked “(imported)”.", it: "È stata salvata accanto a quella che avevi già, segnata «(importata)»." },
  imp_ok_en_curso: { es: "Estaba a medias: con «Continuar» se sigue apuntando donde se quedó.", en: "It was unfinished: “Resume” carries on where it was left.", it: "Era a metà: con «Riprendi» si continua da dove era rimasta." },
  imp_ok_cerrado: { es: "Venía sin finalizar, pero con la última parte completa: ha entrado como terminado y ya cuenta en los totales.", en: "It was not finished, but its last half was complete: it came in as finished and now counts in the season totals.", it: "Non era terminata, ma con l'ultimo periodo completo: è entrata come terminata e conta già nei totali." },
  imp_ok_reloj: { es: "Venía con el reloj en marcha: entra parado en el segundo en que se exportó.", en: "The clock was running: it comes in stopped at the second it was exported.", it: "Il cronometro era in corso: entra fermo al secondo in cui è stata esportata." },
  imp_ok_plantilla: { es: "El archivo es de un crono anterior y no dice de qué equipo es: se ha comprobado con la plantilla ({n} de {total} convocados son de aquí).", en: "The file comes from an older version and does not say which team it belongs to: it was checked against the squad ({n} of {total} players are from here).", it: "Il file viene da una versione precedente e non dice di quale squadra sia: è stato controllato con la rosa ({n} di {total} convocati sono di qui)." },
  imp_choque_titulo: { ico: "⚠️", es: "Ya tienes este partido", en: "You already have this match", it: "Hai già questa partita" },
  imp_choque_explica: { es: "En este aparato ya hay un partido guardado con el mismo código interno. No se pisa nada sin que lo digas tú.", en: "There is already a match saved on this device with the same internal code. Nothing is overwritten unless you say so.", it: "Su questo dispositivo c'è già una partita salvata con lo stesso codice interno. Non si sovrascrive nulla se non lo dici tu." },
  imp_choque_aqui: { es: "El que tienes aquí", en: "The one on this device", it: "Quella su questo dispositivo" },
  imp_choque_archivo: { es: "El del archivo", en: "The one in the file", it: "Quella del file" },
  imp_choque_fila: { es: "{acciones} acciones · {estado} · cambiado el {cuando}", en: "{acciones} actions · {estado} · changed {cuando}", it: "{acciones} azioni · {estado} · modificata il {cuando}" },
  imp_reemplazar: { es: "Reemplazar el que tengo", en: "Replace mine", it: "Sostituisci la mia" },
  imp_reemplazar_nota: { es: "El de este aparato se borra y se queda el del archivo.", en: "The one on this device is deleted and the file's one stays.", it: "Quella di questo dispositivo viene eliminata e resta quella del file." },
  imp_ambos: { es: "Guardar los dos", en: "Keep both", it: "Tienile entrambe" },
  imp_ambos_nota: { es: "El del archivo entra aparte, marcado «(importado)».", en: "The file's one comes in separately, marked “(imported)”.", it: "Quella del file entra a parte, segnata «(importata)»." },
  imp_no_titulo: { ico: "❌", es: "No se ha importado nada", en: "Nothing was imported", it: "Non è stato importato nulla" },
  imp_err_vacio: { es: "El archivo está vacío.", en: "The file is empty.", it: "Il file è vuoto." },
  imp_err_grande: { es: "El archivo es demasiado grande para ser un partido del crono.", en: "The file is too big to be a match from this app.", it: "Il file è troppo grande per essere una partita di questa app." },
  imp_err_no_json: { es: "Este archivo no es un partido del crono. Tiene que ser el que sale de «Exportar JSON» (en Estadísticas), un archivo que acaba en «_crono.json».", en: "This file is not a match from this app. It must be the one made by “Export JSON” (in Stats), a file ending in “_crono.json”.", it: "Questo file non è una partita di questa app. Deve essere quello creato da «Esporta JSON» (in Statistiche), un file che finisce con «_crono.json»." },
  imp_err_no_partido: { es: "El archivo se lee, pero no es un partido del crono o está incompleto (falla: {detalle}).", en: "The file can be read, but it is not a match from this app or it is incomplete (problem: {detalle}).", it: "Il file si legge, ma non è una partita di questa app o è incompleto (problema: {detalle})." },
  imp_err_es_copia: { es: "Esto es una copia de seguridad entera, no un partido. Se abre en «Totales de la temporada» → «Restaurar copia».", en: "This is a full backup, not a single match. Open it in “Season totals” → “Restore backup”.", it: "Questa è una copia di sicurezza completa, non una partita. Si apre in «Totali della stagione» → «Ripristina copia»." },
  imp_err_version: { es: "Este archivo viene de un crono más nuevo que el de este aparato. Abre el crono con internet para que se actualice y vuelve a probar.", en: "This file comes from a newer version than the one on this device. Open the app with internet so it updates and try again.", it: "Questo file viene da una versione più nuova di quella su questo dispositivo. Apri l'app con internet perché si aggiorni e riprova." },
  imp_err_otro_club: { es: "Este partido es de otro equipo ({club}). Cada equipo tiene su crono: ábrelo en el de {club}.", en: "This match belongs to another team ({club}). Each team has its own app: open it in {club}'s.", it: "Questa partita è di un'altra squadra ({club}). Ogni squadra ha la sua app: aprila in quella di {club}." },
  imp_err_otro_roster: { es: "Este partido no parece de {club}: solo {n} de {total} convocados están en la plantilla de este crono. Seguramente es de otro equipo.", en: "This match does not look like {club}'s: only {n} of {total} players are in this app's squad. It probably belongs to another team.", it: "Questa partita non sembra di {club}: solo {n} di {total} convocati sono nella rosa di questa app. Probabilmente è di un'altra squadra." },
  imp_err_guardar: { es: "No he podido guardarlo en este aparato: {detalle}", en: "Could not save it on this device: {detalle}", it: "Impossibile salvarla su questo dispositivo: {detalle}" },
  imp_err_leer: { es: "No he podido leer el archivo: {detalle}", en: "Could not read the file: {detalle}", it: "Impossibile leggere il file: {detalle}" },
  imp_cerrar: { es: "Cerrar", en: "Close", it: "Chiudi" },
  // Servidor de partidos del club (fase 2, 21/11/2026; lib/servidor.ts). Solo
  // se ven con `servidor` encendido para el club.
  sv_club: { ico: "☁️", es: "Partidos del club", en: "Club matches", it: "Partite del club" },
  sv_conectado: { es: "Conectado al club como «{aparato}»", en: "Connected to the club as “{aparato}”", it: "Collegato al club come «{aparato}»" },
  sv_sin_conectar: { es: "Este aparato no está conectado al club: los partidos se guardan solo aquí.", en: "This device is not connected to the club: matches are saved only here.", it: "Questo dispositivo non è collegato al club: le partite restano solo qui." },
  sv_caducada: { es: "La conexión con el club ha caducado. Vuelve a conectar para seguir subiendo los partidos.", en: "The club connection has expired. Connect again to keep uploading matches.", it: "Il collegamento al club è scaduto. Ricollegati per continuare a caricare le partite." },
  sv_estado_subido: { es: "Subido", en: "Uploaded", it: "Caricata" },
  sv_estado_pendiente: { es: "Pendiente de subir", en: "Waiting to upload", it: "Da caricare" },
  sv_estado_subiendo: { es: "Subiendo…", en: "Uploading…", it: "Caricamento…" },
  sv_estado_error: { es: "Error al subir", en: "Upload error", it: "Errore di caricamento" },
  sv_estado_ajeno: { es: "Lo apunta otro aparato", en: "Another device records it", it: "La registra un altro dispositivo" },
  sv_conectar_titulo: { ico: "☁️", es: "Conectar al club", en: "Connect to the club", it: "Collegati al club" },
  sv_conectar_explica: { es: "Con la contraseña del club, este aparato sube solo cada partido en cuanto tiene internet. Sin red se apunta igual y se sube después.", en: "With the club password, this device uploads every match on its own as soon as it has internet. Without a connection it records as usual and uploads later.", it: "Con la password del club, questo dispositivo carica da solo ogni partita appena ha internet. Senza rete registra lo stesso e carica dopo." },
  sv_contrasena: { es: "Contraseña del club", en: "Club password", it: "Password del club" },
  sv_aparato: { es: "Nombre de este aparato", en: "Name of this device", it: "Nome di questo dispositivo" },
  sv_aparato_ejemplo: { es: "p. ej. iPad banquillo", en: "e.g. Bench iPad", it: "es. iPad panchina" },
  sv_conectar: { es: "Conectar", en: "Connect", it: "Collega" },
  sv_conectando: { es: "Conectando…", en: "Connecting…", it: "Collegamento…" },
  sv_desconectar: { es: "Desconectar este aparato", en: "Disconnect this device", it: "Scollega questo dispositivo" },
  sv_desconectar_confirm: { es: "¿Desconectar este aparato del club?\n\nLos partidos se quedan aquí y en el servidor. Lo que esté pendiente se subirá cuando vuelvas a conectar.", en: "Disconnect this device from the club?\n\nMatches stay here and on the server. Anything pending will upload when you connect again.", it: "Scollegare questo dispositivo dal club?\n\nLe partite restano qui e sul server. Ciò che è in sospeso verrà caricato quando ti ricolleghi." },
  sv_err_credenciales: { es: "La contraseña no es correcta.", en: "Wrong password.", it: "Password errata." },
  sv_err_intentos: { es: "Demasiados intentos. Espera unos minutos y vuelve a probar.", en: "Too many attempts. Wait a few minutes and try again.", it: "Troppi tentativi. Aspetta qualche minuto e riprova." },
  sv_err_red: { es: "No hay conexión con el servidor. Prueba cuando haya internet.", en: "Cannot reach the server. Try again when there is internet.", it: "Impossibile raggiungere il server. Riprova quando c'è internet." },
  sv_err_otro: { es: "El servidor no ha respondido bien ({codigo}). Prueba en un rato.", en: "The server did not answer properly ({codigo}). Try again later.", it: "Il server non ha risposto correttamente ({codigo}). Riprova più tardi." },
  sv_lista_titulo: { ico: "☁️", es: "Partidos del club", en: "Club matches", it: "Partite del club" },
  sv_lista_explica: { es: "Los partidos que han subido los aparatos del club. Solo apunta el aparato que manda; los demás pueden abrirlo para mirar.", en: "Matches uploaded by the club's devices. Only the device in control records; the others can open it to view.", it: "Le partite caricate dai dispositivi del club. Registra solo il dispositivo che ha il controllo; gli altri possono aprirla per guardare." },
  sv_lista_vacia: { es: "Todavía no hay partidos en el servidor.", en: "No matches on the server yet.", it: "Ancora nessuna partita sul server." },
  sv_actualizar: { es: "Actualizar", en: "Refresh", it: "Aggiorna" },
  sv_manda: { es: "Apunta: {aparato}", en: "Recorded by: {aparato}", it: "Registra: {aparato}" },
  sv_manda_yo: { es: "Apunta: este aparato", en: "Recorded by: this device", it: "Registra: questo dispositivo" },
  sv_otro_aparato: { es: "otro aparato", en: "another device", it: "un altro dispositivo" },
  sv_aqui_si: { es: "Ya está en este aparato", en: "Already on this device", it: "Già su questo dispositivo" },
  sv_aqui_no: { es: "No está en este aparato", en: "Not on this device", it: "Non è su questo dispositivo" },
  sv_version: { es: "versión {n}", en: "version {n}", it: "versione {n}" },
  sv_abrir: { es: "Abrir en este aparato", en: "Open on this device", it: "Apri su questo dispositivo" },
  sv_traer_todos: { es: "Traer todos a este aparato", en: "Get all on this device", it: "Prendi tutte su questo dispositivo" },
  sv_traer_hecho: { es: "Hecho: {traidos} nuevos y {actualizados} puestos al día.", en: "Done: {traidos} new and {actualizados} updated.", it: "Fatto: {traidos} nuove e {actualizados} aggiornate." },
  sv_traer_nada: { es: "Ya estaba todo en este aparato.", en: "Everything was already on this device.", it: "Era già tutto su questo dispositivo." },
  sv_traer_fallos: { es: "{n} no se han podido traer; prueba otra vez en un rato.", en: "{n} could not be fetched; try again later.", it: "{n} non è stato possibile prenderle; riprova più tardi." },
  sv_abrir_otra_vez: { es: "Traer la última versión", en: "Get the latest version", it: "Prendi l'ultima versione" },
  sv_tomar: { es: "Tomar el control", en: "Take control", it: "Prendi il controllo" },
  sv_tomar_confirm: { es: "¿Tomar el control de {partido}?\n\nAhora lo apunta {aparato}. Desde este momento solo apuntará ESTE aparato: lo que se apunte en el otro ya no se subirá. Se cargará aquí la última versión del servidor.", en: "Take control of {partido}?\n\nIt is now recorded by {aparato}. From now on only THIS device will record it: anything recorded on the other one will no longer upload. The latest server version will be loaded here.", it: "Prendere il controllo di {partido}?\n\nOra la registra {aparato}. Da questo momento registrerà solo QUESTO dispositivo: ciò che si registra sull'altro non verrà più caricato. Qui verrà caricata l'ultima versione del server." },
  sv_trabajando: { es: "Un momento…", en: "One moment…", it: "Un momento…" },
  sv_err_lista: { es: "No he podido traer la lista: {motivo}", en: "Could not get the list: {motivo}", it: "Impossibile ottenere l'elenco: {motivo}" },
  sv_err_accion: { es: "No se ha podido: {motivo}", en: "It could not be done: {motivo}", it: "Non è stato possibile: {motivo}" },
  sv_motivo_red: { es: "no hay conexión con el servidor", en: "no connection to the server", it: "nessuna connessione al server" },
  sv_motivo_sin_llave: { es: "la conexión con el club ha caducado", en: "the club connection has expired", it: "il collegamento al club è scaduto" },
  sv_motivo_no_existe: { es: "ese partido ya no está en el servidor", en: "that match is no longer on the server", it: "quella partita non è più sul server" },
  sv_motivo_no_partido: { es: "el servidor dice que no es un partido válido", en: "the server says it is not a valid match", it: "il server dice che non è una partita valida" },
  sv_motivo_grande: { es: "es demasiado grande para el servidor", en: "it is too large for the server", it: "è troppo grande per il server" },
  sv_motivo_version: { es: "en el servidor hay una versión más nueva: ábrela desde «Partidos del club»", en: "there is a newer version on the server: open it from “Club matches”", it: "sul server c'è una versione più recente: aprila da «Partite del club»" },
  sv_motivo_otro_club: { es: "el servidor dice que es de otro club", en: "the server says it belongs to another club", it: "il server dice che è di un altro club" },
  sv_motivo_id: { es: "el identificador del partido no es válido para el servidor", en: "the match id is not valid for the server", it: "l'identificativo della partita non è valido per il server" },
  sv_motivo_otro: { es: "respuesta inesperada ({codigo})", en: "unexpected answer ({codigo})", it: "risposta inattesa ({codigo})" },
  sv_reintentar: { es: "Reintentar", en: "Retry", it: "Riprova" },
  sv_mirar_titulo: { es: "Solo mirar · lo está llevando {aparato}", en: "View only · {aparato} is recording it", it: "Solo visione · la sta registrando {aparato}" },
  sv_mirar_conectando: { es: "Buscando la última versión…", en: "Getting the latest version…", it: "Cerco l'ultima versione…" },
  sv_mirar_al_dia: { es: "Al día · comprobado hace {s} s", en: "Up to date · checked {s} s ago", it: "Aggiornata · controllato {s} s fa" },
  sv_mirar_sin_red: { es: "Sin conexión con el servidor: lo que ves puede ir con retraso", en: "No connection to the server: what you see may be behind", it: "Nessuna connessione al server: ciò che vedi può essere in ritardo" },
  sv_mirar_resumen: { es: "Resumen", en: "Summary", it: "Riepilogo" },
  sv_seguir: { es: "Seguir en directo", en: "Follow live", it: "Segui in diretta" },
  pc_1T: { es: "1T", en: "1H", it: "1T" },
  pc_2T: { es: "2T", en: "2H", it: "2T" },
  pc_PR1: { es: "PR1", en: "ET1", it: "TS1" },
  pc_PR2: { es: "PR2", en: "ET2", it: "TS2" },
  compc_LIGA: { es: "Liga", en: "League", it: "Campionato" },
  compc_COPA_REY: { es: "Copa del Rey", en: "Copa del Rey", it: "Copa del Rey" },
  compc_COPA_ESPANA: { es: "Copa de España", en: "Copa de España", it: "Copa de España" },
  compc_COPA_MUNDO: { es: "Copa del Mundo", en: "World Cup", it: "Coppa del Mondo" },
  compc_COPA_MADRID: { es: "Copa de Madrid", en: "Copa de Madrid", it: "Copa de Madrid" },
  compc_AMISTOSO: { es: "Amistoso", en: "Friendly", it: "Amichevole" },
  compc_PLAYOFF: { es: "Playoff", en: "Playoff", it: "Playoff" },
  compc_SUPERCOPA: { es: "Supercopa", en: "Super Cup", it: "Supercoppa" },
  nuevo_id_ph: { es: process.env.NEXT_PUBLIC_CLIENTE === "pulso" ? "J29.ALMENDRO" : "J29.VALDEPEÑAS", en: "e.g. MD29.TIGERS", it: "Es: G29.TIGERS" },
  part_tot: { es: "tot", en: "total", it: "tot" },
  part_rival_letra: { es: "R", en: "O", it: "A" },
  part_tm_abbr: { es: "TM", en: "T.O.", it: "TO" },
  res_cob_abbr: { es: "(BR/BN/MR/MN)", en: "(GR/GN/BR/BN)", it: "(BR/BN/CR/CN)" },
  res_crono_tt_amarilla: { es: "amarilla", en: "yellow card", it: "giallo" },
  res_crono_tt_roja: { es: "roja", en: "red card", it: "rosso" },
  resd_letra_GOL: { es: "G", en: "G", it: "G" },
  resd_letra_PUERTA: { es: "Pa", en: "S", it: "Pa" },
  resd_letra_PALO: { es: "Pl", en: "P", it: "Pl" },
  resd_letra_BLOQUEADO: { es: "B", en: "B", it: "M" },
  resd_letra_FUERA: { es: "F", en: "W", it: "F" },
  ud_de: { es: " de {n}", en: " by {n}", it: " di {n}" },
  ud_de_tarjeta: { es: " de {n}", en: " for {n}", it: " a {n}" },
  ud_gol: { es: "gol{q}", en: "goal{q}", it: "gol{q}" },
  ud_gol_rival: { es: "gol de {rival}", en: "{rival} goal", it: "gol di {rival}" },
  ud_falta: { es: "falta{q}", en: "foul{q}", it: "fallo{q}" },
  ud_falta_rival: { es: "falta de {rival}", en: "{rival} foul", it: "fallo di {rival}" },
  ud_amarilla: { es: "amarilla{q}", en: "yellow card{q}", it: "giallo{q}" },
  ud_roja: { es: "roja{q}", en: "red card{q}", it: "rosso{q}" },
  ud_tm: { es: "tiempo muerto", en: "time-out", it: "time-out" },
  ud_tm_rival: { es: "tiempo muerto de {rival}", en: "{rival} time-out", it: "time-out di {rival}" },
  ud_cambio: { es: "cambio (entró {entra}, salió {sale})", en: "sub ({entra} on, {sale} off)", it: "cambio (entra {entra}, esce {sale})" },
  ud_disparo: { es: "disparo{q}", en: "shot{q}", it: "tiro{q}" },
  ud_disparo_rival: { es: "disparo de {rival}", en: "{rival} shot", it: "tiro di {rival}" },
  ud_penalti: { es: "penalti{q}", en: "penalty{q}", it: "rigore{q}" },
  ud_fsb: { es: "FSB{q}", en: "no-wall free kick{q}", it: "tiro senza barriera{q}" },
  ud_incorporacion: { es: "incorporación del portero de {rival}", en: "{rival} fly goalkeeper", it: "portiere di movimento di {rival}" },
  ud_pj_rival_inicio: { es: "portero-jugador de {rival} (inicio)", en: "{rival} flying goalkeeper (start)", it: "portiere di movimento di {rival} (inizio)" },
  ud_pj_rival_fin: { es: "portero-jugador de {rival} (fin)", en: "{rival} flying goalkeeper (end)", it: "portiere di movimento di {rival} (fine)" },
  aviso_pj_rival_on: { es: "Portero-jugador de {rival}: ENCENDIDO", en: "{rival} flying goalkeeper: ON", it: "Portiere di movimento di {rival}: ATTIVO" },
  aviso_pj_rival_off: { es: "Portero-jugador de {rival}: APAGADO", en: "{rival} flying goalkeeper: OFF", it: "Portiere di movimento di {rival}: DISATTIVATO" },
  ud_acc_pf: { es: "pérdida forzada", en: "forced turnover", it: "palla persa forzata" },
  ud_acc_pnf: { es: "pérdida no forzada", en: "unforced turnover", it: "palla persa non forzata" },
  ud_acc_robo: { es: "robo", en: "steal", it: "recupero" },
  ud_acc_corte: { es: "corte", en: "interception", it: "intercetto" },
  ud_acc_bdg: { es: "balón dividido ganado", en: "loose ball won", it: "contrasto vinto" },
  ud_acc_bdp: { es: "balón dividido perdido", en: "loose ball lost", it: "contrasto perso" },
  ud_acc_pase_gol: { es: "pase de gol", en: "key pass", it: "passaggio chiave" },
  ud_de_equipo: { es: "{nombre} de equipo", en: "team {nombre}", it: "{nombre} di squadra" },

  // ══════════════════ ASPECTO NUEVO (rediseño, tanda 1 · 16/11/2026) ══════════════════
  pz_sentado: { es: "sentado", en: "on bench", it: "in panchina" },
  pz_portero: { es: "portero", en: "keeper", it: "portiere" },
  pz_tema_sol: { es: "Modo Sol (claro)", en: "Sun mode (light)", it: "Modalità Sole (chiara)" },
  pz_tema_pabellon: { es: "Modo Pabellón (oscuro)", en: "Arena mode (dark)", it: "Modalità Palazzetto (scura)" },
  // (Los textos pz_aspecto_* del interruptor clásico/nuevo se quitaron el
  //  15/12/2026: ya no hay interruptor. Ver lib/aspecto.ts.)

  // ══════════════════ SELECTOR DE IDIOMA (demo) ══════════════════
  selector_idioma_label: { es: "Idioma", en: "Language", it: "Lingua" },
};

/** Etiqueta visible de un código de resultado de disparo (valor almacenado = ES). */
export function labelResultadoDisparo(codigo: string): string {
  return texto(`disp_${codigo}`) ?? codigo;
}

// El mapa valor-canónico-ES → clave del catálogo vive junto a la LISTA de
// acciones, en `lib/situaciones.ts`: si estuvieran en dos ficheros podrían
// desparejarse (una acción nueva sin clave sale en español para todos).
/** Etiqueta visible de una acción de gol (valor almacenado = ES canónico). */
export function labelAccionGol(accion: string): string {
  const canonica = ALIAS_ACCION_GOL[accion] ?? accion;
  const clave = CLAVE_ACCION_GOL[canonica];
  return clave ? (texto(clave) ?? accion) : accion;
}

/** El estado de un partido («en_curso», «finalizado», «configurando») con
 *  palabras, en el idioma activo. Lo que no conozca sale tal cual. */
export function labelEstadoPartido(estado: string): string {
  return texto(`estado_${estado}`) ?? estado;
}

/** Nombre corto de una parte (1T, 2T, PR1, PR2). En español, el código de
 *  siempre; lo que no sea una parte (p.ej. "TOTAL") se devuelve tal cual. */
export function labelParte(parte: string): string {
  return texto(`pc_${parte}`) ?? parte;
}

/** Competición en una lista o cabecera. Inter y filial siguen viendo el código
 *  (LIGA, COPA_REY…); la demo, el nombre en su idioma. */
/** Nombre de la competición con palabras, en TODOS los clientes (las casillas
 *  del filtro de Totales: «COPA_REY» no se lee bien en un botón). Lo que no
 *  esté en el catálogo sale tal cual; sin competición, «Sin competición». */
export function nombreCompeticion(codigo: string): string {
  if (!codigo) return t("tot_filtro_sin_comp");
  return texto(`compc_${codigo}`) ?? codigo;
}

export function labelCompeticionCorta(codigo: string): string {
  if (CLIENTE.competiciones?.[codigo]) return CLIENTE.competiciones[codigo];
  if (!CLIENTE.demo) return codigo;
  return texto(`compc_${codigo}`) ?? codigo;
}

/**
 * Etiqueta visible de un preset de competición en el idioma activo.
 * En español devuelve EXACTAMENTE el label de db.ts (mismo texto que antes).
 * Si no hay clave catalogada (p.ej. una competición futura), cae al label que
 * se le pase. Las CLAVES de competición no se tocan.
 */
export function labelCompeticion(codigo: string, labelES: string): string {
  if (CLIENTE.competiciones?.[codigo]) return CLIENTE.competiciones[codigo];
  if (!CATALOGO[`comp_${codigo}`]) return labelES;
  return texto(`comp_${codigo}`) ?? labelES;
}
