from __future__ import annotations

from datetime import date, timedelta

from sqlalchemy import or_
from sqlmodel import Session, delete, func, select

from .config import Settings
from .models import (
    FridgeItemRecord,
    KitchenSettingsRecord,
    MealEventRecord,
    PlannerHabit,
    PlannerList,
    PlannerTask,
    RecipeRecord,
    RecipeTagRecord,
    ShoppingItemRecord,
    User,
)
from .security import iso_now
from .services import HOST_NAME

FRIDGE_ZONES: tuple[str, ...] = ("冷藏", "冷冻", "常温")

DEFAULT_AISLE_CATEGORIES: list[str] = [
    "蔬果区",
    "肉禽蛋",
    "水产区",
    "豆制品冷藏",
    "粮油调味",
    "酒水零食其他",
]

DEFAULT_PANTRY_STAPLES: list[str] = [
    "小葱",
    "生姜",
    "大蒜",
    "食用油",
    "食盐",
    "白砂糖",
    "鸡粉",
    "生抽",
    "老抽",
    "蚝油",
    "料酒",
    "香醋",
    "香油",
    "复合酱料",
    "香辛干料",
]

DEFAULT_QUICK_MISC_ITEMS: list[str] = ["水", "纸", "牛奶", "时蔬"]

DEFAULT_QUICK_FRIDGE_PICKS: dict[str, list[str]] = {
    "冷藏": ["鸡蛋", "番茄", "豆腐", "西兰花", "青椒", "白萝卜", "鲫鱼", "金针菇", "小葱"],
    "冷冻": ["肥牛卷", "牛腩", "鸡中翅", "猪梅花肉", "五花肉", "虾仁", "水饺"],
    "常温": ["土豆", "洋葱", "紫菜", "可乐", "大蒜", "生姜"],
}

DEFAULT_RECIPE_TAGS: list[str] = [
    "🐷 猪肉",
    "🐮 牛肉",
    "🐔 鸡肉",
    "🦆 鸭肉",
    "🐑 羊肉",
    "🐟 鱼",
    "🦐 虾",
    "🦀 蟹",
    "🍥 贝螺",
    "🐸 牛蛙",
    "🥬 素菜",
    "🍟 炸物",
    "🥣 汤羹",
    "🍚 主食",
    "🥫 酱料",
]

DEMO_RECIPE_IDS: tuple[str, ...] = (
    "demo-zhuhou-brisket",
    "demo-stirfry-beef",
    "demo-steamed-bass",
    "demo-garlic-shrimp",
    "demo-draft-ribs",
)
DEMO_EVENT_ID: str = "evt-demo-weekend"
DEMO_FRIDGE_IDS: tuple[str, ...] = ("fr-demo-1", "fr-demo-2", "fr-demo-3", "fr-demo-4")
DEMO_SHOPPING_IDS: tuple[str, ...] = ("sh-demo-1", "sh-demo-2", "sh-demo-3")
DEMO_TABOO_RULE: str = "阿明：不吃香菜"
DEMO_LIST_IDS: tuple[str, ...] = ("life", "proj", "work", "fit")
DEMO_TASK_IDS: tuple[str, ...] = (
    "t-demo-prep",
    "t-demo-api",
    "t-demo-overdue",
    "t-demo-run",
    "t-demo-inbox",
)
DEMO_HABIT_IDS: tuple[str, ...] = ("h-demo-sleep", "h-demo-cook", "h-demo-water")


def _day_offset(days: int) -> str:
    return (date.today() + timedelta(days=days)).isoformat()


def ensure_kitchen_settings(
    session: Session, settings: Settings, *, commit: bool = True
) -> KitchenSettingsRecord:
    record = session.get(KitchenSettingsRecord, "default")
    if record:
        return record

    now = iso_now()
    record = KitchenSettingsRecord(
        id="default",
        active_event_id="",
        pantry_staples=list(DEFAULT_PANTRY_STAPLES),
        aisle_categories=list(DEFAULT_AISLE_CATEGORIES),
        ingredient_zone_map={},
        quick_misc_items=list(DEFAULT_QUICK_MISC_ITEMS),
        quick_fridge_picks={k: list(v) for k, v in DEFAULT_QUICK_FRIDGE_PICKS.items()},
        friend_taboos=[],
        updated_at=now,
    )
    session.add(record)
    if commit:
        session.commit()
        session.refresh(record)
    else:
        session.flush()
    return record


