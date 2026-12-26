import { INGREDIENT_DICT } from "./ingredients";

// Shopping groups also group unrelated foods by aisle. Only these spellings
// share an identity for dietary matching. A preparation can have its own children.
const synonyms: Record<string, string[]> = {
  生姜: ["姜", "姜片", "生姜片", "小姜片", "姜丝", "生姜丝", "姜末", "生姜末", "姜蓉", "姜块", "姜碎", "老姜", "鲜姜"],
  木姜子: ["山胡椒", "木姜子鲜果", "鲜木姜子"],
  木姜子油: ["山胡椒油"],
  小葱: ["香葱", "葱花", "葱段", "葱白", "葱丝", "葱末"],
  洋葱: ["圆葱", "洋葱块", "洋葱丝", "洋葱粒"],
  紫洋葱: ["紫皮洋葱", "红洋葱"], 白洋葱: ["白皮洋葱"],
  大蒜: ["蒜", "蒜末", "蒜蓉", "蒜片", "蒜泥", "蒜瓣", "蒜子", "蒜粒", "拍蒜"],
  香菜: ["芫荽", "香菜末", "香菜段"],
  番茄: ["西红柿", "洋柿子"], 马铃薯: ["土豆", "洋芋", "土豆丝", "土豆片"],
  牛肉: ["牛"], 羊肉: ["羊"], 猪肉: ["猪"], 鸡肉: ["鸡"], 鸭肉: ["鸭"],
  牛腩: ["牛腩肉", "坑腩"], 牛腱: ["牛腱子"], 肥牛: ["肥牛卷"],
  五花肉: ["猪五花", "带皮五花肉"], 猪蹄: ["猪手"], 猪里脊: ["里脊"],
  牛奶: ["鲜奶", "纯牛奶"], 花生: ["花生米", "花生仁", "落花生"],
  香油: ["芝麻油", "麻油"], 蚝油: ["耗油", "鲜味蚝油"], 生蚝: ["蚝", "牡蛎"],
  海鲜: ["水产"], 辣: ["辛辣"], 辣椒面: ["辣椒粉"], 小米辣: ["小米椒"], 大豆: ["黄豆"],
  豆瓣酱: ["郫县豆瓣酱", "红油豆瓣酱"], 干辣椒: ["辣椒干"],
  食盐: ["盐", "细盐"], 白砂糖: ["糖", "白糖"],
};

// Only use dictionary groups whose members really are subtypes. Never expand
// a specific cut, oil or sauce back to its siblings.
function varieties(name: string): string[] {
  return INGREDIENT_DICT.find(entry => entry.standardName === name)?.aliases ?? [];
}

const children: Record<string, string[]> = {
  木姜子: ["木姜子油"], 生姜: ["泡姜", "姜汁", "姜粉", "姜泥", "仔姜", "子姜", "嫩姜", "姜油"],
  葱: ["小葱", "大葱", "葱油", "红葱头", "毛葱"], 洋葱: ["紫洋葱", "白洋葱", "黄洋葱"],
  大蒜: ["黑蒜", "蒜苗", "青蒜", "蒜薹", "蒜蓉酱", "蒜油"],
  番茄: ["小番茄", "圣女果", "番茄酱"], 马铃薯: ["黄心土豆"],
  牛肉: [...varieties("牛肉"), "牛排", "牛小排", "牛仔骨", "牛里脊", "牛肋排", "牛肉片", "牛肉丝", "和牛"],
  羊肉: [...varieties("羊肉"), "肥羊", "羊腩", "羊肉卷", "羊肉串"],
  猪肉: ["梅花肉", "猪梅花肉", "梅头肉", "猪瘦肉", "瘦肉", "五花肉", "猪里脊", "猪肉末", "排骨",
    "猪肋排", "猪排", "猪蹄", "猪肚", "猪尾", "猪骨", "龙骨", "叉烧", "猪油"],
  鸡肉: ["文昌鸡", "乌鸡", "土鸡", "鸡腿", "鸡胸肉", "鸡翅", "鸡爪", "凤爪"],
  鸭肉: ["麻鸭", "鸭腿", "鸭胸肉"], 鸡蛋: ["鸡蛋黄", "蛋黄", "蛋清", "土鸡蛋", "鲜鸡蛋", "鸡蛋液"],
  坚果: ["花生", "腰果", "核桃", "杏仁", "榛子", "开心果", "松子", "巴旦木"],
  花生: ["花生酱", "花生油", "花生碎", "熟花生", "炸花生米", "花生粉"],
  芝麻: ["白芝麻", "黑芝麻", "熟芝麻", "芝麻酱", "香油"],
  牛奶: ["奶粉", "奶油", "炼乳", "酸奶", "奶酪"],
  辣: ["辣椒", "麻辣", "酸辣", "香辣"], 辣椒: [...varieties("青椒"), "青椒", "干辣椒",
    "剁椒", "辣椒面", "粗辣椒面", "细辣椒面", "辣椒油", "辣椒酱", "辣酱", "甜辣酱", "香辣酱"],
  海鲜: ["鱼", "虾", "蟹", "贝", "鱿鱼", "鲍鱼", "章鱼", "海参", "海带", "紫菜", "海蜇"],
  鱼虾: ["鱼", "虾"], 河鲜: ["鲫鱼", "草鱼", "河虾", "河蟹", "田螺"],
  鱼: [...varieties("鱼"), "鱼片", "鱼肉", "草鱼", "鲤鱼", "三文鱼", "鳕鱼", "鲳鱼", "金枪鱼", "鱼露"],
  虾: [...varieties("虾"), "虾皮", "虾酱", "对虾", "河虾", "龙虾", "小龙虾", "虾滑", "虾干"],
  大豆: ["豆腐", "豆浆", "豆皮", "腐竹", "豆干", "黄豆酱"],
  蟹: ["螃蟹", "膏蟹", "松叶蟹", "蟹肉", "河蟹", "大闸蟹", "梭子蟹"],
  贝: ["生蚝", "扇贝", "干贝", "花甲", "蛤蜊", "花蛤", "青口贝", "瑶柱", "贝螺"],
};

