# Theo —— 个人效率与私厨生活一体化应用融合计划

> **文档状态**：**Phase 1–4 已全部实施并通过全量验证（37 项 Vitest + 8 项 pytest）**，当前准备进入 Phase 5（跨模块联动）与 Phase 6（多端打包与 E2E 验收）  
> **参考基准**：[DESIGN.md](./DESIGN.md)（Icemint Contour v2.0）、[TECH_STACK.md](./TECH_STACK.md)（全栈技术选型规范）、[src/App.tsx](./src/App.tsx)、`liwa-kitchen`（本地只读私厨参考工程）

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
| **全栈与多端形态** | **Web PWA + Capacitor 7 Android APK（`com.graythorn.theo`）+ FastAPI / SQLModel（SQLAlchemy 2.0） / Alembic / SQLite WAL / `uv`** 全栈统一；**新开发阶段全新建库（`theo.db` + 干净开发种子），暂不迁移旧 `kitchen.db` 历史数据**，摆脱历史表包袱，待后续显式指令再执行独立迁移脚本；保留 `/invite` 为唯一免登录公开路由（独立懒加载拆包） |
| **前端状态与交互引擎** | 全域统一 **Zustand v5 + IndexedDB（`idb-keyval`）异步大容量快照与离线写队列 + `localStorage` 轻量首屏主题/鉴权键**；跨端拖拽统一为 **`@dnd-kit`（看板/四象限/菜谱排序，兼容桌面鼠标与 Android 触屏）+ 原生 `Pointer Events`（时间线跨日泳道 60fps 平移拉伸）** |
| **导航壳层组织** | **一体化工作台**：桌面端左侧分区导航轨（「效率 4 模块 + 厨房 3 模块」+ 底部设置），全局烹饪倒计时条（`GlobalTimerBar`）跨页常驻；移动端底部采用「效率 ⇄ 厨房」双面快捷翻转，保持单面 4+1 清爽触控栏 |
| **视觉与组件体系** | 全站统一为 [DESIGN.md](./DESIGN.md)（**Icemint Contour v2.0**）+ **shadcn/ui（Radix UI）**；仅在「厨房跟做模式（`/recipes/:id/cook`）」保留深墨青高对比大字防油污专享主题（`.cook-theme`） |
| **跨模块业务联动** | 仅落地已选定的两项高价值联动：**① 聚餐饭局 ↔ Theo 日历与跨日时间线联动**；**② 今日安排页 ↔ 厨房待买/临期/聚餐摘要卡片**（不引入跟做自动触发习惯打卡） |

---

## 2. 目标工程目录架构

旧版原型目录已清理，效率域前端已整合至本仓库根目录 `./src/`；后续融合阶段保留独立的 `liwa-kitchen` 目录作为数据与参考备份，在本仓库直接增量叠加后端、厨房域模块与多端配置：

