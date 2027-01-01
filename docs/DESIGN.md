---
version: "2.0"
name: "Icemint Contour"
edition: "Theo Unified (Planner × Kitchen)"
description: "Theo 个人效率与私厨生活一体化设计系统：冰白画布、无边框纯白轻卡、4–8px 硬朗低圆角、行内双字重标题、单一清透蓝绿主色与五色平级马卡龙、1.5px 墨线选中态与单色蓝绿轮廓插画；在统一视觉基因下重塑物理备菜碗、调料架、火候计时与三温区冰箱，并在灶台跟做模式启用深墨青高对比专享主题。"
platforms:
  - "Web PWA (Desktop & Mobile)"
  - "Capacitor 7 Android APK"
  - "WeChat Public WebView (/invite)"
colors:
  primary: "#2BB7BA"
  on-primary: "#FFFFFF"
  primary-soft: "#BFE9EA"
  ink: "#1F2326"
  light:
    page: "#F5F8FA"
    card: "#FFFFFF"
    band: "#D8EFEC"
    disc: "#FDF3E1"
    muted: "#EDF2F5"
    text: "#2A2F33"
    secondary: "#5C686E"
    tertiary: "#7C888E"
    hairline: "#E1E7EB"
    ring-rest: "#C3CCD2"
    tab-rest: "#56626A"
  pastel:
    lavender:
      fill: "#E7E7F5"
      edge: "#C8C8E6"
    cream:
      fill: "#FDF3E1"
      edge: "#EAD4AC"
    ice:
      fill: "#D9EDF0"
      edge: "#B1D7DD"
    blush:
      fill: "#FFDEDA"
      edge: "#F0BCB5"
    mint:
      fill: "#D8EFEC"
      edge: "#AFDBD6"
  dark:
    page: "#12181B"
    card: "#1B2428"
    band: "#17302F"
    disc: "#253036"
    muted: "#222D33"
    text: "#EEF3F5"
    secondary: "#A5B1B6"
    tertiary: "#7C888E"
    hairline: "#28353B"
    ring-rest: "#4B5B63"
    tab-rest: "#8F9FA6"
    primary: "#3CC6C9"
    on-primary: "#0D191A"
    primary-soft: "#1E4A4C"
    ink: "#EEF3F5"
  semantic:
    ember-red:
      light: "#C4483E"
      dark: "#E57368"
      role: "高优 !高 / 大火 / 运行中倒计时 / 忌口冲突 / 冰箱临期 / 危险删除"
    simmer-amber:
      light: "#C98223"
      dark: "#E6A94D"
      role: "中优 !中 / 小火 / 暂停倒计时 / 聚餐已截单 / 草稿 / 冰箱缺料提示"
    teal-ready:
      light: "#2BB7BA"
      dark: "#3CC6C9"
      role: "低优 !低 / 已完成 / 备菜碗就绪 / 已点菜 / 现在就能做"
    quiet-rest:
      light: "#C3CCD2"
      dark: "#4B5B63"
      role: "无优先级 / 关火 / 已归档"
  cook-mode:
    canvas: "#0F191C"
    surface: "#18262B"
    surface-active: "#1F3138"
    border: "#2B4048"
    ink: "#F2F7F8"
    muted: "#9EB0B6"
    accent: "#3CC6C9"
    on-accent: "#0A1819"
    ready-bg: "#163836"
    ready-border: "#2D6E6B"
    fire: "#E05247"
    simmer: "#E6A94D"
typography:
  font-sans: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", \"SF Pro Display\", \"PingFang SC\", \"HarmonyOS Sans SC\", \"MiSans\", \"Noto Sans SC\", \"Microsoft YaHei\", system-ui, sans-serif"
  hero-figure:
    fontSize: "46px"
    fontWeight: "700"
    lineHeight: "1.1"
    numeric: "tabular-nums"
  detail-title:
    fontSize: "28-30px"
    fontWeight: "600 + 300"
    lineHeight: "1.15"
  screen-title:
    fontSize: "24-27px"
    fontWeight: "600 + 300"
    lineHeight: "1.15"
  tile-figure:
    fontSize: "22px"
    fontWeight: "700"
    lineHeight: "1.2"
    numeric: "tabular-nums"
  section-head:
    fontSize: "16-17px"
    fontWeight: "600"
    lineHeight: "1.35"
  body-desktop:
    fontSize: "14px"
    fontWeight: "400"
    lineHeight: "1.5"
  body-touch:
    fontSize: "15.5px"
    fontWeight: "400"
    lineHeight: "1.55"
  cook-step-card:
    fontSize: "20-22px"
    fontWeight: "500"
    lineHeight: "1.7"
  cook-step-deck:
    fontSize: "24-28px"
    fontWeight: "600"
    lineHeight: "1.65"
  cook-step-num:
    fontSize: "36-56px"
    fontWeight: "700"
    lineHeight: "1.0"
    numeric: "tabular-nums"
  tab-label:
    fontSize: "10.5px"
    fontWeight: "600"
    lineHeight: "1.0"
rounded:
  bar: "4px"
  icon-tile: "5px"
  bowl-rim: "5px"
  control: "6px"
  card: "8px"
  bowl-body: "0 0 50% 50% / 0 0 38px 38px"
  circle: "9999px"
shadows:
  light:
    card: "0 3px 8px rgba(31, 35, 38, 0.07)"
    bar: "0 -2px 8px rgba(31, 35, 38, 0.06)"
    float: "0 4px 12px rgba(31, 35, 38, 0.14)"
  dark:
    card: "0 3px 10px rgba(0, 0, 0, 0.32)"
    bar: "0 -2px 10px rgba(0, 0, 0, 0.36)"
    float: "0 6px 18px rgba(0, 0, 0, 0.48)"
layout:
  rail-width: "64px"
  rail-width-expanded-badge: "68-72px"
  context-sidebar: "252-268px"
  detail-panel: "384px"
  detail-inline-breakpoint: "1180px"
  mobile-breakpoint: "768px"
  touch-target: "44px"
  cook-touch-target: "52-56px"
---

# Theo 界面风格

设置中的四套风格共享路由、功能、数据和操作顺序。青瓷是默认风格，冰薄荷保留了原来的视觉设计。下方第 1 节起及文档头部的颜色与尺寸记录冰薄荷的设计基线。

| 风格 | 标题与页面 | 列表和操作 |
| --- | --- | --- |
| 青瓷 `celadon` | 宋体、青釉底色、盖碗与枇杷插画 | 宽屏展开导航，同组任务用细线分隔，菜本保留分碗图标 |
| 靛蓝 `indigo` | 无衬线、蓝灰色、方形勾选框 | 单列菜本与习惯，数字碗数，紧凑用料表 |
| 柚子 `yuzu` | 暖色、圆角、煎锅与早餐插画 | 大号操作区，整行点菜按钮，大字步骤 |
| 冰薄荷 `mint` | 双字重、冰白底、轮廓插画 | 独立任务卡片，原版菜本布局 |

- `src/lib/appearance.ts` 定义选项。首屏在 `index.html` 读取 `theo.appearance`，新增选项时同步更新首屏的可用值。明暗模式继续使用 `theo.theme`。
- `src/index.css` 保留基础样式和跟做页专用颜色。`src/styles/appearance.css` 定义风格变量，根节点和每张缩略图各自使用对应的 `data-appearance`。颜色、字体和圆角优先用变量，布局差异在 `layouts.css` 里用页面类名限定范围，缩略图样式在 `style-picker.css`。
- 固定在厨房页面底部的操作栏与桌面导航共享 `--nav-width`。移动端保留原有安全区、手势及底栏顺序。任务优先级和危险操作的颜色独立于风格的主色。灶台跟做保持统一的深色高对比模式。

---

## 1. 设计哲学与双域融合基调（Visual Theme & Dual-Domain Philosophy）

### 1.1 产品命题与统一气质

Theo 将两种情绪温度截然不同的日常场景收敛在同一套工作台中：
- **效率域（Planner）**：冷静、克制、结构化——自然语言速记、清单与看板、日历与跨日泳道时间线、四象限矩阵、习惯打卡与热力图。
- **厨房域（Kitchen）**：直观、具象、带烟火气——92+ 道物理分碗私房菜本、灶台火候与行内倒计时、好友聚餐与 `/invite` 微信点菜、超市动线买菜清单、三温区虚拟冰箱与灶台跟做模式。

**Icemint Contour** 如清晨推窗时的冷冽空气：全站铺陈极淡的冰白画布（`#F5F8FA`），纯白无边框卡片以单层微弱阴影轻落其上；所有控件遵循硬朗克制的低圆角（`4–8px`，绝不使用肥胖胶囊按钮）；标题采用「核心词加粗 + 其余词极细」的行内双字重；色彩高度配给，唯一饱和品牌主色为清透蓝绿（Teal `#2BB7BA`），其余信息通过五色极浅马卡龙整块铺底、以及 `1.5px` 近黑墨线（Ink `#1F2326`）勾勒秩序。

### 1.2 效率与私厨如何在同一视觉语言中自洽

1. **用「轮廓几何」而非「复古拟物材质」承载厨房物理隐喻**：
   - 私厨最有价值的体验资产是物理备菜碗（`Bowl`）、调料搁板（`SeasoningShelf`）与微型碗影（`BowlGlyphs`）。
   - 融合后不再沿用旧版搪瓷盆底 `#E9EDE6`、青花钴蓝 `#1F4C9A` 与展示字体，而是直接用 Icemint 标志性的 `1.2px–1.5px` 墨线（`--ic-ink`）+ 纯白器身 + 五色马卡龙碗沿绘制——让每一只备菜碗都像从 `ContourDrawing` 轮廓插画中走出来的可交互器皿。
2. **双域共享同一套克制的功能语义色**：
   - 效率域的优先级（`!高 / !中 / !低 / 无`）与厨房域的火力/状态（`大火·运行倒计时·忌口·临期 / 小火·暂停倒计时·截单·草稿 / 备齐·已点·可做 / 关火·归档`）共用同一组 **珊瑚红 `#C4483E` · 慢炖琥珀 `#C98223` · 清透蓝绿 `#2BB7BA` · 静默灰 `#C3CCD2`**，绝不出现两套互相打架的色盘。
