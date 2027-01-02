import { Input } from "@/components/ui/input";

export const DEFAULT_SCRAP_RATE = 0.005;

interface Props {
  value?: number | null;
  onChange: (rate: number | null) => void;
  fallback?: number;
}

export function ScrapRateInput({ value, onChange, fallback = DEFAULT_SCRAP_RATE }: Props) {
  return (
    <div className="flex items-center gap-2">
      <Input
        aria-label="Tỷ lệ bù hao"
        type="number"
        min={0}
        max={0.9999}
        step="any"
        value={value ?? ""}
        placeholder={String(fallback)}
        onChange={(event) => onChange(event.target.value === "" ? null : event.target.valueAsNumber)}
        className="h-9 flex-1"
      />
      <span className="shrink-0 text-sm text-muted-foreground">
        ≈ {Math.round((value ?? fallback) * 100000) / 1000}%
      </span>
    </div>
  );
}
