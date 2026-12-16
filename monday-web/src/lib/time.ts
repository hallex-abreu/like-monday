// Formata uma data ISO como tempo relativo curto ("agora", "há 5 min", "há 2 h",
// "há 3 d"); para mais de uma semana cai no formato absoluto pt-BR.
export function formatRelative(iso: string): string {
  const date = new Date(iso);
  const diffMs = Date.now() - date.getTime();
  const sec = Math.floor(diffMs / 1000);

  if (sec < 45) return "agora";
  const min = Math.floor(sec / 60);
  if (min < 60) return `há ${min} min`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `há ${days} d`;

  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

// Texto "dias restantes" até uma data alvo (YYYY-MM-DD), contado a partir de hoje.
export function daysLeftLabel(target: string | null): string | null {
  if (!target) return null;
  const end = new Date(`${target}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = Math.round((end.getTime() - today.getTime()) / 86_400_000);

  if (diff === 0) return "Termina hoje";
  if (diff === 1) return "Falta 1 dia";
  if (diff > 1) return `Faltam ${diff} dias`;
  if (diff === -1) return "Atrasado há 1 dia";
  return `Atrasado há ${Math.abs(diff)} dias`;
}
