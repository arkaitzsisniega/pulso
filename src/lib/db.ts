/**
 * Persistencia local con Dexie (IndexedDB). Una "partida" = un partido.
 * El partido se serializa entero cada vez que cambia. Sencillo y robusto
 * para offline + recuperación tras cierre accidental de la pestaña.
 */
import Dexie, { type Table } from "dexie";
import { CLIENTE, CLIENTE_ID } from "@/lib/clientes";
import { esEliminatoria } from "@/lib/competiciones";
import type { FichaSubida } from "@/lib/colaSubida";

export type ParteId = "1T" | "2T" | "PR1" | "PR2";

/** Pseudo-jugador para acciones COLECTIVAS de equipo (recuperación / pérdida
 *  que NO se asignan a un jugador concreto, sino al trabajo del equipo).
 *  Análogo al "#CT" (cuerpo técnico) usado en tarjetas. Nunca es un convocado
 *  real → no aparece en plantilla, minutos ni tablas por-jugador; solo suma a
 *  los totales de equipo de recuperaciones / pérdidas. */
export const JUGADOR_EQUIPO = "#EQUIPO";

export interface ConfigPartido {
  rival: string;
  fecha: string;             // YYYY-MM-DD
  hora: string;              // "18:00"
  lugar: string;
  competicion: string;       // LIGA, COPA_REY, etc.
  local: boolean;            // true = INTER local, false = visitante
  partido_id: string;        // ej. J29.VALDEPEÑAS
  convocados: string[];      // nombres canónicos
  pista_inicial: {
    portero: string;
    pista1: string;
    pista2: string;
    pista3: string;
    pista4: string;
  };
  /** Duración por parte EN SEGUNDOS. Reloj cuenta de duración → 0.
   *  Si una parte vale 0 = NO se juega (típico PR1/PR2 sin prórroga). */
  duracionParte: Record<ParteId, number>;
  /** Si la competición permite tanda de penaltis tras empate (ko). */
  permiteTanda: boolean;
  /** Hacia dónde ataca el INTER en la 1ª parte (vista del banquillo).
   *  De ahí se deduce todo: Inter 2T = opuesto; rival siempre opuesto al
   *  Inter en cada parte. En prórroga se sortea (Inter ataca como 2T por
   *  defecto, configurable). */
  direccionInter1T: "izq" | "der";
}

/** Quién saca en una parte dada, sabiendo quién sacó en la primera.
 *  En la 2ª saca el que NO sacó en la 1ª; las prórrogas se sortean, así que
 *  ahí no se afirma nada. */
export function sacaEn(parte: ParteId,
                       saque1T: "INTER" | "RIVAL" | undefined) {
  if (!saque1T) return undefined;
  if (parte === "1T") return saque1T;
  if (parte === "2T") return saque1T === "INTER" ? "RIVAL" : "INTER";
  return undefined;      // prórroga: se sortea de nuevo
}


/** Calcula hacia dónde ataca un equipo en una parte dada del partido.
 *  Devuelve "der" (portería rival a la derecha) o "izq". El componente
 *  Campo se renderiza siempre con el atacante hacia la DERECHA por defecto;
 *  si esta función devuelve "izq", el campo se gira 180° visualmente. */
export function direccionAtaque(
  parte: ParteId,
  equipo: "INTER" | "RIVAL",
  cfg: ConfigPartido
): "izq" | "der" {
  const interEnPrimera = cfg.direccionInter1T;
  // Inter cambia de lado en 2T y vuelve al original en PR2.
  const interEn: Record<ParteId, "izq" | "der"> = {
    "1T": interEnPrimera,
    "2T": interEnPrimera === "der" ? "izq" : "der",
    PR1:  interEnPrimera === "der" ? "izq" : "der",  // como 2T
    PR2:  interEnPrimera,                            // como 1T
  };
  const dirInter = interEn[parte];
  if (equipo === "INTER") return dirInter;
  // Rival siempre en sentido contrario al Inter en esa parte.
  return dirInter === "der" ? "izq" : "der";
}

