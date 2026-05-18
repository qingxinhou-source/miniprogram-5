/**
 * 广告法及相关法规敏感词库
 * 包含：绝对化用语、虚假宣传、违反广告法词汇等
 * 来源：《中华人民共和国广告法》及相关规范
 */
const SENSITIVE_WORDS = [
  // 绝对化用语 - 最高级
  '第一', '唯一', '首个', '最好', '最佳', '最优', '最优秀',
  '最高级', '最高', '最低', '最新', '最先进', '最受欢迎',
  '最便宜', '最贵', '最快', '最强', '最大', '最小',
  '顶级', '极品', '绝无仅有', '独一无二', '万能',
  
  // 夸大宣传
  '全网首个', '全球首发', '销量第一', '排名第一',
  '领导者', '领跑者', '缔造者', '创始人',
  '国家级', '最高级', '最高标准',
  
  // 虚假承诺
  '包治', '根治', '药到病除', '立竿见影',
  '100%有效', '无效退款', '零风险',
  
  // 医疗禁忌词（非医疗产品禁用）
  '治疗', '治愈', '疗效', '药用', '消炎', '杀菌',
  '防癌', '抗癌', '降血压', '降血糖',
  
  // 误导用语
  '正品保证', '假一赔十', '全网最低',
  '史上最低', '史无前例', '前无古人',
];

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function countTextStats(text) {
  const source = String(text || '');
  const chineseMatches = source.match(/[\u4e00-\u9fff]/g) || [];
  const englishMatches = source.match(/[A-Za-z]/g) || [];
  const punctuationMatches =
    source.match(/[，。！？、；：,.!?;:'"“”‘’（）()\[\]{}<>《》【】…·—\-、·]/g) || [];

  return {
    total: source.length,
    chinese: chineseMatches.length,
    english: englishMatches.length,
    punctuation: punctuationMatches.length,
  };
}

function buildHighlightedHtml(text, words = SENSITIVE_WORDS) {
  const source = String(text || '');
  if (!source) {
    return '';
  }

  const escapedWords = [...words]
    .filter(Boolean)
    .sort((a, b) => String(b).length - String(a).length)
    .map(escapeRegExp);

  if (!escapedWords.length) {
    return escapeHtml(source).replace(/\n/g, '<br/>');
  }

  const pattern = new RegExp(`(${escapedWords.join('|')})`, 'g');
  let html = '';
  let cursor = 0;
  let match;

  while ((match = pattern.exec(source))) {
    if (match.index > cursor) {
      html += escapeHtml(source.slice(cursor, match.index));
    }
    html +=
      '<span style="font-weight:700;color:#FF4D4F;">' +
      escapeHtml(match[0]) +
      '</span>';
    cursor = match.index + match[0].length;
  }

  if (cursor < source.length) {
    html += escapeHtml(source.slice(cursor));
  }

  return html.replace(/\n/g, '<br/>');
}

function findSensitiveWords(text, words = SENSITIVE_WORDS) {
  const source = String(text || '');
  return [...words].filter((word) => word && source.includes(word));
}

module.exports = {
  SENSITIVE_WORDS,
  escapeHtml,
  countTextStats,
  buildHighlightedHtml,
  findSensitiveWords,
};