def _build_demo_kitchen_records(
    now: str,
) -> tuple[
    list[RecipeRecord],
    MealEventRecord,
    list[FridgeItemRecord],
    list[ShoppingItemRecord],
]:
    demo_recipes = [
        RecipeRecord(
            id="demo-zhuhou-brisket",
            title="广式柱侯酱焖牛腩萝卜",
            is_public_demo=True,
            is_signature=True,
            is_draft=False,
            base_servings=3,
            cook_minutes=55,
            note="柱侯酱和蚝油先用小火炒出酱香再冲开水，汤汁最浓醇。",
            tags=["🐮 牛肉", "🥣 汤羹"],
            ingredient_bowls=[
                {"id": "b-zb-1", "name": "主料碗", "items": ["牛腩 600g 切大块", "生姜 5片"]},
                {"id": "b-zb-2", "name": "配菜碗", "items": ["白萝卜 1根 切滚刀块", "蒜子 6瓣", "八角 1颗"]},
                {"id": "b-zb-3", "name": "调料", "items": ["柱侯酱 2大勺", "蚝油 1勺", "生抽 1勺", "老抽 半勺", "冰糖 4颗"]},
            ],
            ingredients=[
                {"rawName": "牛腩 600g", "standardName": "牛腩", "category": "肉禽蛋", "amount": 600, "unit": "g", "role": "main"},
                {"rawName": "白萝卜 1根", "standardName": "白萝卜", "category": "蔬果区", "amount": 1, "unit": "根", "role": "sub"},
                {"rawName": "柱侯酱 2大勺", "standardName": "复合酱料", "category": "粮油调味", "amount": 2, "unit": "勺", "role": "seasoning"},
            ],
            steps=[
                {"stepNo": 1, "text": "牛腩与姜片冷水下锅，淋入料酒煮沸 5 分钟撇净浮沫，捞出温水洗净。", "heat": "大火", "timerSeconds": 300},
                {"stepNo": 2, "text": "热锅爆香蒜子与八角，下牛腩煸炒微焦，放柱侯酱与生老抽炒香 3 分钟。", "heat": "中火", "timerSeconds": 180},
                {"stepNo": 3, "text": "冲入没过牛腩的开水并丢入冰糖，加盖慢炖 40 分钟，最后下萝卜再焖 15 分钟。", "heat": "大火转小火", "timerSeconds": 2400},
            ],
            sort_order=0,
            created_at=now,
            updated_at=now,
        ),
        RecipeRecord(
            id="demo-stirfry-beef",
            title="农家小炒黄牛肉",
            is_public_demo=True,
            is_signature=True,
            is_draft=False,
            base_servings=2,
            cook_minutes=12,
            note="牛肉逆纹切薄片抓匀封油，下锅猛火快滑 25 秒变色即盛出。",
            tags=["🐮 牛肉"],
            ingredient_bowls=[
                {"id": "b-sb-1", "name": "腌肉碗", "items": ["黄牛肉 300g 逆纹切片", "生抽 1勺", "淀粉 1茶匙", "食用油 1勺封油"]},
                {"id": "b-sb-2", "name": "配菜碗", "items": ["小米椒 6个 切圈", "青椒 2个 切斜片", "香菜 1把 切段"]},
                {"id": "b-sb-3", "name": "小料碗", "items": ["大蒜 5瓣 拍碎", "生姜 4片 切丝"]},
                {"id": "b-sb-4", "name": "调料", "items": ["蚝油 1勺", "生抽 半勺", "食盐 少许"]},
            ],
            ingredients=[
                {"rawName": "黄牛肉 300g", "standardName": "牛肉", "category": "肉禽蛋", "amount": 300, "unit": "g", "role": "main"},
                {"rawName": "青椒 2个", "standardName": "青椒", "category": "蔬果区", "amount": 2, "unit": "个", "role": "sub"},
                {"rawName": "香菜 1把", "standardName": "香菜", "category": "蔬果区", "amount": 1, "unit": "把", "role": "sub"},
            ],
            steps=[
                {"stepNo": 1, "text": "锅烧至微微冒烟滑入腌好的牛肉，大火快炒 25 秒刚变色立刻盛出备用。", "heat": "大火", "timerSeconds": 25},
                {"stepNo": 2, "text": "底油爆香姜蒜与青红椒 1 分钟，倒回牛肉淋蚝油大火翻匀撒香菜出锅。", "heat": "大火", "timerSeconds": 60},
            ],
            sort_order=1,
            created_at=now,
            updated_at=now,
        ),
        RecipeRecord(
            id="demo-steamed-bass",
            title="葱油清蒸鲈鱼",
            is_public_demo=True,
            is_signature=False,
            is_draft=False,
            base_servings=3,
            cook_minutes=15,
            note="水开上汽后再放入鱼盘，蒸完务必倒掉盘内腥水再淋蒸鱼豉油。",
            tags=["🐟 鱼"],
            ingredient_bowls=[
                {"id": "b-fb-1", "name": "腌鱼碗", "items": ["鲈鱼 1条 改花刀", "姜片 4片", "葱段 3根", "料酒 1勺"]},
                {"id": "b-fb-2", "name": "葱丝碗", "items": ["大葱 1段 切细丝泡冰水", "红椒 少许切丝"]},
                {"id": "b-fb-3", "name": "调料", "items": ["蒸鱼豉油 3勺", "食用油 2大勺"]},
            ],
            ingredients=[
                {"rawName": "鲈鱼 1条", "standardName": "鲈鱼", "category": "水产区", "amount": 1, "unit": "条", "role": "main"},
            ],
            steps=[
                {"stepNo": 1, "text": "蒸锅大火烧开上汽，放入垫了葱姜的鲈鱼大火蒸 8 分钟，关火虚焖 2 分钟。", "heat": "大火", "timerSeconds": 480},
                {"stepNo": 2, "text": "倒掉盘内汤汁，铺上葱丝淋蒸鱼豉油，浇一勺热油激香即可。", "heat": "关火"},
            ],
            sort_order=2,
            created_at=now,
            updated_at=now,
        ),
        RecipeRecord(
            id="demo-garlic-shrimp",
            title="蒜蓉粉丝蒸虾",
            is_public_demo=True,
            is_signature=False,
            is_draft=False,
            base_servings=3,
            cook_minutes=14,
            note="蒜蓉分两次下锅炒成金银蒜，铺满开背虾上蒸 6 分钟最鲜嫩。",
            tags=["🦐 虾"],
            ingredient_bowls=[
                {"id": "b-gs-1", "name": "主料碗", "items": ["基围虾 400g 开背去虾线", "龙口粉丝 2把 温水泡软"]},
                {"id": "b-gs-2", "name": "蒜蓉碗", "items": ["大蒜 2头 切细末", "小米椒 2个 切末"]},
                {"id": "b-gs-3", "name": "调料", "items": ["生抽 2勺", "蚝油 1勺", "白砂糖 半茶匙"]},
            ],
            ingredients=[
                {"rawName": "基围虾 400g", "standardName": "基围虾", "category": "水产区", "amount": 400, "unit": "g", "role": "main"},
                {"rawName": "粉丝 2把", "standardName": "粉丝", "category": "粮油调味", "amount": 2, "unit": "把", "role": "sub"},
            ],
            steps=[
                {"stepNo": 1, "text": "一半蒜蓉小火炒至微黄后拌入另一半生蒜蓉与生抽蚝油成金银蒜酱。", "heat": "小火", "timerSeconds": 90},
                {"stepNo": 2, "text": "粉丝垫底码好开背虾铺上蒜酱，水开大火蒸 6 分钟撒葱花出锅。", "heat": "大火", "timerSeconds": 360},
            ],
            sort_order=3,
            created_at=now,
            updated_at=now,
        ),
        RecipeRecord(
            id="demo-draft-ribs",
            title="红烧排骨（待补详细步骤）",
            is_public_demo=True,
            is_signature=False,
            is_draft=True,
            note="草稿示例：用于验证草稿箱过滤与 /invite 公开菜单排除草稿。",
            tags=["🐷 猪肉"],
            ingredient_bowls=[{"id": "b-dr-1", "name": "主料碗", "items": ["肋排 500g"]}],
            ingredients=[{"rawName": "肋排 500g", "standardName": "排骨", "category": "肉禽蛋", "amount": 500, "unit": "g", "role": "main"}],
            steps=[],
            sort_order=4,
            created_at=now,
            updated_at=now,
        ),
    ]

    demo_event = MealEventRecord(
        id=DEMO_EVENT_ID,
        event_type="gathering",
        title="周末家宴小聚",
        meal_date=_day_offset(1),
        meal_slot="晚餐",
        headcount=4,
        status="open",
        ordered_dishes=[
            {"recipeId": "demo-zhuhou-brisket", "portions": 1, "orderedBy": HOST_NAME},
            {"recipeId": "demo-stirfry-beef", "portions": 1, "orderedBy": HOST_NAME, "note": "微辣"},
        ],
        sort_order=0,
        created_at=_day_offset(0),
        updated_at=now,
    )

    demo_fridge = [
        FridgeItemRecord(
            id="fr-demo-1",
            standard_name="嫩豆腐",
            category="豆制品冷藏",
            zone="冷藏",
            urgent=True,
            note="明晚前吃掉",
            created_at=now,
            updated_at=now,
        ),
        FridgeItemRecord(
            id="fr-demo-2",
            standard_name="青椒",
            category="蔬果区",
            zone="冷藏",
            urgent=False,
            note="3个",
            created_at=now,
            updated_at=now,
        ),
        FridgeItemRecord(
            id="fr-demo-3",
            standard_name="肥牛卷",
            category="肉禽蛋",
            zone="冷冻",
            urgent=False,
            note="1盒",
            created_at=now,
            updated_at=now,
        ),
        FridgeItemRecord(
            id="fr-demo-4",
            standard_name="土豆",
            category="蔬果区",
            zone="常温",
            urgent=False,
            note="2个",
            created_at=now,
            updated_at=now,
        ),
    ]

    demo_shopping = [
        ShoppingItemRecord(
            id="sh-demo-1",
            standard_name="牛腩",
            category="肉禽蛋",
            total_amount=600,
            unit="g",
            display_amount="600g",
            sources=["广式柱侯酱焖牛腩萝卜"],
            is_staple=False,
            is_manual=False,
            non_stockable=False,
            checked=False,
            sort_order=0,
            updated_at=now,
        ),
        ShoppingItemRecord(
            id="sh-demo-2",
            standard_name="白萝卜",
            category="蔬果区",
            total_amount=1,
            unit="根",
            display_amount="1根",
            sources=["广式柱侯酱焖牛腩萝卜"],
            is_staple=False,
            is_manual=False,
            non_stockable=False,
            checked=False,
            sort_order=1,
            updated_at=now,
        ),
        ShoppingItemRecord(
            id="sh-demo-3",
            standard_name="黄牛肉",
            category="肉禽蛋",
            total_amount=300,
            unit="g",
            display_amount="300g",
            sources=["农家小炒黄牛肉"],
            is_staple=False,
            is_manual=False,
            non_stockable=False,
            checked=False,
            sort_order=2,
            updated_at=now,
        ),
    ]

    return demo_recipes, demo_event, demo_fridge, demo_shopping