```text
Theo/
├── README.md / DESIGN.md / TECH_STACK.md / THEO_PLAN.md
├── data/                           # （gitignored）全新 SQLite WAL 数据库 theo.db 与媒体目录 data/media/
├── server/                         # FastAPI + SQLModel + Alembic + SQLite WAL (uv 管理)
│   ├── pyproject.toml / uv.lock / alembic.ini
│   ├── alembic/                    # Alembic 版本化迁移脚本 (render_as_batch=True)
│   │   ├── env.py
│   │   └── versions/
│   ├── app/
│   │   ├── main.py / config.py / db.py / deps.py / security.py / seed.py
│   │   ├── models/                 # SQLModel 领域表模型 (auth.py / planner.py / kitchen.py)
│   │   ├── schemas/                # Pydantic v2 API 请求/响应契约
│   │   └── routers/
│   │       ├── health.py / auth.py / space.py / media.py
│   │       ├── planner.py          # 效率域路由（lists / tasks / habits）
│   │       ├── recipes.py / events.py / kitchen.py  # 厨房域路由（菜谱 / 聚餐 / 行级冰箱与采购）
│   │       └── invite.py           # 微信免登录公开路由（物理隔离效率数据）
│   ├── scripts/                    # 延后按需执行：migrate_legacy_kitchen.py（开发期不调用）
│   └── tests/
│       ├── conftest.py
│       ├── test_migrations_and_bootstrap.py
│       ├── test_auth_and_media.py
│       ├── test_planner_api.py
│       └── test_kitchen_and_invite.py
├── src/                            # React 19 + TS + Vite 6 + Tailwind v4 + shadcn/ui + Zustand v5
│   ├── index.css                   # Icemint Contour v2.0 全局 Token + 物理碗/调料架/跟做深墨青主题
│   ├── types/
│   │   ├── auth.ts                 # AccountUser / ApiTokenRecord / UserRole
│   │   ├── planner.ts              # Task (含 endDate, linkedEventId) / TaskList / Habit
│   │   └── kitchen.ts              # Recipe / IngredientBowl / MealEvent / FridgeItem / ShoppingItem
│   ├── lib/                        # dates.ts (含农历与跨日NLP) / timeline-layout.ts / utils.ts
│   ├── data/                       # seed.ts (默认 UI 与演示数据辅助)
│   ├── core/
│   │   └── kitchen/                # dict/ / aggregator.ts / matcher.ts / parser.ts / scaler.ts / taboo.ts / timerTokens.ts / formatDate.ts / exporter.ts (v2 全站备份)
│   ├── adapters/
│   │   ├── storage.ts              # idb-keyval (IndexedDB 快照/离线写队列) + localStorage (主题/鉴权键)
│   │   ├── apiRepository.ts        # 统一鉴权、串行云写队列（含 PATCH 浅合并）与双层本地缓存协同
│   │   ├── device.ts               # Web WakeLock + Capacitor KeepAwake / Haptics / Notifications / 图片压缩
│   │   └── updater.ts              # Android APK 检查与下载安装 (com.graythorn.theo.AppUpdaterPlugin)
│   ├── stores/
│   │   ├── authStore.ts            # 登录态、多账号、API Token、邀请令牌、忌口、示例数据清/恢
│   │   ├── plannerStore.ts         # Zustand v5 效率 Store（乐观更新 + IndexedDB + 5 秒撤销栈）
│   │   ├── recipeStore.ts          # 菜谱与标签
│   │   ├── kitchenStore.ts         # 聚餐、买菜清单、三温区冰箱与设置
│   │   ├── timerStore.ts           # 全局跨页烹饪倒计时
│   │   └── toastStore.ts           # 统一 Toast（支持带“撤销”按钮的效率操作提示）
│   ├── components/
│   │   ├── ui/                     # Icemint Contour 风格 shadcn/ui 组件族 (Radix UI)
│   │   ├── contour/                # ContourDrawing.tsx (7 款双域标准轮廓插画)
│   │   ├── shell/                  # TheoShell.tsx / TheoRail.tsx / GlobalTimerBar.tsx / DetailPanel.tsx / PlannerDialogs.tsx / ToastHost.tsx
│   │   ├── planner/                # PlannerDndContext.tsx / TaskSidebar.tsx / CalendarSidebar.tsx / TimelineView.tsx (+ Phase 5 TodayKitchenDigest.tsx)
│   │   └── kitchen/                # Bowls.tsx / StepHeatBadge.tsx / MealDatePicker.tsx / QuickPickComboInput.tsx
│   ├── pages/
│   │   ├── public/                 # LoginPage.tsx / InvitePage.tsx (路由级懒加载拆包)
│   │   ├── planner/                # TasksPage.tsx / CalendarPage.tsx / MatrixPage.tsx / HabitsPage.tsx
│   │   ├── kitchen/                # RecipesPage.tsx / RecipeDetailPage.tsx / RecipeEditPage.tsx / CookModePage.tsx / TagsManagePage.tsx / EventsPage.tsx / EventMatchPage.tsx / KitchenPage.tsx
│   │   └── settings/               # SettingsPage.tsx (合并外观/示例数据清恢/账号/令牌/忌口/全站备份/APK更新)
│   └── __tests__/                  # timeline-and-dates / phase2-foundation / phase3-planner / phase4-kitchen
├── public/                         # icon.svg / apple-touch-icon.png / pwa-192.png / pwa-512.png / pwa-maskable-512.png
├── android/                        # （Phase 6）Capacitor 7 Android 工程 (com.graythorn.theo)
├── deploy/                         # （Phase 6）Dockerfile / Dockerfile.api / nginx.conf / docker-compose.yml
├── e2e/                            # （Phase 6）Playwright 端到端验收测试
└── package.json / vite.config.ts / capacitor.config.ts / components.json / tsconfig.json
```