3. **唯一获准的场景化反转——灶台跟做深色沉浸模式（`.cook-theme`）**：
   - 逛菜本、排聚餐、理冰箱与做日程保持完全一致的浅/深色跟随体验；
   - 唯独进入 `/recipes/:id/cook` 实操跟做时，全屏切换为与 Icemint 深色同源的 **深墨青（Deep Kettle Slate `#0F191C`）** 高对比防油污大字主题，面向 60–90cm 灶台架屏、油烟蒸汽反光与长时 `WakeLock` 续航做专门人机工程优化。

**八大标志性视觉基因：**
- 冰白底 `#F5F8FA`（深色 `#12181B`）+ 纯白无边框 `8px` 卡片 + 单层中性柔影
- 行内双字重标题：中文核心词 `600 Semibold` + 其余 `300 Light`（英文 `700 + 300`）
- 单一品牌主色 Teal `#2BB7BA`（深色 `#3CC6C9`），严格控制在单屏视觉面积的 `5%–8%`
- 全站硬朗低圆角 `4 / 5 / 6 / 8px`，按钮与标签严禁 `9999px` 胶囊形态
- 五色平级马卡龙（Lavender / Cream / Ice / Blush / Mint）整块铺底，不表达装饰渐变
- 「选中 / 当前」统一使用 `1.5px` 墨线内描边（`.ic-selected`）+ 字重加粗，不改底色、不产生布局抖动
- 双色图标（`1.5px` 墨线 + Teal 闭合填色）与 `5px` 墨框马卡龙图标砖
- 每屏至多一幅单色蓝绿 `ContourDrawing` 轮廓插画（黑线、白底、舞台圆盘、地平线、唯一一块 Teal）

---

## 2. 色彩体系与 CSS Token 映射（Color System & CSS Custom Properties）

所有颜色必须通过 `src/index.css` 中的 CSS 自定义属性（及 Tailwind v4 `@theme inline` 映射）引用，禁止在业务组件中硬编码散落十六进制色值。

### 2.1 单一品牌主色（Accent）

| Token | 浅色 (`:root`) | 深色 (`.dark`) | 使用职责 |
| :--- | :--- | :--- | :--- |
| `--primary` | `#2BB7BA` | `#3CC6C9` | 主操作方板按钮、移动端 FAB、活跃导航图标与文字、进度条/进度环填充、已完成复选框、备齐后的物理备菜碗碗沿、已点菜状态、双色图标闭合填充层、每幅 `ContourDrawing` 唯一一块蓝绿部件 |
| `--primary-foreground` | `#FFFFFF` | `#0D191A` | `--primary` 实底上的高对比文字与勾选图标 |
| `--ic-teal-soft` | `#BFE9EA` | `#1E4A4C` | 图表常规柱体、未启动的行内计时芯片（`.time-chip`）底色 |

> **主色配给红线**：蓝绿色在常规页面占比约 `5%–8%`。**绝不**将 `--primary` 用作整张卡片背景、整块页面横幅（Hero Band 用薄荷 `--ic-band`）、或普通正文文字链接色。

### 2.2 画布、表面与墨线（Canvas, Surfaces & Ink）

| Token | 浅色 (`:root`) | 深色 (`.dark`) | 角色与说明 |
| :--- | :--- | :--- | :--- |
| `--background` | `#F5F8FA` | `#12181B` | 全站页面画布底色，贯穿状态栏安全区与底部安全区 |
| `--card` / `--popover` | `#FFFFFF` | `#1B2428` | 纯白卡片、行卡片、弹窗、抽屉、底栏、薄荷头图带上的插画圆盘 |
| `--ic-band` / `--accent` | `#D8EFEC` | `#17302F` | 习惯详情、聚餐点菜单（`/events`）、微信点菜页（`/invite`）顶部 Mint Hero Band |
| `--ic-disc` | `#FDF3E1` | `#253036` | `ContourDrawing` 位于白卡或冰白画布时的舞台圆盘底色（在 Mint Band 上反转为 `--card`） |
| `--muted` / `--ic-hover` | `#EDF2F5` | `#222D33` | 静默悬停态、`关火` 徽章底色、禁用/归档轻底 |
| `--border` / `--input` | `#E1E7EB` | `#28353B` | 长列表卡内 `1px` 细分割线、侧栏竖线、进度条轨道、表单静默边框 |
| `--ic-ink` / `--ring` | `#1F2326` | `#EEF3F5` | 一切轮廓线：`.ic-selected` `1.5px` 内描边、图标砖与备菜碗 `1.2px` 描边、调料架 `1.5px` 搁板线、`ContourDrawing` 线条、`:focus-visible` 焦点环 |
| `--foreground` | `#2A2F33` | `#EEF3F5` | 标题、正文、菜名、主数字（**严禁使用纯黑 `#000000`**） |
| `--muted-foreground` | `#5C686E` | `#A5B1B6` | 副标题、元数据、单位说明、刀工切配附注、坐标轴文字 |
| `--ic-tertiary` | `#7C888E` | `#7C888E` | 输入占位符、禁用文案、无数据短横线 |
| `--ic-ring-rest` | `#C3CCD2` | `#4B5B63` | 未勾选任务/买菜复选框轮廓、未到达步骤圆环、滚动条滑块 |
| `--ic-tab-rest` | `#56626A` | `#8F9FA6` | 未激活导航轨图标与底部 Tab 图标/标签 |

### 2.3 五色平级马卡龙（Five Sibling Pastels）

马卡龙色按固定顺序循环：`Lavender → Cream → Ice Blue → Blush → Mint`。它们以**整块填充**方式区分平级兄弟项，本身不代表错误或警告（除非叠加语义边框与图标）；其上文字始终保持 `--foreground` / `--muted-foreground`。

| 名称 | 浅色填充 (`--pastel-*`) | 浅色描边 (`--pastel-*-edge`) | 深色填充 (`.dark`) | 深色描边 (`.dark`) | 双域固定分配角色 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Lavender** | `#E7E7F5` | `#C8C8E6` | `color-mix(in oklab, #9E9FE8 16%, #1B2428)` | `34%` 混色 | 统计砖 #1、自定义清单/泳道、备菜碗「小料/香料/辅碗」、虚拟冰箱 **冷冻** 图标砖 |
| **Cream** | `#FDF3E1` | `#EAD4AC` | `color-mix(in oklab, #F0C77A 16%, #1B2428)` | `34%` 混色 | 统计砖 #2、四象限 `Ⅱ 重要不紧急`、备菜碗「料汁/碗汁」、调料架瓶签、虚拟冰箱 **常温** 图标砖、今日摘要 **待买食材卡**、招牌徽章底 |
| **Ice Blue** | `#D9EDF0` | `#B1D7DD` | `color-mix(in oklab, #7AC6D4 16%, #1B2428)` | `34%` 混色 | 统计砖 #3、四象限 `Ⅲ 紧急不重要`、备菜碗「配菜/蔬果」、虚拟冰箱 **冷藏** 图标砖 |
| **Blush** | `#FFDEDA` | `#F0BCB5` | `color-mix(in oklab, #F29A90 16%, #1B2428)` | `34%` 混色 | 统计砖 #4、四象限 `Ⅰ 重要且紧急`、备菜碗「腌肉/腌鱼/主荤」、`中火` 徽章底、忌口冲突告警底、今日摘要 **冰箱临期卡** |
| **Mint** | `#D8EFEC` | `#AFDBD6` | `color-mix(in oklab, #6ED1C4 16%, #1B2428)` | `34%` 混色 | Hero Band 头图带、四象限 `Ⅳ 不紧急不重要`、备齐后备菜碗碗身、日历/时间线 **聚餐事件条与泳道**、今日摘要 **今明聚餐卡**、`现在就能做` 匹配徽章 |

### 2.4 双域共享功能语义色（Priority & Stove Thermal Semantics）

效率域的优先级体系与厨房域的火候/时效告警共用同一组四档功能语义 Token，确保视觉语汇高度收敛：

| 语义档位 | 对应 CSS 变量 | 浅色 / 深色 | 效率域（Planner）职责 | 厨房域（Kitchen）职责 |
| :--- | :--- | :--- | :--- | :--- |
| **珊瑚红（Ember Red）** | `--destructive` / `--pri-3` | `#C4483E` / `#E57368`（`--pri-3: #E87D74`） | 高优先级 `!高` 旗标与圆环、逾期标红、危险删除确认键 | **`大火`** 实底徽章、`中火` 描边与文字、**运行中倒计时**（`.time-chip.is-running` 与 `GlobalTimerBar`）、**忌口冲突**告警、**冰箱临期**标签 |
| **慢炖琥珀（Simmer Amber）** | `--pri-2` | `#C98223` / `#E6A94D` | 中优先级 `!中` 旗标与圆环 | **`小火 / 中小火`** 徽章（配 Cream 底）、**暂停中倒计时**（`.time-chip.is-paused` 与 `GlobalTimerBar`）、聚餐 **`已截单`**、菜谱 **`草稿`**、冰箱匹配 **`缺 N 样`** |
| **清透蓝绿（Teal Ready）** | `--primary` / `--pri-1` | `#2BB7BA` / `#3CC6C9` | 低优先级 `!低` 旗标、已完成勾选、时间线「今日」竖线 | 备菜碗 **已备齐** 碗沿、聚餐 **已点菜** 勾选、`点菜中` 状态、冰箱匹配 **`现在就能做`**、买菜页 **`冰箱已有`** 提示 |
| **静默灰（Quiet Rest）** | `--pri-0` / `--ic-ring-rest` | `#C3CCD2` / `#4B5B63` | 无优先级、未勾选静默轮廓 | **`关火`** 徽章（配 `--muted` 底）、聚餐 **`已归档`** |

> **招牌菜星标纠偏**：旧版 `liwa-kitchen` 用辣椒红标注「招牌」，易与高火/冲突/临期语义混淆。融合后 **「招牌」改用 Cream (`#FDF3E1`) `6px` 芯片 + 双色蓝绿墨线星标**（筛选选中时叠 `.ic-selected` `1.5px` 墨框），把 `#C4483E` 严格保留给火力、倒计时运行与风险告警。

### 2.5 灶台跟做模式专享深色 Token（`.cook-theme`）

