"use client";

/**
 * /informe — El informe del partido, para guardarlo como PDF y mandarlo.
 *
 * Por qué existe: el cuerpo técnico del filial no tiene bot ni panel del club,
 * y Arkaitz no quiere ser el intermediario de nadie. Al acabar el partido dan a
 * "Informe PDF", sale el diálogo de imprimir del iPad y lo guardan o lo
 * comparten desde ahí. Sin servidor, sin cuenta y sin pedirle nada a nadie.
 *
 * Reescrito el 31/8/2026 y completado el 1/9. La primera versión tenía cinco
 * bloques y Arkaitz la describió como *"sencilla y hasta cutre"* comparada con
 * el informe del sistema del club. Tenía razón, y no era un límite del crono:
 * los datos estaban en el aparato sin que nadie los sacara.
 *
 * Hoy lleva TODO lo que lleva el informe del club salvo lo que necesita el
 * GPS, que no está en la tablet: cifras de cabecera, quinteto inicial, goles,
 * estadísticas comparadas, valoración del partido, jugadores, porteros,
 * cronograma, rotaciones individuales, quintetos, cuartetos, goles por tipo de
 * jugada, cuándo se marcaron, mapas de zona, duelos de vídeo, tanda de
 * penaltis y tarjetas.
 *
 * Está pensado para IMPRIMIR: fondo blanco, color solo de acento y todo
 * seguido, en una sola pasada. Es una página aparte y no una pestaña del
 * resumen a propósito — el resumen se mira por pestañas, el papel no.
 */
import Link from "next/link";
import React, { useEffect } from "react";
import { usePartido } from "@/lib/store";
import { CLIENTE, NOMBRE_CORTO_TC, ROSTER } from "@/lib/clientes";
import InformeCompleto from "@/components/InformeCompleto";
import { CampoMapa } from "@/components/CampoMapa";
import { t, useIdioma } from "@/lib/i18n";
import {
  construirInforme, marcasLineaTiempo, mmss, turnosDeRotacion,
  type FilaJugador, type Informe, type MarcaLinea,
} from "@/lib/informe";
import type { CuadroSituaciones } from "@/lib/situacionesNumericas";
import { MARCA_INFORME } from "@/lib/marca";
import { disparosPorSituacion } from "@/lib/situacionesNumericas";
import { TablaSituaciones } from "@/components/SituacionesInforme";
import { useAspecto } from "@/lib/aspecto";
import {
  CSS_NUEVO, GolesNuevo, Icono, InformeNuevoCtx, MapasNuevo, Tarjeta, cortesDePartes,
  fijarPiel, iconoSeccion, useInformeNuevo,
} from "@/components/InformeNuevo";
import { contarMapas, finEje, nombreBonito, type GolNuevo } from "@/lib/informeNuevo";

// ──────────────────────────────────────────────────────────────────────────
// Piezas de maquetación
// ──────────────────────────────────────────────────────────────────────────
function Seccion(props: { titulo: string; children: React.ReactNode; corta?: boolean;
                          /** Clave del título: con el aspecto nuevo lleva su icono. */
                          ico?: string; partible?: boolean }) {
  const nuevo = useInformeNuevo();
  if (nuevo) {
    return (
      <section className={`${props.corta ? "mb-3" : "mb-5"}${props.partible ? "" : " break-inside-avoid"}`}>
        <h2 className="mb-1.5 border-b pb-1">
          <Icono nombre={iconoSeccion(props.ico ?? "")} style={{ color: MARCA_INFORME.color }} />
          {props.titulo}
        </h2>
        {props.children}
      </section>
    );
  }
  return (
    <section className={`${props.corta ? "mb-3" : "mb-5"} break-inside-avoid`}>
      <h2 className="mb-1.5 border-b pb-1 text-[11px] font-bold uppercase tracking-[0.12em]"
          style={{ color: MARCA_INFORME.color, borderColor: MARCA_INFORME.color }}>
        {props.titulo}
      </h2>
      {props.children}
    </section>
  );
}