def ensure_kitchen_initialized(session: Session, settings: Settings) -> KitchenSettingsRecord:
    kitchen_cfg = ensure_kitchen_settings(session, settings)
    now = iso_now()

    tag_count = session.exec(select(func.count()).select_from(RecipeTagRecord)).one()
    if tag_count == 0:
        for idx, tag in enumerate(DEFAULT_RECIPE_TAGS):
            session.add(RecipeTagRecord(name=tag, sort_order=idx, created_at=now))
        session.commit()

    if not settings.seed_demo:
        return kitchen_cfg

    recipe_count = session.exec(select(func.count()).select_from(RecipeRecord)).one()
    if recipe_count > 0:
        return kitchen_cfg

    demo_recipes, demo_event, demo_fridge, demo_shopping = _build_demo_kitchen_records(now)
    for r in demo_recipes:
        session.add(r)
    session.add(demo_event)

    kitchen_cfg.active_event_id = demo_event.id
    kitchen_cfg.friend_taboos = [DEMO_TABOO_RULE]
    kitchen_cfg.updated_at = now
    session.add(kitchen_cfg)

    for f in demo_fridge:
        session.add(f)
    for s in demo_shopping:
        session.add(s)

    session.commit()
    session.refresh(kitchen_cfg)
    return kitchen_cfg