仅挂载于 `/recipes/:id/cook` 根容器，不受全局浅/深色切换影响，正文对比度超过 `13:1`：

```css
.cook-theme {
  --cook-bg: #0F191C;             /* 深墨青画布 */
  --cook-surface: #18262B;        /* 常规步骤卡 & 未备齐碗身 */
  --cook-surface-active: #1F3138; /* 当前聚焦步骤卡（配 1.5px #EEF3F5 内描边） */
  --cook-border: #2B4048;         /* 卡片与器皿描边 */
  --cook-ink: #F2F7F8;            /* 高对比大字正文与步骤数字 */
  --cook-muted: #9EB0B6;          /* 刀工附注、常亮提示、步数分母 */
  --cook-accent: #3CC6C9;         /* 备齐碗沿实底、完成对勾 */
  --cook-on-accent: #0A1819;      /* 亮青实底上的深色文字 */
  --cook-ready-bg: #163836;       /* 备齐碗身 & 备齐调料条填充 */
  --cook-ready-border: #2D6E6B;   /* 备齐状态边框 */
  --cook-fire: #E05247;           /* 跟做运行计时芯片 & 大火实底 */
  --cook-simmer: #E6A94D;         /* 跟做暂停计时芯片 & 小火提示 */
}
```

---

## 3. 字体与排版规范（Typography Rules）

### 3.1 跨平台系统无衬线字体栈

```css
--font-sans: -apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display",
  "PingFang SC", "HarmonyOS Sans SC", "MiSans", "Noto Sans SC", "Microsoft YaHei",
  system-ui, sans-serif;
```

- **彻底移除 `@fontsource/zcool-qingke-huangyou`**：消除大体积中文字体切片对 PWA 首屏及微信 `/invite` 加载速度的拖累，并统一效率与私厨的现代克制气质。
- **零衬线、零圆体、零手写体**：全站仅此一套无衬线字体栈。
- **等宽数字纪律**：一切倒计时（`24:35`）、日历日期、份数（`×2`）、采购克重、备菜碗数、统计数字与步骤序号，必须添加 `.tabular-nums`（`font-variant-numeric: tabular-nums`），防止数字跳动抖版。

### 3.2 标志性双字重标题（`ScreenTitle`）

标题的声音来自**同一行内两种字重的静默反差**——相同字号、相同 `--foreground` 颜色，**只变字重**：
- **中文规则**：核心词（2–4 字）用 `600 Semibold`，其余词用 `300 Light`（`PingFang SC` 等中文字体在 600 vs 300 之间反差最利落）。
- **英文与数字规则**：核心词 `700 Bold` + 其余 `300 Light`。
- **专有名词例外**：单道菜谱详情标题（如 `水煮牛肉`、`糖醋排骨`）或用户自定义饭局名称属于不可拆分的专名，直接整行使用 `28–32px Semibold (600)` 完整呈现，不强行拆字变细。

**双域标准页面标题对照：**

| 所属域 | 页面路由 | `ScreenTitle` 写法（`bold` + `light`） |
| :--- | :--- | :--- |
| 效率域 | `/tasks?view=today` | **今日**安排 |
| 效率域 | `/tasks?view=inbox` | **收件**箱 |
| 效率域 | `/calendar` | **日程**月历 / **跨日**时间线 |
| 效率域 | `/matrix` | **四象限**矩阵 |
| 效率域 | `/habits` | **习惯**打卡 |
| 厨房域 | `/recipes` | **私房**菜本 / **草稿**菜谱 |
| 厨房域 | `/events` | **好友**聚餐 |
| 厨房域 | `/events/match` | **选菜**加菜 |
| 厨房域 | `/kitchen` | **采购**与冰箱 |
| 厨房域 | `/tags` | **分类**标签 |
| 本场邀约 | `/invite` | 李娃请你点菜 |
| 全局 | `/settings` / `/login` | **偏好**设置 / **登录** Theo |

### 3.3 数字与单位的同基线配对

主数字与紧随其后的单位共享基线，采用「大号加粗 + 小两号极细」：
- 统计砖：`**12** 天`、`**6** 项待买`、`**2** 样临期`
- 菜谱计数：`**92** 道菜`、`**4** 碗备菜`
- 英雄主数字：`**126** 分钟`

### 3.4 多端密度字号阶梯表

Theo 同时运行在桌面高密度指针端、手机触控端与灶台远距跟做端，字号按密度分级：

| 角色 | 桌面端 (`≥768px`) | 移动端 (`<768px`) | 字重 | 颜色 | 备注 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Hero Figure | `42–46px` | `46px` | `700` | `--foreground` | 每屏至多一处，后接 `18–20px / 300` 单位 |
| Detail Title（专名/详情） | `28–32px` | `26–30px` | `600`（或 `600+300`） | `--foreground` | 菜谱名、聚餐名、薄荷头图带下主标题 |
| Screen Title | `24–27px` | `24–27px` | `600 + 300` | `--foreground` | 左对齐，行高 `1.15`，`letter-spacing: -0.01em` |
| Tile Figure | `22px` | `22px` | `700` | `--foreground` | 统计砖 / 今日厨房摘要砖数字，`tabular-nums` |
| Section Head / Card Title | `15.5–17px` | `16–17px` | `600` | `--foreground` | 卡片组标题、菜谱卡片名 |
| Primary Button | `14–15px` | `16–17px` | `600` | `--primary-foreground` | `slab` 全宽主按钮可升至 `15.5–17px` |
| Body / Row Label | `14px` | `15–15.5px` | `400`（当前态 `600`） | `--foreground` | 桌面紧凑清晰，手机行高 `1.55` |
| Recipe Step Prose | `16.5px` | `16px` | `400` | `--foreground` | 行高 `1.75`，阅读行宽限 `34–38em` |
| Meta / Caption / Cut Note | `12.5–13px` | `13–13.5px` | `400–500` | `--muted-foreground` | 日期、时长、刀工附注、食材来源 |
| Tab / Rail Label | `10.5px` | `10.5px` | `600` | `--ic-tab-rest` / `--primary` | 左侧导航轨与手机底栏标签 |
| **Cook Step（卡片流）** | `20–22px` | `20–22px` | `500` | `--cook-ink` | 仅 `/recipes/:id/cook`，行高 `1.7` |
| **Cook Step（单卡翻页）** | `26–28px` | `24px` | `600` | `--cook-ink` | 仅 `/recipes/:id/cook`，60–90cm 远距可读 |
| **Cook Step Numeral** | `36–56px` | `36–56px` | `700` | `--cook-ink` | `tabular-nums`，一眼定位当前步号 |

### 3.5 排版四不原则

- **不**使用全大写英文标签（ALL CAPS）或拉宽字距的模板眉题（Eyebrow）。
- **不**把整行页面标题全部加粗，也不全部变细。
- **不**使用蓝绿色（`#2BB7BA`）作为正文文字链接色（文字操作统一 `--foreground` Medium 或 `--muted-foreground`）。
- **不**在无序内容前滥用装饰性 `01 / 02 / 03` 编号（仅在真实顺序如菜谱步骤、流程步进中使用序号）。

---

## 4. 基础与通用组件规范（Foundation Component Stylings — shadcn/ui × Icemint）

所有常规 UI 控件均基于 `shadcn/ui`（Radix UI 原语）按 Icemint Contour 规范定制，双域共用同一套组件族。

### 4.1 圆角铁律（Strict Border Radius Scale）

在 `8px` 与正圆 `9999px` 之间**不设任何 `12–24px` 肥胖过渡圆角**，全站严禁胶囊按钮与胶囊标签：

| 圆角等级 | CSS 变量 | 适用范围 |
| :--- | :--- | :--- |
| **`4px`** | `--radius-bar` | 进度条、柱状图顶角、时间线子指示器、滚动条滑块 |
| **`5px`** | `--radius-tile` | 图标砖（Icon Tile）、四象限罗马数字砖、导航角标、**物理备菜碗平碗沿（`.bowl-rim`）**；调料瓶肩为 `5px 5px 2px 2px` |
| **`6px`** | `--radius-ctl` | 所有按钮（`Button`）、分段控件（`SegmentedControl`）、筛选芯片与徽章（`Badge`）、**火候徽章（`StepHeatBadge`）**、**行内计时芯片（`.time-chip`）**、数量步进器、跨日时间线条、马卡龙选项行与统计砖 |
| **`8px`** | `--radius-card` | 纯白卡片（`Card`）、表单输入框与搜索栏、弹窗（`Dialog`）、抽屉顶角（`Sheet`）、浮层（`Popover` / `DropdownMenu`）、**跨页计时条（`GlobalTimerBar`）**、移动端悬浮新建按钮（`FAB`）、Toast 提示条 |
| **`9999px`** | — | **仅限**任务/买菜圆形复选框、步骤圆圈、7 日习惯进度环、`ContourDrawing` 舞台圆盘与 `6px` 同步状态圆点 |
| **U 型器皿弧** | — | **唯一非方角特例**：物理备菜碗碗身底部 `border-radius: 0 0 50% 50% / 0 0 38px 38px` |

### 4.2 选中态与当前态机制（`.ic-selected`）

```css
.ic-selected {
  box-shadow: inset 0 0 0 1.5px var(--ic-ink);
}
```

- 选中或当前激活的卡片、选项行、筛选芯片、分段按钮、日历选中日、调料补货项，一律施加 `.ic-selected`（`1.5px` 内描边）并将标签提升为 `600 Semibold`。
- **内描边保证零布局抖动**：绝不用外边框撑开高度，绝不将选中行整行填满蓝绿色，也绝不在普通卡片左侧加彩色竖条（仅菜谱详情「主厨提示」引用块允许 `3px` 左侧 Teal 竖线）。

### 4.3 按钮体系（`Button` & Mobile `FAB`）

- **Primary (`variant="default"`)**：`6px` 圆角、实底 `--primary`、白字 `600`、无阴影、无边框；悬停 `opacity: 0.92`，按压 `opacity: 0.85`。
  - 桌面工具栏：`h-9` / `h-10`（`36–40px`）；小按钮 `sm`：`h-8`（`32px`）。
  - 焦点全宽方板（`size="slab"`）：`h-12` 至 `52px` 全宽，用于详情底栏（「开始跟做」「出锅完成」）、登录确认、步骤确认。每屏最多出现一个实底 Teal 主按钮。
