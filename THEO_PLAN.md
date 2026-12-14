# Theo —— 个人效率与私厨生活一体化应用融合计划

> **文档状态**：方案定稿待确认（仓库已完成效率前端根目录整合，尚未启动私厨融合与后端编码）  
> **参考基准**：[DESIGN.md](./DESIGN.md)（Icemint Contour）、[src/App.tsx](./src/App.tsx)（Theo 效率前端基础）、`liwa-kitchen`（私厨参考工程）

---

## 1. 项目愿景与已确认决策总览

**Theo** 是一款面向个人自用的全能效率与私厨生活工作台，将「任务 / 跨日时间线 / 四象限 / 习惯」与「私房分碗菜本 / 聚餐微信点菜 / 买菜与三温区冰箱 / 厨房跟做计时」融合为**单一应用、统一视觉、统一账号与云端同步**。

### 1.1 双域能力来源

| 业务域 | 来源工程 | 核心能力资产 |
| :--- | :--- | :--- |
| **效率域（Planner）** | [src/App.tsx](./src/App.tsx) | 自然语言快速添加（含跨日解析）、智能清单与自定义清单（列表/看板双视图）、过滤器与标签、五视图日历（月 / 周 / 3 日 / **跨日泳道时间线** / 日程）、2×2 四象限拖拽、习惯打卡与月度补卡热力图、5 秒撤销栈与快捷键体系 |
| **厨房域（Kitchen）** | `liwa-kitchen` | 92 道物理分碗私房菜谱、火候徽章与行内倒计时跟做（Web `WakeLock` + Android 原生 `KeepAwake`/`Haptics`/`LocalNotifications`）、好友聚餐管理与 `/invite` 微信免登录点菜、三温区虚拟冰箱与临期匹配、自定义超市分区买菜清单与一键入库、账号/API 令牌/备份/APK 自更新体系 |

### 1.2 已确认四大核心架构决策

| 决策维度 | 已确认方案 |
| :--- | :--- |
| **全栈与多端形态** | **Web PWA + Capacitor 7 Android APK + FastAPI / SQLite WAL** 全栈统一；效率数据接入同一套账号与云端同步，无损迁移原 `kitchen.db`（实测含 `1` 个账号、`29` 条会话、`92` 道菜谱、`1` 场饭局、`9` 项空间配置），保留 `/invite` 为唯一免登录公开路由 |
| **导航壳层组织** | **一体化工作台**：桌面端左侧分区导航轨（「效率 4 模块 + 厨房 3 模块」+ 底部设置），全局烹饪倒计时条（`GlobalTimerBar`）跨页常驻；移动端底部采用「效率 ⇄ 厨房」双面快捷翻转，保持单面 4+1 清爽触控栏 |
| **视觉与组件体系** | 全站统一为 [DESIGN.md](./DESIGN.md)（**Icemint Contour**）+ **shadcn/ui（Radix UI）**；仅在「厨房跟做模式（`/recipes/:id/cook`）」保留深色高对比大字防油污专享主题 |
| **跨模块业务联动** | 仅落地已选定的两项高价值联动：**① 聚餐饭局 ↔ Theo 日历与跨日时间线联动**；**② 今日安排页 ↔ 厨房待买/临期摘要卡片**（不引入跟做自动触发习惯打卡） |

---

## 2. 目标工程目录架构

旧版原型目录已清理，效率域前端已整合至本仓库根目录 `./src/`；后续融合阶段保留独立的 `liwa-kitchen` 目录作为数据与参考备份，在本仓库直接增量叠加后端、厨房域模块与多端配置：