/** Presets de duración (segundos) y si hay tanda, por competición. */
export const PRESETS_COMPETICION: Record<string, { duraciones: Record<ParteId, number>; permiteTanda: boolean; label: string }> = {
  LIGA:        { duraciones: { "1T": 1200, "2T": 1200, PR1: 0,   PR2: 0   }, permiteTanda: false, label: "Liga (2×20')" },
  COPA_REY:    { duraciones: { "1T": 1200, "2T": 1200, PR1: 300, PR2: 300 }, permiteTanda: true,  label: "Copa del Rey (2×20' + 2×5' + tanda)" },
  COPA_ESPANA: { duraciones: { "1T": 1200, "2T": 1200, PR1: 300, PR2: 300 }, permiteTanda: true,  label: "Copa de España (2×20' + 2×5' + tanda)" },
  COPA_MUNDO:  { duraciones: { "1T": 1200, "2T": 1200, PR1: 300, PR2: 300 }, permiteTanda: true,  label: "Copa del Mundo (2×20' + 2×5' + tanda)" },
  COPA_MADRID: { duraciones: { "1T": 1200, "2T": 1200, PR1: 300, PR2: 300 }, permiteTanda: true,  label: "Copa de Madrid (2×20' + 2×5' + tanda)" },
  AMISTOSO:    { duraciones: { "1T": 1200, "2T": 1200, PR1: 0,   PR2: 0   }, permiteTanda: false, label: "Amistoso (2×20')" },
  PLAYOFF:     { duraciones: { "1T": 1200, "2T": 1200, PR1: 300, PR2: 300 }, permiteTanda: true,  label: "Playoff (2×20' + 2×5' + tanda)" },
  SUPERCOPA:   { duraciones: { "1T": 1200, "2T": 1200, PR1: 300, PR2: 300 }, permiteTanda: true,  label: "Supercopa (2×20' + 2×5' + tanda)" },
};
// Las propias del club que no estén arriba, con el de la liga o el de las copas.
for (const [codigo, label] of Object.entries(CLIENTE.competiciones ?? {})) {
  const base = PRESETS_COMPETICION[esEliminatoria(codigo) ? "COPA_REY" : "LIGA"];
  PRESETS_COMPETICION[codigo] ??= { ...base, duraciones: { ...base.duraciones }, label };
}

export interface TiempoJugador {
  /** Nombre canónico */
  nombre: string;
  /** Segundos totales en pista del partido (acumulado, todas las partes). */
  totalSegundos: number;
  /** Segundos en pista por parte. */
  porParte: Record<ParteId, number>;
  /**
   * Si está EN PISTA: segundos acumulados del TURNO ACTUAL en pista.
   * Se incrementa solo cuando el reloj corre; al pausar se "congela".
   * Al volver a darle PLAY, sigue acumulando. Se reinicia a 0 cuando
   * el jugador SALE de pista y vuelve a entrar.
   * null = jugador no está en pista.
   */
  segTurnoActual: number | null;
  /**
   * Timestamp (ms) de cuándo se inició el tramo de cuenta más reciente.
   * Si reloj corre y jugador en pista, está set. En cualquier otro caso, null.
   * Para calcular tiempo en pista en VIVO: segTurnoActual + (ahora - turnoStart).
   */
  turnoStart: number | null;
  /**
   * Timestamp (ms) de cuándo se sentó en el banquillo por última vez.
   * Lo guardamos para histórico, pero el cómputo del tiempo "fresco" en
   * banquillo usa segDescansoActual + descansoStart (análogo al turno).
   * null = está en pista o nunca ha jugado.
   */
  ultimaSalida: number | null;
  /**
   * Si está EN BANQUILLO: segundos acumulados desde su última salida
   * SOLO mientras el reloj corre. Si el reloj pausa, el contador
   * también se congela (descansoStart pasa a null). Al reanudar, sigue
   * desde donde estaba.
   * null = no está en banquillo (o nunca salió). 0 = recién bajado.
   */
  segDescansoActual: number | null;
  /**
   * Timestamp (ms) de inicio del tramo de descanso vivo. Set solo si
   * reloj corre Y jugador en banquillo. null en cualquier otro caso.
   * Live: segDescansoActual + (ahora - descansoStart).
   */
  descansoStart: number | null;
  /**
   * Último valor de segTurnoActual que tenía el jugador JUSTO ANTES de
   * salir al banquillo. Se usa para la regla de "fatiga acumulada":
   * si vuelve a entrar a pista habiendo descansado < UMBRAL_RETOMAR_SEG
   * (30s), su contador NO se reinicia a 0 sino que retoma este valor.
   * Solo se rellena en cambiarJugador cuando sale; se limpia cuando
   * entra (independientemente de si se aplicó la regla o no).
   */
  segTurnoUltimo: number | null;
}

