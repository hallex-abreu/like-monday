export interface StatusOption {
  label: string;
  color: string;
}

export const STATUS_EMPTY: StatusOption = { label: "", color: "#c5c7d0" };

export function statusByLabel(
  label: string | null | undefined,
  options: StatusOption[],
): StatusOption {
  if (!label) return STATUS_EMPTY;
  return options.find((o) => o.label === label) ?? { label, color: "#808080" };
}
