"use client";

import { useRef, useState } from "react";
import { UploadCloud, FileText, CheckCircle2 } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Select, type SelectOption } from "@/components/ui/Select";
import { useBoardStore } from "@/stores/boardStore";
import { useUIStore } from "@/stores/uiStore";
import { cn } from "@/lib/cn";
import type { CellValue, Column } from "@/lib/types";

// Limite de linhas de dados por importação (sem contar o cabeçalho).
const MAX_ROWS = 500;

// Tipos de coluna que não aceitam valor vindo de texto do CSV.
const NON_IMPORTABLE_TYPES: Column["type"][] = ["auto_id", "button", "file"];

// Valores especiais do mapeamento (além do id da coluna como string).
const MAP_NAME = "name";
const MAP_IGNORE = "ignore";

// ===== Parser CSV (sem lib externa) =====

// Detecta o separador (vírgula ou ponto-e-vírgula) contando ocorrências
// fora de aspas na primeira linha.
function detectSeparator(firstLine: string): "," | ";" {
  let inQuotes = false;
  let commas = 0;
  let semis = 0;
  for (const ch of firstLine) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes) {
      if (ch === ",") commas++;
      else if (ch === ";") semis++;
    }
  }
  return semis > commas ? ";" : ",";
}

// Parser caractere a caractere: suporta células entre aspas (com separador e
// quebra de linha dentro) e aspas duplas escapadas (""). Ignora \r (CRLF) e
// descarta linhas totalmente vazias.
function parseCsv(text: string, sep: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"'; // "" escapada dentro de aspas
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === sep) {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch !== "\r") {
      field += ch;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

// Converte a string do CSV para o valor da célula conforme o tipo da coluna.
// Retorna undefined quando o valor deve ser ignorado (vazio/ inválido).
function convertValue(type: Column["type"], raw: string): CellValue | undefined {
  const v = raw.trim();
  if (!v) return undefined;
  if (type === "number") {
    const n = Number(v);
    return Number.isNaN(n) ? undefined : n;
  }
  if (type === "date") {
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
    const m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    return undefined;
  }
  // status/dropdown/texto e demais tipos: manda a string como está
  return v;
}

// Mapeamento inicial: tenta casar o cabeçalho com títulos de colunas do board
// e reconhecer a coluna de nome; o resto fica como "Ignorar".
function autoMap(header: string[], columns: Column[]): string[] {
  let nameUsed = false;
  const mapping = header.map((h) => {
    const t = h.trim().toLowerCase();
    if (
      !nameUsed &&
      ["nome", "name", "nome do item", "item", "título", "titulo"].includes(t)
    ) {
      nameUsed = true;
      return MAP_NAME;
    }
    const col = columns.find((c) => c.title.trim().toLowerCase() === t);
    return col && !NON_IMPORTABLE_TYPES.includes(col.type)
      ? String(col.id)
      : MAP_IGNORE;
  });
  // Sem coluna de nome detectada: assume a primeira coluna livre do CSV.
  if (!nameUsed && mapping.length > 0 && mapping[0] === MAP_IGNORE) {
    mapping[0] = MAP_NAME;
  }
  return mapping;
}

interface ParsedCsv {
  fileName: string;
  header: string[];
  rows: string[][];
}

interface ImportCsvModalProps {
  open: boolean;
  onClose: () => void;
}

export function ImportCsvModal({ open, onClose }: ImportCsvModalProps) {
  if (!open) return null;
  // Componente interno remonta a cada abertura → estado sempre limpo.
  return <ImportCsvContent onClose={onClose} />;
}

function ImportCsvContent({ onClose }: { onClose: () => void }) {
  const board = useBoardStore((s) => s.board);
  const addItem = useBoardStore((s) => s.addItem);
  const updateItemValue = useBoardStore((s) => s.updateItemValue);
  const toast = useUIStore((s) => s.toast);

  const fileRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [csv, setCsv] = useState<ParsedCsv | null>(null);
  // mapping[i] = destino da i-ésima coluna do CSV: "name" | "ignore" | id da coluna.
  const [mapping, setMapping] = useState<string[]>([]);
  const [groupId, setGroupId] = useState<number>(0);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<{ created: number; failed: number } | null>(null);

  if (!board) return null;

  const importableColumns = board.columns.filter(
    (c) => !NON_IMPORTABLE_TYPES.includes(c.type),
  );

  const mapOptions: SelectOption<string>[] = [
    { value: MAP_NAME, label: "Nome do item" },
    { value: MAP_IGNORE, label: "Ignorar" },
    ...importableColumns.map((c) => ({ value: String(c.id), label: c.title })),
  ];

  const groupOptions: SelectOption<number>[] = board.groups.map((g) => ({
    value: g.id,
    label: g.title,
    color: g.color,
  }));

  const nameCount = mapping.filter((m) => m === MAP_NAME).length;
  const groupValid = board.groups.some((g) => g.id === groupId);
  const rowsToImport = csv ? csv.rows.slice(0, MAX_ROWS) : [];
  const overLimit = csv ? csv.rows.length > MAX_ROWS : false;
  const canImport = nameCount === 1 && groupValid && rowsToImport.length > 0;

  async function handleFile(file: File) {
    if (!board) return;
    const isCsv =
      file.name.toLowerCase().endsWith(".csv") || file.type === "text/csv";
    if (!isCsv) {
      toast("Selecione um arquivo .csv.", "error");
      return;
    }
    const text = await file.text();
    const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
    const rows = parseCsv(text, detectSeparator(firstLine));
    if (rows.length < 2) {
      toast("O CSV precisa de um cabeçalho e ao menos uma linha de dados.", "error");
      return;
    }
    const [header, ...data] = rows;
    setCsv({ fileName: file.name, header, rows: data });
    setMapping(autoMap(header, board.columns));
    setGroupId(board.groups[0]?.id ?? 0);
    setResult(null);
  }

  function resetFile() {
    setCsv(null);
    setMapping([]);
    setResult(null);
  }

  async function runImport() {
    if (!csv || !board || !canImport) return;
    const nameIdx = mapping.findIndex((m) => m === MAP_NAME);
    // Colunas do CSV mapeadas para colunas reais do board.
    const columnMappings = mapping
      .map((m, idx) => ({ idx, column: board.columns.find((c) => String(c.id) === m) }))
      .filter((x): x is { idx: number; column: Column } => Boolean(x.column));

    setProgress({ done: 0, total: rowsToImport.length });
    let created = 0;
    let failed = 0;

    // Criação sequencial: addItem + updateItemValue por coluna mapeada.
    for (let i = 0; i < rowsToImport.length; i++) {
      const row = rowsToImport[i];
      const name = (row[nameIdx] ?? "").trim();
      try {
        if (!name) throw new Error("nome vazio");
        const item = await addItem(groupId, name);
        if (!item) throw new Error("falha ao criar item");
        for (const { idx, column } of columnMappings) {
          const value = convertValue(column.type, row[idx] ?? "");
          if (value === undefined) continue;
          try {
            await updateItemValue(item.id, column.id, value);
          } catch {
            // valor individual falhou; o item já existe, segue para o próximo
          }
        }
        created++;
      } catch {
        failed++;
      }
      setProgress({ done: i + 1, total: rowsToImport.length });
    }

    setProgress(null);
    setResult({ created, failed });
    toast(
      `Importação concluída: ${created} item(ns) criado(s)` +
        (failed > 0 ? `, ${failed} falha(s).` : "."),
      failed > 0 ? "error" : "success",
    );
  }

  const importing = progress !== null;

  return (
    <Modal
      open
      // Bloqueia fechar (Esc/backdrop) enquanto a importação está em andamento.
      onClose={importing ? () => {} : onClose}
      title="Importar elementos"
    >
      {result ? (
        // ===== Resultado final =====
        <div className="flex flex-col items-center gap-3 py-6 text-center">
          <CheckCircle2 size={32} className="text-success" />
          <p className="text-sm text-ink">
            <span className="font-semibold">{result.created}</span> item(ns) criado(s)
            {result.failed > 0 && (
              <>
                {" · "}
                <span className="font-semibold text-danger">{result.failed}</span>{" "}
                falha(s)
              </>
            )}
          </p>
          <Button onClick={onClose}>Fechar</Button>
        </div>
      ) : importing ? (
        // ===== Progresso =====
        <div className="flex flex-col gap-3 py-8">
          <p className="text-center text-sm font-medium text-ink">
            Importando {progress!.done}/{progress!.total}…
          </p>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface">
            <div
              className="h-full rounded-full bg-primary transition-all"
              style={{ width: `${(progress!.done / Math.max(progress!.total, 1)) * 100}%` }}
            />
          </div>
          <p className="text-center text-[12px] text-ink-muted">
            Não feche esta janela até o fim da importação.
          </p>
        </div>
      ) : !csv ? (
        // ===== Seleção de arquivo (input + drag-drop) =====
        <>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const f = e.dataTransfer.files?.[0];
              if (f) handleFile(f);
            }}
            onClick={() => fileRef.current?.click()}
            className={cn(
              "flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed px-6 py-10 text-center transition-colors",
              dragOver
                ? "border-primary bg-primary/5"
                : "border-border hover:border-ink-muted/60",
            )}
          >
            <UploadCloud size={28} className="text-ink-muted" />
            <p className="text-sm font-medium text-ink">
              Arraste um arquivo .csv aqui
            </p>
            <p className="text-[12px] text-ink-muted">
              ou clique para escolher. A primeira linha deve ser o cabeçalho.
              Separador: vírgula ou ponto-e-vírgula. Limite de {MAX_ROWS} linhas.
            </p>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) handleFile(f);
            }}
          />
        </>
      ) : (
        // ===== Preview + mapeamento + grupo =====
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-2 rounded-md border border-border bg-surface/50 px-3 py-2 text-[13px]">
            <FileText size={15} className="shrink-0 text-ink-muted" />
            <span className="min-w-0 flex-1 truncate text-ink" title={csv.fileName}>
              {csv.fileName}
            </span>
            <span className="shrink-0 text-ink-muted">
              {csv.rows.length} linha(s)
            </span>
            <button
              onClick={resetFile}
              className="shrink-0 text-[12px] font-medium text-primary hover:underline"
            >
              Trocar
            </button>
          </div>

          {overLimit && (
            <p className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-[12px] text-ink">
              O arquivo tem {csv.rows.length} linhas — o limite é {MAX_ROWS} por
              importação. Apenas as {MAX_ROWS} primeiras serão importadas.
            </p>
          )}

          {/* Preview das primeiras 5 linhas */}
          <div>
            <p className="mb-1.5 text-[13px] font-semibold text-ink">
              Pré-visualização
            </p>
            <div className="overflow-x-auto rounded-md border border-border">
              <table className="w-full text-[12px]">
                <thead>
                  <tr className="bg-surface">
                    {csv.header.map((h, i) => (
                      <th
                        key={i}
                        className="whitespace-nowrap border-b border-border px-2 py-1.5 text-left font-semibold text-ink"
                      >
                        {h.trim() || `Coluna ${i + 1}`}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {csv.rows.slice(0, 5).map((row, r) => (
                    <tr key={r} className="border-b border-border last:border-b-0">
                      {csv.header.map((_, c) => (
                        <td
                          key={c}
                          className="max-w-48 truncate whitespace-nowrap px-2 py-1 text-ink-soft"
                          title={row[c] ?? ""}
                        >
                          {row[c] ?? ""}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mapeamento coluna do CSV → coluna do board */}
          <div>
            <p className="mb-1.5 text-[13px] font-semibold text-ink">
              Mapeamento de colunas
            </p>
            <div className="flex flex-col gap-1.5">
              {csv.header.map((h, i) => (
                <div
                  key={i}
                  className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-2"
                >
                  <span
                    className="truncate text-[13px] text-ink"
                    title={h.trim() || `Coluna ${i + 1}`}
                  >
                    {h.trim() || `Coluna ${i + 1}`}
                  </span>
                  <Select
                    value={mapping[i] ?? MAP_IGNORE}
                    options={mapOptions}
                    onChange={(v) =>
                      setMapping((prev) => prev.map((m, j) => (j === i ? v : m)))
                    }
                    className="h-8"
                  />
                </div>
              ))}
            </div>
            {nameCount !== 1 && (
              <p className="mt-1.5 text-[12px] font-medium text-danger">
                Mapeie exatamente 1 coluna para “Nome do item”
                {nameCount > 1 ? ` (${nameCount} selecionadas).` : "."}
              </p>
            )}
          </div>

          {/* Grupo de destino */}
          <div>
            <p className="mb-1.5 text-[13px] font-semibold text-ink">
              Grupo de destino
            </p>
            {board.groups.length === 0 ? (
              <p className="text-[12px] text-danger">
                Este quadro não tem grupos. Crie um grupo antes de importar.
              </p>
            ) : (
              <Select
                value={groupId}
                options={groupOptions}
                onChange={setGroupId}
                placeholder="Escolher grupo…"
              />
            )}
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
            <Button onClick={runImport} disabled={!canImport}>
              Importar {rowsToImport.length} item(ns)
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
