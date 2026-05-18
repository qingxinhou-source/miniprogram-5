const {
  SENSITIVE_WORDS,
  buildHighlightedHtml,
  countTextStats,
  findSensitiveWords,
} = require('../../utils/text');

Page({
  data: {
    inputText: '',
    stats: {
      total: 0,
      chinese: 0,
      english: 0,
      punctuation: 0,
    },
    matchedWords: [],
    previewHtml: '',
    hasChecked: false,
  },

  onInput(e) {
    const inputText = e.detail.value || '';
    this.setData({
      inputText,
      stats: countTextStats(inputText),
      matchedWords: [],
      hasChecked: false,
      previewHtml: '',
    });
  },

  detectWords() {
    const inputText = this.data.inputText || '';
    const matchedWords = findSensitiveWords(inputText, SENSITIVE_WORDS);
    this.setData({
      matchedWords,
      previewHtml: buildHighlightedHtml(inputText, SENSITIVE_WORDS),
      hasChecked: true,
    });
  },
});
