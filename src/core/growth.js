const m = 60_000;
const h = 60 * m;

// 成長階段門檻(毫秒): 種子/小麥/麵粉/麵團/麵包/吃掉一半的麵包/空盤子
export const STAGE_MS = [0, 30 * m, h, 3 * h, 5 * h, 24 * h, 36 * h];