/** Segundos de banquillo bajo los cuales, si el jugador vuelve a entrar,
 *  su contador de turno NO se reinicia (retoma desde el último valor).
 *  Pensado para cambios de "comodín táctico" cortos donde la fatiga del
 *  jugador no se ha recuperado. */
export const UMBRAL_RETOMAR_TURNO_SEG = 30;

/** Resultado posible de un disparo (a puerta = entró marco, parada portero o gol). */
export type ResultadoDisparo = "PUERTA" | "PALO" | "FUERA" | "BLOQUEADO";

/** Subtipos de accion_individual: los básicos (directo) + los de vídeo. El
 *  nombre del subtipo coincide con el campo de ContadoresJugador que incrementa,
 *  salvo "recibePivot" que se deriva del receptor de una conexPivot. */
export type AccionIndTipo =
  | "pf" | "pnf" | "robos" | "cortes" | "bdg" | "bdp"
  | "duelC_g" | "duelC_p" | "duelP_g" | "duelP_p"
  | "unoAtq_g" | "unoAtq_p" | "unoDef_g" | "unoDef_p"
  | "ultCob" | "corteConex" | "conexPivot"
  | "saqueB" | "saqueM" | "achique"
  | "cobBR" | "cobBN" | "cobMR" | "cobMN"
  | "paseB" | "paseM"
  | "antB" | "antM"
  | "paseGol";

/**
 * Una flecha sobre el campo: de dónde sale un pase y a dónde llega. La usan el
 * pase de gol (18/9/2026) y la asistencia de un gol nuestro (22/9/2026), que
 * se apuntan dibujándola.
 *
 * Sistema de coordenadas — el dato de verdad; las zonas se calculan de él
 * (`lib/geometriaCampo.ts`) y así se podrá pintar un mapa sin rehacer nada:
 *   · Números de 0 a 1 con 3 decimales (1 milésima = 4 cm a lo largo).
 *   · El campo visto SIEMPRE con NUESTRO ataque hacia la derecha, se jugara
 *     hacia donde se jugara esa parte:
 *       x: 0 = nuestra línea de fondo, 1 = la suya.
 *       y: 0 = la banda izquierda según atacamos, 1 = la derecha (la de arriba
 *          y la de abajo del dibujo cuando atacamos hacia la derecha).
 *   · Si en esa parte atacamos hacia la izquierda, el campo se ve girado 180°
 *     y el toque se deshace del giro (x → 1−x, y → 1−y), igual que ya hace
 *     `Campo` con las zonas.
 */
export interface Flecha {
  x0: number; y0: number;   // de dónde sale
  x1: number; y1: number;   // a dónde llega
}

export interface EventoBase {
  id: string;
  parte: ParteId;
  segundosParte: number;    // segundos transcurridos en la parte cuando ocurrió
  segundosPartido: number;  // segundos totales del partido (suma de partes)
  timestampReal: number;    // Date.now() cuando se apuntó
  /** Marcador en el momento del evento (snapshot). */
  marcador: { inter: number; rival: number };
}

