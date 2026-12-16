"use client";

import { useState, useRef } from "react";
import { Paperclip, X, Image as ImageIcon } from "lucide-react";
import type { CellValue, ColumnType, FileUpload } from "@/lib/types";
import { api, publicApi } from "@/lib/api";

export const inputClass =
  "w-full rounded-md border border-border bg-card px-3 py-2 text-[13px] text-ink placeholder-ink-muted outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/20";

export function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="mb-4 block">
      <span className="mb-1.5 block text-[12px] font-medium text-ink-soft">
        {label}
        {required && <span className="ml-0.5 text-danger">*</span>}
      </span>
      {children}
    </label>
  );
}

// FieldInput renderiza o input certo por tipo de coluna. As opções (status/priority/
// dropdown) chegam por prop, então serve tanto para o app quanto para o formulário público.
export function FieldInput({
  type,
  value,
  options,
  onChange,
  formToken,
}: {
  type: ColumnType;
  value: CellValue;
  options: { id: number; label: string }[];
  onChange: (value: CellValue) => void;
  // Token do form público. Necessário para upload de arquivo anônimo.
  // Quando ausente (app autenticado), o upload usa a rota autenticada padrão.
  formToken?: string;
}) {
  switch (type) {
    case "number":
      return (
        <input
          type="number"
          value={value == null ? "" : String(value)}
          onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
          className={inputClass}
        />
      );
    case "date":
      return (
        <input
          type="date"
          value={typeof value === "string" ? value : ""}
          onChange={(e) => onChange(e.target.value || null)}
          className={inputClass}
        />
      );
    case "status":
    case "priority":
      return (
        <select
          value={typeof value === "string" ? value : ""}
          onChange={(e) => onChange(e.target.value || null)}
          className={inputClass}
        >
          <option value="">—</option>
          {options.map((o) => (
            <option key={o.id} value={o.label}>
              {o.label}
            </option>
          ))}
        </select>
      );
    case "dropdown":
      return (
        <select
          value={Array.isArray(value) && value.length ? String(value[0]) : ""}
          onChange={(e) => onChange(e.target.value ? [e.target.value] : null)}
          className={inputClass}
        >
          <option value="">—</option>
          {options.map((o) => (
            <option key={o.id} value={o.label}>
              {o.label}
            </option>
          ))}
        </select>
      );
    case "hour":
      return (
        <input
          type="time"
          value={typeof value === "string" ? value : ""}
          onChange={(e) => onChange(e.target.value || null)}
          className={inputClass}
        />
      );
    case "doc":
      return (
        <textarea
          rows={4}
          value={typeof value === "string" ? value : ""}
          onChange={(e) => onChange(e.target.value)}
          className={inputClass}
          placeholder="Texto do documento…"
        />
      );
    case "confirmation":
      return (
        <label className="flex items-center gap-2 text-[13px] text-ink">
          <input
            type="checkbox"
            checked={value === true}
            onChange={(e) => onChange(e.target.checked)}
            className="h-4 w-4 rounded border-border accent-primary"
          />
          <span>Sim</span>
        </label>
      );
    case "rating":
      return <RatingInput value={typeof value === "number" ? value : null} onChange={onChange} />;
    case "country":
      return <CountryInput value={typeof value === "string" ? value : ""} onChange={onChange} />;
    case "timeline":
      return <TimelineInput value={value} onChange={onChange} />;
    case "file":
      return (
        <FileUploadInput
          value={Array.isArray(value) ? (value as number[]) : null}
          onChange={onChange}
          formToken={formToken}
        />
      );
    case "person":
    case "connect_boards":
      return (
        <input
          disabled
          placeholder="Não disponível no formulário público"
          className={inputClass + " cursor-not-allowed opacity-60"}
        />
      );
    default:
      return (
        <input
          value={typeof value === "string" ? value : ""}
          onChange={(e) => onChange(e.target.value)}
          className={inputClass}
        />
      );
  }
}

// Sub-componentes para os tipos compostos.

function RatingInput({
  value,
  onChange,
}: {
  value: number | null;
  onChange: (v: CellValue) => void;
}) {
  return (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange(value === n ? null : n)}
          aria-label={`${n} estrelas`}
          className={
            "text-xl leading-none transition-colors " +
            (value != null && n <= value
              ? "text-[#fdab3d]"
              : "text-ink-muted/30 hover:text-[#fdab3d]/60")
          }
        >
          ★
        </button>
      ))}
    </div>
  );
}

// Lista enxuta de países (PT-BR). Suficiente para um formulário público;
// países não listados podem ser digitados manualmente.
const COUNTRIES = [
  "Brasil", "Argentina", "Chile", "Colômbia", "México", "Peru", "Uruguai",
  "Estados Unidos", "Canadá", "Reino Unido", "Espanha", "Portugal", "França",
  "Alemanha", "Itália", "Holanda", "Japão", "China", "Índia", "Austrália",
];

function CountryInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: CellValue) => void;
}) {
  const known = COUNTRIES.includes(value);
  return (
    <div className="space-y-1">
      <select
        value={known ? value : (value ? "__outro__" : "")}
        onChange={(e) => {
          const v = e.target.value;
          if (v === "__outro__") onChange(value || "");
          else onChange(v || null);
        }}
        className={inputClass}
      >
        <option value="">—</option>
        {COUNTRIES.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
        {value && !known && <option value="__outro__">{value}</option>}
        <option value="__outro__">Outro…</option>
      </select>
      {!known && (
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="País"
          className={inputClass}
        />
      )}
    </div>
  );
}

function TimelineInput({
  value,
  onChange,
}: {
  value: CellValue;
  onChange: (v: CellValue) => void;
}) {
  const v =
    value && typeof value === "object" && !Array.isArray(value) && "start" in value
      ? (value as { start: string | null; end: string | null })
      : { start: null, end: null };
  return (
    <div className="grid grid-cols-2 gap-2">
      <input
        type="date"
        value={v.start ?? ""}
        onChange={(e) => onChange({ start: e.target.value || null, end: v.end })}
        className={inputClass}
        aria-label="Início"
      />
      <input
        type="date"
        value={v.end ?? ""}
        onChange={(e) => onChange({ start: v.start, end: e.target.value || null })}
        className={inputClass}
        aria-label="Fim"
      />
    </div>
  );
}

function FileUploadInput({
  value,
  onChange,
  formToken,
}: {
  value: number[] | null;
  onChange: (v: CellValue) => void;
  formToken?: string;
}) {
  const ids = Array.isArray(value) ? value : [];
  const [pending, setPending] = useState<{ file: File; previewUrl: string }[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setError(null);

    // Mostra preview local ANTES do upload (nome, tamanho, miniatura).
    const next = Array.from(files).map((f) => ({
      file: f,
      previewUrl: f.type.startsWith("image/") ? URL.createObjectURL(f) : "",
    }));
    setPending((prev) => [...prev, ...next]);

    setUploading(true);
    const uploaded: number[] = [];
    try {
      for (const { file } of next) {
        const resp = formToken
          ? await publicApi.upload<FileUpload>("/uploads", file, formToken)
          : await api.upload<FileUpload>("/uploads", file);
        uploaded.push(resp.id);
      }
      onChange([...ids, ...uploaded]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha no upload");
    } finally {
      for (const p of next) {
        if (p.previewUrl) URL.revokeObjectURL(p.previewUrl);
      }
      setPending([]);
      setUploading(false);
      // Limpa o input usando ref
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function remove(id: number) {
    const next = ids.filter((x) => x !== id);
    onChange(next.length ? next : null);
  }

  function formatBytes(n: number) {
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / 1024 / 1024).toFixed(1)} MB`;
  }

  return (
    <div className="space-y-2">
      {(ids.length > 0 || pending.length > 0) && (
        <ul className="space-y-1 rounded border border-border bg-surface p-2">
          {ids.map((id) => (
            <li key={`up-${id}`} className="flex items-center gap-2 text-[12px]">
              <Paperclip size={14} className="shrink-0 text-ink-muted" />
              <span className="flex-1 truncate text-ink-soft">Arquivo #{id}</span>
              <button
                type="button"
                onClick={() => remove(id)}
                className="shrink-0 text-ink-muted hover:text-danger"
                aria-label="Remover arquivo"
              >
                <X size={14} />
              </button>
            </li>
          ))}
          {pending.map((p, idx) => (
            <li key={`pending-${idx}`} className="flex items-center gap-2 text-[12px]">
              {p.previewUrl ? (
                <img
                  src={p.previewUrl}
                  alt={p.file.name}
                  className="h-8 w-8 shrink-0 rounded object-cover"
                />
              ) : (
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-card">
                  <ImageIcon size={14} className="text-ink-muted" />
                </div>
              )}
              <span className="flex-1 truncate text-ink">{p.file.name}</span>
              <span className="shrink-0 text-ink-muted">{formatBytes(p.file.size)}</span>
              <span className="shrink-0 text-[10px] uppercase text-primary">enviando…</span>
            </li>
          ))}
        </ul>
      )}
      <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded border border-dashed border-border px-3 py-2 text-[13px] text-ink-soft hover:border-primary hover:text-primary">
        <input
          ref={inputRef}
          type="file"
          multiple
          disabled={uploading}
          onChange={onPick}
          className="hidden"
        />
        {uploading ? "Enviando…" : ids.length ? "Adicionar mais arquivos" : "Escolher arquivo(s)"}
      </label>
      {error && <p className="text-[12px] text-danger">{error}</p>}
    </div>
  );
}
