import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Popover, PopoverAnchor, PopoverTrigger } from "@/components/ui/popover";
import { SegmentedControl } from "@/components/ui/segmented";
import { HabitChoice, HabitPickerContent } from "./HabitControls";

type EmojiChoice = [emoji: string, label: string, matches: RegExp];
const groups: { label: string; choices: EmojiChoice[] }[] = [
  {
    label: "日常",
    choices: [
      ["✨", "闪亮", /闪亮|许愿/], ["🌙", "睡眠", /早睡|睡觉|睡眠|熬夜|晚安|sleep/i],
      ["☀️", "早起", /早起|起床|早安|晒太阳/], ["⏰", "闹钟", /准时|闹钟|作息/],
      ["🪥", "刷牙", /刷牙|口腔|牙线/], ["🧴", "护肤", /护肤|防晒|保湿/],
      ["🧹", "清洁", /打扫|清洁|整理|家务/], ["👕", "衣物", /衣服|洗衣|穿搭/],
      ["🐾", "宠物", /猫|狗|宠物/], ["🌱", "植物", /浇水|植物|养花/],
      ["💰", "理财", /存钱|记账|理财|储蓄/], ["📵", "放下手机", /手机|屏幕|短视频/],
    ],
  },
  {
    label: "健康",
    choices: [
      ["💧", "喝水", /喝水|饮水|补水|water/i], ["🍳", "早餐", /早餐|早饭|鸡蛋/],
      ["🍚", "用餐", /午餐|晚餐|吃饭|做饭/], ["🥗", "饮食", /饮食|轻食|蔬菜|沙拉/],
      ["🍎", "水果", /水果|苹果/], ["🥛", "牛奶", /牛奶|喝奶|酸奶/],
      ["☕", "咖啡", /咖啡|coffee/i], ["🍵", "喝茶", /喝茶|泡茶|品茶/],
      ["💊", "用药", /药|维生素|补剂/], ["⚖️", "体重", /体重|称重|减重/],
      ["👀", "护眼", /眼睛|护眼|远眺/], ["🧘", "冥想", /冥想|静坐|呼吸|正念|瑜伽/],
    ],
  },
  {
    label: "运动",
    choices: [
      ["🏃", "跑步", /跑步|晨跑|夜跑|慢跑|run/i], ["🏋️", "力量训练", /健身|锻炼|力量|举铁|运动|训练|gym/i],
      ["🚶", "散步", /散步|走路|步行|步数/], ["🚴", "骑行", /骑车|骑行|单车/],
      ["🏊", "游泳", /游泳|游水/], ["🤸", "拉伸", /拉伸|伸展|体操/],
      ["⛰️", "登山", /爬山|登山|徒步/], ["💪", "肌肉", /增肌|俯卧撑|引体|深蹲/],
      ["🏸", "羽毛球", /羽毛球/], ["🏀", "篮球", /篮球/],
      ["⚽", "足球", /足球/], ["🎾", "网球", /网球/],
    ],
  },
  {
    label: "成长",
    choices: [
      ["📚", "阅读", /读书|阅读|看书|read/i], ["📝", "写作", /日记|写作|笔记|复盘/],
      ["🎓", "学习", /学习|上课|复习|考试/], ["🔤", "语言", /单词|英语|外语|背诵/],
      ["💼", "工作", /上班|下班|工作|考勤|打卡|work/i], ["💻", "编程", /编程|代码|开发|刷题/],
      ["🍅", "专注", /专注|番茄/], ["✅", "计划", /计划|任务|清单/],
      ["🎵", "音乐", /音乐|唱歌|练琴|吉他|钢琴/], ["🎨", "绘画", /画|美术|设计/],
      ["📷", "摄影", /摄影|拍照/], ["💬", "交流", /沟通|交流|聊天|联系/],
    ],
  },
];

const choices = groups.flatMap((group) => group.choices);
const defaults = ["✨", "💧", "🌙", "🏃", "📚"].map((emoji) => choices.find(([icon]) => icon === emoji)!);

export function habitEmojiSuggestions(name: string, current: string) {
  const matches = choices.filter(([, , pattern]) => pattern.test(name));
  const suggestions = [...new Set([...matches, ...defaults])].slice(0, 5);
  const selected = choices.find(([emoji]) => emoji === current);
  if (selected && !suggestions.includes(selected)) suggestions[4] = selected;
  return suggestions;
}

export function HabitEmojiPicker({ name, value, onChange }: {
  name: string;
  value: string;
  onChange: (emoji: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [group, setGroup] = useState(0);
  const suggestions = habitEmojiSuggestions(name, value);
  const option = ([emoji, label]: EmojiChoice) => (
    <HabitChoice
      key={emoji}
      aria-label={`${label} ${emoji}`}
      aria-pressed={value === emoji}
      title={label}
      onClick={() => {
        onChange(emoji);
        setOpen(false);
      }}
      className="text-xl aria-pressed:bg-card"
    >
      {emoji}
    </HabitChoice>
  );

  return (
    <Popover open={open} onOpenChange={(next) => {
      if (next) setGroup(Math.max(0, groups.findIndex((g) => g.choices.some(([emoji]) => emoji === value))));
      setOpen(next);
    }}>
      <PopoverAnchor asChild>
        <div role="group" aria-label="推荐表情" className="grid grid-cols-6 gap-1.5 max-[360px]:gap-[3px]">
          {suggestions.map(option)}
          <PopoverTrigger asChild>
            <HabitChoice aria-label="更多表情" className="gap-0.5 text-muted-foreground">
              更多<ChevronDown className="size-3.5 max-[390px]:hidden" />
            </HabitChoice>
          </PopoverTrigger>
        </div>
      </PopoverAnchor>
      <HabitPickerContent aria-label="选择表情">
        <SegmentedControl ariaLabel="表情分类" size="sm" value={String(group)}
          onChange={(index) => setGroup(Number(index))} className="grid grid-cols-4"
          options={groups.map(({ label }, index) => ({ label, value: String(index) }))} />
        <div className="grid grid-cols-4 @min-[294px]:grid-cols-6 gap-1.5">{groups[group].choices.map(option)}</div>
      </HabitPickerContent>
    </Popover>
  );
}
