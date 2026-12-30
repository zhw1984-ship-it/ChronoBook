export type LuckyQuality = "史诗" | "传说";

export interface LuckyGear {
  name: string;
  slot: string;
  raid: string;
  icon: string;
  quality: LuckyQuality;
  blurb: string;
}

export interface LuckyFortune {
  relic: string;
  text: string;
}

export interface LuckyDrawResult {
  gear: LuckyGear;
  fortune: LuckyFortune;
  sign: string;
}

const GEAR_BY_CLASS: Record<string, LuckyGear[]> = {
  战士: [
    {
      name: "影之哀伤",
      slot: "传说双手斧",
      raid: "冰冠堡垒",
      icon: "inv_axe_113",
      quality: "传说",
      blurb: "以灵魂熔铸的橙色战斧，挥下的每一击，都写着巫妖王的终章。",
    },
    {
      name: "死亡的选择",
      slot: "饰品",
      raid: "十字军的试炼 · 25人",
      icon: "inv_misc_bone_skull_02",
      quality: "史诗",
      blurb: "力量与敏捷同时飙升，斩杀线一到，全团只听见你的名字。",
    },
    {
      name: "沃德雷萨，黑暗湮灭之剑",
      slot: "双手剑",
      raid: "奥杜尔 · 25人",
      icon: "inv_sword_136",
      quality: "史诗",
      blurb: "黑锋要塞同款审美，挥出去的不是伤害，是压迫感。",
    },
    {
      name: "开天",
      slot: "双手斧",
      raid: "奥杜尔 · 25人",
      icon: "inv_axe_102",
      quality: "史诗",
      blurb: "一斧开天，仇恨稳、输出狠，团长看了都想给你让位。",
    },
    {
      name: "黑暗物质",
      slot: "饰品",
      raid: "奥杜尔 · 25人",
      icon: "spell_shadow_seedofdestruction",
      quality: "史诗",
      blurb: "近战圈的硬通货，触发时连伤害数字都变得嚣张。",
    },
    {
      name: "死者的统治",
      slot: "板甲头盔",
      raid: "十字军的试炼 · 25人",
      icon: "inv_crown_13",
      quality: "史诗",
      blurb: "把「死者的统治」戴在头上，2027 年的团本你说了算。",
    },
    {
      name: "圣洁壁垒",
      slot: "盾牌",
      raid: "十字军的试炼 · 25人",
      icon: "inv_shield_69",
      quality: "史诗",
      blurb: "一面盾，扛住一整年的风浪与团长的咆哮。",
    },
  ],
  圣骑士: [
    {
      name: "瓦兰奈尔，远古王者之锤",
      slot: "传说单手锤",
      raid: "奥杜尔",
      icon: "inv_mace_99",
      quality: "传说",
      blurb: "远古王者之锤在手，圣光落下的每一道都带着传说。",
    },
    {
      name: "死亡的选择",
      slot: "饰品",
      raid: "十字军的试炼 · 25人",
      icon: "inv_misc_bone_skull_02",
      quality: "史诗",
      blurb: "力量与敏捷同时飙升，斩杀线一到，全团只听见你的名字。",
    },
    {
      name: "圣洁壁垒",
      slot: "盾牌",
      raid: "十字军的试炼 · 25人",
      icon: "inv_shield_69",
      quality: "史诗",
      blurb: "圣光为盾，正义为墙，2027 年的每一次开怪都稳如磐石。",
    },
    {
      name: "哀难的终结",
      slot: "单手锤",
      raid: "十字军的试炼 · 25人",
      icon: "inv_mace_107",
      quality: "史诗",
      blurb: "圣光落下的地方，哀难到此为止。",
    },
    {
      name: "开天",
      slot: "双手斧",
      raid: "奥杜尔 · 25人",
      icon: "inv_axe_102",
      quality: "史诗",
      blurb: "惩戒骑的浪漫：一刀开天，圣印都跟着发亮。",
    },
    {
      name: "死者的统治",
      slot: "板甲头盔",
      raid: "十字军的试炼 · 25人",
      icon: "inv_crown_13",
      quality: "史诗",
      blurb: "头盔一戴，圣光与威压齐飞，团长再也不敢点名让你切治疗。",
    },
  ],
  猎人: [
    {
      name: "死亡的裁决",
      slot: "饰品",
      raid: "十字军的试炼 · 25人",
      icon: "inv_misc_bone_skull_02",
      quality: "史诗",
      blurb: "敏捷拉满，暴击见效，宠物都跟着你一起膨胀。",
    },
    {
      name: "索利达尔，群星之怒",
      slot: "传说长弓",
      raid: "太阳之井高地",
      icon: "inv_weapon_bow_39",
      quality: "传说",
      blurb: "无需弹药，星光即箭。拿到它，2027 年每场团都自带高光。",
    },
    {
      name: "海妖的悲鸣",
      slot: "长弓",
      raid: "奥杜尔 · 25人",
      icon: "inv_weapon_bow_51",
      quality: "史诗",
      blurb: "弓弦一响，团长的 DPS 统计表都要抖三抖。",
    },
    {
      name: "天铸之弩",
      slot: "弩",
      raid: "奥杜尔 · 25人",
      icon: "inv_weapon_crossbow_33",
      quality: "史诗",
      blurb: "稳、准、狠，走位和输出都不带虚的。",
    },
    {
      name: "BRK-1000型火枪",
      slot: "火枪",
      raid: "十字军的试炼 · 25人",
      icon: "inv_weapon_rifle_35",
      quality: "史诗",
      blurb: "矮人工程学认证，枪响人倒，假死保命两不误。",
    },
  ],
  潜行者: [
    {
      name: "埃辛诺斯战刃",
      slot: "传说战刃",
      raid: "黑暗神殿",
      icon: "inv_weapon_glave_01",
      quality: "传说",
      blurb: "伊利丹的双刃，握紧它，2027 年的每次背刺都像在跳舞。",
    },
    {
      name: "死亡的裁决",
      slot: "饰品",
      raid: "十字军的试炼 · 25人",
      icon: "inv_misc_bone_skull_02",
      quality: "史诗",
      blurb: "敏捷拉满，暴击见效，背刺的每一刀都算数。",
    },
    {
      name: "狂乱之刃",
      slot: "匕首",
      raid: "十字军的试炼 · 25人",
      icon: "inv_weapon_shortblade_99",
      quality: "史诗",
      blurb: "刀锋越狂，心越静，背刺永远戳在要害上。",
    },
    {
      name: "双生之刺",
      slot: "匕首",
      raid: "十字军的试炼 · 25人",
      icon: "inv_weapon_shortblade_95",
      quality: "史诗",
      blurb: "双刺在手，2027 年的每个 BOSS 都怕你绕背。",
    },
    {
      name: "魔像碎片尖刀",
      slot: "匕首",
      raid: "奥杜尔 · 25人",
      icon: "inv_weapon_shortblade_78",
      quality: "史诗",
      blurb: "碎片拼成利刃，也拼出你一整年的欧气。",
    },
    {
      name: "风暴之刺",
      slot: "匕首",
      raid: "奥杜尔 · 25人",
      icon: "inv_weapon_shortblade_79",
      quality: "史诗",
      blurb: "出手如风，消失如电，团灭都追不上你的节奏。",
    },
    {
      name: "黑暗物质",
      slot: "饰品",
      raid: "奥杜尔 · 25人",
      icon: "spell_shadow_seedofdestruction",
      quality: "史诗",
      blurb: "近战圈的硬通货，触发时连伤害数字都变得嚣张。",
    },
  ],
  牧师: [
    {
      name: "埃提耶什，守护者的传说之杖",
      slot: "传说法杖",
      raid: "纳克萨玛斯",
      icon: "inv_staff_medivh",
      quality: "传说",
      blurb: "麦迪文的法杖，最后一任守护者的传承，如今交到你手里。",
    },
    {
      name: "天堂之焰",
      slot: "饰品",
      raid: "奥杜尔 · 25人",
      icon: "spell_holy_summonlightwell",
      quality: "史诗",
      blurb: "法强一涨，治疗祷言都带着圣光的热度。",
    },
    {
      name: "哀难的终结",
      slot: "单手锤",
      raid: "十字军的试炼 · 25人",
      icon: "inv_mace_107",
      quality: "史诗",
      blurb: "握住它，苦难到此为止，队友的血线由你接管。",
    },
    {
      name: "虔诚",
      slot: "法杖",
      raid: "奥杜尔 · 25人",
      icon: "inv_staff_92",
      quality: "史诗",
      blurb: "虔诚不是软肋，是 2027 年全团最硬的后盾。",
    },
    {
      name: "安东尼达斯的破碎斗篷",
      slot: "披风",
      raid: "太阳之井高地",
      icon: "inv_misc_cape_20",
      quality: "史诗",
      blurb: "大法师的余晖披在肩上，读条都更从容。",
    },
    {
      name: "黑暗治愈者之戒",
      slot: "戒指",
      raid: "十字军的试炼 · 25人",
      icon: "inv_jewelry_ring_80",
      quality: "史诗",
      blurb: "越是黑暗的团灭夜，越需要你这枚治愈之戒。",
    },
  ],
  死亡骑士: [
    {
      name: "影之哀伤",
      slot: "传说双手斧",
      raid: "冰冠堡垒",
      icon: "inv_axe_113",
      quality: "传说",
      blurb: "以灵魂熔铸的橙色战斧，挥下的每一击，都写着巫妖王的终章。",
    },
    {
      name: "死亡的选择",
      slot: "饰品",
      raid: "十字军的试炼 · 25人",
      icon: "inv_misc_bone_skull_02",
      quality: "史诗",
      blurb: "力量与敏捷同时飙升，符文一亮，BOSS 都得抖三抖。",
    },
    {
      name: "沃德雷萨，黑暗湮灭之剑",
      slot: "双手剑",
      raid: "奥杜尔 · 25人",
      icon: "inv_sword_136",
      quality: "史诗",
      blurb: "黑暗湮灭一切，包括 2027 年的 DPS 榜单。",
    },
    {
      name: "开天",
      slot: "双手斧",
      raid: "奥杜尔 · 25人",
      icon: "inv_axe_102",
      quality: "史诗",
      blurb: "冰霜之路踏过的地方，一斧开天，仇恨归你。",
    },
    {
      name: "风暴符文剑",
      slot: "双手剑",
      raid: "奥杜尔 · 25人",
      icon: "inv_sword_136",
      quality: "史诗",
      blurb: "符文在剑身低鸣，灵界打击都多出几分从容。",
    },
    {
      name: "死者的统治",
      slot: "板甲头盔",
      raid: "十字军的试炼 · 25人",
      icon: "inv_crown_13",
      quality: "史诗",
      blurb: "戴上它，死亡骑士的统治才刚刚开始。",
    },
  ],
  法师: [
    {
      name: "埃提耶什，守护者的传说之杖",
      slot: "传说法杖",
      raid: "纳克萨玛斯",
      icon: "inv_staff_medivh",
      quality: "传说",
      blurb: "麦迪文的法杖，最后一任守护者的传承，如今交到你手里。",
    },
    {
      name: "天堂之焰",
      slot: "饰品",
      raid: "奥杜尔 · 25人",
      icon: "spell_holy_summonlightwell",
      quality: "史诗",
      blurb: "法强一涨，寒冰箭都带着圣光的温度。",
    },
    {
      name: "彗星之痕",
      slot: "饰品",
      raid: "奥杜尔 · 25人",
      icon: "spell_arcane_starfire",
      quality: "史诗",
      blurb: "彗星划过指尖，奥术冲击都带上了星辉。",
    },
    {
      name: "大魔导师的洪流法杖",
      slot: "法杖",
      raid: "太阳之井高地",
      icon: "inv_staff_74",
      quality: "史诗",
      blurb: "洪流所至，寒冰与烈焰都听你调遣。",
    },
    {
      name: "织天者法袍",
      slot: "布甲胸甲",
      raid: "十字军的试炼 · 25人",
      icon: "inv_chest_cloth_75",
      quality: "史诗",
      blurb: "指尖织天，纳鲁的圣光也得给你让路。",
    },
    {
      name: "魔魂手杖",
      slot: "魔杖",
      raid: "太阳之井高地",
      icon: "inv_wand_25",
      quality: "史诗",
      blurb: "魔魂在杖尖跳跃，补刀都补得优雅。",
    },
    {
      name: "专注",
      slot: "法杖",
      raid: "奥杜尔 · 25人",
      icon: "inv_staff_93",
      quality: "史诗",
      blurb: "专注读条，闪现不慌，2027 年的 DPS 条属于你。",
    },
  ],
  术士: [
    {
      name: "埃提耶什，守护者的传说之杖",
      slot: "传说法杖",
      raid: "纳克萨玛斯",
      icon: "inv_staff_medivh",
      quality: "传说",
      blurb: "麦迪文的法杖，最后一任守护者的传承，暗影也为之低语。",
    },
    {
      name: "天堂之焰",
      slot: "饰品",
      raid: "奥杜尔 · 25人",
      icon: "spell_holy_summonlightwell",
      quality: "史诗",
      blurb: "法强一涨，暗影箭都更黑、更深、更致命。",
    },
    {
      name: "彗星之痕",
      slot: "饰品",
      raid: "奥杜尔 · 25人",
      icon: "spell_arcane_starfire",
      quality: "史诗",
      blurb: "彗星划过指尖，腐蚀术都带上了星辉。",
    },
    {
      name: "织天者法袍",
      slot: "布甲胸甲",
      raid: "十字军的试炼 · 25人",
      icon: "inv_chest_cloth_75",
      quality: "史诗",
      blurb: "暗影织成长袍，2027 年的 DPS 表上全是你的紫字。",
    },
    {
      name: "大魔导师的洪流法杖",
      slot: "法杖",
      raid: "太阳之井高地",
      icon: "inv_staff_74",
      quality: "史诗",
      blurb: "洪流所至，恶魔与烈焰都听你号令。",
    },
    {
      name: "魔魂手杖",
      slot: "魔杖",
      raid: "太阳之井高地",
      icon: "inv_wand_25",
      quality: "史诗",
      blurb: "魔魂在杖尖跳跃，补刀都补得优雅。",
    },
    {
      name: "专注",
      slot: "法杖",
      raid: "奥杜尔 · 25人",
      icon: "inv_staff_93",
      quality: "史诗",
      blurb: "专注读条，灵魂碎片永远够用。",
    },
  ],
  德鲁伊: [
    {
      name: "瓦兰奈尔，远古王者之锤",
      slot: "传说单手锤",
      raid: "奥杜尔",
      icon: "inv_mace_99",
      quality: "传说",
      blurb: "远古王者之锤在手，自然的生机与圣光一同绽放。",
    },
    {
      name: "天堂之焰",
      slot: "饰品",
      raid: "奥杜尔 · 25人",
      icon: "spell_holy_summonlightwell",
      quality: "史诗",
      blurb: "法强一涨，回春术都带着自然的暖意。",
    },
    {
      name: "自然侵攻护腿",
      slot: "皮甲护腿",
      raid: "太阳之井高地",
      icon: "inv_pants_leather_23",
      quality: "史诗",
      blurb: "自然之力护体，猫德熊德都跑得比风还快。",
    },
    {
      name: "哀难的终结",
      slot: "单手锤",
      raid: "十字军的试炼 · 25人",
      icon: "inv_mace_107",
      quality: "史诗",
      blurb: "生命绽放的地方，哀难到此为止。",
    },
    {
      name: "安东尼达斯的破碎斗篷",
      slot: "披风",
      raid: "太阳之井高地",
      icon: "inv_misc_cape_20",
      quality: "史诗",
      blurb: "大法师的余晖披在肩上，月火与星火都更亮。",
    },
    {
      name: "黑暗物质",
      slot: "饰品",
      raid: "奥杜尔 · 25人",
      icon: "spell_shadow_seedofdestruction",
      quality: "史诗",
      blurb: "野性之心遇上黑暗物质，利爪都带着暗影。",
    },
    {
      name: "专注",
      slot: "法杖",
      raid: "奥杜尔 · 25人",
      icon: "inv_staff_93",
      quality: "史诗",
      blurb: "专注施法，树皮与宁静永远赶在团灭之前。",
    },
  ],
  萨满祭司: [
    {
      name: "萨弗拉斯，炎魔拉格纳罗斯之手",
      slot: "传说双手锤",
      raid: "熔火之心",
      icon: "inv_hammer_unique_sulfuras",
      quality: "传说",
      blurb: "炎魔之王的战锤，火焰与风暴都听你调遣。",
    },
    {
      name: "天堂之焰",
      slot: "饰品",
      raid: "奥杜尔 · 25人",
      icon: "spell_holy_summonlightwell",
      quality: "史诗",
      blurb: "法强一涨，闪电箭都劈得更响。",
    },
    {
      name: "哀难的终结",
      slot: "单手锤",
      raid: "十字军的试炼 · 25人",
      icon: "inv_mace_107",
      quality: "史诗",
      blurb: "潮汐与圣光同在，哀难到此为止。",
    },
    {
      name: "安东尼达斯的破碎斗篷",
      slot: "披风",
      raid: "太阳之井高地",
      icon: "inv_misc_cape_20",
      quality: "史诗",
      blurb: "披上大法师的余晖，元素之灵都更听话。",
    },
    {
      name: "震地长靴",
      slot: "锁甲长靴",
      raid: "十字军的试炼 · 25人",
      icon: "inv_boots_chain_06",
      quality: "史诗",
      blurb: "大地在你脚下震颤，增强萨的风暴之击更带劲。",
    },
    {
      name: "双生之刺",
      slot: "匕首",
      raid: "十字军的试炼 · 25人",
      icon: "inv_weapon_shortblade_95",
      quality: "史诗",
      blurb: "主手副手双生相伴，风怒触发停不下来。",
    },
    {
      name: "专注",
      slot: "法杖",
      raid: "奥杜尔 · 25人",
      icon: "inv_staff_93",
      quality: "史诗",
      blurb: "专注施法，治疗链永远不断档。",
    },
  ],
};