export type Evento =
  | (EventoBase & { tipo: "gol"; equipo: "INTER" | "RIVAL"; goleador: string;
      asistente?: string; cuarteto: string[]; portero?: string;
      accion?: string; zonaCampo?: string; zonaPorteria?: string;
      /** Gol a favor que el rival se mete en su propia puerta: sin goleador
       *  ni asistente nuestros (22/8/2026). */
      enPropia?: boolean;
      /** La ASISTENCIA dibujada como flecha (22/9/2026): de dónde sale el pase
       *  y a dónde llega, en el mismo sistema que `Flecha`. `zonaAsistencia` es
       *  la zona de SALIDA y `zonaAsistenciaDestino` la de LLEGADA, las dos
       *  calculadas de la flecha. Solo en vídeo, en un gol NUESTRO con
       *  asistente, que no sea en propia ni de penalti, 10 m o FSB; sin flecha no va
       *  ninguno de los tres. Reglas en `lib/asistencia.ts`. El remate va en
       *  zonaCampo. Los goles de vídeo anteriores pueden traer `zonaAsistencia`
       *  sola: la zona que se tocaba antes de las flechas. */
      flechaAsistencia?: Flecha;
      zonaAsistencia?: string;
      zonaAsistenciaDestino?: string;
      descripcion?: string;
      /** Si este gol vino de un penalti/10 m/FSB, id del evento enlazado. */
      penaltiId?: string })
  | (EventoBase & { tipo: "falta"; equipo: "INTER" | "RIVAL";
      jugador?: string; sinAsignar?: boolean; rivalMano?: boolean;
      zonaCampo?: string })
  | (EventoBase & { tipo: "amarilla"; equipo: "INTER" | "RIVAL"; jugador?: string })
  | (EventoBase & { tipo: "roja"; equipo: "INTER" | "RIVAL"; jugador?: string })
  | (EventoBase & { tipo: "tiempo_muerto"; equipo: "INTER" | "RIVAL" })
  | (EventoBase & { tipo: "cambio"; sale: string; entra: string })
  | (EventoBase & { tipo: "accion_individual";
      jugador: string;
      accion: AccionIndTipo;
      /** Solo para "conexPivot": jugador que RECIBE el pase (el pívot). */
      receptor?: string;
      /** Zona de la acción. En el pase de gol, la zona de donde SALE el pase. */
      zonaCampo?: string;
      /** Solo para "paseGol": la flecha del pase (ver `Flecha`) y la zona a la
       *  que llega. Los partidos anteriores no la llevan y siguen valiendo. */
      flecha?: Flecha;
      zonaDestino?: string })
  /** El portero rival sube a jugar de cinco. `conDisparo` dice si esa
   *  incorporación acabó en disparo; el disparo en sí se guarda aparte, con su
   *  propio evento, para no duplicar los contadores de tiro. */
  | (EventoBase & { tipo: "incorporacion_rival"; conDisparo: boolean })
  /** PORTERO-JUGADOR: cuándo empieza y cuándo acaba que un equipo juegue sin
   *  portero (13/10/2026). Lo pidió Arkaitz el 12/10: «el dónde empieza el
   *  portero-jugador lo marcaríamos con un botón en el vídeo».
   *
   *  Hace falta sobre todo para el RIVAL: sus cambios no se registran, así que
   *  no hay forma de deducirlo — hasta hoy se apuntaba a mano en una hoja del
   *  club. Para NOSOTROS el crono ya lo sabe por los `cambio` (el portero sale
   *  y entra un jugador de campo), y además lo sabe al segundo; marcarlo aquí
   *  es opcional y sirve para dejar escrita la FASE, que es otra medida:
   *    · fase      = de este «inicio» al «fin» (o al final del partido).
   *    · efectivo  = ese tramo menos lo que el portero vuelve a entrar.
   *  No confundirlo con `incorporacion_rival`, que es el portero subiendo a
   *  atacar SIN salir de la pista: eso es otra cosa y él lo corrigió expresamente.
   *
   *  Un «inicio» sin su «fin» se entiende hasta el final del partido, que es lo
   *  normal: el portero-jugador se saca cuando queda poco y ya no se deshace. */
  | (EventoBase & { tipo: "portero_jugador"; equipo: "INTER" | "RIVAL";
      estado: "inicio" | "fin" })
  | (EventoBase & { tipo: "disparo"; equipo: "INTER" | "RIVAL";
      jugador?: string;            // tirador (si INTER); si RIVAL puede no estar
      portero?: string;            // portero nuestro (si RIVAL) o rival (si INTER)
      resultado: ResultadoDisparo;
      /** De dónde sale el disparo: córner, banda, contraataque… Es el MISMO
       *  vocabulario que la `accion` de un gol (`lib/situaciones.ts`,
       *  ORIGEN_DISPARO): un gol es un disparo que entra y hay que poder
       *  cruzarlos. Opcional: los partidos de antes del 13/10/2026 no lo
       *  llevan, y en DIRECTO tampoco se pide — se marca en el pase de vídeo.
       *  Sin valor NO significa «juego posicional», significa «no se capturó».
       *  Las superioridades (5x4/4x5/4x3/3x4) NO van aquí: salen de las
       *  ventanas `portero_jugador` / expulsión, que son hechos del partido. */
      origen?: string;
      zonaCampo?: string;
      zonaPorteria?: string;
      /** Si este disparo está enlazado a un gol/penalti, id. */
      golId?: string;
      penaltiId?: string })
  | (EventoBase & { tipo: "penalti"; equipo: "INTER" | "RIVAL"; tirador: string;
      portero: string; resultado: "GOL" | "PARADA" | "POSTE" | "FUERA";
      zonaPorteria?: string;
      /** Id del gol enlazado (si resultado=GOL). */
      golId?: string })
  | (EventoBase & { tipo: "diezm"; equipo: "INTER" | "RIVAL"; tirador: string;
      portero: string; resultado: "GOL" | "PARADA" | "POSTE" | "FUERA";
      zonaPorteria?: string;
      golId?: string })
  /** FSB, falta sin barrera (26/9/2026): la misma situación que el 10 m, pero
   *  se tira desde donde fue la falta, más cerca que el punto de 10 m. Los
   *  mismos campos y las mismas cuentas que el 10 m; lo que es un lanzamiento
   *  lo dice `lib/lanzamientos.ts`, no una lista en cada sitio. */
  | (EventoBase & { tipo: "fsb"; equipo: "INTER" | "RIVAL"; tirador: string;
      portero: string; resultado: "GOL" | "PARADA" | "POSTE" | "FUERA";
      zonaPorteria?: string;
      golId?: string });