```text
Theo/
├── README.md / DESIGN.md / THEO_PLAN.md
├── data/                           # （gitignored）运行时 SQLite 数据库 theo.db
├── server/                         # FastAPI + SQLite WAL 后端 (Theo API v3.0)
│   ├── pyproject.toml / uv.lock
│   ├── app/
│   │   ├── main.py / config.py / database.py / deps.py / schemas.py / security.py
│   │   └── routers/
│   │       ├── health.py / auth.py / space.py
│   │       ├── recipes.py / events.py / invite.py   # 厨房域路由（100% 兼容旧接口）
│   │       └── planner.py                           # 新增效率域路由（tasks / lists / habits）
│   └── tests/
│       ├── test_api.py
│       └── test_planner_api.py
├── src/                            # React 19 + TS + Vite 6 + Tailwind v4 + shadcn/ui + Zustand
│   ├── index.css                   # Icemint Contour 全局 Token + 物理碗/调料架/跟做深色主题层
│   ├── types/
│   │   ├── auth.ts                 # AccountUser / ApiTokenRecord / UserRole
│   │   ├── planner.ts              # Task (含 endDate, linkedEventId) / TaskList / Habit
│   │   └── kitchen.ts              # Recipe / IngredientBowl / MealEvent / FridgeItem / ShoppingItem
│   ├── core/
│   │   ├── planner/                # dates.ts (含农历与跨日NLP) / timeline-layout.ts
│   │   └── kitchen/                # dict/ / seed/ / aggregator.ts / matcher.ts / parser.ts / scaler.ts / taboo.ts / timerTokens.ts / exporter.ts (v2 全站备份)
│   ├── adapters/
│   │   ├── apiRepository.ts        # 统一鉴权、串行云写队列与离线 localStorage 双写缓存
│   │   ├── device.ts               # Web WakeLock + Capacitor KeepAwake / Haptics / Notifications
│   │   └── updater.ts              # Android APK 检查与下载安装
│   ├── stores/
│   │   ├── authStore.ts            # 登录态、多账号、API Token、邀请令牌、忌口
│   │   ├── plannerStore.ts         # Zustand 化效率 Store（乐观更新 + 云同步 + 撤销栈）
│   │   ├── recipeStore.ts          # 菜谱与标签
│   │   ├── kitchenStore.ts         # 聚餐、买菜清单、三温区冰箱与设置
│   │   ├── timerStore.ts           # 全局跨页烹饪倒计时
│   │   └── toastStore.ts           # 统一 Toast（支持带“撤销”按钮的效率操作提示）
│   ├── components/
│   │   ├── ui/                     # Icemint Contour 风格 shadcn/ui 组件族 (Radix UI)
│   │   ├── contour/                # ContourDrawing.tsx (今日 / 习惯 / 时间线 / 空态轮廓插画)
│   │   ├── shell/                  # TheoShell.tsx / TheoRail.tsx / GlobalTimerBar.tsx / DetailPanel.tsx
│   │   ├── planner/                # TaskSidebar.tsx / CalendarSidebar.tsx / TodayKitchenDigest.tsx / TimelineView.tsx
│   │   └── kitchen/                # Bowls.tsx / StepHeatBadge.tsx / MealDatePicker.tsx / QuickPickComboInput.tsx
│   └── pages/
│       ├── public/                 # LoginPage.tsx / InvitePage.tsx
│       ├── planner/                # TasksPage.tsx / CalendarPage.tsx / MatrixPage.tsx / HabitsPage.tsx
│       ├── kitchen/                # RecipesPage.tsx / RecipeDetailPage.tsx / RecipeEditPage.tsx / CookModePage.tsx / TagsManagePage.tsx / EventsPage.tsx / EventMatchPage.tsx / KitchenPage.tsx
│       └── settings/               # SettingsPage.tsx (合并外观/快捷键/账号/令牌/忌口/全站备份/APK更新)
├── android/                        # Capacitor 7 Android 工程
├── deploy/                         # Dockerfile / Dockerfile.api / nginx.conf / docker-compose.yml
├── tests/                          # Vitest 效率 + 厨房双域单测
├── e2e/                            # Playwright 端到端验收测试
└── package.json / vite.config.ts / capacitor.config.ts / components.json / tsconfig.json
```

### 2.1 系统分层架构图

```mermaid
flowchart TB
    subgraph Clients["多端客户端 (Theo Frontend)"]
        Web["Web PWA (桌面 / 手机浏览器)"]
        APK["Android APK (Capacitor 7)"]
        WeChat["微信好友点菜 (/invite 公开页)"]
    end

    subgraph State["统一前端状态与适配层"]
        Stores["Zustand Stores (auth / planner / recipe / kitchen / timer)"]
        Repo["apiRepository (串行写队列 + localStorage 离线缓存)"]
        Native["deviceAdapter (WakeLock / KeepAwake / LocalNotifications)"]
    end

    subgraph Backend["自托管服务端 (Docker / Nginx)"]
        Nginx["theo-web (Nginx SPA + /api 反代)"]
        API["theo-api (FastAPI v3.0)"]
        DB[("SQLite WAL (data/theo.db)")]
    end

    Web --> Stores
    APK --> Stores
    APK --> Native
    WeChat -->|"仅 inviteToken"| Nginx
    Stores --> Repo
    Repo -->|"Bearer Session / API Token"| Nginx
    Nginx --> API
    API --> DB
```

