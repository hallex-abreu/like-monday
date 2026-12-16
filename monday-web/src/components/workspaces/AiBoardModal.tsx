"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles, TriangleAlert } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { api } from "@/lib/api";
import { useWorkspaceStore } from "@/stores/workspaceStore";

// Resposta do POST /ai/generate-board: o board recém-criado pela IA.
interface GeneratedBoard {
  id: number;
  workspace_id: number;
  name: string;
}

export function AiBoardModal({
  open,
  workspaceId,
  onClose,
}: {
  open: boolean;
  workspaceId: number;
  onClose: () => void;
}) {
  const router = useRouter();
  const fetchWorkspaces = useWorkspaceStore((s) => s.fetch);
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleClose() {
    setPrompt("");
    setError(null);
    onClose();
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed || loading) return;
    setLoading(true);
    setError(null);
    try {
      const board = await api.post<GeneratedBoard>("/ai/generate-board", {
        workspace_id: workspaceId,
        prompt: trimmed,
      });
      // Recarrega a lista de workspaces para o board aparecer na Sidebar.
      await fetchWorkspaces();
      setPrompt("");
      onClose();
      router.push(`/boards/${board.id}`);
    } catch (err) {
      // Exibe a mensagem da API (ex.: "IA não configurada...").
      setError(
        err instanceof Error ? err.message : "Não foi possível gerar o board.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal open={open} onClose={handleClose} title="Criar board com IA">
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <Field
          label="Descreva o board que você quer"
          htmlFor="ai-board-prompt"
          hint="A IA cria o board com grupos, colunas e itens de exemplo."
        >
          <textarea
            id="ai-board-prompt"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder='Ex.: "CRM de vendas com pipeline e prioridade"'
            rows={4}
            autoFocus
            required
            disabled={loading}
            className="w-full resize-y rounded-md border border-border bg-card px-3 py-2 text-sm text-ink transition-colors duration-150 outline-none placeholder:text-ink-muted focus:border-primary focus:ring-1 focus:ring-primary/30 disabled:cursor-not-allowed disabled:opacity-60"
          />
        </Field>

        {error && (
          <div className="flex items-start gap-2 rounded-md border border-danger/30 bg-danger/5 px-3 py-2 text-[13px] text-danger">
            <TriangleAlert size={15} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="mt-2 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={handleClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={loading}>
            {!loading && <Sparkles size={14} />}
            {loading ? "Gerando board…" : "Gerar"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