export interface EstadoCronometro {
  parteActual: ParteId;
  /** ms que lleva el reloj corriendo en la parte ACTUAL. Se acumula. */
  segundosParte: number;
  /** Si el reloj está corriendo, ms desde el último start (Date.now()). null si pausado. */
  ultimoStart: number | null;
  /**
   * Snapshot del reloj para cada parte al cambiar de parte.
   * Se rellena al avanzar/retroceder: guarda los segundos transcurridos
   * de la parte que SE ABANDONA en ese momento. Cuando se VUELVE a esa
   * parte (por retroceder o por re-avanzar), `segundosParte` se restaura
   * desde aquí en vez de empezar en 0.
   */
  segundosGuardadosPorParte?: Record<ParteId, number>;
}

/** Contadores por jugador. Todos opcionales con default 0 al leer. */
export interface ContadoresJugador {
  pf: number;        // Pérdidas forzadas
  pnf: number;       // Pérdidas no forzadas
  robos: number;
  cortes: number;
  bdg: number;       // Balones dividos ganados
  bdp: number;       // Balones divididos perdidos
  // Disparos (auto-incrementados por golazos, paradas, penaltis, etc.)
  dpp: number;       // Disparos a puerta (incluye gol)
  dpf: number;       // Disparos fuera
  dpa: number;       // Disparos al palo
  dpb: number;       // Disparos bloqueados
  // Solo porteros
  golesEncajados: number;
  paradas: number;          // disparos a puerta del rival que el portero detuvo

  // ── ESTADÍSTICAS DE VÍDEO (solo modo vídeo, todas con zona en el campo) ──
  // Jugadores de campo:
  duelC_g?: number;         // Duelo de nuestro CIERRE con su pívot — ganado
  duelC_p?: number;         //   "     "     "     "     "    "   — perdido
  duelP_g?: number;         // Duelo de nuestro PÍVOT con su cierre — ganado
  duelP_p?: number;         //   "     "     "     "     "    "   — perdido
  unoAtq_g?: number;        // 1x1 en ataque — ganado
  unoAtq_p?: number;        // 1x1 en ataque — perdido
  unoDef_g?: number;        // 1x1 en defensa — ganado
  unoDef_p?: number;        // 1x1 en defensa — perdido
  ultCob?: number;          // Última cobertura sin posesión (solo jug. de campo)
  corteConex?: number;      // Corte tras conexión con pívot (el que inicia el mov.)
  conexPivot?: number;      // Conexiones con pívot DADAS (pasador; puede ser portero)
  recibePivot?: number;     // Veces que RECIBIÓ como pívot (receptor de la conexión)
  // Solo porteros:
  saqueB?: number;          // Saque bueno
  saqueM?: number;          // Saque malo
  achique?: number;         // Achiques
  cobBR?: number;           // Cobertura buena + recupera posesión
  cobBN?: number;           // Cobertura buena + NO recupera
  cobMR?: number;           // Cobertura mala + recupera
  cobMN?: number;           // Cobertura mala + NO recupera
  paseB?: number;           // Pase con el pie bueno
  paseM?: number;           // Pase con el pie malo
  // Todos, porteros incluidos (Arkaitz, 15/9/2026). La importación del club
  // (STATS_VIDEO_CAMPOS) las busca con estos nombres: no cambiarlos.
  antB?: number;            // Anticipación buena
  antM?: number;            // Anticipación mala
  // Pase de gol (Arkaitz, 18/9/2026): el pase que deja a un compañero en
  // ocasión CLARA y la ocasión NO acaba en gol (si acaba en gol es una
  // asistencia, nunca las dos cosas). De campo y porteros; solo en vídeo. La
  // importación del club lo busca con este nombre: no cambiarlo.
  paseGol?: number;
}