- **Secondary (`variant="secondary"`)**：`6px` 圆角、纯白 `--card` 底 + `inset 0 0 0 1.5px var(--ic-ink)` 内描边、`--foreground` `600` 文字；用于次级主要行动（如「加入聚餐」「复制买菜文本」）。
- **Outline / Ghost / Text**：用于辅助操作与工具栏轻按钮；禁止蓝绿文字链接。
- **Destructive (`variant="destructive"`)**：`6px` 圆角、实底 `--destructive` (`#C4483E`) 白字，**严格仅用于破坏性操作的二次确认弹窗主按钮**（删除菜谱/删除聚餐/删除账号）。
- **Icon Button (`size="icon"`)**：无圆底胶囊，裸图标 `18–20px`，桌面 `36×36px`，粗指针触控端 `≥44×44px`，悬停浮现 `6px` `--ic-hover` 柔底。
- **Mobile FAB**：`56×56px` 正方形、`8px` 圆角、`--primary` 实底、白色 `24px` 加号、`--shadow-float` 投影，固定右下角距边距 `20px`、底栏上方 `16px`；出现 FAB 时该屏视作已占用唯一实底 Teal 主按钮名额。

### 4.4 卡片与长列表分组（`Card` & Hairline Rows）

- **White Card（`.ic-card`）**：纯白 `--card` 底、`8px` 圆角、`--shadow-card` 阴影、**无边框**、内边距 `16–22px`。严禁卡片多层嵌套（卡中卡）。
- **独立行卡 vs 单卡细线分组**：
  - 少量独立项（`≤6` 项，如习惯列表、少量步骤、快捷入口）可使用独立浮起的 `Row Card`（行高 `56–62px`，间距 `12px`）。
  - 密集或长列表（`>6` 项，如任务分组、超市买菜分区明细、聚餐已点菜单、虚拟冰箱温区清单）收纳在**同一张 `Card`** 内，项间用 `1px solid var(--border)` 细线分隔，避免页面碎片化。

### 4.5 双色图标与 5px 图标砖（Two-Tone Icons & `Icon Tile`）

- **双色图标**：`1.5px` `--ic-ink` 描边 + 闭合区域填充 `85%` 不透明度 `--primary`（如日历、书本、时钟、火苗、星标）；开放路径图标（箭头、返回、加号、更多、搜索）保持纯墨线无填充。
- **Icon Tile（`.ic-icon-tile`）**：`44×44px`（桌面紧凑列表可为 `36×36px`）、`5px` 圆角、马卡龙底色、`1.2px solid var(--ic-ink)` 描边、居中放置 `20px` 双色图标、无阴影。用于纯白行卡或三温区冰箱标题的视觉落点；相邻图标砖轮换不同马卡龙底色。

### 4.6 芯片、分段控件、复选框、进度与统计砖

- **Tag / Filter Chip (`Badge`)**：`6px` 圆角（禁用胶囊）、`h-7` 至 `h-8`、`12.5–13px Medium`。未选中取纯白卡或静默马卡龙底，选中态（`selected` / `aria-pressed="true"`）叠加 `.ic-selected` `1.5px` 墨线内描边 + `600 Semibold`。
- **Segmented Control (`SegmentedControl`)**：一组独立 `6px` 纯白卡片段，间距 `6px`（绝不使用灰槽滑块）。未选为 `--muted-foreground`，选中叠加 `.ic-selected` `1.5px` 墨框 + `--foreground` `600`。用于日历 5 视图切换、买菜清单/虚拟冰箱切换、登录密码/令牌切换、跟做视图切换。
- **TaskCheckbox & Step Circle**：正圆（`20px` 桌面行 / `28px` 步进圆）。未完成：`1.5px` `--ic-ring-rest`（高/中/低优先级任务取 `--pri-3/2/1` 描边）；当前步骤：纯白底 + `1.5px` `--ic-ink` 环 + 粗体序号；已完成：实心 `--primary` + 白色粗对勾（已完成文本保持正常字重不加刺眼删线，或仅降不透明度至 `60%`）。
- **Progress Line & Ring**：首选 `4px` 高水平进度线（`4px` 圆角，轨道 `--border`，进度 `--primary`；置于 Hero Band 下缘时为全宽直角）；习惯打卡 7 日条允许使用 `28–30px` 细环 `ProgressRing`（`2.6px` 线宽，完成填满 Teal + 白勾）。
- **Stat Tile（马卡龙统计砖）**：`6px` 圆角、高度 `76–92px`、整块马卡龙填充 + `--shadow-card`、内边距 `16px`。左侧纵向排列 `13px Medium --muted-foreground` 标签 + `22px Bold` 主数字 & `15px Light` 单位，右侧居中 `22–23px` 双色图标。每屏最多 4 块（`2×2` 或单行 `1×2 / 1×3`）。
- **Hero Band（薄荷头图带）**：满宽 `--ic-band`（`#D8EFEC` / 深色 `#17302F`）直达顶部安全区，承载轻透明顶栏、`ContourDrawing`（舞台圆盘自动切换为纯白 `--card`）与底部全宽 `4px` 进度线（若有进度）。用于习惯详情、聚餐点菜单头图（`/events`）与微信点菜头图（`/invite`）。

### 4.7 输入框、快捷组合输入与弹层反馈

- **Text Field & Search Field**：`8px` 圆角、纯白 `--card` 底 + `--shadow-card`（或 `1px solid var(--border)`）、桌面高 `38–42px` / 移动高 `46–52px`、内边距 `12–16px`、占位符 `--ic-tertiary`。聚焦态切换为 `1.5px solid var(--ic-ink)`，不加蓝色外发光晕。
- **QuickPickComboInput（厨房快捷入库 / 杂项组合输入）**：由 `8px` 主输入框 + 右侧展开常用项箭头键 + `6px` 提交按钮组成；展开面板为 `8px` 纯白浮卡，内含可增删的 `6px` 常用食材芯片——点击即入库/加入买菜清单，已在库项叠加 `.ic-selected` `1.5px` 墨框，再次点击即消耗移除。
- **Dialog / Sheet / Popover / Select**：统一采用 Radix UI 原语，`8px` 圆角、`--card` 底、`--shadow-float` 投影、遮罩 `rgba(18, 24, 27, 0.45)`；移动端复杂表单与「家里的调料」货架优先降级为底部滑出 `Sheet`（顶部 `8px` 圆角，底部适配安全区）。
- **统一 Toast（含 5 秒撤销栈）**：`8px` 圆角悬浮提示条（深墨底 `--ic-ink` + 反色字，或白卡 `--shadow-float` + `1.5px` 墨框），支持内嵌 `6px` 「撤销」行动键（持续 `5s`），服务于任务删除/完成/拖拽顺延及厨房快捷撤回。

### 4.8 签名轮廓插画（`ContourDrawing` —— 双域 7 款标准母题库）

每张有留白的主屏、头图带或空态屏至多配置 **一幅** 轮廓插画，严格遵守以下几何铁律：
- **线条**：全程 `1.5px` `var(--ic-ink)`，圆头圆角（`strokeLinecap="round" strokeLinejoin="round"`），无渐变、无灰色阴影、无五官、无肤色。
- **舞台**：背后一枚无描边正圆舞台盘——位于白卡或冰白页上填 `var(--ic-disc)`（Cream `#FDF3E1`），位于 Mint Hero Band 上填 `var(--card)`（纯白 `#FFFFFF`）；底部贯穿一条略宽于主体的 `1.5px` 直线地平线；可点缀 `2–3` 笔极简环境短线（如蒸汽弧、虚线刻度）。
- **唯一蓝绿法则**：主体形状默认填 `var(--card)`，少量辅件可填 Cream / Blush / Mint（Mint Band 上禁用 Mint 填充），但**整幅插画有且仅有一块封闭形状填充 `var(--primary)` 蓝绿色**。严禁用照片、Emoji 或灰色占位框替代。

**Theo 双域 7 款标准 `variant` 构图谱：**

| `variant` | 适用场景 | 构图配方（纯 SVG 几何原语） | 唯一的 `var(--primary)` 蓝绿部件 |
| :--- | :--- | :--- | :--- |
| `today` | `/tasks?view=today` 今日头卡 | 三本错位叠放的圆角日程本 + 右侧带耳马克杯 + 两缕蒸汽弧 + 地平线 | 顶层日程本封面 |
| `habit` | `/habits` 右侧 Mint Hero Band | 花盆 + 茎干 + 左右舒展双叶 + 地平线 | 右侧嫩叶 |
| `timeline` | `/calendar` 时间线空态 | 三条竖向虚线日期参考线 + 三段错落 `4px` 圆角甘特横条 + 地平线 | 中间跨日甘特条 |
| `cookbook` | `/recipes` 空态 / 随机抽菜弹窗 | 错位叠放的两只 U 型备菜碗 + 碗口斜倚一双筷子 + 两缕蒸汽弧 + 地平线 | 中间备菜碗碗身 |
| `banquet` | `/events` 与 `/invite` Mint Hero Band | 圆桌地平线上的双耳圆身汤锅 + 锅旁一把长柄汤勺 + 两缕蒸汽弧 | 汤锅锅盖（或汤勺勺头） |
| `fridge` | `/kitchen` 冰箱/买菜空态 | 极简双门圆角小冰箱轮廓 + 身旁一只蔬果提篮 + 地平线 | 冰箱上门把手铭牌（或篮中一枚果蔬） |
| `login` | `/login` 双域登录页头图 | 同一地平线上并立「左侧日程本」与「右侧冒热气备菜碗」，象征效率 × 私厨合一 | 右侧备菜碗 |

---

## 5. 一体化工作台壳层与多端布局（Unified Workbench Shell & Responsive Layout）

### 5.1 桌面端（`≥768px`）四栏弹性工作台（`TheoShell`）