---

## 3. 后端与数据库演进方案

### 3.1 存量数据零损继承

1. **数据库复制迁移**：将 `liwa-kitchen/data/kitchen.db` 原样复制至本地 `data/theo.db`（已加入 `.gitignore`，绝不提交至公共仓库）。后端配置 `DB_FILE` 默认指向 `/data/theo.db`（启动时若 `/data/theo.db` 不存在且 `/data/kitchen.db` 存在，则自动兼容读取或提示迁移）。
2. **原有 6 张表 100% 兼容保留**：`users`、`sessions`、`api_tokens`、`recipes`、`events`、`space_kv` 不改列定义，原有 92 道分碗菜谱、登录密码哈希、活跃会话、好友邀请 Token、忌口、买菜与冰箱记录无缝延续。

### 3.2 增量新增效率域数据表（`CREATE TABLE IF NOT EXISTS`）

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : "has"
    USERS ||--o{ API_TOKENS : "issues"
    USERS ||--o{ PLANNER_LISTS : "owns"
    USERS ||--o{ PLANNER_TASKS : "owns"
    USERS ||--o{ PLANNER_HABITS : "owns"
    PLANNER_LISTS ||--o{ PLANNER_TASKS : "contains"
    EVENTS ||--o{ PLANNER_TASKS : "linked_event_id"

    PLANNER_LISTS {
        text id PK
        text user_id
        text name
        text emoji
        text pastel
        text sections_json
        int sort_order
        text updated_at
    }

    PLANNER_TASKS {
        text id PK
        text user_id
        text title
        text list_id
        text section
        text start_date
        text end_date
        text start_time
        int duration_min
        int priority
        int done
        text done_at
        text linked_event_id
        real sort_order
        text updated_at
        text data_json
    }

    PLANNER_HABITS {
        text id PK
        text user_id
        text name
        int sort_order
        text updated_at
        text data_json
    }

    RECIPES {
        text id PK
        text title
        int is_draft
        int sort_order
        text updated_at
        text data_json
    }

    EVENTS {
        text id PK
        text title
        text meal_date
        text status
        int sort_order
        text data_json
    }

    SPACE_KV {
        text key PK
        text value_json
        text updated_at
    }
```

- **索引设计**：在 `planner_tasks(user_id, done, start_date)`、`planner_tasks(user_id, list_id)`、`planner_tasks(linked_event_id)` 上建立索引，保障按日期窗口与清单筛选高效响应。
- **结构化列 + `data_json` 双存**：遵循原 `database.py` 风格，高频筛选字段（`start_date`、`end_date`、`done`、`priority`、`linked_event_id`）落表列，子任务 `items`、标签 `tags`、备注 `notes` 及习惯 `log` 存放在 `data_json`，兼顾查询性能与字段演进灵活性。

### 3.3 REST API 契约扩展

| 方法与路径 | 鉴权 | 说明 |
| :--- | :--- | :--- |
| `GET /api/space/snapshot` / `POST /api/auth/login` | Session / API Token | 在原有厨房字段基础上新增 `plannerInitialized`、`plannerLists`、`plannerTasks`、`plannerHabits`（按当前登录 `user_id` 查询），**单次请求完成全站双域水合** |
| `PUT /api/planner/tasks/{task_id}` | `require_auth` | 幂等 Upsert 单条任务（覆盖创建、编辑、勾选、日历/时间线拖拽平移与拉伸跨日天数） |
| `POST /api/planner/tasks/bulk` | `require_auth` | 批量写入（`mode: "upsert" \| "replace"`），支撑「顺延都挪到今天」、撤销快照恢复、首次上云迁移 |
| `DELETE /api/planner/tasks/{task_id}` | `require_auth` | 删除任务 |
| `PUT /api/planner/lists` | `require_auth` | 保存全部自定义清单、分组 `sections` 及排序 |
| `DELETE /api/planner/lists/{list_id}` | `require_auth` | 删除清单（归属该清单的任务自动转入 `inbox`） |
| `PUT /api/planner/habits/{habit_id}` | `require_auth` | 幂等 Upsert 单条习惯与每日打卡 `log` |
| `POST /api/planner/habits/bulk` | `require_auth` | 批量恢复/迁移习惯 |
| `DELETE /api/planner/habits/{habit_id}` | `require_auth` | 删除习惯 |
| `GET /api/invite` / `POST /api/invite/*` | 公开（`inviteToken`） | **严格隔离**：仅返回非草稿菜谱、目标聚餐与忌口，严禁泄露任何 `planner_*` 个人数据 |

> [!IMPORTANT]
> **离线与首次上云策略**：`plannerStore` 改为 Zustand 实现，任何变更先立即更新内存与 `localStorage`（乐观 UI + 5 秒撤销栈），同时推入 `apiRepository` 的串行 `cloudWriteQueue` 异步落库。首次登录时若服务端 `plannerInitialized === false`，检测到浏览器已有旧版 `rike.shadcn.v1` 数据则自动同步上云，否则自动写入默认效率种子并标记已初始化。

---

## 4. 一体化路由、导航壳层与全局状态协同

### 4.1 URL 路由规划（React Router v7 `BrowserRouter`）

| 路由分组 | 路径 | 说明 |
| :--- | :--- | :--- |
| **公开路由** | `/login` | 账号密码 / `lkt_` 访问令牌登录页 |
| **公开路由** | `/invite` | 微信群好友免登录点菜、附议、改份数、报忌口 |
| **默认入口** | `/` | 重定向至 `/tasks` |
| **效率域** | `/tasks`、`/calendar`、`/matrix`、`/habits` | 任务（支持 `?view=`）、五视图日历（含跨日时间线 `?view=timeline&scope=`）、四象限、习惯 |
| **厨房域** | `/recipes`、`/recipes/new`、`/recipes/:id`、`/recipes/:id/edit`、`/recipes/:id/cook`、`/tags` | 菜本浏览与筛选、物理分碗详情、编辑、全屏跟做模式（隐藏导航）、标签管理 |
| **厨房域** | `/events`、`/events/match`、`/kitchen` | 聚餐管理与点菜、冰箱可做菜谱匹配、买菜清单与三温区虚拟冰箱（`?tab=shopping\|fridge`） |
| **全局设置** | `/settings` | 合并外观主题、快捷键、账号安全、API 令牌、好友忌口、v2 全站备份导入导出、Android APK 检查更新 |

### 4.2 桌面端与移动端一体化壳层（`TheoShell`）

- **桌面端（`≥768px`）**：
  - **左侧 `72px` 分区导航轨（`TheoRail`）**：
    - 顶部：`5px` 薄荷色墨框 `T` 品牌印记（右下 `#2BB7BA` 圆点）；
    - **效率区**：`任务 [1]`、`日历 [2]`（动态当日数字图标）、`四象限 [3]`、`习惯 [4]`；
    - 1px 细分割线；
    - **厨房区**：`菜本 [5]`、`聚餐 [6]`（显示当前活跃聚餐已点菜数角标）、`采购 [7]`（显示未勾待买食材数角标）；
    - 底部：`设置 [8]` + 在线同步状态点。
  - **按需二级上下文侧栏（`256–268px`）**：仅在 `/tasks`（搜索、智能清单、自定义清单、过滤器、标签）与 `/calendar`（迷你月历 + 待安排拖拽池）展开；其余页面自动释放全宽画布。
  - **右侧详情面板（`384px` 内联 / `≤1180px` Radix `Sheet` 抽屉）**：承载效率域的任务详情与习惯薄荷热力图详情。
- **移动端（`<768px`）——「效率 ⇄ 厨房」双面翻转底栏**：
  - 底部固定白底 Tab 栏（向上柔影、无顶边线、`safe-area-inset-bottom` 适配，单项触控热区 `≥44×44px`），采用 **4 业务位 + 1 翻面键**：
    - **效率面**：`任务` | `日历` | `四象限` | `习惯` | **`🍳 厨房`**（后台有烹饪倒计时或待买项时亮 `#2BB7BA` 提示点，点击切至上次停留的厨房子页）
    - **厨房面**：`菜本` | `聚餐`（角标） | `采购冰箱`（角标） | `设置` | **`☑ 日程`**（点击切回上次停留的效率子页）
- **跨页常驻 `GlobalTimerBar`**：
  - 挂载在 `TheoShell` 主内容区顶层。从任意菜谱步骤点击启动的倒计时（如炖汤 25 分钟），切回 `/tasks` 或 `/calendar` 后仍置顶显示，支持 `+30秒`、`暂停/继续`、`取消` 及点击一键跳回对应菜谱步骤；计时结束触发全局弹窗、Web 声音/提醒或 Capacitor 原生通知与震动。

---

## 5. 视觉融合规范（Icemint Contour × `shadcn/ui` × 厨房组件重塑）

严格以 [DESIGN.md](./DESIGN.md) 为全站唯一视觉设计系统，消除两套旧风格冲突：

| 视觉维度 | 统一规范 | 对原私厨的改造点 |
| :--- | :--- | :--- |
| **画布与表面** | 浅色冰白 `#F5F8FA` + 纯白无边框 `8px` 卡片（柔影 `rgba(31,35,38,0.07)`）；深色 `#12181B` + `#1B2428` 卡片 | 移除搪瓷绿灰底 `#E9EDE6` 与 `1px` 边框 `.panel`；全站支持浅色/深色/跟随系统三态切换 |
| **色彩与强调** | 唯一饱和主色蓝绿 `#2BB7BA`（深色 `#3CC6C9`）；五色马卡龙底色（Lavender / Cream / Ice Blue / Blush / Mint）仅用于平级分类/泳道/统计卡；选中态用 `1.5px` 墨线描边 + 加粗 | 替换原青花钴蓝 `#1F4C9A`；危险操作与运行中倒计时统一用语义珊瑚红 `#C4483E` |
| **圆角与控件** | `4px` 进度条、`5px` 图标砖、`6px` 按钮/标签芯片/分段控件/时间线条、`8px` 卡片与弹窗（禁用 `9999px` 胶囊按钮） | 将原 `.btn`、`.chip`、`ModalDialog` 全面替换为 `shadcn/ui` 的 `Button`、`Badge`、`SegmentedControl`、`Dialog`、`Sheet`、`Select`、`Popover` |
| **字体层级** | 系统无衬线双字重标题（中文关键字 `600` + 其余 `300`），数字 `tabular-nums` 对齐 | 移除 `@fontsource/zcool-qingke-huangyou` 字体包，大幅减少 PWA 静态切片与首屏加载体积 |
| **物理备菜碗 & 调料架** | 保留「平碗沿 + U 型碗身」物理备菜隐喻：碗沿改用 `5px` 圆角 + `1.2px` 墨线描边 + 马卡龙底色（`腌肉/腌鱼` Blush、`料汁` Cream、`主辅料` Ice/Lavender）；点击备好后碗沿变为 `#2BB7BA` 实底白勾 + Mint 碗身；调料架搁板改用 `1.5px` 墨线 + Cream 瓶签 | 视觉完全融入 Icemint Contour，同时完整保留物理分碗的直观备菜体验 |
| **跟做模式专享例外** | `/recipes/:id/cook` 启用独立 `.cook-theme` 深色高对比界面（深墨青底 `#0F191C`、步骤卡 `#18262B`、亮青高亮 `#3CC6C9`、步骤正文 `20–22px`、`52px+` 防误触大按钮） | 延续防油污、远距易读的厨房实操体验，同时色调从原纯钴蓝微调为与 Icemint 呼应的深墨青 |

---

## 6. 两大跨模块联动详细设计

> [!NOTE]
> 严格按已确认范围，仅实施以下两项跨模块联动，不改动习惯打卡逻辑，也不把买菜明细混入 GTD 普通任务列表。

### 6.1 联动一：聚餐饭局（`MealEvent`）↔ Theo 日历与跨日时间线

1. **日历与时间线原生投影（免手工录入）**：
   - 所有状态非 `done` 且含有效 `mealDate` 的 `MealEvent`，自动出现在日历的 **月视图、周/3 日全天区、日程视图**（以 Mint 薄荷底 `🍽 {title} · {N}菜` 卡片展示）；
   - 点击卡片弹出 `Popover` 聚餐速览：展示日期餐次、人数、已点菜名列表、好友忌口冲突告警、一键复制微信点菜链接，以及跳转 `/events` 或 `/kitchen?tab=shopping` 的快捷按钮；
   - 在 **跨日时间线（`TimelineView`）** 的「全部清单」视角下，当存在近期聚餐或关联筹备任务时自动呈现 `🍽 聚餐与备菜` 泳道。
2. **一键生成跨日筹备排期**：
   - 在 `/events` 聚餐页提供 **「排入时间线（采购 + 备菜）」** 按钮：一键在效率域生成 2 天跨日任务（`date = mealDate - 1 天`，`endDate = mealDate`，标题 `筹备「{event.title}」`，绑定 `linkedEventId = event.id`），自动预填子任务（「核对买菜清单并采购」「提前腌制/切配备菜」「按点开火上菜」）。
   - 在日历或时间线中拖拽平移该关联任务的结束日期时，同步提示是否顺延更新对应聚餐的 `mealDate`（带 5 秒撤销）。

### 6.2 联动二：「今日安排」页厨房摘要卡片（`TodayKitchenDigest`）

在 `/tasks?view=today` 的「今日安排」Hero 卡正下方，**按需渲染**（若无待买、无临期、无今明聚餐则完全隐藏，零干扰）：

- **待买食材卡（Cream `#FDF3E1`）**：汇总 `shoppingItems` 中未勾选的非固定常备项总数（如 **`6` 项待买** + 前三项预览 `排骨、青椒、冰糖…`），点击直达 `/kitchen?tab=shopping` 执行分区采购与一键入三温区冰箱；
- **冰箱临期急吃卡（Blush `#FFDEDA`）**：当 `fridgeItems` 存在 `urgent: true` 食材时展示（如 **`2` 样临期** + `豆腐、鲫鱼`），点击直达 `/kitchen?tab=fridge` 并定位冰箱可做菜谱匹配；
- **今明聚餐卡（Mint `#D8EFEC`）**：当今天或明天有未结束的 `MealEvent` 时展示（如 `今晚家宴 · 已点 5 道菜`），点击直达 `/events`。

---

## 7. 全局设置、全站备份 v2 与多端交付配置

1. **统一 `/settings` 页面**：将原效率设置弹窗与原私厨 `ManagePage` 合并为分组清晰的卡片页：
   - **外观与效率**：浅色 / 深色 / 跟随系统、全局快捷键速查、效率示例数据重置（仅重置效率域，不动厨房菜谱）；
   - **厨房偏好**：好友忌口规则库、好友邀请点菜链接刷新、常备料与买菜分区设置入口；
   - **账号与安全**：当前登录账号、修改密码、系统账号管理、API 访问令牌（`lkt_...`）创建与吊销；
   - **全站备份与恢复（`TheoBackupBundle v2`）**：一键导出包含「效率（清单/任务/习惯）+ 厨房（菜谱/标签/聚餐/冰箱/买菜/忌口）」的完整 JSON；导入时自动识别并向下兼容旧版 `liwa-kitchen` v1 JSON 备份；保留私房菜谱集 Markdown 导出；
   - **客户端版本与更新**：保留 Android APK 版本检测、鉴权下载凭据（Download Ticket）与一键安装更新。
2. **多端打包与部署重命名**：
   - **PWA（`vite.config.ts`）**：`name: "Theo"`、`short_name: "Theo"`、`theme_color: "#2BB7BA"`、`background_color: "#F5F8FA"`，生成全新 Icemint Contour 风格 SVG / `192px` / `512px` / Apple Touch 图标。
   - **Android APK（`capacitor.config.ts`）**：`appName: "Theo"`，`appId` 默认 `com.graythorn.theo`（支持通过环境变量切换为旧包名，见第 9 节），通知图标色更新为 `#2BB7BA`，保留 Android 硬件返回键导航与后台计时通知。
   - **Docker 部署（`deploy/`）**：更新 `docker-compose.yml` 与 `nginx.conf` 服务名为 `theo-api`（`:3001`，挂载 `../data:/data`）与 `theo-web`（Nginx 静态托管 + `/api/` 反向代理 + SPA 回退）。

---

## 8. 分阶段实施路线图与验收标准

> [!TIP]
> 每个阶段均设计为可独立编译、独立跑通测试的闭环里程碑，降低一次大改的返工风险。

| 阶段 | 核心交付内容 | 阶段验收标准 |
| :--- | :--- | :--- |
| **Phase 1：后端扩容与数据库迁移** | 在本仓库新增 `server/`（`Theo API v3.0`）；本地复制 `kitchen.db` → `data/theo.db`；新增 `planner_lists` / `planner_tasks` / `planner_habits` 三表、`/api/planner/*` 路由及 `/api/space/snapshot` 双域合并返回 | `cd server && pytest` 全量通过（原厨房与鉴权用例 + 新增效率同步与 `/invite` 隔离用例）；`theo.db` 保留全部 92 道菜谱与 1 个存量账号 |
| **Phase 2：设计系统、鉴权底座与 `TheoShell`** | 融合依赖与 PWA/Capacitor 配置；落地 Icemint Contour `index.css` + `shadcn/ui` 组件族；搭建统一 `apiRepository.ts` 与 Zustand `plannerStore.ts`；实现 `/login`、`TheoShell`（桌面分区左栏 + 移动端双面底栏 + 跨页 `GlobalTimerBar`） | `pnpm typecheck` 零错误；登录后自动完成全站快照拉取，未登录除 `/invite` 外自动跳转 `/login` |
| **Phase 3：效率四模块迁移与云同步联调** | 迁入路由版 `TasksPage`、`CalendarPage`（含五视图与跨日泳道 `TimelineView`）、`MatrixPage`、`HabitsPage`、响应式 `DetailPanel` 与全局快捷键；打通任务/时间线拖拽与撤销的乐观云同步 | 跨日拖拽、拉伸天数、快速添加、习惯打卡刷新页面后由后端 `theo.db` 持久还原；Vitest 效率单测全绿 |
| **Phase 4：私厨全模块迁移与视觉重塑** | 迁入菜本、物理分碗详情、菜谱编辑、深色跟做模式（`CookModePage`）、标签、聚餐、冰箱配菜、买菜与虚拟冰箱、`/invite` 公开点菜页及合并后的 `/settings`（含 v2 全站备份）；全面切换为 Icemint Contour + `shadcn/ui` 组件 | 92 道菜谱分碗、火候计时、冰箱三温区入库、`/invite` 微信免登录点菜完整可用；视觉完全统一无旧版残留 |
| **Phase 5：两大跨模块联动落地** | 实现 `MealEvent` 在日历/时间线的原生展示、速览 Popover 与一键生成跨日筹备排期；在「今日安排」接入按需显示的待买食材/临期急吃/近期聚餐摘要卡 | 新建聚餐后日历/时间线实时可见并可一键排期；买菜或标临期后「今日安排」即时浮现摘要卡并可一键直达处理 |
| **Phase 6：全链路测试、多端打包与浏览器验收** | 合并 Vitest 双域单测与 Playwright 端到端测试；执行 `pnpm build` 生成 PWA 产物；更新 Capacitor Android 工程配置与 Docker `theo-api`/`theo-web` 编排；在浏览器实测桌面 `1440×900`、移动 `390×844`、深浅模式及 `/invite` 权限隔离 | `pnpm test` + `pytest` + `pnpm build` 全绿；桌面与移动端全模块零控制台报错、无溢出截断 |

---

## 9. 实施前待确认微调项（均有默认推荐值）

以下两项不影响主体架构，如无特殊要求我将直接按**默认推荐值**推进：

1. **Android APK 包名策略**：
   - **默认推荐**：使用全新包名 `com.graythorn.theo`，安装到手机后可与旧版「李娃私厨」并存一段时间以便核对迁移，确认无误后再卸载旧版。
   - **备选**：保留旧包名 `com.liwakitchen.app`，直接覆盖升级手机上现有的「李娃私厨」。
2. **多账号下的个人任务隔离粒度**：
   - **默认推荐**：厨房数据（菜谱、聚餐、冰箱、买菜清单）延续原有「家庭共享空间」模式；效率数据（`planner_lists`、`planner_tasks`、`planner_habits`）按登录 `user_id` 隔离，这样即使后续给家人开子账号看菜谱/买菜，也不会看到或混入你的个人工作待办与习惯。
   - **备选**：效率数据与厨房数据同样全空间共享。
