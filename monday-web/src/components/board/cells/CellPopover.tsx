"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";

interface CellPopoverProps {
  open: boolean;
  onClose: () => void;
  anchorRef: RefObject<HTMLElement | null>;
  children: ReactNode;
  className?: string;
  // ID único por instância. Evita colisão quando vários CellPopovers
  // coexistem no DOM (ex.: header do grupo + popover da célula).
  popoverId?: string;
}

const VIEWPORT_MARGIN = 8;

export function CellPopover({
  open,
  onClose,
  anchorRef,
  children,
  className,
  popoverId,
}: CellPopoverProps) {
  const [pos, setPos] = useState<{ top: number; left: number; minWidth: number } | null>(null);
  // Altura disponível abaixo da âncora até a borda inferior do viewport.
  // Aplicada como `maxHeight` inline na própria div (junto com `overflowY`)
  // para que o scroll viva no popover, independente do conteúdo.
  const [maxHeight, setMaxHeight] = useState<number | null>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const fallbackId = useId();
  const id = popoverId ?? `cell-popover-${fallbackId}`;

  // Posição inicial e em scroll/resize: ancora à esquerda da célula (sem
  // translateX(-50%)) para que o popover cresça para a direita e não cubra o
  // texto da coluna por baixo dele. O minWidth garante que ele nunca fica
  // menor que a célula-âncora.
  useEffect(() => {
    if (!open || !anchorRef.current) {
      setPos(null);
      setMaxHeight(null);
      return;
    }

    const el = anchorRef.current;

    function update() {
      const rect = el.getBoundingClientRect();
      // Altura útil: do ponto Y do popover até a borda inferior do viewport,
      // menos uma folga pra não encostar. clamp mínimo de 120px.
      const avail = Math.max(
        120,
        window.innerHeight - rect.bottom - VIEWPORT_MARGIN,
      );
      setMaxHeight(avail);
      setPos({ top: rect.bottom + 4, left: rect.left, minWidth: rect.width });
    }

    update();
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [open, anchorRef]);

  // Depois de renderizado, mede o popover real e, se ele ultrapassar a borda
  // direita do viewport, reescreve o `left` para a posição correta (em vez de
  // aplicar um translate por cima de uma âncora errada). Isso evita que
  // células perto do fim da tabela fiquem com o modal cortado.
  //
  // Roda em useLayoutEffect para evitar flicker de popover fora da tela antes
  // do ajuste; também observa resize do viewport (pode acontecer enquanto está
  // aberto, ex.: rotação de tela, devtools abrindo/fechando).
  useLayoutEffect(() => {
    if (!open || !pos) return;
    const ANCHOR = anchorRef.current;
    const POPOVER = popoverRef.current;
    if (!ANCHOR || !POPOVER) return;

    function adjust() {
      const popRect = POPOVER!.getBoundingClientRect();
      const anchorRect = ANCHOR!.getBoundingClientRect();
      const overflow = popRect.right - (window.innerWidth - VIEWPORT_MARGIN);
      if (overflow <= 0) return;

      // Empurra o popover para a esquerda só o suficiente para caber.
      // Mas respeita a margem esquerda do viewport (margin) e não vai além
      // do início da âncora — assim o popover continua visualmente ligado
      // ao anchor que o abriu.
      const ideal = popRect.left - overflow;
      const minLeft = VIEWPORT_MARGIN;
      const maxLeft = Math.max(minLeft, anchorRect.left);
      const nextLeft = Math.min(Math.max(ideal, minLeft), maxLeft);

      setPos((p) => (p ? { ...p, left: nextLeft } : p));
    }

    adjust();
    window.addEventListener("resize", adjust);
    window.addEventListener("scroll", adjust, true);
    return () => {
      window.removeEventListener("resize", adjust);
      window.removeEventListener("scroll", adjust, true);
    };
  }, [open, pos, anchorRef]);

  // Fecha em clique fora do popover e do anchor.
  // Usa mousedown (não click) para fechar antes de selects nativos abrirem.
  // Usa popoverRef (em vez de getElementById) para não colidir com outros
  // CellPopovers montados simultaneamente.
  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      const target = e.target as Node;
      if (anchorRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      // Não fecha se o clique é em um modal aberto por cima deste popover.
      // (Ex.: AddColumnModal com overlay z-50; sem isso, qualquer clique no
      // overlay do modal pai fecharia a célula instantaneamente.)
      const inModal = (target as HTMLElement).closest?.('[data-cell-popover-ignore]');
      if (inModal) return;
      onClose();
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open, onClose, anchorRef]);

  if (!open || !pos) return null;

  return createPortal(
    <div
      ref={popoverRef}
      id={id}
      className={className}
      style={{
        position: "fixed",
        top: pos.top,
        left: pos.left,
        // Garante que o popover nunca fique mais estreito que a célula
        // que o abriu — evita que o conteúdo da célula vaze por baixo
        // do popover em colunas estreitas.
        minWidth: pos.minWidth,
        // Tamanho fixo calculado a partir do espaço disponível no viewport.
        // O scroll fica na própria div — sem truque de flex + min-h-0 na
        // árvore interna: a altura limitada aqui torna `overflowY: auto`
        // suficiente pra qualquer conteúdo.
        maxHeight: maxHeight ?? undefined,
        overflowY: maxHeight != null ? "auto" : undefined,
        // Fica acima do Modal (que usa z-50) para que o popover da célula
        // não seja escondido pelo overlay do modal pai (ex.: AddColumnModal).
        zIndex: 60,
      }}
    >
      {children}
    </div>,
    document.body,
  );
}
