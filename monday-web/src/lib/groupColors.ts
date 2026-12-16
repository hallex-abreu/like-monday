// Paleta de cores dos grupos do board (estilo monday).
export const GROUP_COLORS = [
  "#6161ff",
  "#00c875",
  "#e2445c",
  "#fdab3d",
  "#579bfc",
  "#ff642e",
  "#a25ddc",
  "#037f4c",
  "#9aadbd",
  "#66ccff",
];

// Escolhe a próxima cor ainda não usada pelos grupos; se todas já estiverem
// em uso, cicla pela paleta conforme a quantidade de grupos.
export function nextGroupColor(used: string[]): string {
  const free = GROUP_COLORS.find((c) => !used.includes(c));
  return free ?? GROUP_COLORS[used.length % GROUP_COLORS.length];
}