const DEFAULT_GEAR: LuckyGear[] = [
  {
    name: "死亡的选择",
    slot: "饰品",
    raid: "十字军的试炼 · 25人",
    icon: "inv_misc_bone_skull_02",
    quality: "史诗",
    blurb: "2027 年的欧气，从这一枚饰品开始。",
  },
  {
    name: "天堂之焰",
    slot: "饰品",
    raid: "奥杜尔 · 25人",
    icon: "spell_holy_summonlightwell",
    quality: "史诗",
    blurb: "愿你的每一次出手，都像天堂之焰一样耀眼。",
  },
];

const FORTUNES: LuckyFortune[] = [
  {
    relic: "影之哀伤",
    text: "霜之哀伤的碎片终会拼成传说，而你的传说，从 2027 年的第一场团开始。",
  },
  {
    relic: "索利达尔，群星之怒",
    text: "星辰从不辜负拉满弓的人。愿你的箭袋里有光，伤害统计里有你。",
  },
  {
    relic: "埃辛诺斯战刃",
    text: "双刀合璧之前，先学会别贪读条。2027，愿你既握得住刀，也守得住理智。",
  },
  {
    relic: "瓦兰奈尔，远古王者之锤",
    text: "治疗量不是数字，是全团的命。愿你的圣光永不蓝屏，蓝条见底之前团已过。",
  },
  {
    relic: "埃提耶什，守护者的传说之杖",
    text: "守护者的职责交到了你手里。2027，记得开传送门，也记得给自己留点欧气。",
  },
  {
    relic: "雷霆之怒，逐风者的祝福之剑",
    text: "雷霆在剑刃上跳舞。2027 年的团长会说：这个 T，稳。",
  },
  {
    relic: "灰烬使者",
    text: "圣光不是不会迟到，只是它习惯在你的关键治疗里准时到场。",
  },
  {
    relic: "橙戒 · 永恒之戒",
    text: "一枚戒指，锁住一整年的欧气。愿你的 Roll 点永远只输给 99。",
  },
  {
    relic: "埃提耶什 · 鸡腿杖",
    text: "鸡腿杖在手，团灭不回头。2027，愿你开怪必红，拾取必中。",
  },
  {
    relic: "传说中的橙色武器",
    text: "装备会过时，一起打团的人不会。2027，愿你既能拿到橙装，也能留住队友。",
  },
  {
    relic: "橙装低语",
    text: "橙装不是终点，是下个 CD 还在线的理由。2027，愿你每个 CD 都有期待。",
  },
  {
    relic: "传说之魂",
    text: "欧皇不是天生的，是每次灭团后还愿意再来一把。2027，愿你的坚持都有掉落。",
  },
];

const SIGNS = ["上上签", "上签", "上上签", "中上签", "上签"];

function pickOne<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

export function drawLuckyResult(className: string): LuckyDrawResult {
  const gearPool = GEAR_BY_CLASS[className] ?? DEFAULT_GEAR;
  return {
    gear: pickOne(gearPool),
    fortune: pickOne(FORTUNES),
    sign: pickOne(SIGNS),
  };
}
