"use client";

/**
 * Dónde se guarda la hoja de tiradores en el iPad: una base de IndexedDB
 * PROPIA (`crono_hojas`), aparte de la de los partidos, para no tocar ni una
 * versión de la que guarda lo que se apunta en el partido. Solo se abre con el
 * botón activo (Inter); en los demás clubes ni se crea.
 */
import Dexie, { type Table } from "dexie";
import { CLIENTE_ID } from "@/lib/clientes";
import type { AlmacenHojas, HojaGuardada } from "@/lib/hojaTiradores";

class HojasDB extends Dexie {
  hojas!: Table<HojaGuardada, string>;
  constructor() {
    super(CLIENTE_ID === "inter" ? "crono_hojas" : `crono_hojas_${CLIENTE_ID}`);
    this.version(1).stores({ hojas: "clave" });
  }
}

let base: HojasDB | null = null;
const tabla = () => (base ??= new HojasDB()).hojas;

export const almacenHojas: AlmacenHojas = {
  todas: () => tabla().toArray(),
  poner: async (h) => { await tabla().put(h); },
  borrar: async (clave) => { await tabla().delete(clave); },
};
