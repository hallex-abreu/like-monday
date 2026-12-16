"use client";

interface DateCellProps {
  value: string | null;
  onChange: (value: string | null) => void;
}

export function DateCell({ value, onChange }: DateCellProps) {
  return (
    <input
      type="date"
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value || null)}
      className="h-full w-full bg-transparent px-3 text-center text-sm text-ink outline-none focus:bg-primary/5"
    />
  );
}