def _build_demo_planner_records(
    user_id: str,
    now: str,
    linked_event_id: str | None,
) -> tuple[list[PlannerList], list[PlannerTask], list[PlannerHabit]]:
    today = _day_offset(0)
    tomorrow = _day_offset(1)
    yesterday = _day_offset(-1)

    lists = [
        PlannerList(
            user_id=user_id,
            id="life",
            name="生活",
            emoji="🌿",
            pastel="mint",
            sections=["日常", "聚餐筹备", "采购"],
            sort_order=0,
            updated_at=now,
        ),
        PlannerList(
            user_id=user_id,
            id="proj",
            name="项目跟踪",
            emoji="📌",
            pastel="lavender",
            sections=["产品", "设计", "开发", "测试"],
            sort_order=1,
            updated_at=now,
        ),
        PlannerList(
            user_id=user_id,
            id="work",
            name="主业工作",
            emoji="💼",
            pastel="ice",
            sections=["本周", "排查"],
            sort_order=2,
            updated_at=now,
        ),
        PlannerList(
            user_id=user_id,
            id="fit",
            name="运动健康",
            emoji="🏃",
            pastel="cream",
            sections=["跑步", "作息"],
            sort_order=3,
            updated_at=now,
        ),
    ]

    tasks = [
        PlannerTask(
            user_id=user_id,
            id="t-demo-prep",
            list_id="life",
            section="聚餐筹备",
            title="筹备「周末家宴小聚」",
            notes="提前一天备齐牛腩与萝卜，开火前完成分碗切配。",
            start_date=today,
            end_date=tomorrow,
            start_time=None,
            duration_min=120,
            priority=2,
            done=False,
            done_at=None,
            linked_event_id=linked_event_id,
            tags=["聚餐", "采购"],
            subtasks=[
                {"id": "sub-1", "text": "核对买菜清单并采购", "done": False},
                {"id": "sub-2", "text": "提前腌制与切配备菜", "done": False},
                {"id": "sub-3", "text": "按点开火上菜", "done": False},
            ],
            sort_order=0.0,
            created_at=today,
            updated_at=now,
        ),
        PlannerTask(
            user_id=user_id,
            id="t-demo-api",
            list_id="proj",
            section="开发",
            title="Theo 全栈融合 Phase 1 后端联调",
            notes="验证 SQLModel 表结构、Alembic 迁移与双域快照水合。",
            start_date=today,
            end_date=_day_offset(2),
            start_time="10:00",
            duration_min=120,
            priority=3,
            done=False,
            done_at=None,
            linked_event_id=None,
            tags=["里程碑"],
            subtasks=[
                {"id": "sub-api-1", "text": "跑通 Alembic 零漂移校验", "done": True},
                {"id": "sub-api-2", "text": "核对前端双域 API 契约", "done": False},
            ],
            sort_order=1.0,
            created_at=yesterday,
            updated_at=now,
        ),
        PlannerTask(
            user_id=user_id,
            id="t-demo-overdue",
            list_id="work",
            section="本周",
            title="整理本周工作复盘要点",
            notes="顺延任务示例：可在今日安排一键顺延到今天。",
            start_date=yesterday,
            end_date=None,
            start_time=None,
            duration_min=45,
            priority=2,
            done=False,
            done_at=None,
            linked_event_id=None,
            tags=["复盘"],
            subtasks=[],
            sort_order=2.0,
            created_at=_day_offset(-2),
            updated_at=now,
        ),
        PlannerTask(
            user_id=user_id,
            id="t-demo-run",
            list_id="fit",
            section="跑步",
            title="晚间轻松跑 3 公里",
            notes="",
            start_date=today,
            end_date=None,
            start_time="20:30",
            duration_min=35,
            priority=1,
            done=False,
            done_at=None,
            linked_event_id=None,
            tags=["运动"],
            subtasks=[],
            sort_order=3.0,
            created_at=today,
            updated_at=now,
        ),
        PlannerTask(
            user_id=user_id,
            id="t-demo-inbox",
            list_id="inbox",
            section=None,
            title="挑选一把新的中式主厨刀",
            notes="收集箱待排期示例，可直接拖入日历或时间线。",
            start_date=None,
            end_date=None,
            start_time=None,
            duration_min=30,
            priority=0,
            done=False,
            done_at=None,
            linked_event_id=None,
            tags=["厨房"],
            subtasks=[],
            sort_order=4.0,
            created_at=today,
            updated_at=now,
        ),
    ]

    habits = [
        PlannerHabit(
            user_id=user_id,
            id="h-demo-sleep",
            name="早睡",
            emoji="🌙",
            pastel="lavender",
            target=1,
            unit="",
            note="23:30 前放下手机",
            logs={_day_offset(-3): 1, _day_offset(-2): 1, yesterday: 1},
            sort_order=0,
            updated_at=now,
        ),
        PlannerHabit(
            user_id=user_id,
            id="h-demo-cook",
            name="自己做饭",
            emoji="🍳",
            pastel="cream",
            target=1,
            unit="",
            note="一天至少一顿私房菜",
            logs={_day_offset(-2): 1, yesterday: 1},
            sort_order=1,
            updated_at=now,
        ),
        PlannerHabit(
            user_id=user_id,
            id="h-demo-water",
            name="喝水",
            emoji="💧",
            pastel="ice",
            target=8,
            unit="杯",
            note="每杯 250ml",
            logs={yesterday: 8, today: 3},
            sort_order=2,
            updated_at=now,
        ),
    ]

    return lists, tasks, habits


