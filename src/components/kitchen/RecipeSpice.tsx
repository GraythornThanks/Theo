import { cn } from "@/lib/utils";
import { SPICE_LABELS, SPICE_LEVELS, type SpiceLevel } from "@/types/kitchen";

function Chili({ filled = true, size = 16 }: { filled?: boolean; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={filled ? "text-destructive" : "text-ic-tertiary"}
    >
      <path
        fill={filled ? "currentColor" : "none"}
        d="M12.3 6.8C9.6 8.5 10.6 15.3 2 19.8c6.7 1.2 15.3-2.2 16.6-8.8.5-3.4-3.4-6-6.3-4.2Z"
      />
      {filled && <path d="M13.2 10.1c-.4 1.6-1.1 3-2.1 4.2" stroke="white" strokeWidth="1.3" />}
      <g className={filled ? "text-[#337858] dark:text-[#83CEAB]" : undefined}>
        <path d="M16.8 7.1Q17 3 21.5 2.5" strokeWidth="2.2" />
        <path d="M12 6.8Q17 3 19 11l-3-1.5-1-2Z" fill="currentColor" />
      </g>
    </svg>
  );
}

export function SpicePicker({
  value,
  onChange,
}: {
  value: SpiceLevel | null;
  onChange: (level: SpiceLevel | null) => void;
}) {
  return (
    <div className="flex items-center gap-2 sm:gap-5 rounded-[8px] bg-card border border-border pl-3 pr-2 py-1.5 shadow-[var(--shadow-card)]">
      <span className="text-[14px] text-foreground">辣度</span>
      <div role="radiogroup" aria-label="辣度" className="flex gap-1 sm:gap-2">
        {SPICE_LEVELS.map((level) => (
          <label
            key={level}
            className={cn(
              "relative flex flex-col items-center justify-center w-12 sm:w-16 h-13 gap-0.5 rounded-[6px] text-[12px] leading-4",
              value === level
                ? "ic-selected bg-pastel-blush font-semibold text-foreground"
                : "text-muted-foreground hover:bg-muted",
            )}
          >
            <input
              type="radio"
              name="spiceLevel"
              value={level}
              checked={value === level}
              onChange={() => onChange(level)}
              className="absolute inset-0 size-full appearance-none cursor-pointer rounded-[6px]"
            />
            <Chili filled={level <= (value ?? 0)} size={22} />
            {SPICE_LABELS[level]}
          </label>
        ))}
      </div>
      {value ? (
        <button
          type="button"
          aria-label="清除辣度"
          onClick={() => onChange(null)}
          className="ml-auto h-11 px-2 rounded-[6px] cursor-pointer text-[13px] text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          清除
        </button>
      ) : (
        <span className="ml-auto px-2 text-[13px] text-muted-foreground">选填</span>
      )}
    </div>
  );
}

export function RecipeSpice({ level, compact }: { level?: SpiceLevel | null; compact?: boolean }) {
  if (!level) return null;
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1 text-[12.5px] font-semibold text-foreground"
      title={SPICE_LABELS[level]}
    >
      <span className="inline-flex -space-x-0.5">
        {SPICE_LEVELS.slice(0, level).map((n) => <Chili key={n} />)}
      </span>
      <span className={compact ? "sr-only" : undefined}>{SPICE_LABELS[level]}</span>
    </span>
  );
}
