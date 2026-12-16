"use client";

import { useState } from "react";
import { Sparkles, Copy, Check } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { useAIStore } from "@/stores/aiStore";
import { useUIStore } from "@/stores/uiStore";

/**
 * Assistente de IA global. Botão na Topbar → modal onde o usuário digita um
 * pedido e recebe o texto gerado pelo provedor de LLM configurado na conta.
 * Disponível para qualquer membro (a key é resolvida no servidor).
 */
export function AiAssistant() {
  const toast = useUIStore((s) => s.toast);
  const { generating, generate } = useAIStore();

  const [open, setOpen] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [result, setResult] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleGenerate() {
    setErr(null);
    if (!prompt.trim()) {
      setErr("Escreva o que você quer que a IA faça.");
      return;
    }
    try {
      const text = await generate(prompt.trim());
      setResult(text);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Não foi possível gerar.";
      setErr(msg);
    }
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(result);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast("Não foi possível copiar.", "error");
    }
  }

  function close() {
    setOpen(false);
    setErr(null);
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="rounded-md p-2 text-ink-soft transition-colors hover:bg-surface hover:text-ink"
        title="Assistente de IA"
        aria-label="Assistente de IA"
      >
        <Sparkles size={18} />
      </button>

      <Modal open={open} onClose={close} title="Assistente de IA">
        <p className="mb-3 text-[13px] text-ink-soft">
          Escreva um pedido — resumir, redigir, melhorar um texto, gerar ideias.
          A IA usa o provedor configurado na conta.
        </p>

        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          rows={4}
          placeholder="Ex.: Escreva um e-mail cobrando o status da tarefa de forma educada."
          className="w-full resize-y rounded-lg border border-border bg-card px-3 py-2 text-sm text-ink outline-none transition-colors placeholder:text-ink-muted focus:border-primary focus:ring-2 focus:ring-primary/20"
        />

        {err && <p className="mt-2 text-[12px] text-danger">{err}</p>}

        <div className="mt-3 flex justify-end">
          <Button onClick={handleGenerate} loading={generating}>
            {generating ? "Gerando…" : "Gerar"}
          </Button>
        </div>

        {result && (
          <div className="mt-4 border-t border-border pt-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[12px] font-medium text-ink-soft">
                Resultado
              </span>
              <button
                onClick={handleCopy}
                className="flex items-center gap-1 rounded-md px-2 py-1 text-[12px] text-ink-soft transition-colors hover:bg-surface hover:text-ink"
              >
                {copied ? <Check size={13} /> : <Copy size={13} />}
                {copied ? "Copiado" : "Copiar"}
              </button>
            </div>
            <div className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-lg bg-surface p-3 text-[13px] text-ink">
              {result}
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