```text
┌────────┬───────────────┬──────────────────────────────────────────┬──────────────────┐
│TheoRail│ ContextSidebar│           Main Scroll Canvas             │   DetailPanel    │
│64-72px │  252-268px    │  ┌────────────────────────────────────┐  │     384px        │
│        │ (仅/tasks与   │  │ GlobalTimerBar (有计时才跨页置顶)   │  │ (>1180px 内联，  │
│ [✓]    │  /calendar)   │  └────────────────────────────────────┘  │  ≤1180px Sheet)  │
│        │               │                                          │                  │
│ 任务 1 │ 搜索 / 智能   │  ScreenTitle (双字重)    [视图切换/主按钮] │ 任务属性 / 子任务 │
│ 日历 2 │ 清单 / 迷你   │  ──────────────────────────────────────  │ 或 习惯 Mint Band│
│ 四象 3 │ 月历 / 待排池 │  主业务区（任务/日历/时间线/菜本网格/    │ + 2×2统计+热力图 │
│ 习惯 4 │               │  分碗详情/聚餐点菜单/采购与三温区冰箱）   │                  │
│ ────── │               │                                          │                  │
│ 菜本 5 │               │                                          │                  │
│ 聚餐 6 │               │                                          │                  │
│ 采购 7 │               │                                          │                  │
│        │               │                                          │                  │
│ 设置 8 │               │                                          │                  │
│  ●同步 │               │                                          │                  │
└────────┴───────────────┴──────────────────────────────────────────┴──────────────────┘
```

1. **左侧分区导航轨（`TheoRail`，宽 `64–72px`，白底 + 右侧 `1px --border`）**：
   - **品牌印记**使用矢量原稿 `public/icon.svg`，在桌面导航轨顶部显示为 `36×36px`，在登录页与加载页显示为 `40×40px`。图标底色与页面背景一致，浅色模式为冰白（`#F5F8FA`），深色模式为墨黑（`#12181B`）。日历页眉在浅色模式下为深墨青（`#102D35`），在深色模式下为米白（`#FFFEF4`）。双环与碗身为薄荷青（`#24C5B9`），对勾为深墨青。Android 自适应图标与 PWA 可裁切图标使用满版背景，由系统裁切。
   - **效率区（快捷键 `1–4`）**：`任务 [1]`、`日历 [2]`（`LiveCalendarIcon` 动态显示当日日期数字）、`四象限 [3]`、`习惯 [4]`。
   - **1px 细横分割线（`--border`）**，明确区分日常节奏与厨房事务。
   - **厨房区（快捷键 `5–7`）**：`菜本 [5]`、`聚餐 [6]`（活跃饭局有已点菜时右上角显 `5px` 圆角数字角标）、`采购 [7]`（有未勾待买食材时右上角显 `5px` 圆角数字角标）。
   - **底部区**：`设置 [8]` + `6px` 云端同步状态圆点（正常 Teal / 同步中脉冲 / 离线缓存静默灰）。
   - **激活态**：图标与 `10.5px` 标签变 Teal `--primary`，绝不给整个导航项加实色胶囊底。
2. **按需二级上下文侧栏（`252–268px`）**：
   - **仅在 `/tasks`（`TaskSidebar`）与 `/calendar`（`CalendarSidebar`）展开**。
   - 切换至四象限、习惯、菜本、聚餐、采购冰箱、设置时自动收起，释放完整横向画布。
3. **主画布阅读宽度规范**：
   - 聚焦阅读/清单型（`/tasks`、`/habits`、`/settings`）：内容区居中 `max-w-[960px]`。
   - 多列厨房台面型（`/recipes`、`/recipes/:id`、`/events`、`/kitchen`）：内容区居中 `max-w-[1160px]`（菜谱详情内阅读正文限 `34–38em`）。
   - 全幅矩阵与排程型（`/calendar`、`/matrix`）：`100%` 铺满主画布。
4. **右侧详情面板（`384px`）**：
   - 视口 `>1180px` 时内联展开，左缘 `1px --border`；视口 `≤1180px` 时自动降级为右侧滑出 Radix `Sheet`。

### 5.2 移动端（`<768px`）「效率 ⇄ 厨房」双面翻转底栏

移动端绝不把 8 个导航项硬塞进单排，而是保持清爽的 **4 业务位 + 1 翻面键**（纯白底栏 + 向上柔影 `--shadow-bar` + 无顶边线 + `env(safe-area-inset-bottom)`，每项热区 `≥44×44px`）：

```text
效率面： [ ☑ 任务 ]   [ 📅 日历 ]   [ ⊞ 四象限 ]   [ ↻ 习惯 ]   │ [ 🍳 厨房 • ]
                                                                   ↑ 点击翻面
厨房面： [ 📖 菜本 ]   [ 🍽 聚餐³]   [ 🧺 采购⁶ ]   [ ⚙ 设置 ]   │ [ ☑ 日程  ]
```

- **跨面状态感知**：身处效率面时，若厨房存在**运行中烹饪倒计时**，「厨房」翻面键右上亮起 `6px` 珊瑚红 `#C4483E` 圆点；若无计时但有待买食材或活跃聚餐点菜，亮起 `6px` Teal `#2BB7BA` 圆点。
- **子路由记忆**：点击翻面键直接跳回另一域上次停留的子路径（默认效率面 `/tasks`，厨房面 `/recipes`）。

### 5.3 跨页常驻全局烹饪计时条（`GlobalTimerBar`）

- 挂载于 `TheoShell` 主内容区最顶部，**跨效率域与厨房域全程可见**（炖排骨 35 分钟时切回 `/tasks` 勾选工作待办，倒计时始终置顶）。
- **形态改造**：彻底移除旧版全圆胶囊，改为 **`8px` 圆角实底横条**，高度 `48–52px`，左右边距与主画布对齐，多条计时垂直堆叠间距 `6px`：
  - **运行中**：实底珊瑚红 `#C4483E`（深色 `#E05247`），白字，脉冲计时图标。
  - **已暂停**：实底慢炖琥珀 `#C98223`，白字，静态图标并附文案「已暂停」。
- **内容排版**：左侧可点击区域（`Timer` 图标 + `20–22px` `tabular-nums` `700` 倒计时 `MM:SS` + `{菜名} · 第 {N} 步`，点击一键跳回该菜谱）；右侧操作组统一 `6px` 圆角（`+30秒` 半透明白底键、白底反色暂停/继续键、`×` 取消键，触控高度 `≥36–40px`）。
- **到点提醒**：弹出 `shadcn/ui` `Dialog`（「时间到 · `{菜名}` 第 `{N}` 步的 `{标签}` 到了，看看锅里」+ 全宽 Teal 主键「知道了」），同步触发 Web 提示音或 Capacitor 原生本地通知与震动。

### 5.4 无导航沉浸路由（Chromeless Routes）

以下三条路由隐藏 `TheoRail` 与移动端翻转底栏：
1. **`/login`**：冰白画布居中 `380px` 纯白 `Card` + 顶部 `login` 轮廓插画 + `SegmentedControl`（账号密码 / `lkt_` 访问令牌）+ 全宽 Teal `slab` 登录键。
2. **`/invite`**：仅通过本场有效链接打开。无效时只显示错误提示，不弹昵称框、不展示菜单和主理人导航。
3. **`/recipes/:id/cook`**：灶台深色跟做模式，进入自动激活 `.cook-theme` 与 `WakeLock`。

---

## 6. 效率域视觉组件规范（Planner Domain Patterns）

效率域四模块已落地于 `src/components/modules/`，后续接入云端同步与跨模块联动须严格维持既有视觉规范：

- **任务页（`/tasks`）**：
  - 「今日安排」顶部为纯白 Hero 进度卡：双字重标题 `**今日**安排` + 公历/农历副标 + `4px` Teal 进度线 + 右侧 `today` `ContourDrawing`。
  - 自然语言速记栏置于头卡下方（`8px` 圆角白底输入，支持 `明天 持续3天 接口联调 #发布 !高` 即时解析芯片预览）。
  - 支持「列表 / 看板」`SegmentedControl` 切换；逾期未完成自动归入「顺延过来的」分组并提供一键「都挪到今天」（带 5 秒撤销）。
  - 任务优先级仅通过圆形复选框描边色与 `Flag` 图标表达（`--pri-3..0`），不涂染整行底色。
- **日历与跨日泳道时间线（`/calendar`）**：
  - 宽度小于 768px 时，日历顶栏只占一行。左侧日期带下拉箭头，点按打开包含视图切换、迷你月历和待安排任务的抽屉。右侧保留翻页箭头、「今天」和新建按钮，点按区域至少为 44px × 44px。宽度小于 640px 时隐藏「周」按钮。
  - 桌面网页（宽度 ≥ 768px）的顶栏使用 `SegmentedControl` 显示「月」「周」「3 日」「时间线」。移动网页和原生 App 保留「日程」。
  - 桌面网页打开旧的 `?view=agenda` 链接、恢复「日程」偏好或从移动布局切换过来时，保留选中日期，改用「3 日」并同步视图偏好。旧链接用 `replace` 更新为 `?view=days3`。
  - 宽度达到 1024px 后，左侧常驻 268px 的 `CalendarSidebar`，提供迷你月历和未排期任务拖拽池。更窄的布局通过抽屉访问。
  - **`TimelineView` 泳道规范**：支持「全部清单（按清单分泳道）」与「单个清单（按分组分泳道）」视角；泳道行高基准 `ROW_H = 40px`，左侧马卡龙泳道头配清单图标/Emoji，右侧按防重叠子行算法自动排布 `6px` 圆角跨日任务条（支持左右边缘 `ew-resize` 拉伸天数、整条平移改期/跨泳道、空白轨道框选新建）；当天列绘制 `1.5px` 垂直 Teal 指示线。
- **四象限矩阵（`/matrix`）**：
  - 2×2 纯白 `Card` 网格；每象限顶部为对应马卡龙带（`Ⅰ` Blush · `Ⅱ` Cream · `Ⅲ` Ice · `Ⅳ` Mint）+ `24×24px` `5px` 墨框白底罗马数字砖；跨象限拖拽悬停时目标卡片触发 `.ic-selected` 墨框反馈。
- **习惯打卡（`/habits`）**：
  - 顶部纯白 `Card` 内嵌 7 日周进度条，每日以 `ProgressRing` 展示当日全部习惯完成率（选中日叠加 `.ic-selected`）；下方习惯行卡支持单次完成与多次计数步进（如 `3 / 8 杯`）。
  - 右侧详情面板顶部为 **Mint Hero Band** + `habit` `ContourDrawing`，下方接 `2×2` 马卡龙统计砖与按完成比例染色的月度薄荷补卡热力图。

