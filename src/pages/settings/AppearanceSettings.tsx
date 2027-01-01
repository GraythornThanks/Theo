import { useState } from "react";
import { BookOpen, CalendarDays, Check, Monitor, Moon, Plus, Sun } from "lucide-react";
import { TableDrawing } from "@/components/contour/TableDrawing";
import { SegmentedControl } from "@/components/ui/segmented";
import { appearances, type Appearance } from "@/lib/appearance";
import { usePlannerStore } from "@/stores/plannerStore";
import type { ThemeMode } from "@/types/planner";

type Preview = "day" | "recipes";

function Sample({ style, preview }: { style: Appearance; preview: Preview }) {
  const recipes = preview === "recipes";
  return (
    <span className="style-sample" data-appearance={style} aria-hidden="true">
      <span className="mini-heading">
        <strong>{recipes ? "私房菜本" : "今日安排"}</strong>
        {recipes ? <span className="mini-new"><Plus />新建</span> :
          style === "celadon" || style === "yuzu" ? <TableDrawing appearance={style} /> :
          <CalendarDays />}
      </span>
      {recipes ? (
        <span className="mini-recipes">
          {["葱油拌面", "清蒸鲈鱼"].map((name, i) => (
            <span key={name}>
              <strong>{name}</strong>
              <span>{i ? "5 步" : "4 步"}</span>
              <span className="mini-order"><Plus />点菜</span>
            </span>
          ))}
        </span>
      ) : (
        <span className="mini-tasks">
          <span><i><Check /></i>去早市买菜</span>
          <span><i />朋友来吃饭<time>18:30</time></span>
          {style === "indigo" && <span><i />整理菜谱</span>}
        </span>
      )}
    </span>
  );
}

export function AppearanceSettings() {
  const appearance = usePlannerStore(s => s.appearance);
  const setAppearance = usePlannerStore(s => s.setAppearance);
  const theme = usePlannerStore(s => s.theme);
  const setTheme = usePlannerStore(s => s.setTheme);
  const [preview, setPreview] = useState<Preview>("day");

  return (
    <section aria-labelledby="set-appearance" className="appearance-settings">
      <h2 id="set-appearance" className="sr-only">外观与效率</h2>
      <div className="style-heading">
        <div>
          <h3 id="style-title">界面风格</h3>
          <p id="style-hint">选择后自动保存在本机</p>
        </div>
        <SegmentedControl<Preview>
          ariaLabel="预览内容"
          value={preview}
          onChange={setPreview}
          options={[
            { value: "day", label: "日程", icon: <CalendarDays size={14} /> },
            { value: "recipes", label: "菜本", icon: <BookOpen size={14} /> },
          ]}
        />
      </div>
      <div className="style-options" role="radiogroup" aria-labelledby="style-title" aria-describedby="style-hint">
        {appearances.map(({ id, name, description }) => (
          <label key={id} className="style-option">
            <input
              type="radio"
              name="appearance"
              className="absolute inset-0 z-10 size-full cursor-pointer opacity-0"
              aria-label={name}
              aria-describedby={`style-${id}`}
              checked={id === appearance}
              onChange={() => setAppearance(id)}
            />
            <span className="style-frame">
              <Sample style={id} preview={preview} />
              <span className="style-caption">
                <span>
                  <strong>{name}</strong>
                  <span id={`style-${id}`}>{description}</span>
                </span>
                <span className="style-check" aria-hidden="true">{id === appearance && <Check size={13} strokeWidth={3} />}</span>
              </span>
            </span>
          </label>
        ))}
      </div>
      <div className="style-mode">
        <h3>明暗模式</h3>
        <SegmentedControl<ThemeMode>
          ariaLabel="切换界面主题"
          value={theme}
          onChange={setTheme}
          options={[
            { value: "system", label: "跟随系统", icon: <Monitor size={15} /> },
            { value: "light", label: "浅色", icon: <Sun size={15} /> },
            { value: "dark", label: "深色", icon: <Moon size={15} /> },
          ]}
        />
      </div>
    </section>
  );
}
