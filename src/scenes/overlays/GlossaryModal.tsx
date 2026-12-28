import { useState } from 'react';
import { useGameStore } from '../../store/useGameStore';
import {
  FOOD_CHECK_INTERVAL,
  FOOD_PER_DISCIPLE_PER_CHECK,
  WARD_ORB_MIASMA_REDUCTION,
} from '../../core/constants/economy.constants';
import { POTION_AP_COST, POTION_COOLDOWN, SWAP_AP_COST } from '../../core/constants/combat.constants';

type GlossaryCategory = 'all' | 'combat' | 'dao' | 'sect' | 'expedition';

interface GlossaryEntry {
  term: string;
  category: Exclude<GlossaryCategory, 'all'>;
  brief: string;
  detail: string;
}

const CATEGORY_LABELS: Record<GlossaryCategory, string> = {
  all: '全部',
  combat: '战斗基础',
  dao: '道心与状态',
  sect: '宗门与养成',
  expedition: '秘境探索',
};

const GLOSSARY_ENTRIES: readonly GlossaryEntry[] = [
  {
    term: '灵气',
    category: 'combat',
    brief: '单回合内施放技能、服用丹药或换位的灵气消耗。',
    detail: '弟子每回合获得固定灵气（上限受道心与词条影响），只要灵气充足且技能不在调息中即可连续出手；手动结束回合后未用完的灵气可按上限保留。',
  },
  {
    term: '调息',
    category: 'combat',
    brief: '技能或丹药施放后需等待再次使用的回合间隔。',
    detail: '调息 1 表示仅本轮后续行动无法重复施放该技能，下一轮轮到自己行动时立即清零可用；调息 2 表示本轮与下一轮不可用，需隔 1 轮后方可使用。',
  },
  {
    term: '1–4 号位与换位',
    category: 'combat',
    brief: '我方由右至左、敌方由左至右的线性战阵站位。',
    detail: `每个技能均有指定可施放站位与可命中目标站位；战中消耗 ${SWAP_AP_COST} 灵气可与相邻 1 格队友互换站位（被「定身」时禁止换位）。前排阵亡后后方自动向前补位。`,
  },
  {
    term: '五行抗性',
    category: 'combat',
    brief: '金、木、水、火、土五系伤害的百分比减免属性。',
    detail: '抗性越高，受到对应五行技能伤害越低；破甲/减抗效果可降低目标抗性，穿刺效果可无视部分抗性。',
  },
  {
    term: '濒死与濒死抗性',
    category: 'combat',
    brief: '生命归零时进入濒死边缘而非立刻阵亡。',
    detail: '弟子生命降至 0 时触发「濒死」，此后再次受到致命伤害才会按「濒死抗性」概率判定是否幸存；治疗使其恢复生命即可脱离濒死。',
  },
  {
    term: '道心四态',
    category: 'dao',
    brief: '横跨 -200 ~ +200 的心境刻度，决定增益或失控。',
    detail: '澄澈（-99 ~ +99）：常态；通明（+100 ~ +200）：触发通明觉醒增益，每场至多 2 次护道替挡/灵犀协击高光；蒙尘（-100 ~ -199）：按主执念触发双刃偏执；破碎（<= -200）：在敌方空位具象【心魔化身】，击杀化身令本体回复 +50 道心与 +2 灵气；全员破碎直接团灭。',
  },
  {
    term: '灼烧 / 回春',
    category: 'dao',
    brief: '按施法者灵力计算的持续伤害与持续治疗状态。',
    detail: '每次轮到携带者行动开始时结算并消耗 1 回合层数；灼烧造成火系持续伤害（通常持续 2 回合），回春持续回复生命（通常持续 3 回合）。',
  },
  {
    term: '控制状态（减速 / 定身 / 眩晕）',
    category: 'dao',
    brief: '影响速度轴、换位或行动权的异常状态。',
    detail: '减速：降低速度并推迟行动顺位；定身：禁止主动换位；眩晕：跳过下一次行动，触发后目标短时间内获得抗晕保护。',
  },
  {
    term: '六大执念',
    category: 'dao',
    brief: '每名弟子与生俱来的主执念，决定蒙尘偏执与心魔化身被动。',
    detail: '六大执念为贪婪、畏死、嫉妒、杀念、求道、情劫；每名弟子建角时按五行灵根倾向抽取固定主执念，在道心蒙尘时触发双刃偏执，并在道心破碎后具象为心魔化身时携带对应的执念被动。',
  },
  {
    term: '攻防状态（护盾 / 嘲讽 / 守护 / 易伤 / 穿刺）',
    category: 'dao',
    brief: '改变承伤优先级、暴击穿透与伤害倍率的状态。',
    detail: '护盾优先抵扣伤害；嘲讽吸引敌方单体攻击；守护/援护提供承伤掩护；易伤提高所受伤害；穿刺无视目标部分抗性或大幅提高暴击。',
  },
  {
    term: '五行灵根与四阶品阶',
    category: 'sect',
    brief: '决定弟子所属系别与成长潜力的先天资质。',
    detail: '每位弟子拥有金/木/水/火/土单一灵根，品阶由低到高为黄级、玄级、地级、天级（法宝同享四阶品阶划分）。',
  },
  {
    term: '法宝装备规则',
    category: 'sect',
    brief: '每位弟子最多佩戴 3 件法宝，受同名与天级上限约束。',
    detail: '同一名弟子不可重复佩戴同名法宝，且最多只能装备 1 件天级法宝；弟子「外门置业」移出内门时，已佩戴法宝会自动退回宗门宝库。',
  },
  {
    term: '性格四阶与固化',
    category: 'sect',
    brief: '正/负一至四阶性格词条，部分高阶负面带有双刃收益。',
    detail: '可在戒律院花费灵石「自律（固化）」永久锁定正面性格并加上金印，或「戒断（消除）」清除不需要的负面性格；固化后的性格不可消除。',
  },
  {
    term: '境界破境与命格',
    category: 'sect',
    brief: '炼气、筑基、金丹、元婴四境六阶，瓶颈处需闭关破境并可选破境命格。',
    detail: '境界依次为炼气初期（1 级）、炼气圆满（2 级）、筑基初期（3 级）、筑基圆满（4 级）、金丹期（5 级）、元婴期（6 级）；2→3、4→5、5→6 级为瓶颈，修为满后需在宗门闭关。破境三途：守正破境与洗髓灵根必定成功但不附命格，问心雷劫成算 65% 起（受渡劫机缘与道心加成，上限 95%），成功晋阶并觉醒命格「紫府初开（灵气上限 +1）」「金丹护心（道心受损 -15%）」「元婴道体（濒死抗性 +12，开局获得 20% 最大生命护盾）」之一；雷劫失败绝不致死，道心 -60、静养 1 轮、修为退回 80%，并获负面性格「渡劫余悸」。',
  },
  {
    term: '英灵碑与先贤遗志',
    category: 'sect',
    brief: '阵亡弟子的传承之所：传功玉简、先贤遗志与高阶二选一。',
    detail: '阵亡弟子会入英灵碑留名。筑基期（3–4 级）且历战满 2 次者留下传功玉简（藏经阁五折参悟并继承原级一半）与一道五行遗志（炼气期或历战不足 2 次不产出传承）；全宗门同时仅可奉行 1 道遗志，可随时更换并惠及全宗出战弟子；金丹/元婴且历战满 4 次者可在「本命遗物」（将生前法宝铭刻为先贤遗泽）与「师徒薪火」（传承破境命格或修为）中择一，选定后不可更改。',
  },
  {
    term: '秘境奇遇',
    category: 'expedition',
    brief: '舆图层 2–7 随机出现的奇遇节点，须从 3 个抉择中择一应对。',
    detail: '正式秘境共有 8 种正交奇遇（如鬼市暗拍、献祭古坛、心魔幻境、上古禁制等），每个奇遇提供 3 个带明确代价与收益的抉择，不会出现无代价空过；奇遇节点不会在第 1 层或终点层出现，也不会连续两格相连。',
  },
  {
    term: '迷障五档',
    category: 'expedition',
    brief: '0–100 的秘境环境压力值，随探路逐格累加。',
    detail: '一档·清朗（0–20）：我方命中与暴击 +5%、道心扣减 -10%；二档·薄雾（21–45）：每步道心 -5；三档·浓障（46–70）：道心 -12、敌暴击 +5%、掉率 +15%；四档·蚀心（71–90）：道心 -20、敌攻/暴击 +10%、掉率 +30%；五档·绝域（91–100）：道心 -30、敌攻/暴击 +15%、掉率 +45%、法宝翻倍。',
  },
  {
    term: '干粮与破障珠',
    category: 'expedition',
    brief: '秘境探索必备的基础消耗品。',
    detail: `每探索 ${FOOD_CHECK_INTERVAL} 个新节点触发 1 次扎营分食，队内每名存活弟子消耗 ${FOOD_PER_DISCIPLE_PER_CHECK} 份干粮（序章与镇境大妖节点豁免，断粮将大幅扣减全队道心）；破障珠可在秘境舆图或战斗中使用，直接降低 ${WARD_ORB_MIASMA_REDUCTION} 点迷障（战斗中不消耗灵气、不结束回合）。`,
  },
  {
    term: '战斗丹药（回春丹 / 清心丹 / 净厄丹）',
    category: 'expedition',
    brief: '在战斗中可直接点击行囊服用的救场丹药。',
    detail: `三种丹药各自独立占格且各自独立计算 ${POTION_COOLDOWN} 调息（服用 1 种不会让另外 2 种进入调息），消耗 ${POTION_AP_COST} 灵气即可为任意友方恢复生命、回复道心或净化负面状态。`,
  },
];

