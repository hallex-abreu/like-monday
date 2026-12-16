"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, RefreshCw, Sparkles, TriangleAlert } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";

// Modal do "Resumo IA" do board. Monta-se apenas quando aberto (o pai renderiza
// condicionalmente), então o fetch inicial acontece no mount — o estado inicial
// já é "loading" e os setState rodam só nas continuações assíncronas.
interface BoardSummaryModalProps {
  boardId: number;
  onClose: () => void;
}

type Status = "loading" | "error" | "success";

// Renderiza o texto da IA com markdown simples: títulos (#, ##, ###),
// bullets (-, *) e **negrito**. Qualquer outra linha vira parágrafo.
function renderInline(text: string) {
  const parts = text.split(/\*\*(.+?)\*\*/g);
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold text-ink">
        {part}
      </strong>
    ) : (
      part
    ),
  );
}

function MarkdownLite({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  return (
    <div className="space-y-1.5 text-[13.5px] leading-relaxed text-ink-soft">
      {lines.map((line, i) => {
        const heading = line.match(/^(#{1,3})\s+(.*)$/);
        if (heading) {
          const level = heading[1].length;
          return (
            <p
              key={i}
              className={cn(
                "font-semibold text-ink",
                level === 1 && "mt-3 text-[16px] first:mt-0",
                level === 2 && "mt-2.5 text-[15px] first:mt-0",
                level === 3 && "mt-2 text-[14px] first:mt-0",
              )}
            >
              {renderInline(heading[2])}
            </p>
          );
        }
        const bullet = line.match(/^\s*[-*]\s+(.*)$/);
        if (bullet) {
          return (
            <p key={i} className="flex gap-2 pl-1">
              <span className="mt-[8px] h-1 w-1 shrink-0 rounded-full bg-ink-muted" />
              <span>{renderInline(bullet[1])}</span>
            </p>
          );
        }
        if (!line.trim()) return <span key={i} className="block h-1" />;
        return <p key={i}>{renderInline(line)}</p>;
      })}
    </div>
  );
}

export function BoardSummaryModal({ boardId, onClose }: BoardSummaryModalProps) {
  const [status, setStatus] = useState<Status>("loading");
  const [summary, setSummary] = useState("");
  const [error, setError] = useState("");
  // Evita disparar a geração duas vezes no mount duplo do StrictMode (dev).
  const startedRef = useRef(false);

  const fetchSummary = useCallback(async () => {
    try {
      const res = await api.post<{ summary: string }>(
        `/ai/boards/${boardId}/summary`,
      );
      setSummary(res?.summary ?? "");
      setStatus("success");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Não foi possível gerar o resumo.",
      );
      setStatus("error");
    }
  }, [boardId]);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    void fetchSummary();
  }, [fetchSummary]);

  function regenerate() {
    setStatus("loading");
    setSummary("");
    setError("");
    void fetchSummary();
  }

  return (
    <Modal open onClose={onClose} title="Resumo do board (IA)">
      {status === "loading" && (
        <div className="flex flex-col items-center gap-3 py-10 text-ink-muted">
          <Loader2 size={22} className="animate-spin text-primary" />
          <p className="text-[13px]">Gerando resumo com IA…</p>
        </div>
      )}

      {status === "error" && (
        <div className="flex flex-col items-center gap-3 py-8 text-center">
          <TriangleAlert size={22} className="text-danger" />
          <p className="max-w-sm text-[13px] text-ink-soft">{error}</p>
          <Button size="sm" variant="secondary" onClick={regenerate}>
            <RefreshCw size={14} /> Tentar novamente
          </Button>
        </div>
      )}

      {status === "success" && (
        <div className="flex flex-col gap-4">
          <div className="rounded-md border border-border bg-surface/60 p-4">
            {summary.trim() ? (
              <MarkdownLite text={summary} />
            ) : (
              <p className="text-[13px] text-ink-muted">
                A IA não retornou conteúdo para este board.
              </p>
            )}
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11px] text-ink-muted">
              <Sparkles size={12} /> Gerado por IA — confira antes de usar.
            </span>
            <Button size="sm" variant="secondary" onClick={regenerate}>
              <RefreshCw size={14} /> Gerar novamente
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
