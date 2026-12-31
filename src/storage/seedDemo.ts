import type { JournalEvent, LoveLetter, LovePlan, QuickNote } from '../types/models';
import { db, DEFAULT_JOURNAL_ID, DEFAULT_SETTINGS } from './db';
import { savePreEncodedMedia } from './mediaService';

type DemoArtTheme = 'mountain' | 'birthday' | 'seaside';

async function renderDemoArtwork(theme: DemoArtTheme, width: number, height: number): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  if (theme === 'mountain') {
    // 奶油日出云海山景
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#F4C6B4');
    sky.addColorStop(0.45, '#FBE2C8');
    sky.addColorStop(0.75, '#FCEFD9');
    sky.addColorStop(1, '#E6CDB7');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    // 柔光旭日
    const sunGrad = ctx.createRadialGradient(
      width * 0.68,
      height * 0.34,
      width * 0.02,
      width * 0.68,
      height * 0.34,
      width * 0.28,
    );
    sunGrad.addColorStop(0, 'rgba(255, 249, 232, 0.96)');
    sunGrad.addColorStop(0.45, 'rgba(249, 198, 147, 0.55)');
    sunGrad.addColorStop(1, 'rgba(249, 198, 147, 0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, width, height);

    // 远山
    ctx.fillStyle = '#C99B89';
    ctx.beginPath();
    ctx.moveTo(0, height * 0.68);
    ctx.quadraticCurveTo(width * 0.25, height * 0.44, width * 0.48, height * 0.6);
    ctx.quadraticCurveTo(width * 0.75, height * 0.4, width, height * 0.58);
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();

    // 云海薄雾
    ctx.fillStyle = 'rgba(255, 248, 240, 0.66)';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.ellipse(
        width * (0.12 + i * 0.17),
        height * (0.67 + (i % 2) * 0.04),
        width * 0.24,
        height * 0.08,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }

    // 近山剪影
    ctx.fillStyle = '#6D544A';
    ctx.beginPath();
    ctx.moveTo(0, height * 0.78);
    ctx.quadraticCurveTo(width * 0.22, height * 0.6, width * 0.42, height * 0.74);
    ctx.quadraticCurveTo(width * 0.72, height * 0.63, width, height * 0.76);
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();

    // 前景松林暗层
    ctx.fillStyle = '#4B3A33';
    ctx.beginPath();
    ctx.moveTo(0, height * 0.88);
    ctx.quadraticCurveTo(width * 0.4, height * 0.79, width, height * 0.86);
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();
  } else if (theme === 'birthday') {
    // 暖烛奶油生日卡片
    const bg = ctx.createLinearGradient(0, 0, width, height);
    bg.addColorStop(0, '#F8E3D4');
    bg.addColorStop(0.55, '#F3D2C1');
    bg.addColorStop(1, '#E6B9A6');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // 柔光散景圆点
    const lights = [
      [0.2, 0.22, 0.16, 'rgba(255,248,235,0.45)'],
      [0.8, 0.2, 0.2, 'rgba(255,240,210,0.4)'],
      [0.5, 0.36, 0.26, 'rgba(255,232,188,0.5)'],
      [0.16, 0.65, 0.12, 'rgba(255,250,242,0.3)'],
      [0.85, 0.62, 0.15, 'rgba(255,245,230,0.32)'],
    ] as const;
    for (const [cx, cy, r, color] of lights) {
      const g = ctx.createRadialGradient(
        width * cx,
        height * cy,
        0,
        width * cx,
        height * cy,
        width * r,
      );
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
    }

    // 桌面暖影
    ctx.fillStyle = '#D5A792';
    ctx.fillRect(0, height * 0.72, width, height * 0.28);

    // 奶油蛋糕
    const cakeX = width * 0.32;
    const cakeY = height * 0.5;
    const cakeW = width * 0.36;
    const cakeH = height * 0.24;
    ctx.fillStyle = '#FFF9F2';
    ctx.beginPath();
    ctx.roundRect(cakeX, cakeY, cakeW, cakeH, 16);
    ctx.fill();

    // 草莓糖霜顶
    ctx.fillStyle = '#E58A7E';
    ctx.beginPath();
    ctx.roundRect(cakeX - 4, cakeY - 6, cakeW + 8, cakeH * 0.36, 16);
    ctx.fill();

    // 蜡烛
    ctx.fillStyle = '#F6D38A';
    ctx.fillRect(width * 0.49, cakeY - height * 0.12, width * 0.024, height * 0.12);

    // 烛光
    ctx.fillStyle = '#FFBE55';
    ctx.beginPath();
    ctx.ellipse(width * 0.502, cakeY - height * 0.15, width * 0.018, height * 0.036, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // 蜂蜜落日海边散步
    const sky = ctx.createLinearGradient(0, 0, 0, height * 0.62);
    sky.addColorStop(0, '#AFC1D0');
    sky.addColorStop(0.55, '#E9C9AE');
    sky.addColorStop(1, '#F6C291');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height * 0.62);

    // 落日
    ctx.fillStyle = '#FFF2D6';
    ctx.beginPath();
    ctx.arc(width * 0.5, height * 0.58, width * 0.11, 0, Math.PI * 2);
    ctx.fill();

    // 海洋
    const sea = ctx.createLinearGradient(0, height * 0.6, 0, height);
    sea.addColorStop(0, '#8FA5B8');
    sea.addColorStop(0.45, '#6C849A');
    sea.addColorStop(1, '#4C5E70');
    ctx.fillStyle = sea;
    ctx.fillRect(0, height * 0.6, width, height * 0.4);

    // 海面金光波纹
    ctx.fillStyle = 'rgba(255, 232, 185, 0.52)';
    for (let i = 0; i < 8; i++) {
      const y = height * (0.63 + i * 0.042);
      const w = width * (0.28 - i * 0.024);
      ctx.beginPath();
      ctx.roundRect(width * 0.5 - w / 2, y, w, 5, 3);
      ctx.fill();
    }
  }

  // 纸张颗粒暖罩
  ctx.fillStyle = 'rgba(250, 240, 225, 0.08)';
  ctx.fillRect(0, 0, width, height);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Demo canvas failed'))),
      'image/jpeg',
      0.88,
    );
  });
}