def seed_planner_for_user(session: Session, user: User, *, reset: bool = False) -> None:
    if user.planner_initialized and not reset:
        return

    if reset:
        session.exec(delete(PlannerTask).where(PlannerTask.user_id == user.id))
        session.exec(delete(PlannerList).where(PlannerList.user_id == user.id))
        session.exec(delete(PlannerHabit).where(PlannerHabit.user_id == user.id))

    now = iso_now()
    linked_event = session.get(MealEventRecord, DEMO_EVENT_ID)
    linked_event_id = linked_event.id if linked_event else None
    lists, tasks, habits = _build_demo_planner_records(user.id, now, linked_event_id)

    for lst in lists:
        session.add(lst)
    for t in tasks:
        session.add(t)
    for h in habits:
        session.add(h)

    user.planner_initialized = True
    user.updated_at = now
    session.add(user)
    session.commit()


def clear_demo_data(
    session: Session,
    settings: Settings,
    user: User,
    scope: str = "all",
) -> None:
    now = iso_now()

    if scope in ("all", "planner"):
        session.exec(
            delete(PlannerTask).where(
                PlannerTask.user_id == user.id,
                PlannerTask.id.in_(DEMO_TASK_IDS),
            )
        )
        session.exec(
            delete(PlannerHabit).where(
                PlannerHabit.user_id == user.id,
                PlannerHabit.id.in_(DEMO_HABIT_IDS),
            )
        )
        for lid in DEMO_LIST_IDS:
            remaining = session.exec(
                select(func.count())
                .select_from(PlannerTask)
                .where(PlannerTask.user_id == user.id, PlannerTask.list_id == lid)
            ).one()
            if remaining == 0:
                existing_list = session.get(PlannerList, (user.id, lid))
                if existing_list:
                    session.delete(existing_list)

        user.planner_initialized = True
        user.updated_at = now
        session.add(user)

    if scope in ("all", "kitchen"):
        demo_recipes = session.exec(
            select(RecipeRecord).where(
                or_(
                    RecipeRecord.is_public_demo == True,  # noqa: E712
                    RecipeRecord.id.in_(DEMO_RECIPE_IDS),
                )
            )
        ).all()
        # A custom task can link to the sample meal. If it must stay, its
        # order protects the recipes just like any other meal, including archives.
        demo_evt = session.get(MealEventRecord, DEMO_EVENT_ID)
        if demo_evt and not session.exec(
            select(PlannerTask.id).where(
                PlannerTask.linked_event_id == DEMO_EVENT_ID,
                PlannerTask.id.notin_(DEMO_TASK_IDS),
            )
        ).first():
            session.delete(demo_evt)
            session.flush()

        in_use = {
            dish.get("recipeId")
            for dishes in session.exec(select(MealEventRecord.ordered_dishes))
            for dish in dishes or []
            if isinstance(dish, dict) and isinstance(dish.get("recipeId"), str)
        }
        for recipe in demo_recipes:
            if recipe.id not in in_use:
                session.delete(recipe)

        session.exec(delete(FridgeItemRecord).where(FridgeItemRecord.id.in_(DEMO_FRIDGE_IDS)))
        session.exec(delete(ShoppingItemRecord).where(ShoppingItemRecord.id.in_(DEMO_SHOPPING_IDS)))

        kitchen_cfg = ensure_kitchen_settings(session, settings, commit=False)
        kitchen_cfg.friend_taboos = [
            t for t in (kitchen_cfg.friend_taboos or []) if t != DEMO_TABOO_RULE
        ]
        if kitchen_cfg.active_event_id and session.get(MealEventRecord, kitchen_cfg.active_event_id) is None:
            next_evt = session.exec(
                select(MealEventRecord)
                .where(MealEventRecord.status != "done")
                .order_by(MealEventRecord.sort_order, MealEventRecord.meal_date.desc())
            ).first()
            kitchen_cfg.active_event_id = next_evt.id if next_evt else ""
        kitchen_cfg.updated_at = now
        session.add(kitchen_cfg)

    session.commit()