### 2.1 系统分层架构图

```mermaid
flowchart TB
    subgraph Clients["多端客户端 (Theo Frontend)"]
        Web["Web PWA (桌面 / 手机浏览器)"]
        APK["Android APK (Capacitor 7 · com.graythorn.theo)"]
        WeChat["微信好友点菜 (/invite 独立懒加载公开页)"]
    end

    subgraph State["统一前端状态与双层本地缓存"]
        Stores["Zustand v5 Stores (auth / planner / recipe / kitchen / timer / toast)"]
        Cache["双层存储: IndexedDB (idb-keyval 快照与写队列) + localStorage (主题/Token)"]
        Repo["apiRepository (串行幂等云写队列)"]
        Native["deviceAdapter (WakeLock / KeepAwake / LocalNotifications / AppUpdater)"]
    end

    subgraph Backend["自托管服务端 (Docker / Nginx)"]
        Nginx["theo-web (Nginx 1.27 SPA + /api 反代)"]
        API["theo-api (FastAPI + SQLModel + Alembic)"]
        DB[("SQLite WAL (data/theo.db · 全新领域表)")]
    end

    Web --> Stores
    APK --> Stores
    APK --> Native
    WeChat -->|"仅 inviteToken"| Nginx
    Stores --> Cache
    Stores --> Repo
    Repo -->|"Bearer Session / API Token"| Nginx
    Nginx --> API
    API --> DB
```

---

## 3. 后端与全新数据库架构（SQLModel + SQLAlchemy 2.0 + Alembic）

### 3.1 零历史包袱开发与延后数据迁移策略

1. **全新建库，先不迁移历史数据**：开发阶段直接基于全新 `data/theo.db`（已加入 `.gitignore`）与 **SQLModel + SQLAlchemy 2.0（同步 `Session`）+ Alembic（`render_as_batch=True`）** 推进，空库启动自动执行 `alembic upgrade head` 并写入精简双域 Demo Seed，**不拷贝也不受制于旧版 `liwa-kitchen/data/kitchen.db` 表结构**。
2. **彻底告别旧版 `space_kv` 与 `data_json` 糊装**：冰箱食材（`fridge_items`）与买菜清单（`shopping_items`）提升为独立一等关系表，支持行级原子勾选、调量、标临期与一键入冰箱事务；JSON 列仅用于强内聚值对象列表（如单道菜内的 `ingredient_bowls` / `steps`、单条任务的 `subtasks` / `tags`），统一经 Pydantic v2 强校验读写。
3. **历史数据延后单向迁移**：待全站功能研发验收完成后，在用户明确提出迁移指令时，再通过独立脚本 `server/scripts/migrate_legacy_kitchen.py`（或 v1 备份 JSON 导入器）将旧 `kitchen.db` 账号、92 道菜谱与饭局清洗导入全新表结构。

