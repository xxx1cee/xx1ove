import { Solar } from 'lunar-typescript';

const SHORT_FESTIVAL_MAP: Record<string, string> = {
  元旦节: '元旦',
  春节: '春节',
  除夕: '除夕',
  元宵节: '元宵',
  情人节: '情人节',
  妇女节: '妇女节',
  植树节: '植树节',
  清明节: '清明',
  劳动节: '劳动节',
  青年节: '青年节',
  母亲节: '母亲节',
  儿童节: '儿童节',
  端午节: '端午',
  父亲节: '父亲节',
  建党节: '建党节',
  建军节: '建军节',
  七夕节: '七夕',
  教师节: '教师节',
  中秋节: '中秋',
  国庆节: '国庆',
  重阳节: '重阳',
  腊八节: '腊八',
  平安夜: '平安夜',
  圣诞节: '圣诞',
};

const IMPORTANT_JIEQI = new Set(['清明', '冬至', '立春', '立秋']);

const holidayCache = new Map<string, string | undefined>();

/**
 * 离线计算中国常见法定节假日、传统节日与恋爱节日简称（如 元旦、春节、七夕、国庆）
 */
export function getChineseHolidayLabel(dateStr: string): string | undefined {
  if (holidayCache.has(dateStr)) {
    return holidayCache.get(dateStr);
  }

  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return undefined;

  let result: string | undefined;
  try {
    const solar = Solar.fromYmd(y, m, d);
    const lunar = solar.getLunar();

    // 1. 农历传统大节优先（春节、除夕、元宵、端午、七夕、中秋、重阳）
    const lunarFestivals = lunar.getFestivals();
    for (const f of lunarFestivals) {
      if (SHORT_FESTIVAL_MAP[f]) {
        result = SHORT_FESTIVAL_MAP[f];
        break;
      }
    }

    // 2. 公历法定与常见节日（元旦、情人节、劳动节、国庆、圣诞等）
    if (!result) {
      const solarFestivals = solar.getFestivals();
      for (const f of solarFestivals) {
        if (SHORT_FESTIVAL_MAP[f]) {
          result = SHORT_FESTIVAL_MAP[f];
          break;
        }
      }
    }

    // 3. 公历/农历补充节日（如平安夜、母亲节、父亲节）
    if (!result) {
      const otherFestivals = [...solar.getOtherFestivals(), ...lunar.getOtherFestivals()];
      for (const f of otherFestivals) {
        if (SHORT_FESTIVAL_MAP[f]) {
          result = SHORT_FESTIVAL_MAP[f];
          break;
        }
      }
    }

    // 4. 关键节气（清明、冬至等）
    if (!result) {
      const jq = lunar.getJieQi();
      if (jq && IMPORTANT_JIEQI.has(jq)) {
        result = jq;
      }
    }
  } catch {
    result = undefined;
  }

  holidayCache.set(dateStr, result);
  return result;
}