export interface AccionesIndividuales {
  porJugador: Record<string, ContadoresJugador>;
}

/** Disparos del equipo rival agregados (no tenemos jugadores rivales identificados). */
export interface DisparosRival {
  puerta: number;
  fuera: number;
  palo: number;
  bloqueado: number;
}

/** Veces que el portero RIVAL sube a jugar de cinco (portero-jugador).
 *  Interesa el volumen —cuánto recurre el rival a incorporarse— y cuántas de
 *  esas veces acaba en disparo, que es la que de verdad genera peligro. */
export interface IncorporacionesRival {
  total: number;
  conDisparo: number;
  sinDisparo: number;
}

/** Un tiro de la tanda de penaltis post-prórroga. */
export interface TiroTanda {
  id: string;
  orden: number;                                // 1, 2, 3...
  equipo: "INTER" | "RIVAL";
  tirador?: string;                             // jugador (INTER) o texto (RIVAL)
  portero?: string;                             // portero que recibe
  resultado: "GOL" | "PARADA" | "POSTE" | "FUERA";
  zonaPorteria?: string;
  timestampReal: number;
}

export interface TandaPenaltis {
  /** true = la tanda está abierta y se están registrando tiros. */
  activa: boolean;
  tiros: TiroTanda[];
  /** Marcador específico de la tanda (no se suma al marcador del partido). */
  marcador: { inter: number; rival: number };
}

export interface Partido {
  /** Id estable del partido para Dexie. Por defecto "current". */
  id: string;
  estado: "configurando" | "en_curso" | "finalizado";
  /** Modo de captura de estadísticas:
   *   - "directo": partido EN VIVO, rápido — robos, cortes, pérdidas, faltas y
   *     disparos solo registran QUE ocurrieron (sin zona del campo ni lado de
   *     portería), porque no da tiempo.
   *   - "video": revisión de la grabación — se captura TODO el detalle (lo del
   *     directo + zona de campo + zona de portería).
   *  Solo cambia qué pasos piden los modales; NO altera los agregados. Los
   *  partidos antiguos sin este campo se tratan como "directo". */
  modo?: "directo" | "video";
  config: ConfigPartido | null;
  cronometro: EstadoCronometro;
  /** Plantilla en pista actual + tiempos por jugador. */
  enPista: string[];                          // nombres canónicos (5: portero+4 campo)
  tiempos: Record<string, TiempoJugador>;     // todos los convocados
  marcador: { inter: number; rival: number };
  stats: {
    faltas: Record<ParteId, { inter: number; rival: number }>;
    amarillas: Record<ParteId, { inter: number; rival: number }>;
    tiemposMuerto: Record<ParteId, { inter: number; rival: number }>;
  };
  eventos: Evento[];
  acciones: AccionesIndividuales;
  disparosRival: DisparosRival;
  /** Incorporaciones del portero rival. Opcional: los partidos guardados antes
   *  del 20/8/2026 no la tienen y se leen como ceros. */
  incorporacionesRival?: IncorporacionesRival;
  /** Quién saca en la 1ª parte. En la 2ª saca el otro, así que con guardar
   *  este basta. Se pregunta al darle a iniciar por primera vez; `undefined`
   *  = partidos anteriores al 22/8/2026, que no lo llevan. */
  saqueInicial1T?: "INTER" | "RIVAL";
  tanda: TandaPenaltis;
  /** ms del último cambio (para auto-save / recuperación). */
  actualizado: number;
  /** Solo si entró por «Importar partido» (19/11/2026, lib/importarPartido.ts).
   *  Los apuntados en el aparato no lo llevan. */
  importado?: MarcaImportado;
  /** Cuándo y cómo se dio por terminado (20/11/2026, lib/finPartido.ts). Los
   *  finalizados antes no lo llevan. `como`: «boton» (Finalizar), «aviso» (la
   *  ventana de fin de partido), «al_salir» / «inicio» (salió del partido con
   *  la última parte completa), «lote» (Totales: «Dar por terminados…»),
   *  «importar» (entró ya acabado). */
  cierre?: { el: number; como: "boton" | "aviso" | "al_salir" | "inicio" | "lote" | "importar" };
}