// These combinations need a label check. The second set is for explicit
// allergy/intolerance reports, including the usual seafood/蚝油 exception.
const checkSeasoning: Record<string, string[]> = {
  海鲜: ["海鲜酱", "XO酱"], 辣椒: ["豆瓣酱", "火锅底料", "干锅酱", "老干妈"],
  牛肉: ["牛肉粉"], 鸡肉: ["鸡粉", "鸡精", "鸡汁"], 猪肉: ["腊肠", "肉松", "肉末", "肉沫"],
};

const checkForAllergy: Record<string, string[]> = {
  生蚝: ["蚝油"], 虾: ["沙茶酱", "XO酱"], 花生: ["沙茶酱", "调和油", "混合坚果"],
  芝麻: ["沙茶酱", "调和油"], 牛奶: ["黄油", "奶精"], 大豆: ["酱油", "生抽", "老抽", "豆瓣酱"],
};

const aliases = new Map<string, string>();
for (const [name, spellings] of Object.entries(synonyms)) {
  for (const spelling of spellings) aliases.set(spelling, name);
}

export function foodKey(text: string): string {
  const name = text.normalize("NFKC").replace(/\s+/g, "").toLowerCase();
  return aliases.get(name) ?? name;
}

export function tabooFoods(term: string, sensitive: boolean) {
  const family = new Set([foodKey(term)]);
  const seasonings = new Set<string>();
  const checks = sensitive ? [checkSeasoning, checkForAllergy] : [checkSeasoning];
  // Set iteration visits new entries once, including nested groups.
  for (const name of family) {
    if (Object.hasOwn(children, name)) {
      for (const child of children[name]) family.add(foodKey(child));
    }
    for (const table of checks) {
      if (!Object.hasOwn(table, name)) continue;
      for (const sauce of table[name]) seasonings.add(foodKey(sauce));
    }
  }
  return { family, seasonings };
}

// Titles have no reliable word separators. Consume the longest known name
// first, so neither 木姜子油 nor 山胡椒油 exposes shorter words inside it.
const names = new Set([
  ...INGREDIENT_DICT.flatMap(entry => [entry.standardName, ...entry.aliases]),
  ...[synonyms, children, checkSeasoning, checkForAllergy].flatMap(group =>
    [...Object.keys(group), ...Object.values(group).flat()]),
  "牛油果", "牛蛙", "姜黄", "洋姜", "鱼香", "鱼腥草", "鱼露", "鸡尾酒",
]);
const token = new RegExp([...names]
  .filter(name => name.length > 1 || "葱姜蒜虾蟹鱼蚝".includes(name))
  .sort((a, b) => b.length - a.length)
  .map(name => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
  .join("|"), "gi");

export function foodMentions(text: string): string[] {
  const name = text.normalize("NFKC").replace(/^[^\p{L}\p{N}]+/u, "").trim();
  if (!name) return [];
  // Keep the complete text for names outside the dictionary.
  return [name, ...(name.replace(/\s+/g, "").match(token) ?? [])];
}
