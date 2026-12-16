"use client";

import { Button } from "@/components/ui/Button";

interface DeleteConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  onConfirm: () => void;
  onCancel: () => void;
  isLoading?: boolean;
}

export function DeleteConfirmModal({
  open,
  title,
  description,
  onConfirm,
  onCancel,
  isLoading = false,
}: DeleteConfirmModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="w-full max-w-sm rounded-lg bg-card p-6 shadow-lg">
        <h2 className="mb-2 text-lg font-semibold text-ink">{title}</h2>
        <p className="mb-6 text-[13px] text-ink-muted">{description}</p>
        <div className="flex gap-3 justify-end">
          <Button
            size="sm"
            variant="secondary"
            onClick={onCancel}
            disabled={isLoading}
          >
            Cancelar
          </Button>
          <Button
            size="sm"
            variant="danger"
            onClick={onConfirm}
            disabled={isLoading}
          >
            Excluir
          </Button>
        </div>
      </div>
    </div>
  );
}
