'use strict';

// Classic Quarto games, tactical traps, endgame puzzles, and 2x2 variant studies.
// Actions: 0..15 = give(piece), 16..31 = place(sq).
const QuartoClassics = (() => {
  const ITEMS = [
    {
      id: 'instant-quarto-row',
      cat: 'tactics',
      rule2x2: false,
      title: {
        'zh-TW': '基礎必勝：橫列四實心',
        'zh-CN': '基础必胜：横列四实心',
        en: 'Basic Mate: Solid Row'
      },
      note: {
        'zh-TW': '第 4 列已有三顆實心棋子，輪到先手將「深高圓實」放入 d4 即可立即完成 Quarto。',
        'zh-CN': '第 4 列已有三颗实心棋子，轮到先手将「深高圆实」放入 d4 即可立即完成 Quarto。',
        en: 'Row 4 already holds three solid pieces. Drop the given solid piece on d4 for an instant Quarto.'
      },
      startPosition: 'Q1:S:1:P:B:89A-------------',
      moves: [19] // place d4 (sq 3 -> 16+3=19)
    },
    {
      id: 'poison-avoidance',
      cat: 'tactics',
      rule2x2: false,
      title: {
        'zh-TW': '避開毒子：識別隱藏屬性',
        'zh-CN': '避开毒子：识别隐藏属性',
        en: 'Poison Avoidance: Hidden Trait'
      },
      note: {
        'zh-TW': '盤面主對角線藏有三顆「高」子且 a4–c2 均為深色，挑子時務必避開會送對手立刻連線的毒子。',
        'zh-CN': '盘面主对角线藏有三颗「高」子且 a4–c2 均为深色，挑子时务必避开会送对手立刻连线的毒子。',
        en: 'The main diagonal hides three Tall pieces. Choose a Short piece carefully to avoid handing over a forced win.'
      },
      startPosition: 'Q1:S:1:G:-:3----7----B-----',
      moves: [0, 17, 4, 24]
    },
    {
      id: 'double-threat-fork',
      cat: 'tactics',
      rule2x2: false,
      title: {
        'zh-TW': '雙線陷阱：迫使對手無安全子',
        'zh-CN': '双线陷阱：迫使对手无安全子',
        en: 'Double Threat: Safe-Pool Squeeze'
      },
      note: {
        'zh-TW': '同時在兩條線上製造三連屬性，讓剩餘棋池裡每顆棋子都變成毒子，迫使對手下回合必敗。',
        'zh-CN': '同时在两条线上制造三连属性，让剩余棋池里每颗棋子都变成毒子，迫使对手下回合必败。',
        en: 'Build simultaneous 3-in-a-row attribute threats so every remaining piece becomes poison for your opponent.'
      },
      startPosition: 'Q1:S:1:G:-:B---79506--F---A',
      moves: [4, 26, 1, 29, 8, 17, 2, 25]
    },
    {
      id: 'endgame-zugzwang-1',
      cat: 'endgame',
      rule2x2: false,
      title: {
        'zh-TW': '殘局迫移：僅剩 5 格精確殺局',
        'zh-CN': '残局迫移：仅剩 5 格精确杀局',
        en: 'Endgame Zugzwang: 5-Empty Forced Win'
      },
      note: {
        'zh-TW': '最後 5 空位的經典奇偶迫移局，開啟「◎ 評估」可觀察引擎完全算透終局勝負。',
        'zh-CN': '最后 5 空位的经典奇偶迫移局，开启「◎ 评估」可观察引擎完全算透终局胜负。',
        en: 'Classic 5-empty parity zugzwang. Toggle Evaluate to see the solver prove the exact outcome.'
      },
      startPosition: 'Q1:S:2:G:-:--A25E18--6F37D-',
      moves: [12, 25, 0, 31, 11, 16, 4, 17]
    },
    {
      id: 'opening-center-control',
      cat: 'opening',
      rule2x2: false,
      title: {
        'zh-TW': '經典開局：對角交錯佈局',
        'zh-CN': '经典开局：对角交错布局',
        en: 'Classic Opening: Diagonal Interleave'
      },
      note: {
        'zh-TW': '前六手保持四屬性平衡分散在對角線與邊格，避免過早暴露單一屬性三連。',
        'zh-CN': '前六手保持四属性平衡分散在对角线与边格，避免过早暴露单一属性三连。',
        en: 'Balance all four attributes across diagonals and edges during the first six plies without conceding early threats.'
      },
      startPosition: null,
      moves: [0, 21, 15, 26, 5, 22, 10, 25, 3, 16, 12, 31]
    },
    {
      id: 'opening-parity-battle',
      cat: 'opening',
      rule2x2: false,
      title: {
        'zh-TW': '中盤拉鋸：圓方對立結構',
        'zh-CN': '中盘拉锯：圆方对立结构',
        en: 'Middlegame Battle: Round vs Square'
      },
      note: {
        'zh-TW': '雙方刻意消耗圓形棋子，轉入方形與實心／空心交織的中盤複雜計算。',
        'zh-CN': '双方刻意消耗圆形棋子，转入方形与实心／空心交织的中盘复杂计算。',
        en: 'Both sides exhaust Round pieces early, steering into a sharp Square vs Solid/Hollow middlegame.'
      },
      startPosition: null,
      moves: [0, 16, 1, 21, 2, 26, 3, 27, 4, 20, 11, 25, 8, 18]
    },
    {
      id: 'variant-2x2-box-mate',
      cat: 'variant',
      rule2x2: true,
      title: {
        'zh-TW': '2×2 變體：方陣一擊必殺',
        'zh-CN': '2×2 变体：方阵一击必杀',
        en: '2×2 Variant: Box Quarto Strike'
      },
      note: {
        'zh-TW': '開啟「2×2 方塊也算勝」規則後，左上角 a4-b4-a3-b3 四格皆為方形即可直接獲勝！',
        'zh-CN': '开启「2×2 方块也算胜」规则后，左上角 a4-b4-a3-b3 四格皆为方形即可直接获胜！',
        en: 'With the 2×2 Box variant enabled, completing a 2×2 cluster of Square pieces on a4-b4-a3-b3 wins immediately.'
      },
      startPosition: 'Q1:B:1:P:7:45--6-----------',
      moves: [21] // sq 5 (b3) -> 16+5=21
    },
    {
      id: 'variant-2x2-opening',
      cat: 'variant',
      rule2x2: true,
      title: {
        'zh-TW': '2×2 變體：中心高張力開局',
        'zh-CN': '2×2 变体：中心高张力开局',
        en: '2×2 Variant: High-Tension Center'
      },
      note: {
        'zh-TW': '2×2 變體下中心四格 b3/c3/b2/c2 同時牽動 4 個小方陣，開局即進入高強度攻防。',
        'zh-CN': '2×2 变体下中心四格 b3/c3/b2/c2 同时牵动 4 个小方阵，开局即进入高强度攻防。',
        en: 'In 2×2 mode, the four center squares participate in four 2×2 boxes each, creating sharp early tactics.'
      },
      startPosition: null,
      moves: [0, 21, 15, 22, 6, 25, 9, 26, 3, 16, 12, 31]
    },
    {
      id: 'endgame-exact-draw',
      cat: 'endgame',
      rule2x2: false,
      title: {
        'zh-TW': '精確和局：最後四手無瑕防守',
        'zh-CN': '精确和局：最后四手无瑕防守',
        en: 'Exact Draw: Flawless 4-Ply Defense'
      },
      note: {
        'zh-TW': '看似四面楚歌的 12 子殘局，卻存在唯一安全路線可穩守成和。',
        'zh-CN': '看似四面楚歌的 12 子残局，却存在唯一安全路线可稳守成和。',
        en: 'A tense 12-piece endgame with a narrow safe defense leading to a proven draw.'
      },
      startPosition: 'Q1:S:1:G:-:--D8C-F-507E49AB',
      moves: [3, 23, 2, 16, 1, 21, 6, 17]
    },
    {
      id: 'tactics-diagonal-blindspot',
      cat: 'tactics',
      rule2x2: false,
      title: {
        'zh-TW': '視覺盲點：副對角線空心殺',
        'zh-CN': '视觉盲点：副对角线空心杀',
        en: 'Blind Spot: Hollow Anti-Diagonal'
      },
      note: {
        'zh-TW': '實戰最常忽略「空心」屬性在副對角線 d4-c3-b2-a1 的連線，練習一眼掃描四屬性。',
        'zh-CN': '实战最常忽略「空心」属性在副对角线 d4-c3-b2-a1 的连线，练习一眼扫描四属性。',
        en: 'Hollow pieces on the anti-diagonal are the most common real-game blind spot. Spot the instant mate on a1.'
      },
      startPosition: 'Q1:S:1:P:4:---0--3--6------',
      moves: [28] // sq 12 (a1) -> 16+12=28
    }
  ];

  function list() {
    return ITEMS;
  }

  function getById(id) {
    return ITEMS.find(item => item.id === id) || null;
  }

  return { ITEMS, list, getById };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = QuartoClassics;
}
