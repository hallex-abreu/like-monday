"use client";

import { useEffect, useRef, useState } from "react";
import { MapPin, Crosshair, X } from "lucide-react";
import { CellPopover } from "./CellPopover";
import type { LocationValue } from "@/lib/types";

interface LocationCellProps {
  value: LocationValue | null;
  onChange: (value: LocationValue | null) => void;
}

interface NominatimResult {
  display_name?: string;
  address?: {
    road?: string;
    pedestrian?: string;
    suburb?: string;
    city?: string;
    town?: string;
    village?: string;
    state?: string;
    country?: string;
  };
}

/**
 * Faz reverse-geocoding (lat/lng → endereço) usando o Nominatim público
 * (OpenStreetMap). Sem chave. Limitado a 1 req/s — basta para o clique
 * manual do usuário em "Usar minha localização".
 */
async function reverseGeocode(
  lat: number,
  lng: number,
  signal?: AbortSignal,
): Promise<string> {
  const url = new URL("https://nominatim.openstreetmap.org/reverse");
  url.searchParams.set("format", "json");
  url.searchParams.set("lat", String(lat));
  url.searchParams.set("lon", String(lng));
  url.searchParams.set("zoom", "18");
  url.searchParams.set("addressdetails", "1");

  const res = await fetch(url.toString(), {
    headers: {
      // Linguagem preferencial: pt-BR quando disponível.
      "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.5",
    },
    signal,
  });
  if (!res.ok) throw new Error(`Nominatim ${res.status}`);
  const data = (await res.json()) as NominatimResult;
  if (!data) return "";

  if (data.address) {
    const a = data.address;
    const parts: string[] = [];
    // Rua/avenida.
    if (a.road) parts.push(a.road);
    else if (a.pedestrian) parts.push(a.pedestrian);
    // Bairro.
    if (a.suburb) parts.push(a.suburb);
    // Cidade.
    if (a.city) parts.push(a.city);
    else if (a.town) parts.push(a.town);
    else if (a.village) parts.push(a.village);
    // Estado.
    if (a.state) parts.push(a.state);
    if (parts.length) return parts.join(", ");
  }
  // Fallback para o `display_name` cru do Nominatim.
  return data.display_name ?? "";
}

/**
 * Coluna Local: célula fechada mostra o `address` (truncado). Popover tem:
 *  - input de endereço (manual)
 *  - botão "Usar minha localização" → pega lat/lng via `navigator.geolocation`
 *    e em seguida chama o Nominatim para preencher o input com o endereço.
 *  - botão "Limpar" para apagar.
 */
export function LocationCell({ value, onChange }: LocationCellProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value?.address ?? "");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(
    value?.lat != null && value?.lng != null
      ? { lat: value.lat, lng: value.lng }
      : null,
  );
  const [status, setStatus] = useState<
    "idle" | "locating" | "geocoding" | "error"
  >("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const anchorRef = useRef<HTMLButtonElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (open) {
      setDraft(value?.address ?? "");
      setCoords(
        value?.lat != null && value?.lng != null
          ? { lat: value.lat, lng: value.lng }
          : null,
      );
      setErrorMsg(null);
      setStatus("idle");
    } else {
      // Ao fechar, cancela requisições em voo.
      abortRef.current?.abort();
      abortRef.current = null;
    }
  }, [open, value]);

  function handleCommit() {
    const address = draft.trim();
    if (!address && !coords) {
      onChange(null);
      return;
    }
    onChange({
      address: address || undefined,
      lat: coords?.lat,
      lng: coords?.lng,
    });
  }

  function handleClear() {
    setDraft("");
    setCoords(null);
    onChange(null);
    setOpen(false);
  }

  function handleUseGeo() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setErrorMsg("Geolocalização não disponível neste navegador.");
      setStatus("error");
      return;
    }

    // Cancela requisição anterior, se houver.
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setErrorMsg(null);
    setStatus("locating");

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setCoords({ lat, lng });

        setStatus("geocoding");
        try {
          const address = await reverseGeocode(lat, lng, controller.signal);
          if (!controller.signal.aborted) {
            setDraft(address);
            setStatus("idle");
          }
        } catch (err) {
          if (controller.signal.aborted) return;
          // Mesmo sem o endereço, mantém lat/lng e deixa o usuário digitar.
          setStatus("idle");
          setErrorMsg(
            err instanceof Error
              ? `Não foi possível obter o endereço: ${err.message}`
              : "Não foi possível obter o endereço.",
          );
        }
      },
      (err) => {
        if (controller.signal.aborted) return;
        setStatus("error");
        setErrorMsg(err.message || "Falha ao obter localização.");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  const preview = value?.address?.trim();

  const buttonLabel =
    status === "locating"
      ? "Localizando..."
      : status === "geocoding"
        ? "Buscando endereço..."
        : "Usar minha localização";

  return (
    <div className="relative h-full">
      <button
        ref={anchorRef}
        onClick={() => setOpen((v) => !v)}
        className="flex h-full w-full items-center gap-1 px-3 text-left text-xs text-ink-soft hover:bg-primary/5"
      >
        <MapPin size={12} className="shrink-0 text-ink-muted" />
        {preview ? (
          <span className="truncate">{preview}</span>
        ) : (
          <span className="text-ink-muted">—</span>
        )}
      </button>

      <CellPopover
        open={open}
        onClose={() => {
          handleCommit();
          setOpen(false);
        }}
        anchorRef={anchorRef}
        className="w-80 rounded-lg border border-border bg-card p-3 shadow-lg"
      >
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-semibold text-ink">Local</span>
          <div className="flex items-center gap-2">
            {value && (
              <button
                type="button"
                onClick={handleClear}
                className="flex items-center gap-1 rounded px-2 py-1 text-xs text-danger hover:bg-danger/10"
              >
                <X size={12} /> Limpar
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                handleCommit();
                setOpen(false);
              }}
              className="rounded bg-primary px-2 py-1 text-xs font-medium text-white"
            >
              Salvar
            </button>
          </div>
        </div>

        <input
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Rua, número, cidade..."
          className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm outline-none focus:border-primary"
        />

        <div className="mt-2 flex items-center justify-between text-xs">
          <button
            type="button"
            onClick={handleUseGeo}
            disabled={status === "locating" || status === "geocoding"}
            className="flex items-center gap-1 rounded px-2 py-1 text-primary hover:bg-primary/10 disabled:cursor-wait disabled:opacity-60"
          >
            <Crosshair size={12} />
            {buttonLabel}
          </button>
          {coords && (
            <span
              className="font-mono text-ink-muted"
              title="Latitude, longitude"
            >
              {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
            </span>
          )}
        </div>

        {errorMsg && <p className="mt-1 text-xs text-danger">{errorMsg}</p>}
      </CellPopover>
    </div>
  );
}