### 3.2 全新规范化领域数据模型（SQLModel + Alembic）

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : "has"
    USERS ||--o{ API_TOKENS : "issues"
    USERS ||--o{ PLANNER_LISTS : "owns"
    USERS ||--o{ PLANNER_TASKS : "owns"
    USERS ||--o{ PLANNER_HABITS : "owns"
    PLANNER_LISTS ||--o{ PLANNER_TASKS : "contains"
    MEAL_EVENTS ||--o{ PLANNER_TASKS : "linked_event_id"

    PLANNER_LISTS {
        text id PK
        text user_id FK
        text name
        text emoji
        text pastel
        json sections
        int sort_order
        text updated_at
    }

    PLANNER_TASKS {
        text id PK
        text user_id FK
        text list_id
        text section
        text title
        text notes
        text start_date
        text end_date
        text start_time
        int duration_min
        int priority
        bool done
        text done_at
        text linked_event_id FK
        json tags
        json subtasks
        real sort_order
        text updated_at
    }

    PLANNER_HABITS {
        text id PK
        text user_id FK
        text name
        text emoji
        text pastel
        int target
        text unit
        json logs
        int sort_order
        text updated_at
    }

    RECIPES {
        text id PK
        text title
        bool is_draft
        bool is_signature
        text cover_image
        text note
        json tags
        json ingredient_bowls
        json ingredients
        json steps
        int sort_order
        text updated_at
    }

    MEAL_EVENTS {
        text id PK
        text title
        text event_type
        text meal_date
        text meal_slot
        int headcount
        text status
        json ordered_dishes
        int sort_order
        text updated_at
    }

    FRIDGE_ITEMS {
        text id PK
        text standard_name
        text zone
        bool urgent
        text note
        text updated_at
    }

    SHOPPING_ITEMS {
        text id PK
        text standard_name
        text display_amount
        text category
        bool checked
        bool is_staple
        bool is_manual
        json sources
        int sort_order
        text updated_at
    }

    KITCHEN_SETTINGS {
        text id PK
        text active_event_id
        text invite_token
        json pantry_staples
        json aisle_categories
        json ingredient_zone_map
        json quick_misc_items
        json quick_fridge_picks
        json friend_taboos
        text updated_at
    }
```

- **索引与约束设计**：在 `planner_tasks(user_id, done, start_date)`、`planner_tasks(user_id, list_id)`、`planner_tasks(linked_event_id)`、`fridge_items(zone, urgent)`、`shopping_items(checked, is_staple)` 上建立复合索引；开启 SQLite WAL 模式（`journal_mode=WAL`、`synchronous=NORMAL`、`foreign_keys=ON`、`busy_timeout=5000`）。

### 3.3 REST API 契约设计

| 方法与路径 | 鉴权 | 说明 |
| :--- | :--- | :--- |
| `GET/POST /api/auth/bootstrap` | 公开（仅空库生效） | 检测是否需要首次初始化；空库且未设 `THEO_ADMIN_PASSWORD` 时在网页端创建首个 `owner` 主理人账号（创建后永久关闭） |
| `GET /api/space/snapshot` / `POST /api/auth/login` | Session / API Token | 单次请求完成全站双域水合：返回按当前 `user_id` 隔离的 `plannerLists` / `plannerTasks` / `plannerHabits`，以及家庭共享的 `recipes` / `recipeTags` / `events` / `fridgeItems` / `shoppingItems` / `kitchenSettings` |
| `POST /api/space/demo/clear` & `POST /api/space/demo/restore` | `require_auth` | 按范围（`scope: "all" \| "planner" \| "kitchen"`）安全清空或恢复内置示例条目，**完整保留用户自建数据**并返回最新全站快照 |
| `POST /api/media` & `GET /api/media/{filename}` | 写需鉴权 / 读强缓存 | 菜谱成品图内容寻址落盘至 `data/media/{sha256}.jpg`，读取返回 `Cache-Control: immutable`，保障快照与 `/invite` `<80KB` 秒开 |
| `PUT /api/planner/tasks/{task_id}` / `DELETE` | `require_auth` | 幂等 Upsert / 删除单条任务（覆盖创建、编辑、勾选、日历/时间线拖拽平移与拉伸跨日天数） |
| `POST /api/planner/tasks/bulk` | `require_auth` | 批量写入（`mode: "merge" \| "replace"`），支撑「顺延都挪到今天」、撤销快照恢复与批量导入 |
| `PUT /api/planner/lists` / `DELETE /api/planner/lists/{list_id}` | `require_auth` | 保存自定义清单与分组 `sections`；删清单时归属任务自动转入 `inbox` |
| `PUT /api/planner/habits/{habit_id}` / `POST .../bulk` / `DELETE` | `require_auth` | 幂等 Upsert / 批量恢复 / 删除习惯与每日打卡 `logs` |
| `PUT/DELETE /api/recipes/*`、`POST /api/recipes/bulk` & `/api/events/*` | `require_auth` | 菜谱（含批量合并/替换导入）、分类标签与聚餐饭局增删改查、截单锁定与克隆 |
| `PUT/PATCH/DELETE /api/kitchen/shopping/*`、`POST .../bulk` & `POST .../restock` | `require_auth` | 行级买菜勾选、调量、按聚餐重建清单及**事务化一键入三温区冰箱** |
| `PUT/PATCH/DELETE /api/kitchen/fridge/*`、`POST .../bulk` & `PATCH /api/kitchen/settings` | `require_auth` | 行级冰箱入库、标临期、跨温区挪动与厨房偏好（常备调料/分区/忌口）保存 |
| `GET /api/invite` / `POST /api/invite/*` | 公开（`inviteToken`） | **严格零信任隔离**：仅查询 `recipes(is_draft=False)`、目标 `meal_events` 与忌口，从 ORM 层物理隔绝 `users` 与 `planner_*` |

> [!IMPORTANT]
> **离线与双层缓存策略**：所有 Store 统一基于 **Zustand v5** 实现。任何操作先立即更新内存状态（`<1ms` 乐观 UI + 5 秒同步撤销栈），大体积业务快照（含菜谱成品图）与待同步写队列异步落盘至 **IndexedDB（`idb-keyval`）**，仅将 `<2KB` 的主题偏好与鉴权元信息存于同步 `localStorage`，再由 `apiRepository` 串行消费写队列异步上云。

---

## 4. 一体化路由、导航壳层与全局状态协同

### 4.1 URL 路由规划（React Router v7 `BrowserRouter`）

| 路由分组 | 路径 | 说明 |
| :--- | :--- | :--- |
| **公开路由** | `/login` | 账号密码 / `tht_`（兼容 `lkt_`）访问令牌登录与首次初始化向导页 |
| **公开路由** | `/invite` | 微信群好友免登录点菜、附议、改份数、报忌口（`React.lazy` 独立零信任分包） |
| **默认入口** | `/` | 重定向至 `/tasks` |
| **效率域** | `/tasks`、`/calendar`、`/matrix`、`/habits` | 任务（支持 `?view=`）、五视图日历（含跨日时间线 `?view=timeline&scope=`）、四象限、习惯 |
| **厨房域** | `/recipes`、`/recipes/new`、`/recipes/:id`、`/recipes/:id/edit`、`/recipes/:id/cook`、`/tags` | 菜本浏览与筛选、物理分碗详情、编辑、全屏无壳暗色跟做模式（置于 `TheoShell` 之外）、标签管理 |
| **厨房域** | `/events`、`/events/match`、`/kitchen` | 聚餐管理与点菜、聚餐选菜、买菜清单与三温区虚拟冰箱（`?tab=shopping\|fridge`） |
| **全局设置** | `/settings`（`/manage` 自动重定向） | 合并外观主题、示例数据一键清空/恢复、账号安全、API 令牌、好友忌口、v2 全站备份导入导出、Android APK 检查更新 |

### 4.2 桌面端与移动端一体化壳层（`TheoShell`）

- **桌面端（`≥768px`）**：
  - **左侧 `68px` 分区导航轨（`TheoRail`）**：
    - 顶部显示 Theo 的日历与碗图标（`public/icon.svg`）
    - **效率区**：`任务 [1]`、`日历 [2]`（动态当日数字图标）、`四象限 [3]`、`习惯 [4]`；
    - 1px 细分割线；
    - **厨房区**：`菜本 [5]`、`聚餐 [6]`（显示当前活跃聚餐已点菜数角标）、`采购 [7]`（显示未勾待买食材数角标）；
    - 底部：`设置 [8]` + 在线同步状态点。
  - **按需二级上下文侧栏（`256–268px`）**：仅在 `/tasks`（搜索、智能清单、自定义清单、过滤器、标签）与 `/calendar`（迷你月历 + 待安排拖拽池）展开；其余页面自动释放全宽画布。
  - **右侧详情面板（`384px` 内联 / `≤1180px` Radix `Sheet` 抽屉）**：承载效率域的任务详情与习惯薄荷热力图详情。
- **移动端（`<768px`）——「效率 ⇄ 厨房」双面翻转底栏**：
  - 底部固定白底 Tab 栏（向上柔影、无顶边线、`safe-area-inset-bottom` 适配，单项触控热区 `≥44×44px`），采用 **4 业务位 + 1 翻面键**；进入 `/recipes/*`、`/events/match`、`/tags` 等自带固定底部操作栏的二级子流时自动隐藏移动底栏，避免双层叠压：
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
   - 所有含有效 `mealDate` 的未归档 `MealEvent`，自动出现在日历的 **月视图、周/3 日全天区、日程视图**（以 Mint 薄荷底 `🍽 {title} · {N}菜` 卡片展示）；已归档（`status === "done"`）的历史聚餐在日历过去日期上**以静默灰底保留留痕**（方便日后回顾历史饭局与菜单），仅从「跨日时间线活跃泳道」与「今日厨房摘要」自动隐藏；
   - 点击卡片弹出 `Popover` 聚餐速览：展示日期餐次、人数、已点菜名列表、好友忌口冲突告警、一键复制微信点菜链接，以及跳转 `/events` 或 `/kitchen?tab=shopping` 的快捷按钮；
   - 在 **跨日时间线（`TimelineView`）** 的「全部清单」视角下，当存在近期未归档聚餐或关联筹备任务时自动呈现 `🍽 聚餐与备菜` 泳道。
2. **一键生成跨日筹备排期**：
   - 在 `/events` 聚餐页提供 **「排入时间线（采购 + 备菜）」** 按钮：一键在效率域生成 2 天跨日任务（`date = mealDate - 1 天`，`endDate = mealDate`，标题 `筹备「{event.title}」`，绑定 `linkedEventId = event.id`），**默认优先归入「生活」（或「家庭」）自定义清单，若无则归入 `inbox` 收件箱，并支持创建时快速改选清单**，自动预填子任务（「核对买菜清单并采购」「提前腌制/切配备菜」「按点开火上菜」）。
   - 在日历或时间线中拖拽平移该关联任务的结束日期时，同步提示是否顺延更新对应聚餐的 `mealDate`（带 5 秒撤销）。

### 6.2 联动二：「今日安排」页厨房摘要卡片（`TodayKitchenDigest`）

在 `/tasks?view=today` 的「今日安排」Hero 卡正下方，**按需渲染**（若无待买、无临期、无今明聚餐则完全隐藏，零干扰）：

- **待买食材卡（Cream `#FDF3E1`）**：汇总 `shoppingItems` 中未勾选的非固定常备项总数（如 **`6` 项待买** + 前三项预览 `排骨、青椒、冰糖…`），点击直达 `/kitchen?tab=shopping` 执行分区采购与一键入三温区冰箱；
- **冰箱临期急吃卡（Blush `#FFDEDA`）**：当 `fridgeItems` 存在 `urgent: true` 食材时展示（如 **`2` 样临期** + `豆腐、鲫鱼`），点击直达 `/kitchen?tab=fridge` 并定位冰箱可做菜谱匹配；
- **今明聚餐卡（Mint `#D8EFEC`）**：当今天或明天有未结束的 `MealEvent` 时展示（如 `今晚家宴 · 已点 5 道菜`），点击直达 `/events`。

---

## 7. 全局设置、全站备份 v2 与多端交付配置

1. **统一 `/settings` 页面**：将原效率设置弹窗与原私厨 `ManagePage` 合并为分组清晰的卡片页：
   - **外观与效率**：浅色 / 深色 / 跟随系统、**示例数据一键清空与恢复**（支持 `全部（日程 + 厨房） / 仅日程 / 仅厨房` 范围选择，仅清理或恢复系统内置示例，完整保留用户自建数据）；
   - **厨房偏好**：好友忌口规则库、好友邀请点菜链接刷新、常备料与买菜分区设置入口；
   - **账号、服务器连接与安全**：当前登录账号、修改密码、系统账号管理、API 访问令牌（`tht_`/`lkt_`）创建与吊销、**运行时自定义后端服务器地址配置**（供 Capacitor APK / 局域网调试动态切换，源码零硬编码 IP）；
   - **全站备份与恢复（`TheoBackupBundle v2`）**：一键导出包含「效率（清单/任务/习惯）+ 厨房（菜谱/标签/聚餐/冰箱/买菜/忌口）」的完整 JSON（支持可选内联菜谱成品图 Base64，导入时自动解包落盘至 `data/media/`）；导入时兼容旧版 `liwa-kitchen` v1 JSON 备份；保留私房菜谱集 Markdown 导出；
   - **客户端版本与更新**：保留 Android APK 版本检测、鉴权下载凭据（Download Ticket）与一键安装更新（自更新仓库标识切为 `GraythornThanks/Theo`，以自托管 `/downloads/version.json` 为主更新源）。
2. **多端打包与部署重命名**：
   - **PWA（`vite.config.ts`）**：统一修正 `base: "/"`（兼容 `BrowserRouter` 嵌套路由与 Capacitor），配置 `name: "Theo"`、`short_name: "Theo"`、`theme_color: "#2BB7BA"`、`background_color: "#F5F8FA"`，生成全新 Icemint Contour 风格 SVG / `192px` / `512px` / Apple Touch 图标。
   - **Android APK（`capacitor.config.ts`）**：锁定全新独立包名 **`com.graythorn.theo`**（`appName: "Theo"`），与手机现役「李娃私厨」安全并存；通知图标色更新为 `#2BB7BA`，迁入硬件返回键导航、后台准点计时通知与 `com.graythorn.theo.AppUpdaterPlugin` 原生自更新插件。
   - **Docker 部署（`deploy/`）**：更新 `docker-compose.yml` 与 `nginx.conf` 服务名为 `theo-api`（`:3001`，启动自动执行 `alembic upgrade head`，挂载 `../data:/data` 持久化 `theo.db` 与 `data/media/`）与 `theo-web`（默认映射宿主机端口 **`${THEO_WEB_PORT:-18090}:80`** 避开现役 `18088` 并存，Nginx 静态托管 + `/api/` 反向代理 + SPA 回退）。

---

## 8. 分阶段实施路线图与验收标准

> [!TIP]
> 每个阶段均设计为可独立编译、独立跑通测试的闭环里程碑，降低一次大改的返工风险。

| 阶段 | 状态 | 核心交付内容 | 阶段验收标准 |
| :--- | :--- | :--- | :--- |
| **Phase 1：全新后端、SQLModel 建模与 Alembic 迁移** | ✅ 已完成 | 在本仓库新建 `server/`（FastAPI + SQLModel / SQLAlchemy 2.0 + Alembic + `uv`）；初始化全新 `data/theo.db` 的 12 张规范化领域表与干净双域 Demo Seed（暂不迁移旧 `kitchen.db`）；实现鉴权、`/api/space/snapshot`、`/api/space/demo/{clear,restore}`、`/api/planner/*`、`/api/recipes/*`、`/api/events/*`、`/api/kitchen/*` 与 `/api/invite/*` | `cd server && uv run pytest -v` **8/8 全绿**（含 `alembic upgrade head`、双域 CRUD、多账号隔离、示例数据清恢与 `/invite` 越权零泄露测试） |
| **Phase 2：设计系统、路由底座、双层缓存与 `TheoShell`** | ✅ 已完成 | 按 [TECH_STACK.md](./TECH_STACK.md) 合并依赖并修正 `vite.config.ts` `base: "/"`；落地 [DESIGN.md](./DESIGN.md) v2.0 CSS Token 与 `shadcn/ui` 组件族；搭建 `storage.ts`（IndexedDB + localStorage）、`apiRepository.ts` 与 Zustand v5 Stores；实现 `/login`、`TheoShell`（桌面 `68px` 左栏 + 移动端双面底栏 + 跨页 `GlobalTimerBar`） | `pnpm typecheck` 零错误；`phase2-foundation.test.ts` **10/10 全绿**；未登录除 `/invite` 外自动跳转 `/login` |
| **Phase 3：效率四模块迁移、跨端拖拽升级与云同步联调** | ✅ 已完成 | 迁入路由版 `TasksPage`、`CalendarPage`（五视图 + 原生 `Pointer Events` 跨日泳道 `TimelineView`）、`MatrixPage`、`HabitsPage`、响应式 `DetailPanel`；将任务看板/四象限/待排池从 HTML5 DnD 升级为 `@dnd-kit`（桌面+触屏）；打通乐观更新、IndexedDB 队列与 5 秒撤销云同步并退役旧 `useAppStore` | `timeline-and-dates`（8/8）+ `phase3-planner`（6/6）全绿；跨日拖拽、拉伸天数、看板/四象限拖拽刷新后由 `theo.db` 持久还原 |
| **Phase 4：私厨全模块迁移与视觉重塑** | ✅ 已完成 | 迁入菜本（容器查询网格 + `.card-stretched` + `BowlGlyphs`）、物理分碗详情、菜谱编辑（`@dnd-kit` 分碗/步骤排序 + `POST /api/media`）、无导航暗色跟做（`.cook-theme`）、标签、聚餐（Mint Hero Band + Blush 忌口预警）、选菜、买菜与三温区虚拟冰箱（事务入库）、独立懒加载 `/invite` 公开页及 5 卡片 `/settings`（含示例数据一键清/恢与 v2 全站备份） | `phase4-kitchen.test.ts` **13/13 全绿**（前端合计 **37/37**）；`InvitePage-*.js` 独立 `11.69 kB` 分包零 `plannerStore`/`TheoShell` 泄漏；视觉完全统一无旧版搪瓷残留 |
| **Phase 5：两大跨模块联动落地** | ⏳ 待实施 | 实现 `MealEvent` 在日历/时间线的 Mint 原生展示、速览 `Popover` 与一键生成 2 天跨日筹备排期；在「今日安排」接入零干扰按需渲染的 `TodayKitchenDigest`（待买/临期/今明聚餐） | 新建聚餐后日历/时间线实时可见并可一键排期；买菜或标临期后「今日安排」即时浮现摘要砖并可一键直达处理 |
| **Phase 6：全链路测试、多端打包与浏览器验收** | ⏳ 待实施 | 补齐 Playwright 端到端测试；执行 `pnpm build` 生成 PWA 产物；初始化 `com.graythorn.theo` Capacitor 7 Android 工程并迁入 `AppUpdaterPlugin.java`；落地 Docker `theo-api`/`theo-web` 编排；在浏览器实测桌面 `1440×900`、移动 `390×844`、深浅与跟做模式及 `/invite` 隔离 | `pnpm test` + `pytest` + `pnpm build` + Playwright 全绿；桌面与移动端全模块零控制台报错、无溢出截断 |

---

## 9. 已锁定工程与迁移边界备忘

以下 **8 项** 开发前工程与产品边界已全部拍板锁定，项目具备零阻塞启动 Phase 1 编码条件：

1. **Android APK 包名策略**：全新独立包名 **`com.graythorn.theo`**，与现役「李娃私厨」（`com.liwakitchen.app`）同机并存，保留原生自更新插件 `com.graythorn.theo.AppUpdaterPlugin`，更新仓库源切为 `GraythornThanks/Theo`。
2. **多账号数据隔离粒度**：厨房数据（菜谱、聚餐、冰箱、买菜清单与配置）采用「家庭共享空间」模式；效率数据（`planner_lists`、`planner_tasks`、`planner_habits`）按登录 `user_id` 严格私有隔离。
3. **历史数据迁移时机**：**开发与验收阶段不迁移旧版 `liwa-kitchen/data/kitchen.db`**，全新 SQLModel + Alembic 架构配合 Demo Seed 推进；历史数据待后续显式指令再通过独立单向脚本 `server/scripts/migrate_legacy_kitchen.py` 导入。
4. **菜谱成品图独立存储**：上传至 `POST /api/media` 按内容哈希落盘 `data/media/{sha256}.jpg` 并启用 HTTP `immutable` 强缓存，`recipes.cover_image` 仅存轻量路径，保障 `/api/space/snapshot` 与 `/invite` `<80KB` 秒开。
5. **运行时服务器地址配置（零硬编码 IP）**：`/login` 与 `/settings` 支持运行时配置并持久化 `theo.server.origin`，构建期支持 `VITE_DEFAULT_SERVER_ORIGIN` 预填默认值，源码绝不硬编码真实公网 IP。
6. **首次主理人账号初始化（零硬编码密码）**：空库访问 `/login` 自动进入「初始化创建主理人账号」向导（`GET/POST /api/auth/bootstrap`），同时支持 `THEO_ADMIN_USER` / `THEO_ADMIN_PASSWORD` 环境变量静默预建，源码绝不硬编码默认密码。
7. **聚餐跨模块联动细则**：「排入时间线」生成的 2 天筹备任务优先归入「生活/家庭」清单（无则入 `inbox`，创建时可改选）；已归档（`done`）聚餐在日历过去日期上以静默态保留留痕，仅从「今日厨房摘要」与活跃时间线泳道隐藏。
8. **本地参考目录与并存部署端口**：`/liwa-kitchen/` 已写入 `.gitignore` 本地只读保留；`deploy/docker-compose.yml` 中 `theo-web` 默认宿主机端口设为 **`18090`**（避开现役私厨 `18088` 支持同机并存验证）。