/** 专有名词词典弹窗 */
export function GlossaryModal(): JSX.Element | null {
  const open = useGameStore((state) => state.glossaryOpen);
  const setGlossaryOpen = useGameStore((state) => state.setGlossaryOpen);
  const [category, setCategory] = useState<GlossaryCategory>('all');
  const [keyword, setKeyword] = useState('');

  if (!open) return null;

  const q = keyword.trim().toLowerCase();
  const filtered = GLOSSARY_ENTRIES.filter((entry) => {
    if (category !== 'all' && entry.category !== category) return false;
    if (!q) return true;
    return (
      entry.term.toLowerCase().includes(q)
      || entry.brief.toLowerCase().includes(q)
      || entry.detail.toLowerCase().includes(q)
    );
  });

  return (
    <div className="ink-modal-mask" onClick={() => setGlossaryOpen(false)}>
      <div className="ink-modal glossary-modal" onClick={(event) => event.stopPropagation()}>
        <header className="ink-modal-head">
          <span>问心词典 · 专有名词释义</span>
          <button type="button" className="ink-close" onClick={() => setGlossaryOpen(false)} aria-label="关闭">
            ×
          </button>
        </header>
        <div className="ink-modal-body ink-col">
          <div className="glossary-toolbar">
            <div className="ink-row wrap" style={{ gap: 6 }}>
              {(Object.keys(CATEGORY_LABELS) as GlossaryCategory[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`ink-btn is-sm${category === cat ? ' active' : ''}`}
                  onClick={() => setCategory(cat)}
                >
                  {CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>
            <input
              type="search"
              className="glossary-search"
              placeholder="搜索名词（如 灵气 / 调息 / 迷障 / 濒死）"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
            />
          </div>

          <div className="glossary-list">
            {filtered.length === 0 ? (
              <div className="ink-muted">未找到匹配的词条</div>
            ) : (
              filtered.map((entry) => (
                <article key={entry.term} className="ink-subcard glossary-item">
                  <div className="glossary-item-head">
                    <strong className="glossary-item-term">{entry.term}</strong>
                    <span className="ink-badge">{CATEGORY_LABELS[entry.category]}</span>
                  </div>
                  <div className="glossary-item-brief">{entry.brief}</div>
                  <div className="glossary-item-detail">{entry.detail}</div>
                </article>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
