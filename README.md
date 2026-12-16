# Theo

个人效率（Planner）与私厨生活（Kitchen）一体化全栈工作台，基于 **React 19 + TypeScript + Vite 6 + Tailwind CSS v4 + shadcn/ui (Radix UI) + Zustand v5 + IndexedDB** 与 **FastAPI + SQLModel + Alembic + SQLite WAL** 构建，支持 **Web PWA** 与 **Capacitor 7 Android APK（`com.graythorn.theo`）**。全站视觉严格遵循 [DESIGN.md](./DESIGN.md)（**Icemint Contour v2.0**）设计系统。

## 已实现功能（Phase 1–4 已完成）

### 效率域（Planner）
- **任务管理（`/tasks`）**：今日安排进度头卡（Icemint 轮廓插画与农历）、自然语言速记解析（支持 `明天 持续3天 接口联调 #发布 !高`、`12月15日-12月18日`、`周二到周五`）、自定义清单（列表 / `@dnd-kit` 跨端看板双视图）、分组折叠、子任务与标签、5 秒同步撤销栈。
- **五视图日历 + 跨日泳道时间线（`/calendar`）**：支持 `月 | 周 | 3 日 | 时间线 | 日程` 五视图切换；时间线基于原生 `Pointer Events` 实现 60fps 整条平移、跨泳道改组、左右边缘拉伸跨日天数、空白轨道拖拽创建跨日任务，并配备左侧迷你月历与「待安排」拖拽排期。
- **四象限矩阵（`/matrix`）**：2×2 艾森豪威尔矩阵，支持 `@dnd-kit` 跨象限拖拽改优先级与「全部 / 7 天内到期」筛选。
- **习惯打卡（`/habits`）**：7 天进度环、单次与多次计数习惯（如喝水 8 杯）、薄荷色详情头图、2×2 马卡龙统计卡与月度补卡热力图。

### 厨房域（Kitchen）
- **私房菜本与分碗编辑（`/recipes`、`/recipes/:id`、`/recipes/new`、`/tags`）**：容器查询响应式卡片网格、四色物理备菜碗（`Bowls`）与调料台、粘贴整篇菜谱文本自动拆解、成品图前端压缩 + `POST /api/media` 内容哈希去重上传、`@dnd-kit` 分碗/步骤/分类拖拽排序、随机抽菜弹窗。
- **无导航暗色常亮跟做（`/recipes/:id/cook`）**：独立 `.cook-theme` 深墨青高对比防油污界面、屏幕常亮（Web `WakeLock` / Capacitor `KeepAwake`）、卡片流与单步大字翻页双模式、行内可点击倒计时标签联动跨页常驻 `GlobalTimerBar`。
- **聚餐点菜与零信任微信邀约（`/events`、`/events/match`、`/invite`）**：Mint Hero Band 聚餐点菜台、Blush 好友忌口冲突自动红字预警、份数步进与菜品备注、归档复刻；`/invite` 为独立 `React.lazy` 懒加载零信任公开页（仅凭 `inviteToken` 访问，物理隔离所有个人效率数据）。
- **采购清单与三温区虚拟冰箱（`/kitchen?tab=shopping|fridge`）**：按自定义超市动线分组的买菜清单、两层「家里的调料」货架、**事务化「已购入库」**（`POST /api/kitchen/shopping/restock` 自动跳过日用非食材）；三温区（冷藏/冷冻/常温）冰箱卡片、临期急吃标记与「用冰箱里的能做」智能配菜匹配。

### 统一壳层、安全与系统设置（`/settings`）
- **一体化导航壳层**：桌面端 `68px` 分区导航轨（`1–8` 跨模块快捷键 + 在线同步状态点）；移动端「效率 ⇄ 厨房」双面底栏，并在 `/recipes/*`、`/events/match`、`/tags` 二级子流自动隐藏底栏以让位页面底部操作栏。
- **零硬编码安全与多账号**：首次空库启动自动进入创建主理人向导（`GET/POST /api/auth/bootstrap`），支持多账号管理（效率域按 `user_id` 私有隔离、厨房域家庭共享）、`tht_`/`lkt_` 访问令牌签发与吊销、运行时自定义后端服务器地址（`theo.server.origin`）。
- **示例数据一键清空与恢复**：在 `/settings` 提供 **「清空示例数据」** 与 **「恢复示例数据」** 按钮（`POST /api/space/demo/clear` & `restore`），支持按 `全部（日程 + 厨房） / 仅日程 / 仅厨房` 范围操作，**完整保留用户自建的所有任务、清单、菜谱与记录**。
- **全站备份与客户端更新**：支持 `TheoBackupBundle` v2 全站 JSON 备份导出、Markdown 食谱集导出、兼容旧版 `liwa-kitchen` v1 / `Recipe[]` / 日程 v1 JSON 导入，以及 Android APK 版本检测与签票下载更新。

