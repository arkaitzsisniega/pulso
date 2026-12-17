"use client";

/**
 * HojaTiradores.tsx — El botón «Tiradores» de la pantalla del partido
 * (17/12/2026, solo el crono del Inter) y la hoja a pantalla completa.
 *
 * Un toque en el botón enseña la hoja del rival de ESTE partido, sobre todo lo
 * demás. Si no hay una segura (el nombre del rival tecleado en el crono no
 * coincide con el de la hoja) pero SÍ hay hojas guardadas, el botón abre una
 * lista para elegir (la más reciente arriba): nunca se queda muerto en el
 * partido. Sin ninguna hoja, dice «sin hoja».
 *
 * SE CIERRA SOLO con el botón grande «Volver». Ningún otro toque cierra, y
 * ningún toque de la capa llega al crono de debajo (stopPropagation); tras
 * abrir y tras cerrar queda un escudo transparente de ESCUDO_MS (lib/hojaTiradores.ts).
 *
 * NO TOCA EL PARTIDO: el estado vive solo aquí; no importa el store ni la base
 * de partidos, no pausa ni arranca nada. El cronómetro corre por detrás (capa en
 * un portal, no una pantalla nueva).
 *
 * SIN RED: la imagen sale de IndexedDB (`hojaTiradoresAlmacen`). Se baja cuando
 * hay red (servidor.ts → `traerHojas`, que avisa con EVENTO_HOJAS).
 */
import { useCallback, useEffect, useState, type SyntheticEvent } from "react";
import { createPortal } from "react-dom";
import { HOJA_TIRADORES_ACTIVA } from "@/lib/clientes";
import {
  elegirHoja, ordenadas, abrirCapa, cerrarCapa, capaPresente, CAPA_CERRADA, ESCUDO_MS,
  type HojaGuardada, type EstadoCapa,
} from "@/lib/hojaTiradores";
import { almacenHojas } from "@/lib/hojaTiradoresAlmacen";
import { traerHojas, EVENTO_HOJAS } from "@/lib/servidor";

interface Props {
  partidoId: string;
  rival: string;
  /** AAAA-MM-DD del partido. */
  fecha?: string;
  /** Con «solo mirar» la barra de herramientas está inerte: el botón va suelto, fuera de ella. */
  flotante?: boolean;
}

/** Solo existe en el crono del Inter: en los demás devuelve null sin más. */
export function BotonTiradores(props: Props) {
  return HOJA_TIRADORES_ACTIVA ? <BotonInterno {...props} /> : null;
}

const parar = (e: SyntheticEvent) => { e.stopPropagation(); };
const pararYAnular = (e: SyntheticEvent) => { e.stopPropagation(); e.preventDefault(); };
const TOQUES = {
  onClick: pararYAnular, onPointerDown: parar, onPointerUp: parar, onMouseDown: parar,
  // onTouchEnd SOLO para la propagación: con preventDefault, iPadOS no genera el
  // «click» y los botones de dentro (las hojas, «Volver») no respondían (17/12).
  onTouchStart: parar, onTouchEnd: parar, onContextMenu: pararYAnular,
} as const;

function BotonInterno({ partidoId, rival, fecha, flotante }: Props) {
  const [todas, setTodas] = useState<HojaGuardada[] | undefined>(undefined);
  // La hoja que se está viendo es una COPIA: una descarga nueva por detrás ni la
  // cambia ni la cierra, y si desaparece del iPad no se reabre sola.
  const [viendo, setViendo] = useState<HojaGuardada | null>(null);
  const [lista, setLista] = useState(false);
  const [capa, setCapa] = useState<EstadoCapa>(CAPA_CERRADA);
  const [, otraVuelta] = useState(0);

  const leer = useCallback(async (): Promise<HojaGuardada[]> => {
    try { const t = await almacenHojas.todas(); setTodas(t); return t; }
    catch { setTodas([]); return []; }
  }, []);

  useEffect(() => {
    let vivo = true;
    void leer();
    const bajar = () => { void traerHojas().then((r) => { if (vivo && r && r.bajadas + r.borradas > 0) void leer(); }); };
    const alVer = () => { if (document.visibilityState === "visible") { bajar(); void leer(); } };
    const alCambiar = () => { void leer(); };
    bajar();
    window.addEventListener("online", bajar);
    window.addEventListener(EVENTO_HOJAS, alCambiar);
    document.addEventListener("visibilitychange", alVer);
    return () => {
      vivo = false;
      window.removeEventListener("online", bajar);
      window.removeEventListener(EVENTO_HOJAS, alCambiar);
      document.removeEventListener("visibilitychange", alVer);
    };
  }, [leer]);

  // Cuando termina el escudo hay que volver a pintar para quitarlo.
  useEffect(() => {
    const falta = capa.bloqueadaHasta - Date.now();
    if (falta <= 0) return;
    const id = window.setTimeout(() => otraVuelta((n) => n + 1), falta + 20);
    return () => window.clearTimeout(id);
  }, [capa]);

  const abrir = (h: HojaGuardada) => { setViendo(h); setLista(false); setCapa(abrirCapa(Date.now())); };

  const alPulsar = async () => {
    const t = await leer();                       // lo último que hay en el iPad
    if (!t.length) return;                         // «sin hoja»: no hay nada que abrir
    const segura = elegirHoja(t, { partido_id: partidoId, rival, fecha });
    if (segura) abrir(segura);
    else { setLista(true); setCapa(abrirCapa(Date.now())); }
  };
  const volver = () => {
    const n = cerrarCapa(capa, Date.now());
    if (n === capa) return;                        // aún dentro del escudo de apertura
    setCapa(n); setViendo(null); setLista(false);
  };

  const hay = (todas?.length ?? 0) > 0;
  const estilo = flotante
    ? { position: "fixed" as const, left: 10, bottom: 10, zIndex: 70, padding: "10px 16px", fontSize: 16,
        borderRadius: 10, background: "#18181b", color: "#fafafa", border: "1px solid #52525b" }
    : undefined;
  const presente = capaPresente(capa, Date.now());

  return (
    <>
      <button
        type="button"
        className={flotante ? undefined : "pz-btn pz-tir"}
        style={{ ...(estilo ?? {}), ...(hay || todas === undefined ? {} : { opacity: 0.55 }) }}
        onClick={() => { void alPulsar(); }}
        title={hay ? "Hoja de tiradores del rival" : "No hay hoja de tiradores guardada"}
      >
        {todas !== undefined && !hay ? "sin hoja" : "Tiradores"}
      </button>
      {presente && typeof document !== "undefined" && createPortal(
        <Capa
          viendo={capa.abierta ? viendo : null}
          lista={capa.abierta && lista ? alfabetico(ordenadas(todas ?? [])) : null}
          rival={rival}
          onElegir={abrir}
          onVolver={volver}
        />,
        document.body,
      )}
    </>
  );
}

