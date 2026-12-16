"use client";

import type { CellValue, Column, ItemValues, LocationValue, NotesValue, TimelineValue } from "@/lib/types";
import { StatusCell } from "./StatusCell";
import { TextCell } from "./TextCell";
import { NumberCell } from "./NumberCell";
import { DateCell } from "./DateCell";
import { PersonCell } from "./PersonCell";
import { FileCell } from "./FileCell";
import { DropdownCell } from "./DropdownCell";
import { TimelineCell } from "./TimelineCell";
import { ConfirmationCell } from "./ConfirmationCell";
import { DocCell } from "./DocCell";
import { PhoneCell } from "./PhoneCell";
import { EmailCell } from "./EmailCell";
import { LinkCell } from "./LinkCell";
import { CountryCell } from "./CountryCell";
import { RatingCell } from "./RatingCell";
import { HourCell } from "./HourCell";
import { ConnectCell } from "./ConnectCell";
import { LongTextCell } from "./LongTextCell";
import { NotesCell } from "./NotesCell";
import { AutoIdCell } from "./AutoIdCell";
import { LocationCell } from "./LocationCell";
import { WorldClockCell } from "./WorldClockCell";
import { CreativeBriefCell } from "./CreativeBriefCell";
import { ButtonCell } from "./ButtonCell";
import { AiCell } from "./AiCell";

interface CellRendererProps {
  column: Column;
  values: ItemValues;
  onChange: (value: CellValue) => void;
  // Necessário apenas para `auto_id`. Outros tipos ignoram.
  itemId?: number;
}

// Dispatcher: escolhe o componente de célula conforme o tipo da coluna.
export function CellRenderer({ column, values, onChange, itemId }: CellRendererProps) {
  const raw = values[String(column.id)] ?? null;

  switch (column.type) {
    case "status":
    case "priority":
      return (
        <StatusCell column={column} value={raw as string | null} onChange={onChange} />
      );
    case "dropdown":
      return (
        <DropdownCell column={column} value={raw as string[] | null} onChange={onChange} />
      );
    case "timeline":
      return (
        <TimelineCell value={raw as TimelineValue | null} onChange={onChange} />
      );
    case "confirmation":
      return (
        <ConfirmationCell value={raw as boolean | null} onChange={onChange} />
      );
    case "person":
      return (
        <PersonCell
          value={raw as string | string[] | null}
          onChange={(v) => onChange(v as CellValue)}
        />
      );
    case "date":
      return <DateCell value={raw as string | null} onChange={onChange} />;
    case "number":
      return (
        <NumberCell value={raw as number | string | null} onChange={onChange} />
      );
    case "file":
      return <FileCell value={raw as number[] | null} onChange={onChange} />;
    case "doc":
      return <DocCell value={raw as string | null} onChange={onChange} />;
    case "phone":
      return <PhoneCell value={raw as string | null} onChange={onChange} />;
    case "email":
      return <EmailCell value={raw as string | null} onChange={onChange} />;
    case "link":
      return <LinkCell value={raw as string | null} onChange={onChange} />;
    case "country":
      return <CountryCell value={raw as string | null} onChange={onChange} />;
    case "rating":
      return <RatingCell value={raw as number | null} onChange={onChange} />;
    case "hour":
      return <HourCell value={raw as number | null} onChange={onChange} />;
    case "connect_boards":
      return <ConnectCell value={raw as string | null} onChange={onChange} />;
    case "long_text":
      return (
        <LongTextCell value={raw as string | null} onChange={(v) => onChange(v)} />
      );
    case "notes":
      return (
        <NotesCell
          value={raw as NotesValue[] | null}
          onChange={(v) => onChange(v)}
        />
      );
    case "auto_id":
      // Célula read-only: usa o `Item.ID` direto + prefixo da coluna.
      // `itemId` é obrigatório; se não vier, cai para `#?` para não crashar.
      return <AutoIdCell column={column} itemId={itemId ?? 0} />;
    case "location":
      return (
        <LocationCell value={raw as LocationValue | null} onChange={(v) => onChange(v)} />
      );
    case "world_clock":
      return <WorldClockCell value={raw as string | null} onChange={onChange} />;
    case "creative_brief":
      return (
        <CreativeBriefCell value={raw as string | null} onChange={onChange} />
      );
    case "button":
      return <ButtonCell column={column} itemId={itemId} />;
    case "ai":
      return (
        <AiCell
          column={column}
          values={values}
          value={raw as string | null}
          onChange={(v) => onChange(v)}
          itemId={itemId}
        />
      );
    case "text":
    default:
      return <TextCell value={raw as string | null} onChange={onChange} />;
  }
}
