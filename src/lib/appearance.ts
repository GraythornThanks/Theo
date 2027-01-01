// Keep the first-paint fallback in index.html in sync with this list.
export const appearances = [
  { id: "celadon", name: "青瓷", description: "宋体标题，分组排版" },
  { id: "indigo", name: "靛蓝", description: "紧凑清单，快速浏览" },
  { id: "yuzu", name: "柚子", description: "大按钮，宽行距" },
  { id: "mint", name: "冰薄荷", description: "原版布局" },
] as const;

export type Appearance = typeof appearances[number]["id"];

export function resolveAppearance(value: string | null): Appearance {
  return appearances.find(item => item.id === value)?.id ?? "celadon";
}
