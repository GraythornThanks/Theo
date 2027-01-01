import type { Appearance } from "@/lib/appearance";

const ink = "var(--art-ink)";
const leaf = "var(--art-leaf)";
const fruit = "var(--art-fruit)";
const glaze = "var(--art-glaze)";
const paper = "var(--art-paper)";

function TeaTable({ dinner }: { dinner: boolean }) {
  return (
    <>
      <ellipse cx="99" cy="99" rx="70" ry="7" fill={ink} opacity=".09" />
      {/* An arching branch with two loquats. */}
      <g fill="none" stroke={ink} strokeWidth="1.6">
        <path d="M52 84Q82 43 124 38Q150 35 171 10M106 43Q124 37 132 13M138 34Q162 41 163 59" />
        <path d="M129 24Q119 28 111 18C126 11 138 4 149 7Q144 16 129 24Z" fill={leaf} stroke="none" />
        <path d="M155 25Q157 13 177 6Q177 20 155 25Z" fill={ink} stroke="none" />
        <path d="M122 38Q145 33 155 53Q134 56 122 38Z" fill={leaf} stroke="none" />
        <path d="M103 44Q87 45 78 28Q94 26 103 44Z" fill={ink} stroke="none" />
        <path d="M151 38C170 35 175 41 181 47Q164 52 151 38Z" fill={ink} stroke="none" />
        <path d="M123 39L149 50M153 38L176 46M128 25Q135 15 144 10" stroke={paper} strokeWidth=".9" />
        <path d="M139 65Q148 49 157 46M161 55L167 62" />
        <path d="M147 57C138 50 126 62 127 73C128 85 140 88 148 79C154 73 154 61 147 57Z" stroke="none" fill={fruit} />
        <path d="M162 56C153 57 148 70 154 79C161 89 177 84 177 71C176 62 171 55 162 56Z" stroke="none" fill={fruit} />
        <path d="M134 64L136 62M159 63L161 61" stroke={paper} strokeWidth="2.5" />
        <path d="M169 80L171 78M136 80L139 80" />
      </g>
      <g stroke={ink} strokeWidth="1.65">
        <path d="M19 90Q74 79 134 90C131 103 31 104 19 90Z" fill={glaze} />
        <ellipse cx="76.5" cy="90" rx="57.5" ry="5.3" fill={paper} />
        <path d="M57 83L58 92Q74 95 94 92L96 82Z" fill={glaze} />
        <path d="M22 51C31 81 46 89 75 89C108 89 120 75 130 51Z" fill={paper} />
        <path d="M32 66Q36 81 58 87Q87 94 107 81Q83 88 59 81Q44 78 32 66Z" fill={glaze} stroke="none" />
        <path d="M26 59Q65 69 126 59" fill="none" strokeWidth="1.1" />
        <ellipse cx="76" cy="51" rx="54" ry="8" fill={glaze} />
        {dinner ? (
          <g fill={paper}>
            <path d="M34 49Q35 39 45 39Q47 28 61 31Q72 21 83 30Q99 29 104 40Q117 40 118 50Q79 59 34 49Z" />
            <path d="M52 44L54 42M64 37L65 39M78 44L80 43M90 36L92 37" />
            <path d="M5 14L85 49M10 5L82 46" strokeWidth="2.8" />
          </g>
        ) : (
          <g fill={paper}>
            <path d="M31 50L34 47C54 45 55 35 76 35C97 35 99 45 119 47L122 50Q80 60 31 50Z" />
            <path d="M66 25Q76 22 86 25L82 36Q76 39 70 36Z" fill={glaze} />
            <path d="M66 25Q76 29 86 25M52 45Q76 51 101 45" fill="none" strokeWidth="1.1" />
            <path d="M42 31C52 19 33 20 45 7M52 30C61 22 50 20 55 14" fill="none" stroke={leaf} />
          </g>
        )}
      </g>
      <path d="M75 82Q71 73 58 69Q69 69 75 74Q79 65 89 66Q86 74 78 76Q87 75 91 71Q89 80 75 82" fill={ink} />
      <path d="M43 105L15 110M170 94L188 95M94 108L121 108" stroke={ink} opacity=".55" />
    </>
  );
}

function Breakfast({ dinner }: { dinner: boolean }) {
  return (
    <g stroke={ink} strokeWidth="2.8">
      <ellipse cx="98" cy="98" rx="68" ry="8" fill={ink} opacity=".12" stroke="none" />
      <g transform="rotate(-9 95 63)">
        <path d="M133 47L179 32Q188 29 189 38Q190 45 183 47L136 55Z" fill={fruit} />
        <circle cx="181" cy="39" r="2" fill={paper} />
        <path d="M28 54Q26 95 86 96Q136 96 142 55Z" fill={fruit} />
        <ellipse cx="85" cy="52" rx="57" ry="36" fill={paper} />
        <ellipse cx="85" cy="52" rx="51" ry="30" fill={ink} />
        <path d="M51 63Q30 44 58 39Q69 22 91 30Q125 21 122 46Q142 67 112 67Q103 83 82 72Q59 78 51 63Z" fill={paper} stroke="none" />
        <ellipse cx="85" cy="50" rx="19" ry="16" fill={glaze} />
        <path d="M74 48Q76 41 84 40" fill="none" stroke={paper} strokeWidth="4" />
        <path d="M58 47L61 48M110 55L114 53M73 66L75 65" stroke={leaf} strokeWidth="3.5" />
      </g>
      <path d="M17 33L9 26M27 25L25 12M36 26L41 18" stroke={ink} />
      <path d="M112 85C112 70 129 71 134 74Q154 66 156 86Q156 105 135 104Q114 106 112 85Z" fill={dinner ? "#EC6740" : glaze} />
      <path d="M134 75Q120 77 119 64Q136 62 134 75Q137 57 152 62Q150 76 134 75Z" fill={leaf} />
      <path d="M121 85L123 82M129 97L131 98" stroke={paper} strokeWidth="3.2" />
      <path d="M16 76L11 88M8 81L20 84" />
    </g>
  );
}

export function TableDrawing({ appearance, dinner = false, className }: {
  appearance: Extract<Appearance, "celadon" | "yuzu">;
  dinner?: boolean;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 194 116" aria-hidden="true" fill="none" strokeLinecap="round" strokeLinejoin="round" className={className}>
      {appearance === "celadon" ? <TeaTable dinner={dinner} /> : <Breakfast dinner={dinner} />}
    </svg>
  );
}