function Tabla(props: { cols: React.ReactNode[]; alinearDerecha?: number;
                        filas: React.ReactNode[][]; nota?: string }) {
  const { cols, filas, alinearDerecha = 2 } = props;
  return (
    <>
      <table className="w-full border-collapse text-[10px]">
        <thead>
          <tr className="border-b border-zinc-300 text-[8.5px] uppercase tracking-wide text-zinc-500">
            {cols.map((c, i) => (
              <th key={i}
                  className={`py-1 font-semibold ${i >= alinearDerecha ? "text-right" : "text-left"}`}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((f, i) => (
            <tr key={i} className="border-b border-zinc-100">
              {f.map((v, j) => (
                <td key={j}
                    className={`py-[3px] ${j >= alinearDerecha ? "text-right tabular-nums" : ""} `
                      + (j === 0 ? "pr-2 font-mono font-bold" : "")}
                    style={j === 0 ? { color: MARCA_INFORME.color } : undefined}>
                  {v === 0 ? "" : v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {props.nota && <p className="mt-1 text-[8px] text-zinc-500">{props.nota}</p>}
    </>
  );
}

// ──────────────────────────────────────────────────────────────────────────
// Por partes (30/11/2026): cada cifra es la del partido y, debajo y en
// pequeño, la de cada parte («3 · 5»). Así el PDF no se repite tres veces y
// las tablas no triplican sus columnas. Con una sola parte jugada no sale.
// ──────────────────────────────────────────────────────────────────────────
/** Cifra del partido con el reparto por partes debajo. */
function CP(props: { v: React.ReactNode; partes?: React.ReactNode[] | null; vacioSiCero?: boolean }) {
  const { v, partes, vacioSiCero = true } = props;
  if (vacioSiCero && (v === 0 || v === "")) return null;
  if (!partes || partes.length < 2) return <>{v}</>;
  return (
    <span className="inline-flex flex-col items-end leading-[1.05]">
      <span>{v}</span>
      <span className="text-[7px] font-normal text-zinc-400 tabular-nums">
        {partes.map((x) => (x === 0 || x === "" ? "0" : x)).reduce<React.ReactNode[]>(
          (acc, x, i) => (i ? [...acc, " · ", x] : [x]), [])}
      </span>
    </span>
  );
}

/** Comparativa nosotros / rival con una barra proporcional en medio. Con
 *  `pa`/`pb`, el reparto por partes de cada lado al lado de su cifra. */
function Comparativa(props: { filas: { etiqueta: string; a: number; b: number; pa?: number[]; pb?: number[] }[] }) {
  const reparto = (xs?: number[]) => (xs && xs.length > 1
    ? <span className="text-[7.5px] font-normal text-zinc-400 tabular-nums">{xs.join("·")}</span> : null);
  const ancho = props.filas.some((f) => f.pa && f.pa.length > 1) ? "w-16" : "w-7";
  return (
    <div className="space-y-1">
      {props.filas.map((f) => {
        const total = f.a + f.b;
        const pct = total ? (f.a / total) * 100 : 50;
        return (
          <div key={f.etiqueta} className="flex items-center gap-2 text-[10px]">
            <span className={`${ancho} text-right font-bold tabular-nums`}>{reparto(f.pa)} {f.a}</span>
            <div className="flex h-2 flex-1 overflow-hidden rounded-sm bg-zinc-200">
              <div style={{ width: `${pct}%`, backgroundColor: MARCA_INFORME.color }} />
              <div style={{ width: `${100 - pct}%`, backgroundColor: MARCA_INFORME.colorRival }} />
            </div>
            <span className={`${ancho} tabular-nums font-semibold`}
                  style={{ color: MARCA_INFORME.colorRival }}>{f.b} {reparto(f.pb)}</span>
            <span className="w-36 text-right text-[9px] uppercase tracking-wide text-zinc-500">
              {f.etiqueta}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Portería 3×3 (P1..P9, de arriba a abajo y de izquierda a derecha). */
function Porteria(props: { cuadrantes: Record<string, number>; titulo: string;
                          color?: string }) {
  const color = props.color ?? MARCA_INFORME.color;
  const max = Math.max(1, ...Object.values(props.cuadrantes));
  return (
    <div>
      <p className="mb-1 text-[9px] uppercase tracking-wide text-zinc-500">{props.titulo}</p>
      <svg viewBox="0 0 120 84" className="w-full max-w-[180px]" role="img">
        <rect x="1" y="1" width="118" height="82" fill="none" stroke="#111" strokeWidth="2" />
        {[0, 1, 2].map((fila) =>
          [0, 1, 2].map((col) => {
            const idx = fila * 3 + col + 1;
            const v = props.cuadrantes[`P${idx}`] ?? 0;
            const alpha = v ? 0.15 + 0.75 * (v / max) : 0;
            return (
              <g key={idx}>
                <rect x={1 + col * 39.33} y={1 + fila * 27.33}
                      width="39.33" height="27.33"
                      fill={color} fillOpacity={alpha}
                      stroke="#d4d4d8" strokeWidth="0.5" />
                <text x={20.6 + col * 39.33} y={19 + fila * 27.33}
                      textAnchor="middle" fontSize="12" fontWeight="700"
                      fill={v ? "#111" : "#d4d4d8"}>{v || "·"}</text>
              </g>
            );
          })
        )}
      </svg>
    </div>
  );
}

/** Zonas del campo como barras ordenadas. Dibujar la pista entera pediría la
 *  geometría del componente Campo; con la lista se entiende igual y no se
 *  inventa nada. */
function ZonasCampo(props: { zonas: Record<string, number>; titulo: string }) {
  const filas = Object.entries(props.zonas).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const max = Math.max(1, ...filas.map(([, v]) => v));
  if (!filas.length) return null;
  return (
    <div>
      <p className="mb-1 text-[9px] uppercase tracking-wide text-zinc-500">{props.titulo}</p>
      <div className="space-y-[3px]">
        {filas.map(([z, v]) => (
          <div key={z} className="flex items-center gap-1.5 text-[9px]">
            <span className="w-6 font-mono font-bold">{z}</span>
            <div className="h-2 flex-1 rounded-sm bg-zinc-100">
              <div className="h-2 rounded-sm"
                   style={{ width: `${(v / max) * 100}%`, backgroundColor: MARCA_INFORME.color }} />
            </div>
            <span className="w-4 text-right tabular-nums">{v}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────────
// Cronograma (30/11/2026): arriba, lo que pasó (goles, disparos, faltas,
// tarjetas, tiempos muertos, portero-jugador y expulsiones), un carril por
// tipo y dentro de cada carril una fila por equipo (arriba nosotros, abajo el
// rival). Debajo, como siempre, una barra por jugador con sus tramos. Todo en
// formas dibujadas (Helvetica no pinta emoji en el PDF) que se distinguen
// también en blanco y negro: relleno / hueco, círculo / triángulo / tarjeta.
// En un partido con 70 disparos cada uno es un punto pequeño en su fila y no
// tapa a los goles, que van en su carril.
// ──────────────────────────────────────────────────────────────────────────
/** Por debajo de esto, un turno es casi siempre un cambio corregido. */
const TURNO_MINIMO_SEG = 15;

/** Una forma dibujada para el cronograma y su leyenda. */
function Forma(props: { tipo: MarcaLinea["tipo"] | "pj" | "exp"; color: string; t?: number }) {
  const { tipo, color } = props;
  const z = tipo === "gol" ? 9 : tipo === "puerta" || tipo === "otro" ? 5 : 7;
  const g = (() => {
    switch (tipo) {
      case "gol": return <circle cx="4.5" cy="4.5" r="3.6" fill={color} stroke="#18181b" strokeWidth="0.9" />;
      case "puerta": return <circle cx="2.5" cy="2.5" r="2" fill={color} />;
      case "otro": return <circle cx="2.5" cy="2.5" r="1.7" fill="#fff" stroke={color} strokeWidth="0.9" />;
      case "falta": return <path d="M3.5 0.8 L6.4 6.2 L0.6 6.2 Z" fill="#fff" stroke={color} strokeWidth="1" />;
      case "acumulada": return <path d="M3.5 0.8 L6.4 6.2 L0.6 6.2 Z" fill={color} stroke="#18181b" strokeWidth="0.7" />;
      case "amarilla": return <rect x="1.5" y="0.5" width="4" height="6" rx="0.6" fill="#facc15" stroke="#18181b" strokeWidth="0.8" />;
      case "roja": return <rect x="1.5" y="0.5" width="4" height="6" rx="0.6" fill="#18181b" />;
      case "tm": return <path d="M3.5 0.5 L6.5 3.5 L3.5 6.5 L0.5 3.5 Z" fill={color} />;
      case "pj": return <rect x="0" y="1.5" width="7" height="4" fill={color} opacity="0.45" />;
      case "exp": return <rect x="0" y="1.5" width="7" height="4" fill="url(#rayas-exp)" stroke={color} strokeWidth="0.6" />;
    }
  })();
  return <svg width={z} height={z} viewBox={`0 0 ${z} ${z}`} className="inline-block align-middle" aria-hidden>{g}</svg>;
}

function Cronograma(props: { inf: Informe; marcas: MarcaLinea[]; situaciones: CuadroSituaciones | null }) {
  const { inf, marcas, situaciones } = props;
  const total = Math.max(1, inf.cabecera.duracionTotal);
  const todos = [...inf.porteros, ...inf.jugadores].filter((j) => j.jugo);
  const pct = (t: number) => `${Math.min(100, Math.max(0, (t / total) * 100))}%`;
  const cNos = MARCA_INFORME.color, cRiv = MARCA_INFORME.colorRival;
  const cortes = inf.cabecera.partesJugadas.slice(1).map((p) => inf.inicios[p] ?? 0).filter((x) => x > 0);
  const goles = marcas.filter((m) => m.carril === "gol");
  // Guías: descanso(s) y goles, de arriba a abajo del cronograma.
  const Guias = () => (
    <>
      {cortes.map((x) => (
        <div key={`c${x}`} className="absolute inset-y-0 w-px bg-zinc-400" style={{ left: pct(x) }} />
      ))}
      {goles.map((g, i) => (
        <div key={`g${i}`} className="absolute inset-y-0 w-px"
             style={{ left: pct(g.t), backgroundColor: g.nuestro ? cNos : cRiv, opacity: 0.35 }} />
      ))}
    </>
  );
  const Izq = (p: { children?: React.ReactNode; fuerte?: boolean }) => (
    <span className={`w-[6.5rem] shrink-0 truncate text-right text-[8px] uppercase tracking-wide ${p.fuerte ? "font-bold text-zinc-700" : "text-zinc-500"}`}>
      {p.children}
    </span>
  );
  // Situaciones como bandas: PJ = banda llena, expulsión = rayada.
  const bandas = (clave: string) => situaciones?.filas.find((f) => f.clave === clave)?.tramos ?? [];
  const hayPJ = !!situaciones && ["pj_nuestro", "pj_rival", "expulsion_nuestra", "expulsion_rival"]
    .some((k) => bandas(k).length > 0);
  const carriles: { id: MarcaLinea["carril"] | "sit"; titulo: string }[] = [
    { id: "gol", titulo: t("inf_cr_goles") },
    { id: "disparo", titulo: t("inf_cr_disparos") },
    { id: "falta", titulo: t("inf_cr_faltas") },
    ...(marcas.some((m) => m.carril === "tarjeta") ? [{ id: "tarjeta" as const, titulo: t("inf_cr_tarjetas") }] : []),
    ...(marcas.some((m) => m.carril === "tm") ? [{ id: "tm" as const, titulo: t("inf_cr_tm") }] : []),
    ...(hayPJ ? [{ id: "sit" as const, titulo: t("inf_cr_situaciones") }] : []),
  ];
  const filaCarril = (id: MarcaLinea["carril"] | "sit", nuestro: boolean) => (
    <div className="relative h-[9px] flex-1" style={{ backgroundColor: nuestro ? "#f4f4f5" : "#fafafa" }}>
      <Guias />
      {id === "sit"
        ? (["pj", "exp"] as const).flatMap((tipo) =>
            bandas(`${tipo === "pj" ? "pj" : "expulsion"}_${nuestro ? (tipo === "pj" ? "nuestro" : "nuestra") : (tipo === "pj" ? "rival" : "rival")}`)
              .map((b, i) => (
                <svg key={`${tipo}${i}`} className="absolute top-[1px] h-[7px]" preserveAspectRatio="none"
                     viewBox="0 0 10 7" style={{ left: pct(b.desde), width: `${((b.hasta - b.desde) / total) * 100}%` }}>
                  {tipo === "pj"
                    ? <rect width="10" height="7" fill={nuestro ? cNos : cRiv} opacity="0.45" />
                    : <rect width="10" height="7" fill="url(#rayas-exp)" stroke={nuestro ? cNos : cRiv} strokeWidth="0.6" />}
                </svg>
              )))
        : marcas.filter((m) => m.carril === id && m.nuestro === nuestro).map((m, i) => (
            <span key={i} className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 leading-none"
                  style={{ left: pct(m.t) }}>
              <Forma tipo={m.tipo} color={nuestro ? cNos : cRiv} />
            </span>
          ))}
    </div>
  );
  // Eje: cada 5 minutos de partido.
  const ticks: number[] = [];
  for (let s = 0; s <= total; s += 300) ticks.push(s);
  return (
    <div>
      {/* patrón de rayas de las expulsiones (definido una vez) */}
      <svg width="0" height="0" className="absolute" aria-hidden>
        <defs>
          <pattern id="rayas-exp" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="3" height="3" fill="#fff" />
            <line x1="0" y1="0" x2="0" y2="3" stroke="#3f3f46" strokeWidth="1.4" />
          </pattern>
        </defs>
      </svg>
      {/* Leyenda */}
      <div className="mb-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[7.5px] text-zinc-600">
        <span>{t("inf_cr_ley_filas", { nos: inf.cabecera.nosotros, rival: inf.cabecera.rival })}</span>
        <span><Forma tipo="gol" color={cNos} /> {t("inf_cr_ley_gol")}</span>
        <span><Forma tipo="puerta" color={cNos} /> {t("inf_cr_ley_puerta")}</span>
        <span><Forma tipo="otro" color={cNos} /> {t("inf_cr_ley_otro")}</span>
        <span><Forma tipo="falta" color={cNos} /> {t("inf_cr_ley_falta")}</span>
        <span><Forma tipo="acumulada" color={cNos} /> {t("inf_cr_ley_acumulada")}</span>
        <span><Forma tipo="amarilla" color={cNos} /> <Forma tipo="roja" color={cNos} /> {t("inf_cr_ley_tarjetas")}</span>
        <span><Forma tipo="tm" color={cNos} /> {t("inf_cr_ley_tm")}</span>
        {hayPJ && <span><Forma tipo="pj" color={cNos} /> {t("inf_cr_ley_pj")}</span>}
        {hayPJ && <span><Forma tipo="exp" color={cNos} /> {t("inf_cr_ley_exp")}</span>}
      </div>
      {/* Carriles de lo que pasó */}
      <div className="mb-2 space-y-[3px]">
        {carriles.map((c) => {
          const n = (nuestro: boolean) => (c.id === "sit" ? "" : marcas.filter((m) => m.carril === c.id && m.nuestro === nuestro).length);
          return (
            <div key={c.id} className="flex items-stretch gap-1.5">
              <Izq fuerte>{c.titulo}</Izq>
              <div className="flex flex-1 flex-col gap-px">
                {filaCarril(c.id, true)}
                {filaCarril(c.id, false)}
              </div>
              <span className="flex w-9 flex-col justify-between text-right font-mono text-[7.5px] leading-[9px] tabular-nums">
                <span style={{ color: cNos }}>{n(true)}</span>
                <span style={{ color: cRiv }}>{n(false)}</span>
              </span>
            </div>
          );
        })}
      </div>
      {/* Una barra por jugador con sus tramos en pista */}
      <div className="space-y-[2px]">
        {todos.map((j) => (
          <div key={j.nombre} className="flex items-center gap-1.5">
            <span className="w-6 shrink-0 text-right font-mono text-[9px] font-bold"
                  style={{ color: MARCA_INFORME.color }}>{j.dorsal}</span>
            <span className="w-[4.625rem] shrink-0 truncate text-[9px]">{j.nombre}</span>
            <div className="relative h-2.5 flex-1 bg-zinc-100">
              {inf.tramos
                .filter((tr) => tr.enPista.includes(j.nombre))
                .map((tr, i) => (
                  <div key={i} className="absolute top-0 h-2.5"
                       style={{
                         left: pct(tr.desde),
                         width: `${Math.max(0.4, ((tr.hasta - tr.desde) / total) * 100)}%`,
                         backgroundColor: MARCA_INFORME.color,
                       }} />
                ))}
              <Guias />
            </div>
            <span className="w-9 text-right font-mono text-[9px] tabular-nums">
              {mmss(j.segundos)}
            </span>
          </div>
        ))}
      </div>
      {/* Eje de minutos */}
      <div className="mt-0.5 flex items-start gap-1.5">
        <span className="w-[6.5rem] shrink-0" />
        <div className="relative h-3 flex-1 text-[7px] text-zinc-500">
          {ticks.map((s) => (
            <span key={s} className="absolute -translate-x-1/2 tabular-nums" style={{ left: pct(s) }}>
              {Math.round(s / 60)}&apos;
            </span>
          ))}
        </div>
        <span className="w-9 shrink-0" />
      </div>
    </div>
  );
}

/** Un número que se lee por el color: verde si suma, rojo si resta. */
function Puntos(props: { v: number; fuerte?: boolean }) {
  const { v, fuerte } = props;
  return (
    <span className={fuerte ? "font-bold tabular-nums" : "tabular-nums"}
          style={{ color: v > 0 ? MARCA_INFORME.color
                   : v < 0 ? MARCA_INFORME.colorRival : "#71717a" }}>
      {v.toFixed(1).replace(".", ",")}
    </span>
  );
}

/** Franja de cifras para leer el partido de un vistazo, antes de las tablas. */
function Kpis(props: { inf: Informe; partes?: Informe[] }) {
  const { inf } = props;
  const partes = props.partes && props.partes.length > 1 ? props.partes : null;
  const nuevo = useInformeNuevo();
  const efect = (i: Informe) => (i.nosotros.aPuerta
    ? `${Math.round((i.cabecera.gf / i.nosotros.aPuerta) * 100)} %` : "—");
  // [etiqueta, cifra del partido, cifra de cada parte]
  const caja = (et: string, f: (i: Informe) => string): [string, string, string[] | null] =>
    [et, f(inf), partes ? partes.map(f) : null];
  const cajas: [string, string, string[] | null][] = [
    caja(t("inf_kpi_disparos"), (i) => `${i.nosotros.disparos} - ${i.rival.disparos}`),
    caja(t("inf_kpi_apuerta"), (i) => `${i.nosotros.aPuerta} - ${i.rival.aPuerta}`),
    caja(t("inf_kpi_faltas"), (i) => `${i.nosotros.faltas} - ${i.rival.faltas}`),
    caja(t("inf_kpi_duracion"), (i) => mmss(i.cabecera.duracionTotal)),
  ];
  if (inf.nosotros.aPuerta) cajas.push(caja(t("inf_kpi_efectividad"), efect));
  return (
    <div className="mb-4 grid grid-cols-5 gap-[3px]">
      {cajas.map(([et, v, ps]) => (
        <div key={et} className={`bg-zinc-50 px-2 py-1.5 text-center${nuevo ? " in-kpi" : ""}`}>
          <p className="text-[13px] font-black leading-tight tabular-nums"
             style={{ color: MARCA_INFORME.color }}>{v}</p>
          {ps && <p className="text-[7.5px] leading-tight tabular-nums text-zinc-500">{ps.join(" · ")}</p>}
          <p className="text-[7.5px] uppercase leading-tight tracking-wide text-zinc-500">{et}</p>
        </div>
      ))}
    </div>
  );
}

/** Goles repartidos en tramos de cinco minutos: cuándo se decidió el partido. */
function GolesTramo(props: { tramos: Informe["golesPorTramo"] }) {
  const max = Math.max(1, ...props.tramos.map((x) => Math.max(x.nuestros, x.rival)));
  return (
    <div className="flex items-end gap-[3px]">
      {props.tramos.map((x) => (
        <div key={x.etiqueta} className="flex-1 text-center">
          <div className="flex h-12 items-end justify-center gap-[2px]">
            <div className="w-2" title={`${x.nuestros}`}
                 style={{ height: `${(x.nuestros / max) * 100}%`,
                          backgroundColor: MARCA_INFORME.color }} />
            <div className="w-2" title={`${x.rival}`}
                 style={{ height: `${(x.rival / max) * 100}%`,
                          backgroundColor: MARCA_INFORME.colorRival }} />
          </div>
          <p className="mt-[2px] text-[7px] text-zinc-500">{x.etiqueta}</p>
        </div>
      ))}
    </div>
  );
}

/** Los porteros para «Disparos por situación»: los de la plantilla y, por si
 *  la plantilla no lo dice, el que salió de inicio. */
function porterosDelRoster(p: { config?: { pista_inicial?: { portero?: string } } | null }): Set<string> {
  const s = new Set(ROSTER.filter((j) => j.posicion === "PORTERO").map((j) => j.nombre));
  const pi = p.config?.pista_inicial?.portero;
  if (pi) s.add(pi);
  return s;
}

/** {nombre: dorsal} del roster: el «Cuándo» de una expulsión nuestra dice
 *  «NOMBRE (#7)» (25/11/2026). */
function dorsalesDelRoster(): Record<string, string> {
  return Object.fromEntries(ROSTER.map((j) => [j.nombre, j.dorsal]));
}

// ──────────────────────────────────────────────────────────────────────────
/** Qué informe enseña este build lo decide `clientes.ts`. Inter y filial: el de
 *  siempre, el de aquí abajo, sin tocar. PULSO: el completo, en su componente. */
export default function InformePage() {
  // Con el aspecto NUEVO activado en el aparato, el informe sale con el lenguaje
  // del rediseño (23/11/2026), en claro porque va a papel. Con el clásico, el de
  // siempre, sin tocar una coma.
  const nuevo = useAspecto() === "nuevo";
  fijarPiel(nuevo);
  return CLIENTE.informeCompleto
    ? <InformeCompleto nuevo={nuevo} />
    : <InformeNuevoCtx.Provider value={nuevo}><InformeClasico nuevo={nuevo} /></InformeNuevoCtx.Provider>;
}

function InformeClasico(props: { nuevo: boolean }) {
  const { nuevo } = props;
  const { partido, cargado } = usePartido();
  useIdioma();     // re-renderiza al cambiar de idioma

  // Al llegar con ?imprimir=1 (desde el botón del resumen) se abre solo el
  // diálogo. Con un respiro para que la página esté pintada: si no, en el
  // iPad sale a medias.
  useEffect(() => {
    if (!cargado || !partido) return;
    if (typeof window === "undefined") return;
    if (!new URLSearchParams(window.location.search).has("imprimir")) return;
    const id = window.setTimeout(() => window.print(), 900);
    return () => window.clearTimeout(id);
  }, [cargado, partido]);

  if (!cargado) return <main className="p-6 text-zinc-400">{t("inf_cargando")}</main>;

  const inf = partido ? construirInforme(partido, { nombreCorto: NOMBRE_CORTO_TC, roster: ROSTER }) : null;
  if (!inf) {
    return (
      <main className="p-6 text-zinc-300">
        <p>{t("inf_sin_partido")}</p>
        <Link href="/" className="underline" style={{ color: MARCA_INFORME.color }}>
          {t("inf_volver")}
        </Link>
      </main>
    );
  }

  const c = inf.cabecera;
  // El mismo informe, parte a parte (solo si se jugó más de una).
  const infPartes: Informe[] = partido && c.partesJugadas.length > 1
    ? c.partesJugadas.map((pt) => construirInforme(partido, { nombreCorto: NOMBRE_CORTO_TC, roster: ROSTER }, pt)!)
    : [];
  const hayPartes = infPartes.length > 1;
  /** Una cifra en cada parte (o null si no hay partes). */
  const enPartes = <T,>(f: (i: Informe) => T): T[] | null => (hayPartes ? infPartes.map(f) : null);
  /** La fila de un jugador (o portero) en cada parte, por su nombre. */
  const filaEn = (i: Informe, nombre: string) =>
    [...i.jugadores, ...i.porteros].find((x) => x.nombre === nombre);
  const jp = (nombre: string, f: (x: FilaJugador) => React.ReactNode) =>
    enPartes((i) => { const x = filaEn(i, nombre); return x ? f(x) : 0; });
  const masMenosTxt = (v: number) => (v > 0 ? `+${v}` : v);
  const situaciones = partido ? disparosPorSituacion(partido, porterosDelRoster(partido), dorsalesDelRoster()) : null;
  const totalDivididos = (inf.nosotros.divididosGanados ?? 0)
    + (inf.nosotros.divididosPerdidos ?? 0);
  const local = c.local;
  const izq = local ? c.nosotros : c.rival;
  const der = local ? c.rival : c.nosotros;
  const golIzq = local ? c.gf : c.gc;
  const golDer = local ? c.gc : c.gf;

  // ── Aspecto nuevo: los goles y los mapas como en el PDF del club ─────────
  const porterosSet = new Set(inf.porteros.map((x) => x.nombre));
  const golesNuevo: GolNuevo[] = nuevo ? inf.goles.map((g) => {
    const [a, b] = g.marcador.split("-").map((x) => Number(x) || 0);
    return {
      seg: g.seg, nuestro: g.nuestro, nos: a, rival: b,
      goleador: g.goleador, asistente: g.asistente ?? "",
      situacion: g.accion ?? "", situacionOriginal: g.accion ?? "",
      portero: g.quinteto.find((x) => porterosSet.has(x)) ?? "",
      enPista: g.quinteto.filter((x) => !porterosSet.has(x)),
    };
  }) : [];
  const mapasNuevo = nuevo && partido ? contarMapas(partido.eventos ?? []) : null;
  const rivalBonito = nombreBonito(c.rival);

  return (
    // La clase `informe` es la que engancha el CSS de impresión de globals.css.
    // Sin ella, el ancho de lectura de pantalla (820px) se llevaba las tablas
    // anchas fuera del papel: la última columna salía cortada.
    <main className={`informe mx-auto max-w-[820px] bg-white p-5 text-zinc-900 print:p-0${nuevo ? " inf-n" : ""}`}>
      {nuevo && <style dangerouslySetInnerHTML={{ __html: CSS_NUEVO }} />}
      {/* Botonera: fuera del papel */}
      <div className="mb-4 flex gap-2 print:hidden">
        <Link href="/resumen" className="rounded-lg bg-zinc-800 px-4 py-2 text-sm text-white">
          ← {t("inf_volver")}
        </Link>
        <button onClick={() => window.print()}
                className="rounded-lg px-4 py-2 text-sm font-bold text-white"
                style={{ backgroundColor: MARCA_INFORME.color }}>
          {nuevo
            ? <span className="inline-flex items-center gap-1.5"><Icono nombre="doc" /> {t("inf_guardar_pdf")}</span>
            : <>📄 {t("inf_guardar_pdf")}</>}
        </button>
      </div>
      <div className="mb-4 rounded-lg border border-amber-400 bg-amber-50 p-3 text-xs text-amber-900 print:hidden">
        {t("inf_aviso_imprimir")}
      </div>

      {/* ── Cabecera ─────────────────────────────────────────────────── */}
      <header className="mb-5 border-b-2 pb-3" style={{ borderColor: MARCA_INFORME.color }}>
        <div className="flex items-start justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-500">
              {MARCA_INFORME.nombre} · {t("inf_titulo")}
            </p>
            <h1 className="mt-1 text-2xl font-black tracking-tight">
              {izq} <span style={{ color: MARCA_INFORME.color }}>{golIzq} - {golDer}</span> {der}
            </h1>
            <p className="mt-1 text-[10px] text-zinc-600">
              {[c.fecha, c.hora, c.competicion, c.lugar,
                local ? t("inf_local") : t("inf_visitante"),
                c.partidoId,
                c.modo === "video" ? t("inf_con_video") : t("inf_en_directo")]
                .filter(Boolean).join(" · ")}
            </p>
          </div>
          {MARCA_INFORME.escudo && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={MARCA_INFORME.escudo} alt={MARCA_INFORME.nombre}
                 className="ml-4 h-12 w-auto object-contain" />
          )}
        </div>
      </header>

      <Kpis inf={inf} partes={infPartes} />
      {hayPartes && (
        <p className="-mt-3 mb-3 text-[8px] text-zinc-500">
          {t("inf_leyenda_partes", { partes: c.partesJugadas.join(" · ") })}
        </p>
      )}

      {/* Quinteto inicial: lo primero que mira cualquiera que no vio el partido */}
      {inf.titulares.portero && (
        <p className="mb-4 text-[10px] text-zinc-600">
          <span className="font-bold uppercase tracking-wide text-zinc-500">
            {t("inf_titulares")}:
          </span>{" "}
          {[inf.titulares.portero, ...inf.titulares.campo].join(" · ")}
        </p>
      )}

      {/* ── 1 · Goles ─────────────────────────────────────────────────── */}
      {nuevo ? (
        <Seccion titulo={t("inf_sec_goles")} ico="inf_sec_goles" partible>
          {inf.goles.length === 0
            ? <p className="text-[10px] text-zinc-500">{t("inf_sin_goles")}</p>
            : (
              <GolesNuevo goles={golesNuevo} nos={c.nosotros} rival={rivalBonito}
                          inicio2T={inf.inicios["2T"] || 1200}
                          cortes={cortesDePartes(inf.inicios, c.partesJugadas)}
                          fin={finEje(golesNuevo, c.duracionTotal)}
                          colorNos={MARCA_INFORME.color} colorRival={MARCA_INFORME.colorRival} />
            )}
        </Seccion>
      ) : (
      <Seccion titulo={t("inf_sec_goles")} ico="inf_sec_goles">
        {inf.goles.length === 0
          ? <p className="text-[10px] text-zinc-500">{t("inf_sin_goles")}</p>
          : (
            <div className="space-y-[3px]">
              {inf.goles.map((g, i) => (
                <div key={i} className="flex items-baseline gap-2 border-b border-zinc-100 py-[3px] text-[10px]">
                  <span className="w-14 font-mono font-bold tabular-nums">{g.minuto}</span>
                  <span className="w-6 text-zinc-500">{g.parte}</span>
                  <span className="w-10 font-mono font-bold tabular-nums">{g.marcador}</span>
                  <span className="font-bold"
                        style={{ color: g.nuestro ? MARCA_INFORME.color : "#b91c1c" }}>
                    {g.nuestro ? c.nosotros : c.rival}
                  </span>
                  {g.goleador && <span className="font-semibold">{g.goleador}</span>}
                  {g.asistente && (
                    <span className="text-zinc-500">({t("inf_asist")} {g.asistente})</span>
                  )}
                  {g.accion && <span className="text-zinc-600">· {g.accion}</span>}
                  {g.quinteto.length > 0 && (
                    <span className="ml-auto text-[8.5px] text-zinc-400">
                      {g.quinteto.join(" · ")}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
      </Seccion>
      )}

      {/* ── 2 · Estadísticas de equipo ────────────────────────────────── */}
      <Seccion titulo={t("inf_sec_equipo")} ico="inf_sec_equipo">
        <div className="mb-1 flex items-center gap-2 text-[9px] font-bold uppercase tracking-wide">
          <span className="w-7 text-right" style={{ color: MARCA_INFORME.color }}>
            {c.nosotros}
          </span>
          <span className="flex-1" />
          <span className="w-7 text-zinc-500">{c.rival}</span>
          <span className="w-36" />
        </div>
        <Comparativa filas={([
          [t("inf_disparos"), "disparos"],
          [t("inf_a_puerta"), "aPuerta"],
          [t("inf_fuera"), "fuera"],
          [t("inf_palo"), "palo"],
          [t("inf_bloqueados"), "bloqueados"],
          [t("inf_faltas"), "faltas"],
          [t("inf_amarillas"), "amarillas"],
          [t("inf_tm"), "tiemposMuerto"],
        ] as [string, keyof Informe["nosotros"]][]).map(([etiqueta, k]) => ({
          etiqueta,
          a: inf.nosotros[k] as number, b: inf.rival[k] as number,
          pa: enPartes((i) => (i.nosotros[k] as number) ?? 0) ?? undefined,
          pb: enPartes((i) => (i.rival[k] as number) ?? 0) ?? undefined,
        }))} />
        <div className="mt-2 grid grid-cols-4 gap-2 text-[10px]">
          {(() => {
            const divi = (i: Informe) => `${i.nosotros.divididosGanados ?? 0}/${
              (i.nosotros.divididosGanados ?? 0) + (i.nosotros.divididosPerdidos ?? 0)}`;
            const cajas: [string, (i: Informe) => string][] = [
              [t("inf_robos"), (i) => String(i.nosotros.robos ?? 0)],
              [t("inf_cortes"), (i) => String(i.nosotros.cortes ?? 0)],
              [t("inf_perdidas"), (i) => String(i.nosotros.perdidas ?? 0)],
              // Los divididos solo se cuentan revisando el vídeo: si nadie los
              // contó, la caja no se pinta en vez de enseñar un 0/0 que parece
              // que se pierden todos.
              ...(totalDivididos > 0 ? [[t("inf_divididos"), divi] as [string, (i: Informe) => string]] : []),
            ];
            return cajas.map(([k, f], i) => (
              <div key={i} className="rounded border border-zinc-200 px-2 py-1">
                <div className="text-[8px] uppercase tracking-wide text-zinc-500">{k}</div>
                <div className="text-sm font-bold tabular-nums">
                  {f(inf)}
                  {hayPartes && (
                    <span className="ml-1.5 text-[8px] font-normal text-zinc-400">
                      ({infPartes.map(f).join(" · ")})
                    </span>
                  )}
                </div>
              </div>
            ));
          })()}
        </div>
      </Seccion>

      {/* ── Disparos por situación (24/11/2026): portero-jugador nuestro y
          suyo, y con uno menos / uno más por expulsión. Partido sin ninguna
          de esas situaciones → no sale. ───────────────────────────────── */}
      {situaciones && (
        <Seccion titulo={t("inf_sec_situaciones")} corta ico="inf_sec_situaciones">
          <TablaSituaciones cuadro={situaciones} nos={c.nosotros} rival={c.rival}
                            color={MARCA_INFORME.color} />
        </Seccion>
      )}

      {/* ── Valoración del partido ────────────────────────────────────── */}
      {inf.valoraciones.length > 0 && (
        <Seccion titulo={t("inf_sec_valoracion")} ico="inf_sec_valoracion">
          <Tabla
            alinearDerecha={2}
            cols={["", t("inf_jugador"), t("inf_min"), t("inf_val"),
                   t("inf_val_40"), t("inf_val_video")]}
            filas={inf.valoraciones.map((v) => [
              v.dorsal, v.nombre + (v.portero ? " (P)" : ""),
              <CP key="m" v={mmss(v.segundos)} partes={jp(v.nombre, (x) => mmss(x.segundos))} />,
              <CP key="p" v={<Puntos v={v.puntos} fuerte />} vacioSiCero={false}
                  partes={enPartes((i) => {
                    const x = i.valoraciones.find((y) => y.nombre === v.nombre);
                    return x ? x.puntos.toFixed(1).replace(".", ",") : "—";
                  })} />,
              v.por40 === null ? "" : <Puntos key="r" v={v.por40} />,
              inf.hayVideo && v.puntosVideo
                ? <Puntos key="v" v={v.puntosVideo} /> : "",
            ])}
            nota={inf.hayVideo ? t("inf_nota_val") : t("inf_nota_val_directo")}
          />
        </Seccion>
      )}

      {/* ── 3 · Jugadores de campo ────────────────────────────────────── */}
      <Seccion titulo={`${t("inf_sec_jugadores")} (${c.partesJugadas.join(" · ")})`} ico="inf_sec_jugadores">
        <Tabla
          cols={["Nº", t("inf_jugador"), t("inf_min"),
                 nuevo ? <Icono key="g" nombre="gol" /> : "⚽", t("inf_asist_col"),
                 t("inf_disp"), t("inf_pta"), t("inf_robos"), t("inf_cortes"),
                 t("inf_perd"), ...(totalDivididos > 0 ? [t("inf_bd")] : []),
                 t("inf_faltas"), "±"]}
          filas={inf.jugadores.map((j) => {
            const cp = (k: keyof FilaJugador) =>
              <CP key={k} v={j[k] as number} partes={jp(j.nombre, (x) => x[k] as number)} />;
            const divi = (x: FilaJugador) => `${x.divididosGanados}/${x.divididosGanados + x.divididosPerdidos}`;
            return [
              j.dorsal, j.nombre,
              <CP key="m" v={mmss(j.segundos)} partes={jp(j.nombre, (x) => mmss(x.segundos))} />,
              cp("goles"), cp("asistencias"),
              cp("disparos"), cp("aPuerta"), cp("robos"), cp("cortes"), cp("perdidas"),
              ...(totalDivididos > 0
                ? [<CP key="bd" v={divi(j)} partes={jp(j.nombre, divi)} />]
                : []),
              cp("faltas"),
              <CP key="pm" v={masMenosTxt(j.masMenos)} vacioSiCero={j.gfPista + j.gcPista === 0}
                  partes={jp(j.nombre, (x) => masMenosTxt(x.masMenos))} />,
            ];
          })}
          nota={t("inf_nota_masmenos")}
        />
      </Seccion>

      {/* ── 4 · Porteros ──────────────────────────────────────────────── */}
      {inf.porteros.length > 0 && (
        <Seccion titulo={t("inf_sec_porteros")} corta ico="inf_sec_porteros">
          <Tabla
            cols={["Nº", t("inf_portero"), t("inf_min"), t("inf_paradas"),
                   t("inf_encajados"), t("inf_pct_parada")]}
            filas={inf.porteros.map((p) => {
              const pct = (x: FilaJugador) => (x.pctParada === null ? "—" : `${x.pctParada}%`);
              return [
                p.dorsal, p.nombre,
                <CP key="m" v={mmss(p.segundos)} partes={jp(p.nombre, (x) => mmss(x.segundos))} />,
                <CP key="pa" v={p.paradas} partes={jp(p.nombre, (x) => x.paradas)} />,
                <CP key="ge" v={p.golesEncajados} partes={jp(p.nombre, (x) => x.golesEncajados)} />,
                <CP key="pc" v={pct(p)} vacioSiCero={false} partes={jp(p.nombre, pct)} />,
              ];
            })}
          />
        </Seccion>
      )}

      {/* ── 5 · Cronograma de rotaciones ──────────────────────────────── */}
      {inf.tramos.length > 1 && (
        <Seccion titulo={t("inf_sec_cronograma")} ico="inf_sec_cronograma">
          <Cronograma inf={inf} marcas={partido ? marcasLineaTiempo(partido) : []} situaciones={situaciones} />
          <p className="mt-1 text-[8px] text-zinc-500">{t("inf_nota_cronograma")}</p>
        </Seccion>
      )}

      {/* ── Rotaciones individuales: cuándo entró y salió cada uno ────── */}
      {inf.rotaciones.some((r) => r.tramos.length > 1) && (
        <Seccion titulo={t("inf_sec_rotaciones")} ico="inf_sec_rotaciones">
          {/* Lo principal es lo que DURA cada turno (Arkaitz, 30/11/2026);
              el minuto de la parte en que entró va debajo, en pequeño. Un
              turno que cruza el descanso son dos. */}
          <Tabla
            alinearDerecha={2 + c.partesJugadas.length}
            cols={["", t("inf_jugador"), ...c.partesJugadas.map((p) => t("inf_turnos_parte", { parte: p })),
                   t("inf_veces"), t("inf_turno_medio"), t("inf_min")]}
            filas={inf.rotaciones.map((r) => {
              const turnos = turnosDeRotacion(r.tramos, inf);
              // Un «turno» de unos segundos casi siempre es un cambio apuntado
              // y corregido al momento: se enseña en gris y no cuenta para
              // las veces ni para el turno medio.
              const buenos = turnos.filter((x) => x.dura >= TURNO_MINIMO_SEG);
              const medio = buenos.length ? buenos.reduce((a2, x) => a2 + x.dura, 0) / buenos.length : 0;
              return [
                r.dorsal, r.nombre,
                ...c.partesJugadas.map((p) => (
                  <span key={p} className="flex flex-wrap gap-x-2 gap-y-0.5">
                    {turnos.filter((x) => x.parte === p).map((x, i) => (
                      <span key={i} className="inline-flex flex-col items-center leading-[1.05]">
                        <span className={x.dura >= TURNO_MINIMO_SEG ? "font-bold tabular-nums" : "tabular-nums text-zinc-400"}>
                          {mmss(x.dura)}
                        </span>
                        <span className="text-[6.5px] text-zinc-400 tabular-nums">{mmss(x.entra)}</span>
                      </span>
                    ))}
                  </span>
                )),
                buenos.length,
                mmss(medio),
                <CP key="m" v={mmss(r.segundos)} partes={jp(r.nombre, (x) => mmss(x.segundos))} />,
              ];
            })}
            nota={t("inf_nota_rotaciones")}
          />
        </Seccion>
      )}

      {/* ── 6 · Quintetos ─────────────────────────────────────────────── */}
      {inf.quintetos.length > 0 && (
        <Seccion titulo={t("inf_sec_quintetos")} ico="inf_sec_quintetos">
          <Tabla
            alinearDerecha={1}
            cols={[t("inf_quinteto"), t("inf_min"), t("inf_gf"), t("inf_gc"), "±"]}
            filas={inf.quintetos.slice(0, 10).map((q) => {
              const clave = q.jugadores.join("|");
              const en = <K,>(f: (x: Informe["quintetos"][number]) => K, cero: K) =>
                enPartes((i) => { const x = i.quintetos.find((y) => y.jugadores.join("|") === clave); return x ? f(x) : cero; });
              return [
                q.jugadores.join(" · "),
                <CP key="m" v={mmss(q.segundos)} partes={en((x) => mmss(x.segundos), "0:00")} />,
                <CP key="gf" v={q.gf} partes={en((x) => x.gf, 0)} />,
                <CP key="gc" v={q.gc} partes={en((x) => x.gc, 0)} />,
                <CP key="pm" v={masMenosTxt(q.masMenos)} vacioSiCero={q.gf + q.gc === 0}
                    partes={en((x) => masMenosTxt(x.masMenos), 0)} />,
              ];
            })}
            nota={t("inf_nota_quintetos")}
          />
        </Seccion>
      )}

      {/* ── Cuartetos: los cuatro de campo, sin el portero ────────────── */}
      {inf.cuartetos.length > 1 && (
        <Seccion titulo={t("inf_sec_cuartetos")} ico="inf_sec_cuartetos">
          <Tabla
            alinearDerecha={1}
            cols={[t("inf_cuarteto"), t("inf_min"), t("inf_gf"), t("inf_gc"), "±"]}
            filas={inf.cuartetos.slice(0, 10).map((q) => {
              const clave = q.jugadores.join("|");
              const en = <K,>(f: (x: Informe["cuartetos"][number]) => K, cero: K) =>
                enPartes((i) => { const x = i.cuartetos.find((y) => y.jugadores.join("|") === clave); return x ? f(x) : cero; });
              return [
                q.jugadores.join(" · "),
                <CP key="m" v={mmss(q.segundos)} partes={en((x) => mmss(x.segundos), "0:00")} />,
                <CP key="gf" v={q.gf} partes={en((x) => x.gf, 0)} />,
                <CP key="gc" v={q.gc} partes={en((x) => x.gc, 0)} />,
                <CP key="pm" v={masMenosTxt(q.masMenos)} vacioSiCero={q.gf + q.gc === 0}
                    partes={en((x) => masMenosTxt(x.masMenos), 0)} />,
              ];
            })}
            nota={t("inf_nota_cuartetos")}
          />
        </Seccion>
      )}

      {/* ── 7 · Goles por tipo de jugada ──────────────────────────────── */}
      {inf.golesPorJugada.length > 0 && (
        <Seccion titulo={t("inf_sec_jugadas")} corta ico="inf_sec_jugadas">
          <Tabla
            alinearDerecha={1}
            cols={[t("inf_jugada"), c.nosotros, c.rival]}
            filas={inf.golesPorJugada.map((g) => {
              const en = (f: (x: { nuestros: number; rival: number }) => number) =>
                enPartes((i) => { const x = i.golesPorJugada.find((y) => y.jugada === g.jugada); return x ? f(x) : 0; });
              return [g.jugada,
                <CP key="n" v={g.nuestros} partes={en((x) => x.nuestros)} />,
                <CP key="r" v={g.rival} partes={en((x) => x.rival)} />];
            })}
          />
        </Seccion>
      )}

      {/* ── Cuándo se marcaron los goles ──────────────────────────────── */}
      {/* (con el aspecto nuevo lo cuenta «el marcador a lo largo del partido») */}
      {!nuevo && inf.goles.length > 0 && (
        <Seccion titulo={t("inf_sec_tramos")} corta ico="inf_sec_tramos">
          <GolesTramo tramos={inf.golesPorTramo} />
          <p className="mt-1 text-[8px] text-zinc-500">{t("inf_nota_tramos")}</p>
        </Seccion>
      )}

      {/* ── Tanda de penaltis, solo si se llegó a tirar ────────────────── */}
      {inf.tanda && (
        <Seccion titulo={`${t("inf_sec_tanda")} · ${inf.tanda.marcador.inter} - ${inf.tanda.marcador.rival}`} ico="inf_sec_tanda">
          <Tabla
            alinearDerecha={4}
            cols={["#", t("inf_equipo"), t("inf_tirador"), t("inf_portero"),
                   t("inf_resultado")]}
            filas={inf.tanda.tiros.map((x) => [
              String(x.orden), x.nuestro ? c.nosotros : c.rival,
              x.tirador ?? "", x.portero ?? "", x.resultado,
            ])}
          />
        </Seccion>
      )}

      {/* ── 8 · Mapas de zona ─────────────────────────────────────────── */}
      {nuevo && mapasNuevo?.hayDatos && (
        <Seccion titulo={t("inf_sec_zonas")} ico="inf_sec_zonas" partible>
          <MapasNuevo nos={mapasNuevo.nos} rival={mapasNuevo.rival}
                      nombreNos={c.nosotros} nombreRival={rivalBonito}
                      colorNos={MARCA_INFORME.color} colorRival={MARCA_INFORME.colorRival} />
        </Seccion>
      )}
      {!nuevo && (Object.keys(inf.zonasPorteria).length > 0
        || Object.keys(inf.zonasCampo).length > 0) && (
        <Seccion titulo={t("inf_sec_zonas")} ico="inf_sec_zonas">
          <div className="grid grid-cols-2 gap-4">
            <CampoMapa zonas={inf.zonasCampo} titulo={t("inf_z_campo_favor")}
                       color={MARCA_INFORME.color} direccion={inf.direccion1T} />
            {/* ESPEJADO, y no por gusto: el crono guarda la zona del disparo
                del rival desde SU ataque (zonas A). Pintado en nuestro sentido,
                sus tiros salían pegados a la portería contraria — los números
                eran correctos y el mapa, mentira. */}
            <CampoMapa zonas={inf.zonasCampoRival} titulo={t("inf_z_campo_contra")}
                       color={MARCA_INFORME.colorRival}
                       direccion={inf.direccion1T === "der" ? "izq" : "der"} />
          </div>
          <p className="mt-1 text-[8px] text-zinc-500">{t("inf_nota_campo")}</p>
          <div className="mt-3 grid grid-cols-2 gap-4">
            <Porteria cuadrantes={inf.zonasPorteria} titulo={t("inf_z_porteria_favor")}
                      color={MARCA_INFORME.color} />
            <Porteria cuadrantes={inf.zonasPorteriaRival} titulo={t("inf_z_porteria_contra")}
                      color={MARCA_INFORME.colorRival} />
          </div>
        </Seccion>
      )}

      {/* ── Dónde se recupera y dónde se pierde ───────────────────────── */}
      {(Object.keys(inf.zonasRecuperaciones).length > 0
        || Object.keys(inf.zonasPerdidas).length > 0
        || Object.keys(inf.zonasFaltas).length > 0) && (
        <Seccion titulo={t("inf_sec_mapas_juego")} ico="inf_sec_mapas_juego">
          <div className="grid grid-cols-3 gap-3">
            <CampoMapa zonas={inf.zonasRecuperaciones} titulo={t("inf_m_recuperaciones")}
                       color={MARCA_INFORME.color} direccion={inf.direccion1T} />
            <CampoMapa zonas={inf.zonasPerdidas} titulo={t("inf_m_perdidas")}
                       color={MARCA_INFORME.colorRival} direccion={inf.direccion1T} />
            <CampoMapa zonas={inf.zonasFaltas} titulo={t("inf_m_faltas")}
                       color={MARCA_INFORME.colorAcento} direccion={inf.direccion1T} />
          </div>
          <p className="mt-1 text-[8px] text-zinc-500">{t("inf_nota_mapas_juego")}</p>
        </Seccion>
      )}

      {/* ── 9 · Métricas de vídeo ─────────────────────────────────────── */}
      {inf.hayVideo && (
        <Seccion titulo={t("inf_sec_video")} ico="inf_sec_video">
          <TablaVideo jugadores={inf.jugadores} partes={infPartes} />
          {inf.porteros.some((p) => Object.keys(p.video).length > 0) && (
            <div className="mt-3">
              <p className="mb-1 text-[9px] uppercase tracking-wide text-zinc-500">
                {t("inf_video_porteros")}
              </p>
              <Tabla
                cols={["Nº", t("inf_portero"), t("inf_saques"), t("inf_achiques"),
                       t("inf_cob_balon"), t("inf_cob_hombre"), t("inf_pases"),
                       t("inf_anticipacion"), t("inf_pase_gol")]}
                filas={inf.porteros
                  .filter((p) => Object.keys(p.video).length > 0)
                  .map((p) => [
                  p.dorsal, p.nombre,
                  `${p.video.saqueB ?? 0}/${(p.video.saqueB ?? 0) + (p.video.saqueM ?? 0)}`,
                  p.video.achique ?? 0,
                  `${p.video.cobBR ?? 0}+${p.video.cobBN ?? 0}`,
                  `${p.video.cobMR ?? 0}+${p.video.cobMN ?? 0}`,
                  `${p.video.paseB ?? 0}/${(p.video.paseB ?? 0) + (p.video.paseM ?? 0)}`,
                  `${p.video.antB ?? 0}/${(p.video.antB ?? 0) + (p.video.antM ?? 0)}`,
                  p.video.paseGol ?? 0,
                ])}
              />
            </div>
          )}
        </Seccion>
      )}

      {/* ── 10 · Penaltis, tiempos muertos y tarjetas ─────────────────── */}
      {(inf.penaltis.length > 0 || inf.tarjetas.length > 0) && (
        <Seccion titulo={t("inf_sec_otros")} corta ico="inf_sec_otros">
          <div className="grid grid-cols-2 gap-4 text-[10px]">
            <div>
              {inf.penaltis.length > 0 && (
                <>
                  <p className="mb-1 text-[9px] uppercase tracking-wide text-zinc-500">
                    {t("inf_penaltis")}
                  </p>
                  {inf.penaltis.map((p, i) => (
                    <div key={i} className="border-b border-zinc-100 py-[2px]">
                      <span className="font-mono font-bold">{p.minuto}</span>{" "}
                      <span className="text-zinc-500">{p.parte}</span>{" "}
                      {p.tipo} · {p.nuestro ? c.nosotros : c.rival}
                      {p.tirador ? ` — ${p.tirador}` : ""} · {p.resultado}
                    </div>
                  ))}
                </>
              )}
            </div>
            <div>
              {inf.tarjetas.length > 0 && (
                <>
                  <p className="mb-1 text-[9px] uppercase tracking-wide text-zinc-500">
                    {t("inf_tarjetas")}
                  </p>
                  {inf.tarjetas.map((tj, i) => (
                    <div key={i} className="border-b border-zinc-100 py-[2px]">
                      <span className="font-mono font-bold">{tj.minuto}</span>{" "}
                      <span className="text-zinc-500">{tj.parte}</span>{" "}
                      {nuevo ? <Tarjeta roja={tj.roja} /> : (tj.roja ? "🟥" : "🟨")} {tj.nuestro ? c.nosotros : c.rival}
                      {tj.jugador ? ` — ${tj.jugador}` : ""}
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>
        </Seccion>
      )}

      <footer className="mt-6 flex items-baseline justify-between gap-3 border-t border-zinc-200 pt-2 text-[8px] text-zinc-500">
        <span>{MARCA_INFORME.pie}</span>
        <span>{MARCA_INFORME.origen}</span>
      </footer>
    </main>
  );
}

/** Tabla de duelos y 1x1 de los jugadores de campo. Solo se pinta si hay
 *  partido revisado con vídeo: en directo no da tiempo a contar esto y una
 *  tabla a cero diría que lo hacen fatal, cuando dice que nadie lo contó. */
function TablaVideo(props: { jugadores: FilaJugador[]; partes?: Informe[] }) {
  const con = props.jugadores.filter((j) => Object.keys(j.video).length > 0);
  if (!con.length) return null;
  const parTxt = (g?: number, p?: number) => {
    const total = (g ?? 0) + (p ?? 0);
    return total ? `${g ?? 0}/${total}` : "";
  };
  const partes = props.partes && props.partes.length > 1 ? props.partes : null;
  // Cada celda: la del partido y, debajo, la de cada parte (como en las demás tablas).
  let jActual: FilaJugador | null = null;
  const enP = (f: (v: Partial<FilaJugador["video"]>) => string | number) => (partes && jActual
    ? partes.map((i) => {
        const x = i.jugadores.find((y) => y.nombre === jActual!.nombre);
        return x ? (f(x.video) || 0) : 0;
      })
    : null);
  const par = (g?: number, p?: number, k1?: keyof FilaJugador["video"], k2?: keyof FilaJugador["video"]) =>
    <CP v={parTxt(g, p)} partes={k1 && k2 ? enP((v) => parTxt(v[k1] as number, v[k2] as number)) : null} />;
  return (
    <Tabla
      cols={["Nº", t("inf_jugador"), t("inf_duelo_c"), t("inf_duelo_p"),
             t("inf_1x1_atq"), t("inf_1x1_def"), t("inf_anticipacion"), t("inf_pase_gol"),
             t("inf_ult_cob"), t("inf_corte_conex"), t("inf_conex_pivot"), t("inf_recibe_pivot")]}
      filas={con.map((j) => {
        jActual = j;
        const uno = (k: keyof FilaJugador["video"]) =>
          <CP v={(j.video[k] as number) ?? 0} partes={enP((v) => (v[k] as number) ?? 0)} />;
        return [
          j.dorsal, j.nombre,
          par(j.video.duelC_g, j.video.duelC_p, "duelC_g", "duelC_p"),
          par(j.video.duelP_g, j.video.duelP_p, "duelP_g", "duelP_p"),
          par(j.video.unoAtq_g, j.video.unoAtq_p, "unoAtq_g", "unoAtq_p"),
          par(j.video.unoDef_g, j.video.unoDef_p, "unoDef_g", "unoDef_p"),
          par(j.video.antB, j.video.antM, "antB", "antM"),
          uno("paseGol"), uno("ultCob"), uno("corteConex"), uno("conexPivot"), uno("recibePivot"),
        ];
      })}
      nota={t("inf_nota_video")}
    />
  );
}
