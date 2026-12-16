"use client";

import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { Select, type SelectOption } from "@/components/ui/Select";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { useAISettingsStore } from "@/stores/aiSettingsStore";
import { useUIStore } from "@/stores/uiStore";
import type { LLMProvider } from "@/lib/types";

const PROVIDER_OPTIONS: SelectOption<LLMProvider>[] = [
  { value: "openai", label: "ChatGPT (OpenAI)" },
  { value: "gemini", label: "Gemini (Google)" },
  { value: "anthropic", label: "Claude (Anthropic)" },
];

// Onde cada provedor gera a API key + placeholder do modelo, por provedor.
const PROVIDER_META: Record<
  LLMProvider,
  { keyHint: string; keyPlaceholder: string; modelPlaceholder: string }
> = {
  openai: {
    keyHint: "Crie em platform.openai.com/api-keys",
    keyPlaceholder: "sk-…",
    modelPlaceholder: "gpt-4o-mini",
  },
  gemini: {
    keyHint: "Crie em aistudio.google.com/app/apikey",
    keyPlaceholder: "AIza…",
    modelPlaceholder: "gemini-1.5-flash",
  },
  anthropic: {
    keyHint: "Crie em console.anthropic.com/settings/keys",
    keyPlaceholder: "sk-ant-…",
    modelPlaceholder: "claude-3-5-sonnet-latest",
  },
};

export function LlmProviderForm() {
  const toast = useUIStore((s) => s.toast);
  const { settings, loading, saving, fetch, save } = useAISettingsStore();

  const [provider, setProvider] = useState<LLMProvider>("openai");
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState("");
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    fetch();
  }, [fetch]);

  // Sincroniza o form quando a config chega do backend.
  useEffect(() => {
    if (settings) {
      setProvider(settings.provider);
      setModel(settings.model ?? "");
    }
  }, [settings]);

  // Já existe chave salva para o provedor atualmente selecionado?
  const hasSavedKey =
    !!settings?.configured && settings.provider === provider;

  const meta = PROVIDER_META[provider];

  async function handleSubmit() {
    setErr(null);
    // Chave é obrigatória na primeira config ou ao trocar de provedor.
    if (!apiKey.trim() && !hasSavedKey) {
      setErr("Informe a API key do provedor selecionado.");
      return;
    }
    try {
      await save({
        provider,
        api_key: apiKey.trim() || undefined,
        model: model.trim() || undefined,
      });
      setApiKey("");
      toast("Configuração de IA salva.");
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Não foi possível salvar.";
      setErr(msg);
    }
  }

  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
          <Sparkles size={18} />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-ink">Provedor de IA</h2>
          <p className="mt-0.5 text-[13px] text-ink-soft">
            Escolha o provedor de LLM e informe a API key. O sistema passa a usar
            essa chave para os recursos de IA.
          </p>
        </div>
        {hasSavedKey ? (
          <Badge tone="success">Configurado</Badge>
        ) : (
          <Badge tone="neutral">Não configurado</Badge>
        )}
      </div>

      <div className="space-y-4">
        <Field label="Provedor" htmlFor="ai-provider">
          <Select<LLMProvider>
            id="ai-provider"
            value={provider}
            options={PROVIDER_OPTIONS}
            onChange={(v) => {
              setProvider(v);
              setErr(null);
            }}
          />
        </Field>

        <Field
          label="API key"
          htmlFor="ai-key"
          hint={
            hasSavedKey
              ? `Chave salva: ${settings?.key_preview}. Deixe em branco para manter a atual.`
              : meta.keyHint
          }
        >
          <PasswordInput
            id="ai-key"
            value={apiKey}
            placeholder={hasSavedKey ? "•••••••••• (mantida)" : meta.keyPlaceholder}
            onChange={(e) => setApiKey(e.target.value)}
            autoComplete="off"
          />
        </Field>

        <Field
          label="Modelo (opcional)"
          htmlFor="ai-model"
          hint={`Ex.: ${meta.modelPlaceholder}. Em branco usa o padrão do provedor.`}
        >
          <Input
            id="ai-model"
            value={model}
            placeholder={meta.modelPlaceholder}
            onChange={(e) => setModel(e.target.value)}
          />
        </Field>

        {err && <p className="text-[12px] text-danger">{err}</p>}

        <div className="flex justify-end">
          <Button onClick={handleSubmit} loading={saving} disabled={loading}>
            {saving ? "Salvando…" : "Salvar configuração"}
          </Button>
        </div>
      </div>
    </Card>
  );
}
