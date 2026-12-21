import solarLunar from "solarlunar";

const festivals = new Map([
  [101, "春节"], [115, "元宵节"], [202, "龙抬头"], [505, "端午节"],
  [707, "七夕"], [715, "中元节"], [815, "中秋节"], [909, "重阳节"], [1208, "腊八节"],
]);

export interface LunarDate {
  year: string;
  month: string;
  day: string;
  festival: string;
  term: string;
  short: string;
  full: string;
}

function describe(year: string, month: string, day: string, festival = "", term = ""): LunarDate {
  return {
    year, month, day, festival, term,
    short: festival || term || (day === "初一" ? month : day),
    full: [`农历${year}${month}${day}`, festival, term].filter(Boolean).join(" · "),
  };
}

// Month navigation also permits years outside the bundled conversion tables.
// Some WebViews silently substitute the Gregorian calendar for an unsupported one.
function systemLunar(date: Date): LunarDate | null {
  try {
    const fmt = new Intl.DateTimeFormat("zh-CN-u-ca-chinese", { month: "long", day: "numeric" });
    if (fmt.resolvedOptions().calendar !== "chinese") return null;
    const parts = fmt.formatToParts(date);
    const month = parts.find((part) => part.type === "month")?.value;
    const day = Number(parts.find((part) => part.type === "day")?.value);
    return month && day >= 1 && day <= 30 ? describe("", month, solarLunar.toChinaDay(day)) : null;
  } catch {
    return null;
  }
}

const cache = new Map<number, LunarDate | null>();

export function lunar(date: Date): LunarDate | null {
  if (!Number.isFinite(date.getTime())) return null;
  // Use the selected civil day, even on a device outside China.
  const y = date.getFullYear(), m = date.getMonth() + 1, d = date.getDate();
  const key = y * 10000 + m * 100 + d;
  if (cache.has(key)) return cache.get(key) ?? null;
  const result = solarLunar.solar2lunar(y, m, d);
  let value: LunarDate | null;
  if (result === -1) {
    value = systemLunar(date);
  } else {
    const { lYear, lMonth, lDay, isLeap, monthCn, dayCn, animal, term } = result;
    // The lunar year changes at 春节. The library's gzYear uses 立春 instead.
    const year = `${solarLunar.toGanZhi(lYear - 4)}${animal}年`;
    let festival = "";
    if (!isLeap) {
      festival = lMonth === 12 && lDay === solarLunar.monthDays(lYear, 12)
        ? "除夕" : festivals.get(lMonth * 100 + lDay) ?? "";
    }
    value = describe(year, monthCn, dayCn, festival, term);
  }
  if (cache.size >= 512) cache.clear();
  cache.set(key, value);
  return value;
}

export function lunarShort(date: Date): string {
  return lunar(date)?.short ?? "";
}