/** Una por rival (la más reciente, que llega primero) y por orden alfabético. */
function alfabetico<T extends { rival?: string; codigo?: string; clave: string }>(hs: T[]): T[] {
  const vistos = new Set<string>();
  const unicas = hs.filter((h) => {
    const k = (h.rival || h.codigo || h.clave).toLowerCase();
    if (vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
  return unicas.sort((a, b) => (a.rival || a.codigo || a.clave).localeCompare(b.rival || b.codigo || b.clave, "es"));
}

function Capa(p: {
  viendo: HojaGuardada | null; lista: HojaGuardada[] | null; rival: string;
  onElegir: (h: HojaGuardada) => void; onVolver: () => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const datos = p.viendo?.datos;
  useEffect(() => {
    if (!datos) { setUrl(null); return; }
    const u = URL.createObjectURL(new Blob([datos], { type: "image/png" }));
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [datos]);
  const visible = !!p.viendo || !!p.lista;

  return (
    // Con la hoja o la lista: capa blanca. Si solo es el escudo: transparente, pero absorbe los toques.
    <div role={visible ? "dialog" : undefined} aria-label="Hoja de tiradores" {...TOQUES}
      style={{
        position: "fixed", inset: 0, zIndex: 200, touchAction: "none",
        background: visible ? "#fff" : "transparent",
        display: visible ? "flex" : "block", flexDirection: "column",
      }}>
      {visible && (
        // Franja propia arriba (17/12): la barra de hora del iPad y «Volver» ya no tapan la hoja ni su escudo.
        <div style={{
          flex: "none", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12,
          padding: "calc(env(safe-area-inset-top, 0px) + 6px) 16px 6px 20px",
          background: "#0d4a37", color: "#fff",
        }}>
          <div style={{ fontSize: 20, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            Tiradores{p.viendo ? ` · ${p.viendo.rival}` : ""}
          </div>
          <button type="button" onClick={(e) => { e.stopPropagation(); e.preventDefault(); p.onVolver(); }}
            aria-label="Volver al crono"
            style={{
              flex: "none", minWidth: 150, minHeight: 52, padding: "0 26px",
              fontSize: 22, fontWeight: 700, borderRadius: 12, background: "#fff", color: "#0d4a37",
              border: "none",
            }}>
            ← Volver
          </button>
        </div>
      )}
      {p.viendo && url && (
        <div style={{ flex: 1, minHeight: 0, display: "flex", alignItems: "center", justifyContent: "center", padding: 6 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={`Tiradores · ${p.viendo.rival}`} draggable={false}
            style={{ width: "100%", height: "100%", objectFit: "contain", pointerEvents: "none" }} />
        </div>
      )}
      {p.lista && (
        // 17/12/2026 (Arkaitz): todos de un vistazo, sin scroll, solo el nombre y por orden alfabético.
        <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", padding: "12px 20px 16px", color: "#111" }}>
          <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 10 }}>¿De qué rival?</div>
          <div style={{
            flex: 1, minHeight: 0, display: "grid", gap: 10,
            gridTemplateColumns: "repeat(3, 1fr)", gridAutoRows: "1fr",
          }}>
            {p.lista.map((h) => (
              <button key={h.clave} type="button" onClick={(e) => { e.stopPropagation(); p.onElegir(h); }}
                style={{ display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center",
                  padding: "6px 10px", fontSize: 20, fontWeight: 700, borderRadius: 12,
                  border: "1px solid #bbb", background: "#f4f4f5", color: "#0d4a37", minHeight: 0 }}>
                {h.rival || h.codigo || h.clave}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export { ESCUDO_MS };
