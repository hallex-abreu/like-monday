import { Skeleton } from "@/components/ui/Skeleton";

// Skeleton da página de board: imita a estrutura (cabeçalho com nome + ações,
// tabs de views, e tabela com algumas linhas) para evitar layout shift no
// carregamento.
export function BoardPageSkeleton() {
  return (
    <div aria-busy="true" aria-live="polite">
      {/* Cabeçalho: nome do board + menu de ações à esquerda, botões à direita */}
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-6 w-7 rounded-md" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-28 rounded-md" />
          <Skeleton className="h-8 w-32 rounded-md" />
        </div>
      </div>

      {/* Tabs de views */}
      <div className="mb-4 flex items-center gap-1 border-b border-border pb-2">
        <Skeleton className="h-8 w-20 rounded-md" />
        <Skeleton className="h-8 w-20 rounded-md" />
        <Skeleton className="h-8 w-8 rounded-md" />
      </div>

      {/* Tabela fake: cabeçalho com 5 colunas e 6 linhas */}
      <div className="space-y-2">
        {/* Cabeçalho da tabela */}
        <div className="grid grid-cols-12 gap-2 rounded-md border border-border bg-card p-3">
          <Skeleton className="col-span-3 h-4" />
          <Skeleton className="col-span-2 h-4" />
          <Skeleton className="col-span-2 h-4" />
          <Skeleton className="col-span-2 h-4" />
          <Skeleton className="col-span-2 h-4" />
          <Skeleton className="col-span-1 h-4" />
        </div>
        {/* Linhas */}
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="grid grid-cols-12 gap-2 rounded-md border border-border bg-card p-3"
          >
            <Skeleton className="col-span-3 h-4" />
            <Skeleton className="col-span-2 h-4" />
            <Skeleton className="col-span-2 h-4" />
            <Skeleton className="col-span-2 h-4" />
            <Skeleton className="col-span-2 h-4" />
            <Skeleton className="col-span-1 h-4" />
          </div>
        ))}
      </div>
    </div>
  );
}
