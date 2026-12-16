"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { Check, Lock, Ban, LogIn } from "lucide-react";
import { publicApi, ApiError, getToken } from "@/lib/api";
import type { CellValue, PublicForm } from "@/lib/types";
import { Field, FieldInput, inputClass } from "@/components/board/form/FormFields";
import { Button } from "@/components/ui/Button";

type State =
  | { kind: "loading" }
  | { kind: "error"; reason: "not_found" | "inactive" | "generic" }
  | { kind: "ready"; form: PublicForm };

export default function PublicFormPage() {
  const params = useParams<{ token: string }>();
  const token = params.token;

  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const form = await publicApi.get<PublicForm>(`/public/forms/${token}`);
        if (active) setState({ kind: "ready", form });
      } catch (e) {
        if (!active) return;
        const status = e instanceof ApiError ? e.status : 0;
        const reason =
          status === 404 ? "not_found" : status === 403 ? "inactive" : "generic";
        setState({ kind: "error", reason });
      }
    })();
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <main className="flex min-h-screen items-start justify-center bg-surface px-4 py-12">
      {state.kind === "loading" && (
        <p className="mt-20 text-sm text-ink-soft">Carregando formulário…</p>
      )}
      {state.kind === "error" && <FormUnavailable reason={state.reason} />}
      {state.kind === "ready" && <PublicFormBody token={token} form={state.form} />}
    </main>
  );
}

function FormUnavailable({ reason }: { reason: "not_found" | "inactive" | "generic" }) {
  const msg =
    reason === "inactive"
      ? "Este formulário está desativado no momento."
      : reason === "not_found"
        ? "Formulário não encontrado. Verifique o link."
        : "Não foi possível carregar o formulário.";
  return (
    <div className="mt-20 flex max-w-md flex-col items-center gap-3 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-card text-ink-muted">
        <Ban size={22} />
      </div>
      <h1 className="text-lg font-semibold text-ink">Formulário indisponível</h1>
      <p className="text-sm text-ink-soft">{msg}</p>
    </div>
  );
}

function PublicFormBody({ token, form }: { token: string; form: PublicForm }) {
  // Tela de senha (gate client-side; o backend só valida de fato no envio).
  const [unlocked, setUnlocked] = useState(!form.has_password);
  const [password, setPassword] = useState("");
  const [loggedIn] = useState(() => !!getToken());

  const firstGroupId = form.groups[0]?.id ?? 0;
  const [name, setName] = useState("");
  const [groupId, setGroupId] = useState<number>(firstGroupId);
  const [values, setValues] = useState<Record<number, CellValue>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const optionsByColumn = useMemo(() => {
    const map: Record<number, { id: number; label: string }[]> = {};
    for (const f of form.fields) map[f.column_id] = f.options ?? [];
    return map;
  }, [form.fields]);

  function setValue(columnId: number, value: CellValue) {
    setValues((v) => ({ ...v, [columnId]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || !groupId) return;
    setBusy(true);
    setError(null);
    try {
      const payload: Record<string, CellValue> = {};
      for (const [colId, value] of Object.entries(values)) {
        if (value === null || value === "" || value === undefined) continue;
        payload[colId] = value;
      }
      await publicApi.post(`/public/forms/${token}/submit`, {
        name: trimmed,
        group_id: groupId,
        values: payload,
        password,
      });
      setName("");
      setValues({});
      setDone(true);
      setTimeout(() => setDone(false), 4000);
    } catch (err) {
      if (err instanceof ApiError && err.code === "invalid_password") {
        setUnlocked(false); // volta para a tela de senha
        setError("Senha incorreta.");
      } else if (err instanceof ApiError && err.code === "login_required") {
        setError("Você precisa estar logado na conta certa para enviar.");
      } else if (err instanceof ApiError && err.code === "form_inactive") {
        setError("Este formulário foi desativado.");
      } else {
        setError("Não foi possível enviar. Tente novamente.");
      }
    } finally {
      setBusy(false);
    }
  }

  // Tela de "exige login": o formulário só aceita envios de usuários logados na conta.
  if (form.require_login && !loggedIn) {
    return (
      <div className="mt-16 w-full max-w-sm rounded-xl border border-border bg-card p-6 text-center shadow-sm">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-surface text-ink-muted">
          <LogIn size={22} />
        </div>
        <h1 className="text-lg font-semibold text-ink">{form.board_name}</h1>
        <p className="mt-2 text-[13px] text-ink-soft">
          Este formulário exige login. Apenas usuários da conta podem enviar.
        </p>
        <Button
          className="mt-4 w-full"
          onClick={() => {
            const back = encodeURIComponent(
              window.location.pathname + window.location.search,
            );
            window.location.href = `/login?redirect=${back}`;
          }}
        >
          <LogIn size={15} /> Fazer login
        </Button>
      </div>
    );
  }

  // Tela de senha
  if (!unlocked) {
    return (
      <div className="mt-16 w-full max-w-sm rounded-xl border border-border bg-card p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-2 text-ink">
          <Lock size={18} />
          <h1 className="text-lg font-semibold">{form.board_name}</h1>
        </div>
        <p className="mb-4 text-[13px] text-ink-soft">
          Este formulário é protegido por senha.
        </p>
        <input
          type="password"
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && password && setUnlocked(true)}
          placeholder="Digite a senha"
          className={inputClass}
        />
        {error && <p className="mt-2 text-[12px] text-danger">{error}</p>}
        <Button
          className="mt-4 w-full"
          disabled={!password}
          onClick={() => {
            setError(null);
            setUnlocked(true);
          }}
        >
          Continuar
        </Button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-4 w-full max-w-xl rounded-xl border border-border bg-card p-6 shadow-sm"
    >
      <h1 className="mb-1 text-lg font-semibold text-ink">
        {form.title?.trim() || form.board_name}
      </h1>
      <p className="mb-6 text-[13px] text-ink-muted">
        {form.description?.trim() || "Preencha os campos abaixo para enviar sua resposta."}
      </p>

      <Field label="Nome do item" required>
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Digite o nome…"
          className={inputClass}
        />
      </Field>

      {form.fields.map((f) => (
        <Field key={f.column_id} label={f.title}>
          <FieldInput
            type={f.type}
            value={values[f.column_id] ?? null}
            options={optionsByColumn[f.column_id] ?? []}
            onChange={(v) => setValue(f.column_id, v)}
            formToken={token}
          />
        </Field>
      ))}

      {form.groups.length > 1 && (
        <Field label="Grupo de destino">
          <select
            value={groupId}
            onChange={(e) => setGroupId(Number(e.target.value))}
            className={inputClass}
          >
            {form.groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.title}
              </option>
            ))}
          </select>
        </Field>
      )}

      <div className="mt-6 flex items-center gap-3">
        <Button type="submit" disabled={!name.trim() || busy}>
          {busy ? "Enviando…" : "Enviar"}
        </Button>
        {done && (
          <span className="flex items-center gap-1 text-[13px] font-medium text-[#00c875]">
            <Check size={15} /> Resposta enviada!
          </span>
        )}
        {error && <span className="text-[13px] text-danger">{error}</span>}
      </div>
    </form>
  );
}