let seedPromise: Promise<void> | null = null;

export function ensureDemoSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeedOnce().catch((err) => {
      seedPromise = null;
      console.warn('Demo seed skipped:', err);
    });
  }
  return seedPromise;
}

async function ensureDemoNotesAndLetters(): Promise<void> {
  const now = Date.now();
  const [noteCount, letterCount] = await Promise.all([
    db.notes.count(),
    db.letters.count(),
  ]);

  if (noteCount === 0) {
    const demoNotes: QuickNote[] = [
      {
        id: 'demo_note_milk_tea',
        journalId: DEFAULT_JOURNAL_ID,
        content: '下班路上顺手买了两杯三分糖烤奶，你吸第一口眼睛都亮了，说今天所有加班的疲惫都被治愈啦。',
        mood: '🧋',
        paperColor: 'butter',
        isDemo: true,
        createdAt: now - 3600_000 * 5,
        updatedAt: now - 3600_000 * 5,
      },
      {
        id: 'demo_note_sunset',
        journalId: DEFAULT_JOURNAL_ID,
        content: '刚刚窗外突然出现一片粉色晚霞，第一反应还是想马上拍下来发给你看！',
        mood: '🌸',
        paperColor: 'peach',
        isDemo: true,
        createdAt: now - 3600_000 * 30,
        updatedAt: now - 3600_000 * 30,
      },
    ];
    await db.notes.bulkPut(demoNotes);
  }

  if (letterCount === 0) {
    const demoLetters: LoveLetter[] = [
      {
        id: 'demo_letter_now',
        journalId: DEFAULT_JOURNAL_ID,
        title: '写给冬日里的你',
        content:
          '翻了翻这一年一起走过的地方，发现最喜欢的从来不是某一个风景，而是每次回头看的时候你都在身边。\n\n新的一年也请继续多多指教呀，想和你一起吃很多顿热腾腾的饭，拍很多张傻乎乎的合照。',
        fromName: '爱你的我',
        toName: '最喜欢的你',
        envelopeColor: 'peach',
        sealIcon: '💌',
        isDemo: true,
        createdAt: now - 3600_000 * 12,
        updatedAt: now - 3600_000 * 12,
      },
      {
        id: 'demo_letter_future',
        journalId: DEFAULT_JOURNAL_ID,
        title: '致明年 520 的我们',
        content:
          '如果拆开这封信的时候我们已经去过海边也看过雪山，记得抱一抱身边的彼此，感谢我们把平凡的日子过得闪闪发光。',
        fromName: '过去的我',
        toName: '未来的我们',
        unlockDate: '2027-05-20',
        envelopeColor: 'sky',
        sealIcon: '💕',
        isDemo: true,
        createdAt: now - 3600_000 * 24,
        updatedAt: now - 3600_000 * 24,
      },
    ];
    await db.letters.bulkPut(demoLetters);
  }
}

