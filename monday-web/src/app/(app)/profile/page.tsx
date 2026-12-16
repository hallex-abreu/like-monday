"use client";

import { useRef, useState } from "react";
import { Camera } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { useAuthStore } from "@/stores/authStore";
import { useUIStore } from "@/stores/uiStore";

const roleLabels: Record<string, string> = {
  owner: "Dono",
  admin: "Admin",
  member: "Membro",
  viewer: "Visualizador",
  guest: "Convidado",
};

export default function ProfilePage() {
  const user = useAuthStore((s) => s.user);
  const updateProfile = useAuthStore((s) => s.updateProfile);
  const changePassword = useAuthStore((s) => s.changePassword);
  const uploadPhoto = useAuthStore((s) => s.uploadPhoto);
  const toast = useUIStore((s) => s.toast);

  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(user?.name ?? "");
  const [savingName, setSavingName] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  if (!user) return null;

  async function onPickPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      await uploadPhoto(file);
      toast("Foto atualizada.");
    } catch {
      toast("Não foi possível enviar a foto.", "error");
    } finally {
      setUploading(false);
    }
  }

  async function onSaveName(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      toast("O nome precisa ter pelo menos 2 caracteres.", "error");
      return;
    }
    setSavingName(true);
    try {
      await updateProfile(trimmed);
      toast("Perfil atualizado.");
    } catch {
      toast("Não foi possível atualizar o perfil.", "error");
    } finally {
      setSavingName(false);
    }
  }

  async function onSavePassword(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 6) {
      toast("A senha precisa ter pelo menos 6 caracteres.", "error");
      return;
    }
    if (password !== passwordConfirm) {
      toast("As senhas não conferem.", "error");
      return;
    }
    setSavingPassword(true);
    try {
      await changePassword(password);
      setPassword("");
      setPasswordConfirm("");
      toast("Senha alterada.");
    } catch {
      toast("Não foi possível alterar a senha.", "error");
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-5">
        <h1 className="text-xl font-semibold text-ink">Meu perfil</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Seus dados pessoais e de acesso.
        </p>
      </div>

      <Card className="mb-4 flex items-center gap-4 p-5">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={onPickPhoto}
        />
        <Avatar name={user.name} src={user.photo_url} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-medium text-ink">{user.name}</p>
          <p className="truncate text-sm text-ink-muted">{user.email}</p>
          <div className="mt-1.5">
            <Badge>{roleLabels[user.role] ?? user.role}</Badge>
          </div>
        </div>
        <Button
          variant="secondary"
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
        >
          <Camera size={15} className="mr-1.5" />
          {uploading ? "Enviando…" : "Alterar foto"}
        </Button>
      </Card>

      <Card className="mb-4 p-5">
        <h2 className="mb-4 text-sm font-semibold text-ink">Dados pessoais</h2>
        <form onSubmit={onSaveName} className="flex flex-col gap-4">
          <Field label="Nome" htmlFor="profile-name">
            <Input
              id="profile-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={255}
            />
          </Field>
          <Field label="E-mail" hint="O e-mail de acesso não pode ser alterado.">
            <Input value={user.email} disabled />
          </Field>
          <div>
            <Button type="submit" disabled={savingName || name.trim() === user.name}>
              {savingName ? "Salvando…" : "Salvar"}
            </Button>
          </div>
        </form>
      </Card>

      <Card className="p-5">
        <h2 className="mb-4 text-sm font-semibold text-ink">Alterar senha</h2>
        <form onSubmit={onSavePassword} className="flex flex-col gap-4">
          <Field label="Nova senha" htmlFor="profile-password">
            <PasswordInput
              id="profile-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
            />
          </Field>
          <Field label="Confirmar nova senha" htmlFor="profile-password-confirm">
            <PasswordInput
              id="profile-password-confirm"
              value={passwordConfirm}
              onChange={(e) => setPasswordConfirm(e.target.value)}
              autoComplete="new-password"
            />
          </Field>
          <div>
            <Button type="submit" disabled={savingPassword || !password}>
              {savingPassword ? "Salvando…" : "Alterar senha"}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
