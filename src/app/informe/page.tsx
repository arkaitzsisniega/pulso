"use client";

/**
 * /informe — El informe del partido, para guardarlo como PDF y mandarlo.
 *
 * Por qué existe: el cuerpo técnico del filial no tiene bot ni panel del club,
 * y Arkaitz no quiere ser el intermediario de nadie. Al acabar el partido dan a
 * "Informe PDF", sale el diálogo de imprimir del iPad y lo guardan o lo
 * comparten desde ahí. Sin servidor, sin cuenta y sin pedirle nada a nadie.
 *
 * UN SOLO INFORME PARA TODOS (30/11/2026, OK de Arkaitz). Hasta entonces había
 * dos: el «normal» (Inter, filial y juvenil, aquí mismo) y el «completo»
 * (demo y clubes de alta, `components/InformeCompleto.tsx`). Se quedó el
 * completo, que es el que se parece al del club, y se le pasó lo bueno del
 * normal (cifras por partes, minuto de entrada de cada turno, cronograma con
 * disparos y tiempos muertos) más dos bloques nuevos: «El equipo con cada
 * jugador en pista» y «Quién mandó». Desde el 1/12/2026 ya no hay interruptor
 * clásico / nuevo: el informe sale SIEMPRE con la piel nueva (lib/aspecto.ts).
 */
import InformeCompleto from "@/components/InformeCompleto";
import { useAspecto } from "@/lib/aspecto";
import { fijarPiel } from "@/components/InformeNuevo";

export default function InformePage() {
  // El informe sale con el lenguaje del rediseño (23/11/2026), en claro porque
  // va a papel. Desde el 1/12/2026 SIEMPRE: useAspecto() es siempre "nuevo".
  const nuevo = useAspecto() === "nuevo";
  fijarPiel(nuevo);
  return <InformeCompleto nuevo={nuevo} />;
}