---

## 7. 厨房域专属组件与跟做沉浸模式（Kitchen Domain & Stove-Side Cook Mode）

本章定义原 `liwa-kitchen` 全部核心私厨组件在 Icemint Contour 体系下的重塑规范。

### 7.1 私房菜本网格与菜谱卡片（`/recipes`）

- **页头与工具栏**：左侧 `ScreenTitle`（`**私房**菜本`），右侧依次为「今天吃什么」随机抽菜图标键（`Dices`）、云端刷新图标键（`RefreshCw`）及「新建」Teal `6px` 主按钮。
- **搜索与吸顶筛选芯片**：`8px` 搜索框下紧贴吸顶分类芯片横带（`全部`、`★ 招牌`、各分类标签、虚线 `管理分类`），全部采用 `6px` `Badge`（选中态 `.ic-selected` `1.5px` 墨框 + 加粗）；计数行右侧配 `草稿箱 N` `6px` 切换芯片（激活态 Cream 底 + 琥珀字 + `1.5px` 墨框）。
- **自适应容器查询网格**：保留 `.recipes-grid-container`（`container: recipes / inline-size`）响应式列数——`<40rem` 2 列、`>40rem` 3 列、`>60rem` 4 列；第 13 张卡片起启用 `content-visibility: auto; contain-intrinsic-size: auto none auto 128px;` 确保 92+ 道菜谱零掉帧滚动。
- **菜谱卡片解剖**：
  - 纯白无边框 `8px` `Card`（若该菜已点入当前活跃聚餐，卡片左上/右上显 Teal `已点` 微标或外缘轻叠加 `1.5px` Teal 内描边）。
  - 如有封面图，铺于卡片顶部 `16:10` 裁切（顶角随卡 `8px`）；无封面图则保持纯粹的文字与图标卡片，**绝不放灰色占位图**。
  - 菜名 `15.5–16px Semibold`，招牌菜紧跟 Cream `6px` 星标微章。
  - 底行左侧展示 **`BowlGlyphs` 微型备菜碗剪影**（每碗一枚 `11×6px`、`border-radius: 0 0 6px 6px` 的 U 型小碗，最多显示 5 枚，超出标 `+N`，纯调料菜标 `仅调料`）+ 最多 2 个分类字样；底行右侧为一键 `+ 点菜` / `✓ 已点` `6px` 轻按钮。

- **辣度（选填）** 在编辑页的分类与心得备注之间显示三个辣椒。点选微辣、中辣或特辣，依次点亮前 1、2 或 3 个辣椒，点「清除」恢复未填写状态。菜本卡片仅展示点亮的辣椒，详情页同时显示文字。未填写的菜谱不显示辣度。

### 7.2 物理备菜碗（`Bowl` / `.bowl` —— 私厨灵魂组件）

保留「一眼看清先切几只碗、下锅前逐碗核对」的物理备菜心智，全面切换为 Icemint Contour 墨线器皿语言：

```text
  ┌─────────────────────────┐  ← .bowl-rim：5px 圆角 + 1.2px 墨线 + 马卡龙分类底色
  │        腌肉碗           │    （备齐后变为实底 #2BB7BA + 白勾白字）
  └─┬─────────────────────┬─┘
    │  牛肉 逆纹切片      │  ← .bowl-body：向内收进 4px，1.2px 墨线（无顶边）
    │  淀粉 1 勺抓匀      │    纯白底（备齐后注入 Mint #D8EFEC）
     ╲                   ╱   ← 底部 U 型弧：0 0 50% 50% / 0 0 38px 38px
       ─────────────────
```

- **平碗沿（`.bowl-rim`）**：最小高 `28px`，`padding: 4px 10px`，`border-radius: 5px`，`border: 1.2px solid var(--ic-ink)`，标签 `13.5px Semibold` 居中。
- **碗沿马卡龙分类映射**：
  - 含 `肉 / 鱼 / 虾 / 鸡 / 鸭 / 牛 / 羊 / 排骨 / 腌` → **Blush** (`--pastel-blush`)
  - 含 `汁 / 酱 / 芡 / 水` → **Cream** (`--pastel-cream`)
  - 含 `菜 / 蔬 / 菇 / 瓜 / 豆 / 配 / 辅` → **Ice Blue** (`--pastel-ice`)
  - 含 `小料 / 葱 / 姜 / 蒜 / 香料` 或其余未命中项 → **Lavender** (`--pastel-lavender`)（多碗未命中时按序号循环前四色）
- **U 型碗身（`.bowl-body`）**：`margin-inline: 4px; margin-top: -2px; padding: 14px 12px 24px;`，背景 `--card`，`border: 1.2px solid var(--ic-ink); border-top: none;`，底部 `border-radius: 0 0 50% 50% / 0 0 38px 38px`。
- **碗内食材排版**：每条独立一行，`<b>食材名</b>`（`14.5px Semibold --foreground`）+ `<small>刀工/预处理</small>`（`12.5px --muted-foreground`，左距 `4px`）。
- **可点击备齐态（`.bowl.is-ready`）**：点击备菜碗后，`aria-pressed="true"`——碗沿切换为实底 `--primary`（`#2BB7BA`）、白字 + 前置 `12px` 粗对勾，碗身填充 `--pastel-mint`（`#D8EFEC` / 深色薄荷混色），配 `240ms ease-out` 柔和落定动效。

### 7.3 调料架（`SeasoningShelf` / `.shelf`）

调料从橱柜随手拿取，不占用备菜碗，以「立在搁板上的瓶签」呈现：
- **搁板线（`.shelf`）**：底部一条 `1.5px solid var(--ic-ink)` 实线（呼应 `ContourDrawing` 的地平线），底部留白 `8px`，瓶签底端对齐搁板线排列（`align-items: flex-end; gap: 6px;`）。
- **瓶签（`.shelf-item`）**：上圆下平模拟瓶肩 `border-radius: 5px 5px 2px 2px`，填充 Cream `--pastel-cream`，`1px solid var(--pastel-cream-edge)` 描边，内边距 `4px 10px`，`13.5px Medium --foreground`。
- **采购页交互态**：在 `/kitchen` 的「家里的调料」货架中，点按某瓶签临时加入本次买菜清单时，叠加 `.ic-selected`（`1.5px` 墨框 + 加粗 + 前置小对勾/加号），再点撤回；移动端收拢为入口行，点击弹出底部 `Sheet`（「家里的调料」）免长距离滚动核对。

### 7.4 灶台火候徽章（`StepHeatBadge`）与行内计时芯片（`.time-chip`）

两者均内联嵌入步骤正文，**彻底告别旧版全圆胶囊，统一改为 `6px` 硬朗圆角**：

| 组件与状态 | 圆角 | 底色 | 描边 | 文字与图标 |
| :--- | :--- | :--- | :--- | :--- |
| `StepHeatBadge` · **大火 / 大火转…** | `6px` | `#C4483E`（深色 `#E05247`） | `1.2px solid #C4483E` | 白字 `12px Bold` + **3 簇**实心 `Flame` |
| `StepHeatBadge` · **中火 / 中大火** | `6px` | `--pastel-blush` | `1.2px solid #C4483E` | `#C4483E` `12px Bold` + **2 簇** `Flame` |
| `StepHeatBadge` · **小火 / 中小火** | `6px` | `--pastel-cream` | `1.2px solid #C98223` | `#C98223` `12px Bold` + **1 簇** `Flame` |
| `StepHeatBadge` · **关火** | `6px` | `--muted` | `1.2px solid var(--border)` | `--muted-foreground` `12px Bold` + `Power` 图标 |
| `.time-chip` · **待命（可点击启动）** | `6px` | `--ic-teal-soft` | `1px solid var(--pastel-mint-edge)` | `--foreground` `tabular-nums Bold` + Teal `Timer` |
| `.time-chip.is-running` · **计时运行** | `6px` | `#C4483E`（跟做 `#E05247`） | `1.2px solid #C4483E` | 白字 `tabular-nums Bold` 实时 `MM:SS` + 脉冲 `Timer` |
| `.time-chip.is-paused` · **计时暂停** | `6px` | `--pastel-cream` | `1.2px solid #C98223` | `#C98223` `tabular-nums Bold` + 静态 `Timer` |

### 7.5 菜谱详情页（`/recipes/:id`）双栏台面布局

- 顶栏透明轻排布：左返回图标键，右双色/线条操作图标（设为招牌星标、编辑、删除）。
- 菜头区：可选 `8px` 圆角横幅封面图 → 菜名 `28–32px Semibold` → 分类字样 → 若有主厨心得/关键诀窍，渲染为 `6px` 圆角 Mint 浅底块 + 左侧 `3px` Teal 实线（正文限 `38em`）。
- 正文桌面采用 `12` 栏网格（移动端纵向流）：
  - **左 `5` 栏（`lg:sticky lg:top-4` 备菜台）**：双列物理 `Bowl` 矩阵 + 下方 `SeasoningShelf`。
  - **右 `7` 栏（步骤流）**：每步采用 `2.25rem + 1fr` 网格，左侧 `26–28px` `tabular-nums Bold` 步骤序号（Teal 或 Ink），右侧 `16.5px` 行高 `1.75` 步骤正文，内嵌 `StepHeatBadge` 与可点 `.time-chip`；步间以 `1px --border` 细线分隔。
- 底部固定操作栏（纯白 + `--shadow-bar` + 安全区）：左「加入聚餐 / 查看本场聚餐」（`Secondary`），右「开始跟做」（`Primary` Teal Slab）。

### 7.6 灶台防油污深色跟做模式（`/recipes/:id/cook` —— `.cook-theme`）