def restore_demo_data(
    session: Session,
    settings: Settings,
    user: User,
    scope: str = "all",
) -> None:
    now = iso_now()

    # Restore kitchen first so t-demo-prep.linked_event_id finds evt-demo-weekend under FK constraints
    if scope in ("all", "kitchen"):
        kitchen_cfg = ensure_kitchen_settings(session, settings, commit=False)
        existing_tags = {
            row.name for row in session.exec(select(RecipeTagRecord)).all()
        }
        next_sort = len(existing_tags)
        for tag in DEFAULT_RECIPE_TAGS:
            if tag not in existing_tags:
                session.add(RecipeTagRecord(name=tag, sort_order=next_sort, created_at=now))
                next_sort += 1

        demo_recipes, demo_event, demo_fridge, demo_shopping = _build_demo_kitchen_records(now)
        restore_meal = session.get(MealEventRecord, DEMO_EVENT_ID) is None
        if restore_meal:
            session.add(demo_event)
        # Restore missing examples only. Referenced or edited records may
        # have survived cleanup, and their current contents take precedence.
        for row in [*demo_recipes, *demo_fridge, *demo_shopping]:
            if session.get(type(row), row.id) is None:
                session.add(row)

        session.flush()
        if restore_meal:
            # Kitchen-only cleanup sets this FK to NULL. Restore just the
            # missing sample link, preserving any edits and other links.
            prep = session.get(PlannerTask, (user.id, "t-demo-prep"))
            if prep and prep.linked_event_id is None:
                prep.linked_event_id = DEMO_EVENT_ID
                prep.updated_at = now

        taboos = list(kitchen_cfg.friend_taboos or [])
        if DEMO_TABOO_RULE not in taboos:
            taboos.append(DEMO_TABOO_RULE)
        kitchen_cfg.friend_taboos = taboos
        if not kitchen_cfg.active_event_id or (
            kitchen_cfg.active_event_id != DEMO_EVENT_ID
            and session.get(MealEventRecord, kitchen_cfg.active_event_id) is None
        ):
            kitchen_cfg.active_event_id = DEMO_EVENT_ID
        kitchen_cfg.updated_at = now
        session.add(kitchen_cfg)

    if scope in ("all", "planner"):
        linked_event = session.get(MealEventRecord, DEMO_EVENT_ID)
        linked_event_id = linked_event.id if linked_event else None
        lists, tasks, habits = _build_demo_planner_records(user.id, now, linked_event_id)
        for row in [*lists, *tasks, *habits]:
            if session.get(type(row), (user.id, row.id)) is None:
                session.add(row)
        user.planner_initialized = True
        user.updated_at = now
        session.add(user)

    session.commit()
