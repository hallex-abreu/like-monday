// Paleta usada para o avatar colorido de cada workspace (estilo monday).
export const WS_COLORS = [
  "#579bfc",
  "#a25ddc",
  "#ff642e",
  "#00c875",
  "#e2445c",
  "#fdab3d",
];

export function workspaceColor(id: number): string {
  return WS_COLORS[id % WS_COLORS.length];
}