`/recipes/:id/cook` 是全站**唯一强制深色沉浸**的页面，设计以「湿手单指盲操作 + 60–90cm 远距扫读」为第一原则：
- **顶栏**：返回图标键 + 菜名（`20–22px Semibold --cook-ink`）+ `☀ 屏幕常亮` 轻提示 + `6px` 视图切换器（`多卡片流 Cards` | `单卡翻页 Deck`，激活项为亮青 `--cook-accent` 或纯白反转高亮）。
- **横向备菜核对带**：顶部单行横滑（`9.5rem` 宽/碗）展示全部 `Bowl` 与底部整条「调料」勾选按钮；备齐后碗沿填 `--cook-accent`（`#3CC6C9` 深字白勾），碗身填 `--cook-ready-bg`（`#163836`）。
- **模式 A：多卡片流（Cards）**：
  - 当前待做下一步高亮为 `--cook-surface-active`（`#1F3138`）+ `1.5px` `--cook-ink` 内描边；后续未做步为 `--cook-surface`；已完成步降为 `opacity: 0.45` 并将左侧 `36px` 大步号替换为 `--cook-accent` 粗对勾。
  - 步骤正文 `20–22px Medium`，行高 `1.7`，整卡可点击切换完成态；卡内 `.time-chip` 独立阻止冒泡，待命态采用高对比浅墨白底（`#EEF3F5` 底 + `#0F191C` 字），运行态切为 `--cook-fire`（`#E05247` 白字）。
- **模式 B：单卡翻页（Deck）**：
  - 单张 `8px` 大焦点卡：顶部 `3.5rem`（`56px`）超大当前步号 `/ 总步数` + 大号 `StepHeatBadge`；中央 `24–28px Semibold` 正文；底部双列 `56px` 高「上一步 / 下一步」大方板按钮（`6px` 圆角）。
- **底部常驻栏**：固定全宽 `52px` 高「✓ 出锅完成」方板按钮（`--cook-accent` 实底深字），点击弹出完成 Toast 并退出常亮返回。

### 7.7 李娃管理聚餐和好友点菜

| 页面 | 进入条件 | 界面与操作 |
| --- | --- | --- |
| `/events` 聚餐管理 | 李娃登录 | 薄荷色头图显示日期、餐次、人数和已点道数。主卡管理菜品、份数和备注，列出本场好友忌口与冲突提醒。操作区提供「去选菜」「生成买菜清单」及分享入口 |
| `/events/match` 内部选菜 | 李娃登录 | 从「去选菜」进入，底部固定「选好了，回聚餐」并显示道数 |
| `/invite` 好友点菜 | 本场链接有效 | 单栏 `max-w-4xl`，无工作台导航。头图显示「李娃请你点菜」、聚餐名、日期餐次和昵称。按分类或菜名筛选，开放时可点菜、附议和报忌口 |

- **分享区域**。新聚餐提示「尚未分享」。首次点「复制点菜链接」或「复制邀请文案」时生成本场链接，生效后提供「撤销本场链接」。复制失败时显示可选中的文本。设置页只提供前往聚餐的入口。
- **菜品信息**。两种选菜卡片都显示已填写的辣度和分类，一至三颗辣椒分别表示微辣、中辣、特辣。未填写时不占位。点菜时不显示碗数。好友预览只展示菜名、辣度与用料名称。
- **好友底栏**。固定显示「已点菜单」和道数。点开后显示整桌的菜名、辣度、份数和点菜人。长列表可滚动，底部保留「加菜」和「确定点餐」。空菜单或刷新失败时不可确认。
- **完成与截单**。点菜和附议即时同步。确认后显示本场已点清单，截单前可用「加菜」返回。截单后只读，隐藏点菜、报忌口、确定和加菜操作。链接失效时不渲染菜单或昵称弹窗。
- **访客隐私**。好友提交忌口时只提示李娃可见。不可展示管理备注、已有忌口、其他聚餐、完整菜谱、日程、账号或工作台快捷键。

### 7.8 分区买菜清单与三温区虚拟冰箱（`/kitchen`）

顶部以 `SegmentedControl` 切换 **`买菜清单`** 与 **`虚拟冰箱`**（支持 URL `?tab=shopping|fridge` 直达）：

- **买菜清单（Shopping Tab）**：
  - 桌面右栏 / 移动顶栏放置 `QuickPickComboInput`（随时补录杂项如牛奶、纸巾）与「管理买菜分区」`Sheet` 入口。
  - 主区按自定义超市动线（`蔬果区`、`肉禽水产`、`豆制品卤味`、`干货调料` 等）分组渲染为纯白 `Card`；每行左侧 `TaskCheckbox`，中间食材名 + 菜谱来源与 Teal `冰箱已有` 提示，右侧 `6px` 方角数量步进器（`- / 数量 / +`，点击数量弹窗微调用量与永久绑定分区）。
  - 常驻「家里的调料」折叠/抽屉核对区（自动标出本次聚餐菜谱会用到的常备调料，一点补买、再点撤回）。
  - 当存在已勾选买完项时，突出展示「已买项一键入三温区冰箱」（Primary Teal）与「复制纯文本发群」（Secondary）。
- **三温区虚拟冰箱（Fridge Tab）**：
  - 顶部/右侧配温区 `6px` 选择芯片（`冷藏 | 冷冻 | 常温`）+ `QuickPickComboInput` 极速入库。
  - 主区三张纯白 `Card` 对应三个物理温区，标题行首采用 `5px` 墨框马卡龙 `Icon Tile` 建立一眼分辨度：
    - **冷藏**：**Ice Blue**（`#D9EDF0`）图标砖 + `Refrigerator` 双色图标
    - **冷冻**：**Lavender**（`#E7E7F5`）图标砖 + `Snowflake` 双色图标
    - **常温**：**Cream**（`#FDF3E1`）图标砖 + `Package` 双色图标
  - 食材行尾提供三个清晰轻操作：`临期` 开关芯片（激活时行底染淡 Blush + 珊瑚红 `6px` 实底 `Flame 临期` 徽章）、`挪到{下一温区}` 文字键与 `消耗移除` 图标键。
  - 下方紧接 **「用冰箱里的能做」智能配菜卡片**：每道推荐菜并排展示状态徽章——**`现在就能做`**（Mint 底 Teal 字 `6px`）、**`缺 N 样`**（Cream 底琥珀字 `6px`）、以及命中临期食材时的 **`🔥 先吃临期的`**（珊瑚红提示）；缺料菜右侧提供一键 **`+ 缺料加入清单`** `6px` 按钮。

---

## 8. 跨模块双域联动规范（Cross-Domain Bridges）

严格落实已确认的两大高价值跨模块联动（保持业务边界克制：**不**自动把跟做变成习惯打卡，**不**将零碎买菜项混入 GTD 任务池）：

### 8.1 联动一：聚餐饭局（`MealEvent`）↔ 日历与跨日时间线

- **日历原生投影（月 / 周全天栏 / 3 日全天栏 / 日程）**：
  - 所有非 `done` 且具备有效 `mealDate` 的聚餐自动投影为 **Mint 薄荷底 `6px` 事件条**（背景 `--pastel-mint`、边框 `1px solid var(--pastel-mint-edge)`、文案 `🍽 {聚餐名} · {N}菜`；存在忌口冲突时尾部附 `6px` 珊瑚红圆点提示）。
  - 点击事件条弹出 `Popover` 聚餐速览卡（`8px` 纯白浮卡）：日期餐次、人数、已点菜名列表、忌口告警摘要，底部提供「前往聚餐页」「查看买菜清单」快捷按钮。
- **跨日时间线泳道与 2 天筹备排期**：
  - 在 `TimelineView` 的「全部清单」视角下，当时间窗内存在聚餐或绑定了 `linkedEventId` 的筹备任务时，自动出现 Mint 配色 **`🍽 聚餐与备菜`** 泳道。
  - 从 `/events` 点击「排入时间线（采购+备菜）」生成的 2 天跨日任务条（`mealDate - 1` 至 `mealDate`，带采购/腌制/开火三项子任务），在时间线拖拽平移结束日期时，通过带 5 秒「撤销」的轻提示同步询问或更新对应聚餐的 `mealDate`。

### 8.2 联动二：「今日安排」页厨房摘要带（`TodayKitchenDigest`）

- **挂载位置**：`/tasks?view=today` 顶部「今日安排」Hero 卡正下方、逾期/今日任务分组正上方。
- **零干扰按需显隐原则**：若当前**无待买食材、无冰箱临期、无今明两日未结束聚餐**，整个 `TodayKitchenDigest` 区块完全不渲染（零空白高度占位）。
- **卡片形态**：按实际命中的卡片数量（`1–3` 张）自适应为等宽单行网格（移动端可横向等宽或单列堆叠），复用 `§4 Stat Tile` 几何规格（`6px` 圆角、高 `76–84px`、`--shadow-card`、悬停浮现 `.ic-selected` `1.5px` 墨框提示可点击）：

| 摘要砖 | 马卡龙底色 | 标题与主数字（`22px Bold` + `14px Light`） | 单行预览副文（`12.5px --muted-foreground`） | 点击跳转目标 |
| :--- | :--- | :--- | :--- | :--- |
| **待买食材砖** | Cream (`#FDF3E1`) | `**6** 项待买` | `排骨、青椒、冰糖…` | `/kitchen?tab=shopping` |
| **临期急吃砖** | Blush (`#FFDEDA`) | `**2** 样临期`（图标珊瑚红） | `嫩豆腐、鲫鱼 · 优先配菜` | `/kitchen?tab=fridge` |
| **今明聚餐砖** | Mint (`#D8EFEC`) | `**今晚**家宴` / `**明日**小聚` | `已点 5 道菜 · 6 人` | `/events` |

---

## 9. 动效、深度、无障碍与性能红线（Depth, Motion, A11y & Performance）

### 9.1 四级中性海拔（Elevation）

全站仅使用单一中性墨灰投影体系，绝不使用彩色发光投影或多层叠影；墨线描边只表示「选中」或「绘物」，不表示「抬高」：

| 层级 | CSS 变量 | 浅色配方 | 深色配方 | 适用元素 |
| :--- | :--- | :--- | :--- | :--- |
| Page | `none` | 无 | 无 | 页面底、Mint Hero Band、页头、桌面左侧导航轨 |
| Card | `--shadow-card` | `0 3px 8px rgba(31, 35, 38, 0.07)` | `0 3px 10px rgba(0, 0, 0, 0.32)` | White Card、Stat Tile、Segmented 片段、TodayKitchenDigest |
| Bar | `--shadow-bar` | `0 -2px 8px rgba(31, 35, 38, 0.06)` | `0 -2px 10px rgba(0, 0, 0, 0.36)` | 移动端翻转底栏、菜谱详情底操作栏 |
| Float | `--shadow-float` | `0 4px 12px rgba(31, 35, 38, 0.14)` | `0 6px 18px rgba(0, 0, 0, 0.48)` | Dialog、Sheet、Popover、DropdownMenu、Mobile FAB、Toast |

