"use client";

/**
 * HojaTiradores.tsx — El botón «Tiradores» de la pantalla del partido
 * (17/12/2026, solo el crono del Inter) y la hoja a pantalla completa.
 *
 * Un toque en el botón enseña la hoja del rival de ESTE partido, sobre todo lo
 * demás; un toque en cualquier sitio la cierra y vuelve el crono tal cual.
 *
 * NO TOCA EL PARTIDO: el estado vive solo aquí (`abierta`); no importa el
 * store ni la base de partidos, no pausa ni arranca nada. El cronómetro corre
 * por detrás (es una capa por encima, en un portal, no una pantalla nueva).
 *
 * SIN RED: la imagen sale de IndexedDB (`hojaTiradoresAlmacen`), no del
 * servidor. Se baja cuando hay red (servidor.ts → `traerHojas`). Si para este
 * rival no hay hoja guardada, el botón dice «sin hoja» y no hace nada.
 */
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { HOJA_TIRADORES_ACTIVA } from "@/lib/clientes";
import { elegirHoja, type HojaGuardada } from "@/lib/hojaTiradores";
import { almacenHojas } from "@/lib/hojaTiradoresAlmacen";
import { traerHojas } from "@/lib/servidor";

interface Props { partidoId: string; rival: string }

/** Solo existe en el crono del Inter: en los demás devuelve null sin más. */
export function BotonTiradores(props: Props) {
  return HOJA_TIRADORES_ACTIVA ? <BotonInterno {...props} /> : null;
}

function BotonInterno({ partidoId, rival }: Props) {
  // undefined = mirando · null = no hay hoja de este rival · objeto = hay.
  const [hoja, setHoja] = useState<HojaGuardada | null | undefined>(undefined);
  const [abierta, setAbierta] = useState(false);

  const leer = useCallback(async () => {
    try {
      setHoja(elegirHoja(await almacenHojas.todas(), { partido_id: partidoId, rival }));
    } catch { setHoja(null); }
  }, [partidoId, rival]);

  useEffect(() => {
    let vivo = true;
    void leer();
    // Con red, se pone al día y se vuelve a mirar. Sin red no pasa nada.
    void traerHojas().then((r) => { if (vivo && r && r.bajadas + r.borradas > 0) void leer(); });
    const alVolver = () => { void traerHojas().then((r) => { if (vivo && r && r.bajadas + r.borradas > 0) void leer(); }); };
    window.addEventListener("online", alVolver);
    return () => { vivo = false; window.removeEventListener("online", alVolver); };
  }, [leer]);

  const hay = !!hoja;
  return (
    <>
      <button
        type="button"
        className="pz-btn"
        disabled={!hay}
        style={hay ? undefined : { opacity: 0.55 }}
        onClick={() => { if (hay) setAbierta(true); }}
        title={hoja ? `Hoja de tiradores · ${hoja.rival}` : "No hay hoja de tiradores guardada para este rival"}
      >
        {hoja === undefined ? "Tiradores" : hay ? "Tiradores" : "sin hoja"}
      </button>
      {abierta && hoja && <HojaCompleta hoja={hoja} onCerrar={() => setAbierta(false)} />}
    </>
  );
}

function HojaCompleta({ hoja, onCerrar }: { hoja: HojaGuardada; onCerrar: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const u = URL.createObjectURL(new Blob([hoja.datos], { type: "image/png" }));
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [hoja]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      role="dialog"
      aria-label={`Hoja de tiradores de ${hoja.rival}. Toca para volver al crono.`}
      onClick={onCerrar}
      style={{
        position: "fixed", inset: 0, zIndex: 200, background: "#fff",
        display: "flex", alignItems: "center", justifyContent: "center",
        touchAction: "manipulation",
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url && <img src={url} alt={`Tiradores · ${hoja.rival}`} style={{ width: "100%", height: "100%", objectFit: "contain" }} />}
      <span style={{
        position: "absolute", right: 10, bottom: 8, fontSize: 12, color: "#555",
        background: "rgba(255,255,255,.85)", padding: "2px 8px", borderRadius: 6, pointerEvents: "none",
      }}>Toca para volver</span>
    </div>,
    document.body,
  );
}