## 工程目录速览

```text
Theo/
├── src/
│   ├── adapters/           # storage.ts (IndexedDB + localStorage), apiRepository.ts, device.ts, updater.ts
│   ├── stores/             # Zustand v5 Stores: auth / planner / recipe / kitchen / timer / toast
│   ├── core/kitchen/       # 食材词典、文本拆解、分量缩放、买菜聚合、冰箱匹配、忌口检测、行内计时、v2 备份
│   ├── lib/                # 日程跨日 NLP、农历、泳道防重叠排布
│   ├── components/         # ui/ (shadcn/ui), contour/, shell/, planner/, kitchen/
│   ├── pages/              # planner/, kitchen/, public/ (LoginPage, lazy InvitePage), settings/
│   └── __tests__/          # Vitest 双域单测与 SSR 渲染验收
├── server/                 # FastAPI + SQLModel + Alembic + SQLite WAL (uv 管理)
│   ├── alembic/            # 12 张规范化领域表迁移脚本
│   ├── app/                # models/, schemas/, routers/, seed.py, services.py, security.py
│   └── tests/              # pytest + httpx 后端 API、迁移与零信任隔离测试
├── public/                 # PWA 图标资源
├── data/                   # （gitignored）SQLite WAL 数据库 theo.db 与媒体文件 data/media/
├── DESIGN.md               # Icemint Contour v2.0 视觉设计规范
├── TECH_STACK.md           # 全栈技术选型与架构规范
└── THEO_PLAN.md            # 全栈融合实施计划与阶段进度
```

## 本地全栈开发

### 1. 启动后端（FastAPI + SQLite WAL）

```bash
cd server
uv sync
uv run uvicorn app.main:create_app --factory --host 0.0.0.0 --port 3001 --reload
```

> 首次启动会在 `data/theo.db` 自动执行 `alembic upgrade head` 并初始化开发示例数据；打开登录页即可通过引导向导创建主理人账号。

### 2. 启动前端（Vite 开发服务）

```bash
pnpm install
pnpm dev                    # 默认监听 http://localhost:5173（代理 /api -> http://127.0.0.1:3001）
```

### 常用环境变量（均可选，零硬编码）

| 变量名 | 作用 | 默认值 |
| :--- | :--- | :--- |
| `THEO_DATA_DIR` | 后端数据库与 `media/` 存储目录 | `../data` |
| `THEO_SEED_DEMO` | 空库启动是否自动写入示例数据（`1` / `0`） | `1` |
| `THEO_ADMIN_USER` / `THEO_ADMIN_PASSWORD` | 容器无人值守部署静默预建主理人账号 | 留空（走首次网页向导） |
| `VITE_DEFAULT_SERVER_ORIGIN` | 客户端默认预填后端地址（Android 打包用） | 留空（Web 走同源 `/api`） |
| `VITE_PUBLIC_WEB_ORIGIN` | 生成好友点菜 `/invite` 外链使用的公开域名 | 当前浏览器 `origin` |

## 测试与构建

```bash
# 前端类型检查、单测（37 项）与生产构建
pnpm typecheck
pnpm test
pnpm build

# 后端全量测试（8 项：迁移 / 鉴权 / 媒体 / 效率多用户隔离 / 厨房事务 / 零信任邀约 / 示例数据清恢）
cd server && uv run pytest -v
```

## 文档索引与路线图进度

- 视觉设计规范：[DESIGN.md](./DESIGN.md)（Icemint Contour v2.0）
- 技术选型与架构规范：[TECH_STACK.md](./TECH_STACK.md)
- 全栈融合与实施路线图：[THEO_PLAN.md](./THEO_PLAN.md)
  - ✅ **Phase 1**：FastAPI + SQLModel + Alembic 12 表后端与全套 REST API
  - ✅ **Phase 2**：Icemint Contour v2.0 底座、双层缓存、鉴权与 `TheoShell`
  - ✅ **Phase 3**：效率四模块迁移、`@dnd-kit` + `Pointer Events` 跨端拖拽与云同步
  - ✅ **Phase 4**：私房厨房全模块、暗色跟做、零信任 `/invite`、统一 `/settings` 与示例数据清/恢
  - ⏳ **Phase 5**：聚餐 ↔ 日历/时间线跨模块联动与「今日安排」厨房摘要卡
  - ⏳ **Phase 6**：Playwright E2E 验收、Capacitor 7 Android APK 工程与 Docker Compose 部署编排