### 9.2 克制动效（Motion）

- 统一 `150–250ms ease-out`，**严禁弹簧回弹（no bounce）**，禁止全屏卡片逐个上浮入场动画。
- 动效只响应明确的用户操作：`.ic-selected` 墨框显现、进度条生长、备菜碗 `.is-ready` 填色过渡、抽屉/弹窗平滑显隐。
- 全局强制尊重 `@media (prefers-reduced-motion: reduce)`（将过渡与动画压缩至 `0.01ms`）。

### 9.3 触控热区、键盘导航与无障碍

- **自适应热区**：桌面精细指针 `--target-size: 28–36px`；粗指针触控设备（`@media (pointer: coarse)`）自动提升为 `--target-size: 44px`；灶台跟做模式主按钮与步进卡固定 `52–56px`。
- **键盘焦点与快捷键**：`:focus-visible` 统一 `2px solid var(--ic-ink)`、`outline-offset: 2px`、`6px` 圆角；桌面端支持单键直达（`1–4` 效率模块、`5–7` 厨房模块、`8` 设置、`N` 快速新建、`/` 搜索、`T` 回到今天、`M/W/D/L` 切换月、周、3 日和时间线、`Esc` 关闭详情面板）。
- **非色盲依赖**：一切状态（高优、大火、运行计时、选中、临期、完成）除颜色外，必伴随**描边、火焰数量、勾选/暂停图标或明确文案**；保留全局 `aria-live="polite"` 读屏播报容器。

### 9.4 渲染性能与界面文案语态

- **渲染性能**：长菜谱网格强制启用 `@container recipes` 与第 13 项起 `content-visibility: auto`；拖拽排序/跨日拉伸期间通过 `html.is-dragging` / `html.is-resizing-x` 禁用文本选中防止重排卡顿。
- **文案语态**：平实自然、主动动词、前后词表一致（如按钮写 `开始跟做` / `出锅完成` / `排入时间线` / `都挪到今天` / `缺料加入清单`，不写泛泛的 `提交` 或 `确定`）。报错与空态直接告知原因与下一步行动，不道歉、不卖萌。

---

## 10. 红线清单、旧版私厨退役对照与 Agent 执行检查表（Do's, Don'ts, Legacy Migration & Agent Guide）

### 10.1 双域统一 Do's & Don'ts

**必须做到（Do）：**
1. 坚持冰白页底 `#F5F8FA`（深色 `#12181B`）与无边框纯白 `8px` 卡片 + 单层中性柔影。
2. 所有标准模块标题使用 `ScreenTitle` 双字重（中文 `600 + 300`），一切数字/计时/克重启用 `.tabular-nums`。
3. 将 Teal `#2BB7BA` 严格配给于主行动按钮、进度、活跃态、备齐碗沿与每幅插画的唯一蓝绿部件。
4. 选中态与多选筛选激活态统一使用 `.ic-selected`（`1.5px` 墨线内描边 + 加粗）。
5. 物理备菜碗与调料架严格采用 `1.2–1.5px` 墨线 + 马卡龙分类色 + 备齐 Teal/Mint 反馈，保留厨房物理直观感。
6. 聚餐与 `/invite` 头图统一使用 Mint Hero Band，跟做页 `/recipes/:id/cook` 强制启用 `.cook-theme` 深墨青防油污主题。
7. 保持圆角严守 `4 / 5 / 6 / 8px` 阶梯（仅复选框/进度环/舞台圆盘用正圆，仅备菜碗底用 U 型弧）。
8. 跨页操作保留 5 秒撤销与顶部常驻 `GlobalTimerBar`。

**严禁出现（Don't）：**
1. 严禁引入第二套品牌主色（如旧版青花钴蓝 `#1F4C9A`）、背景渐变或蓝绿色正文文字链接。
2. 严禁使用 `9999px` 胶囊按钮、胶囊筛选芯片、胶囊计时芯片或 `12–24px` 肥胖卡片圆角。
3. 严禁在卡片上再加 `1px` 外边框（`.panel` 旧习惯）或进行卡片套娃。
4. 严禁引入 `@fontsource/zcool-qingke-huangyou` 或其他重型外挂展示字体。
5. 严禁使用纯黑 `#000000` 文字、全大写 ALL CAPS 标签或将马卡龙铺作整页画布底色。
6. 严禁在 `ContourDrawing` 中绘制五官、肤色、渐变或两块以上蓝绿部件；严禁用照片/Emoji 替代轮廓插画。
7. 严禁在 `/invite` 微信公开页加载或泄露任何效率域导航、快捷键或个人任务数据。
8. 严禁把买菜零碎明细直接塞进 GTD 任务列表，或把跟做菜谱强行绑定习惯自动打卡。

### 10.2 旧版 `liwa-kitchen`（搪瓷厨房）→ 新版 Theo（Icemint Contour）退役迁移对照表

在融合迁移 `liwa-kitchen` 页面与组件时，严禁照搬旧样式，须按本表逐项替换：

| 旧版 `liwa-kitchen`（已退役） | 新版 Theo（Icemint Contour v2.0） |
| :--- | :--- |
| `--color-canvas: #E9EDE6`（搪瓷绿灰盆底） | `--background: #F5F8FA`（浅色）/ `#12181B`（深色） |
| `--color-surface: #FBFCF8` + `1px` 边框 `.panel` | `--card: #FFFFFF` 无边框 `8px` `Card` + `--shadow-card` |
| `--color-rim: #1F4C9A`（青花钴蓝主色） | `--primary: #2BB7BA`（浅色）/ `#3CC6C9`（深色） |
| `--color-chili: #C92A26`（兼作招牌星标） | `--destructive: #C4483E` 仅用于火力/计时/忌口/临期/删除；招牌改用 Cream 底 + 双色蓝绿墨线星标 |
| `--color-glaze: #2B7352`（釉绿完成色） | 统一归入 `--primary` (`#2BB7BA`) + `--pastel-mint` (`#D8EFEC`) |
| `--font-display: "ZCOOL QingKe HuangYou"` | 彻底移除；使用系统无衬线栈 + `ScreenTitle` 双字重（`600 + 300`） |
| `rounded-full` `.btn` / `.chip` / `.time-chip` / `StepHeatBadge` / `GlobalTimerBar` | 统一替换为 `6px`（按钮/芯片/火候/计时芯片）与 `8px`（`GlobalTimerBar`）方角组件 |
| 原生 `<dialog>` `ModalDialog` 与手写样式表单 | 全面替换为 `shadcn/ui`（Radix UI）`Dialog`、`Sheet`、`Popover`、`Select`、`Button`、`Badge` |
| `.bowl` 钴蓝碗沿 + 釉绿备齐 | `5px` 圆角 `1.2px` 墨线 + 马卡龙分类碗沿 + 纯白墨线 U 型碗身；备齐切 Teal 碗沿 + Mint 碗身 |
| `.shelf` 琥珀 `3px` 底边 | `1.5px solid var(--ic-ink)` 墨线搁板 + `5px 5px 2px 2px` Cream 瓶签 |
| `/events` 与 `/invite` 实心钴蓝 `#1F4C9A` 大头图 | **Mint Hero Band**（`--ic-band: #D8EFEC` / 深色 `#17302F`）+ `banquet` 轮廓插画 |
| `.cook-theme` 钴蓝搪瓷盆 `#173E80` | **深墨青 Deep Kettle Slate**（`--cook-bg: #0F191C`、`#18262B`、`#3CC6C9`、`#E05247`） |

### 10.3 Agent 执行自检清单（Iteration Checklist）

编码与迁移每个页面或组件前，逐条核验以下 10 项：

1. **画布与卡片**：页底是否使用 `bg-background`（`#F5F8FA` / `#12181B`），卡片是否使用无边框 `8px` `Card` + `--shadow-card`？
2. **双字重与数字**：页面主标题是否使用 `ScreenTitle`（`600 + 300`），专名菜谱标题是否整行 `Semibold`？倒计时、计数、份数、日期是否加了 `tabular-nums`？
3. **主色配给**：页面中实底 Teal 主按钮是否至多 1 个？是否杜绝了蓝绿色正文链接与蓝绿整卡背景？
4. **圆角纪律**：是否彻底清除了按钮、标签芯片、火候徽章、行内计时芯片与 `GlobalTimerBar` 上的 `rounded-full`？
5. **选中反馈**：选中行、激活筛选芯片、分段控件与调料补货项是否使用 `.ic-selected`（`1.5px` 墨线内描边 + 加粗）而非实色填充？
6. **厨房物理组件**：备菜碗（`Bowl`）是否保留平碗沿 + U 型碗身 + 墨线马卡龙分类 + 点击备齐变 Teal/Mint？调料架是否使用 `1.5px` 墨线搁板？
7. **跟做专享主题**：`/recipes/:id/cook` 是否隔离应用 `.cook-theme`（`#0F191C`）、保证 `20–28px` 大字、`52–56px` 触控热区并自动保持常亮？
8. **壳层与计时**：桌面是否使用 `TheoRail`（效率 4 + 分割线 + 厨房 3 + 设置）且上下文侧栏仅在 `/tasks` 和 `/calendar` 展开？移动是否为「效率 ⇄ 厨房」4+1 翻转底栏？`GlobalTimerBar` 是否跨双域常驻？
9. **双域联动边界**：`MealEvent` 是否以 Mint 投影到日历与时间线？`TodayKitchenDigest` 在三项皆空时是否完全零占位隐藏？`/invite` 是否彻底隔离效率域数据？
10. **深浅模式与无障碍**：浅色、`.dark`（含 `color-mix` 马卡龙）与 `.cook-theme` 是否均保持高对比度？`pointer: coarse` 触控热区是否 `≥44px` 且遵守 `prefers-reduced-motion`？