/** Marca de un partido que entró por «Importar partido». */
export interface MarcaImportado {
  /** ms del momento de importar. */
  el: number;
  /** id con el que venía en el fichero (si se guardó como copia, distinto). */
  idOriginal: string;
  /** true = se guardó junto al que ya había («guardar los dos»). */
  copia?: boolean;
}

/**
 * Nombre de la base local, POR CLIENTE.
 *
 * IndexedDB se guarda por ORIGEN, no por ruta: el crono del Inter
 * (/pulso/crono/) y cualquier otro build (demo, filial) viven todos en
 * `arkaitzsisniega.github.io`. Con un nombre fijo compartirían la MISMA base:
 * abrir el crono del filial en el mismo navegador enseñaría —y podría pisar—
 * el partido del primer equipo. Por eso cada cliente tiene la suya.
 *
 * El Inter conserva el nombre histórico EXACTO ("crono_partido"): cambiarlo
 * dejaría atrás los partidos ya guardados, incluido uno a medias.
 */
const NOMBRE_DB =
  CLIENTE_ID === "inter" ? "crono_partido" : `crono_partido_${CLIENTE_ID}`;

class CronoDB extends Dexie {
  partidos!: Table<Partido, string>;
  /** Cola de subida al servidor del club (versión 2, 21/11/2026;
   *  lib/colaSubida.ts). Una fila por partido: si está subido, pendiente…
   *  Solo se usa con `servidor` encendido para el club; si no, queda vacía. */
  subidas!: Table<FichaSubida, string>;
  constructor() {
    super(NOMBRE_DB);
    this.version(1).stores({
      partidos: "id, estado, actualizado",
    });
    // Versión 2: SOLO añade la tabla `subidas`. `partidos` se queda igual
    // (mismo esquema, mismos índices), así que la base sube de versión sin
    // tocar ni un partido. Y si algún día se volviera a un crono de antes,
    // Dexie 4 abre una base más nueva que la que declara (reintenta con la
    // versión instalada al dar VersionError): no se queda sin abrir.
    this.version(2).stores({
      partidos: "id, estado, actualizado",
      subidas: "id, estado",
    });
  }
}

export const db = new CronoDB();

export function contadoresVacios(): ContadoresJugador {
  return {
    pf: 0, pnf: 0, robos: 0, cortes: 0, bdg: 0, bdp: 0,
    dpp: 0, dpf: 0, dpa: 0, dpb: 0,
    golesEncajados: 0, paradas: 0,
  };
}

/** Estado vacío para un partido nuevo. */
export function partidoVacio(id = "current"): Partido {
  return {
    id,
    estado: "configurando",
    modo: "directo",
    config: null,
    cronometro: {
      parteActual: "1T",
      segundosParte: 0,
      ultimoStart: null,
    },
    enPista: [],
    tiempos: {},
    marcador: { inter: 0, rival: 0 },
    stats: {
      faltas: { "1T": { inter: 0, rival: 0 }, "2T": { inter: 0, rival: 0 },
                 PR1: { inter: 0, rival: 0 }, PR2: { inter: 0, rival: 0 } },
      amarillas: { "1T": { inter: 0, rival: 0 }, "2T": { inter: 0, rival: 0 },
                     PR1: { inter: 0, rival: 0 }, PR2: { inter: 0, rival: 0 } },
      tiemposMuerto: { "1T": { inter: 0, rival: 0 }, "2T": { inter: 0, rival: 0 },
                          PR1: { inter: 0, rival: 0 }, PR2: { inter: 0, rival: 0 } },
    },
    eventos: [],
    acciones: { porJugador: {} },
    disparosRival: { puerta: 0, fuera: 0, palo: 0, bloqueado: 0 },
    incorporacionesRival: { total: 0, conDisparo: 0, sinDisparo: 0 },
    tanda: { activa: false, tiros: [], marcador: { inter: 0, rival: 0 } },
    actualizado: Date.now(),
  };
}