function isExplicitDemoRequested(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('demo') === '1';
  } catch {
    return false;
  }
}

async function runSeedOnce(): Promise<void> {
  const existingSettings = await db.settings.get('main');

  // 默认全部正式与全新安装包均为完全空白，绝不自动写入任何示例/测试数据；
  // 仅当在开发调试时手动打开 ?demo=1 才会注入示例数据
  if (!isExplicitDemoRequested()) {
    if (!existingSettings) {
      await db.settings.put({
        ...DEFAULT_SETTINGS,
        id: 'main',
        anniversaries: [],
        featuredBannerId: undefined,
        hasSeededDemo: true,
      });
    }
    return;
  }

  if (existingSettings?.hasSeededDemo) {
    // 若用户仍保留了示例计划，则温和补齐新增示例以便直接预览效果，绝不覆盖用户真实数据
    const existingHotSpring = await db.plans.get('demo_plan_hotspring');
    if (existingHotSpring) {
      await ensureDemoNotesAndLetters();
      const now = Date.now();
      const extraPlans: LovePlan[] = [
        {
          id: 'demo_plan_sakura',
          title: '春日去西湖骑行赏樱花',
          targetStartDate: '2027-03-27',
          targetEndDate: '2027-03-28',
          location: '杭州 · 太子湾公园',
          description: '趁周末樱花盛开去环湖骑车，拍一组胶片感春日合照，晚上吃杭帮菜。',
          status: 'planning',
          items: [
            { id: 'pi_s1', text: '早上八点半到太子湾避开人潮拍郁金香和樱花', done: false, rating: 0 },
            { id: 'pi_s2', text: '沿北山街骑双人单车吹春风', done: false, rating: 0 },
            { id: 'pi_s3', text: '在湖边茶馆喝一杯明前龙井发呆', done: false, rating: 0 },
          ],
          overallFeedback: '',
          isDemo: true,
          createdAt: now - 800,
          updatedAt: now - 800,
        },
        {
          id: 'demo_plan_baking',
          title: '周末宅家一起烤提拉米苏',
          targetStartDate: '2027-01-18',
          targetEndDate: '2027-01-18',
          location: '家里的小厨房',
          description: '买好马斯卡彭芝士、手指饼干和可可粉，放着老电影慢悠悠做甜点。',
          status: 'planning',
          items: [
            { id: 'pi_b1', text: '一起逛精品超市挑新鲜草莓和蓝莓', done: false, rating: 0 },
            { id: 'pi_b2', text: '挑战亲手打发奶油不翻车', done: false, rating: 0 },
            { id: 'pi_b3', text: '配热红茶窝在沙发看一部动画电影', done: false, rating: 0 },
          ],
          overallFeedback: '',
          isDemo: true,
          createdAt: now - 1100,
          updatedAt: now - 1100,
        },
      ];
      for (const ep of extraPlans) {
        const exists = await db.plans.get(ep.id);
        if (!exists) await db.plans.put(ep);
      }
      if (!existingHotSpring.description) {
        await db.plans.put({
          ...existingHotSpring,
          description: '跨年后的慢节奏两天一夜逃离计划，带上泳衣、厚袜子和手冲挂耳咖啡。',
        });
      }
    }
    return;
  }

  const eventCount = await db.events.count();
  const planCount = await db.plans.count();
  if (eventCount > 0 || planCount > 0) {
    await db.settings.put({
      ...(existingSettings ?? DEFAULT_SETTINGS),
      id: 'main',
      hasSeededDemo: true,
    });
    return;
  }

  const [mFull, mThumb, bFull, bThumb, sFull, sThumb] = await Promise.all([
    renderDemoArtwork('mountain', 1200, 900),
    renderDemoArtwork('mountain', 560, 420),
    renderDemoArtwork('birthday', 1200, 900),
    renderDemoArtwork('birthday', 560, 420),
    renderDemoArtwork('seaside', 1200, 900),
    renderDemoArtwork('seaside', 560, 420),
  ]);

  await Promise.all([
    savePreEncodedMedia('demo_img_mountain', mFull, mThumb, 1200, 900),
    savePreEncodedMedia('demo_img_birthday', bFull, bThumb, 1200, 900),
    savePreEncodedMedia('demo_img_seaside', sFull, sThumb, 1200, 900),
  ]);

  const now = Date.now();
  const demoEvents: JournalEvent[] = [
    {
      id: 'demo_evt_hiking',
      title: '黄山跨年爬山看云海',
      calendarLabel: '爬山',
      startDate: '2026-12-29',
      endDate: '2026-12-31',
      summary: '冷到发抖但看到云海泛起橘子色的那一刻，所有疲惫都值了。',
      content:
        '第一天背着保温杯和暖宝宝一路慢慢爬，半山腰就开始起雾。第二天凌晨五点半裹着羽绒服蹲在光明顶等日出，天边一点点透出奶油橘和淡粉色，我们一边喝热奶茶一边拍了好多合照。\n\n下山腿软得像踩棉花，但约好了明年秋天还要一起再来看红叶。',
      coverMediaId: 'demo_img_mountain',
      mediaIds: ['demo_img_mountain'],
      photoNotes: {
        demo_img_mountain: '清晨六点的光明顶，冷到哆嗦但云海翻涌成橘子色的那一秒超级治愈！',
      },
      location: '安徽 · 黄山',
      accentColor: '#DF7A6F',
      isDemo: true,
      createdAt: now - 1000,
      updatedAt: now - 1000,
    },
    {
      id: 'demo_evt_birthday',
      title: '给你的冬日奶油小生日',
      calendarLabel: '过生日',
      startDate: '2026-12-14',
      endDate: '2026-12-14',
      summary: '偷偷藏了一周的草莓戚风蛋糕，吹蜡烛时你笑得超级开心。',
      content:
        '下班绕路去拿订好的草莓奶油蛋糕，生怕路上化了捧了一整路。回家关灯点上小蜡烛，一起吃了你最爱的寿喜锅。祝你岁岁平安，每年今日都在我身边。',
      coverMediaId: 'demo_img_birthday',
      mediaIds: ['demo_img_birthday'],
      photoNotes: {
        demo_img_birthday: '关灯点上小蜡烛的瞬间，偷偷许愿明年还要一起吹蜡烛。',
      },
      location: '家里的小餐桌',
      accentColor: '#C9956B',
      isDemo: true,
      createdAt: now - 2000,
      updatedAt: now - 2000,
    },
    {
      id: 'demo_evt_sea',
      title: '十一月周末去海边看落日',
      calendarLabel: '看海',
      startDate: '2026-11-16',
      endDate: '2026-11-17',
      summary: '吹着微凉的海风沿海岸线走了好远，把橘子海装进相机里。',
      content:
        '临时起意买的高铁票，避开人潮淡季看海太舒服啦。傍晚五点整片海面像撒了碎金子，我们在堤坝上分享了一副耳机听歌，晚上去老街吃了热气腾腾的砂锅粥。',
      coverMediaId: 'demo_img_seaside',
      mediaIds: ['demo_img_seaside'],
      photoNotes: {
        demo_img_seaside: '傍晚五点半的橘子海，海风凉凉的，共享耳机里放着喜欢的歌。',
      },
      location: '青岛 · 小麦岛',
      accentColor: '#7B96AE',
      isDemo: true,
      createdAt: now - 3000,
      updatedAt: now - 3000,
    },
  ];

  const demoPlans: LovePlan[] = [
    {
      id: 'demo_plan_hotspring',
      title: '元旦去山里泡私汤温泉',
      targetStartDate: '2027-01-02',
      targetEndDate: '2027-01-03',
      location: '莫干山民宿',
      description: '跨年后的慢节奏两天一夜逃离计划，带上泳衣、厚袜子和手冲挂耳咖啡。',
      status: 'planning',
      items: [
        {
          id: 'pi_1',
          text: '傍晚在露台泡暖呼呼的私汤看星星',
          done: true,
          rating: 5,
          expectation: 'exceeded',
          note: '晚上竟然飘了一点小雪，氛围满分',
          photoMediaId: 'demo_img_mountain',
        },
        {
          id: 'pi_2',
          text: '一起吃一顿热腾腾的山野土鸡煲',
          done: true,
          rating: 4,
          expectation: 'met',
        },
        {
          id: 'pi_3',
          text: '早起去竹林步道散步喝手冲咖啡',
          done: false,
          rating: 0,
        },
      ],
      overallFeedback: '节奏很慢很治愈的一趟小逃离，适合打完卡直接转成手账保存～',
      isDemo: true,
      createdAt: now - 500,
      updatedAt: now - 500,
    },
    {
      id: 'demo_plan_sakura',
      title: '春日去西湖骑行赏樱花',
      targetStartDate: '2027-03-27',
      targetEndDate: '2027-03-28',
      location: '杭州 · 太子湾公园',
      description: '趁周末樱花盛开去环湖骑车，拍一组胶片感春日合照，晚上吃杭帮菜。',
      status: 'planning',
      items: [
        { id: 'pi_s1', text: '早上八点半到太子湾避开人潮拍郁金香和樱花', done: false, rating: 0 },
        { id: 'pi_s2', text: '沿北山街骑双人单车吹春风', done: false, rating: 0 },
        { id: 'pi_s3', text: '在湖边茶馆喝一杯明前龙井发呆', done: false, rating: 0 },
      ],
      overallFeedback: '',
      isDemo: true,
      createdAt: now - 800,
      updatedAt: now - 800,
    },
    {
      id: 'demo_plan_baking',
      title: '周末宅家一起烤提拉米苏',
      targetStartDate: '2027-01-18',
      targetEndDate: '2027-01-18',
      location: '家里的小厨房',
      description: '买好马斯卡彭芝士、手指饼干和可可粉，放着老电影慢悠悠做甜点。',
      status: 'planning',
      items: [
        { id: 'pi_b1', text: '一起逛精品超市挑新鲜草莓和蓝莓', done: false, rating: 0 },
        { id: 'pi_b2', text: '挑战亲手打发奶油不翻车', done: false, rating: 0 },
        { id: 'pi_b3', text: '配热红茶窝在沙发看一部动画电影', done: false, rating: 0 },
      ],
      overallFeedback: '',
      isDemo: true,
      createdAt: now - 1100,
      updatedAt: now - 1100,
    },
  ];

  await db.transaction('rw', db.events, db.plans, db.settings, async () => {
    await db.events.bulkPut(demoEvents);
    await db.plans.bulkPut(demoPlans);
    await db.settings.put({
      ...(existingSettings ?? DEFAULT_SETTINGS),
      id: 'main',
      hasSeededDemo: true,
    });
  });

  await ensureDemoNotesAndLetters();
}
