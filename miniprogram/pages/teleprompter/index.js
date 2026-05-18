const { cancelFrame, clamp, requestFrame } = require('../../utils/view-helpers');

function buildDraft(text) {
  const clean = String(text || '').trim();
  const firstLine = clean.split(/\n+/)[0] || '未命名台本';
  return {
    id: Date.now() + Math.random(),
    title: firstLine.slice(0, 18),
    preview: clean.replace(/\s+/g, ' ').slice(0, 60),
    fullText: clean,
  };
}

function countStats(text) {
  const clean = String(text || '');
  const chars = clean.replace(/\s+/g, '').length;
  const sentences = (clean.match(/[。！？!?；;]+/g) || []).length;
  const paragraphs = clean
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean).length;

  return {
    chars,
    sentences,
    paragraphs,
  };
}

function splitLines(text) {
  return String(text || '')
    .split(/\n+/)
    .map((line) => line.trimEnd());
}

function splitLongSentence(sentence, maxLength) {
  const clean = String(sentence || '').trim();
  if (clean.length <= maxLength) {
    return clean ? [clean] : [];
  }

  const parts = clean
    .split(/([，,、：:])/)
    .reduce((result, item, index, list) => {
      if (!item) {
        return result;
      }
      if (/[，,、：:]/.test(item) && result.length) {
        result[result.length - 1] += item;
        return result;
      }
      if (index < list.length - 1 && /[，,、：:]/.test(list[index + 1])) {
        result.push(item);
        return result;
      }
      result.push(item);
      return result;
    }, []);

  const chunks = [];
  let current = '';
  parts.forEach((part) => {
    const next = current ? `${current}${part}` : part;
    if (next.length <= maxLength) {
      current = next;
      return;
    }
    if (current) {
      chunks.push(current);
    }
    if (part.length > maxLength) {
      for (let i = 0; i < part.length; i += maxLength) {
        chunks.push(part.slice(i, i + maxLength));
      }
      current = '';
      return;
    }
    current = part;
  });

  if (current) {
    chunks.push(current);
  }

  return chunks;
}

/**
 * 将单个段落按句子分割，并处理长句分割与短句合并
 * 处理流程：
 *   1. 按句号、问号、感叹号、分号等标点切割为句子
 *   2. 对超长句子按逗号、冒号等进一步拆分（最大长度30字）
 *   3. 尝试将相邻的短句合并（合并后不超过30字）
 * @param {string} paragraph - 单个段落文本
 * @returns {string[]} 分割后的句子数组
 */
function segmentParagraph(paragraph) {
  const maxLength = 30; // 每行最大字符数，超过则强制拆分
  const clean = String(paragraph || '').replace(/\s+/g, ' ').trim();
  if (!clean) {
    return [];
  }

  // 第一步：按句子结束符切割为完整句子
  const sentences = [];
  let buffer = '';
  for (let i = 0; i < clean.length; i += 1) {
    const char = clean[i];
    buffer += char;
    // 遇到句子结束符时，将缓冲区内容作为一个完整句子
    if (/[。！？!?；;]/.test(char)) {
      sentences.push(buffer.trim());
      buffer = '';
    }
  }
  if (buffer.trim()) {
    sentences.push(buffer.trim());
  }

  // 第二步：对超长句子按逗号、冒号等进一步拆分
  const splitSegments = sentences
    .map((sentence) => splitLongSentence(sentence, maxLength))
    .reduce((result, items) => result.concat(items), []);

  // 第三步：合并相邻的短句，减少滚动时的碎片化
  const merged = [];
  splitSegments.forEach((segment) => {
    const lastIndex = merged.length - 1;
    if (lastIndex >= 0 && `${merged[lastIndex]}${segment}`.length <= maxLength) {
      merged[lastIndex] += segment;
      return;
    }
    merged.push(segment);
  });

  return merged;
}

function autoSegmentScript(text) {
  const paragraphBlocks = String(text || '')
    .replace(/\r\n/g, '\n')
    .trim()
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);

  const lines = [];
  paragraphBlocks.forEach((block, blockIndex) => {
    if (blockIndex > 0) {
      lines.push('');
    }

    block
      .split(/\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .forEach((line) => {
        lines.push(...segmentParagraph(line));
      });
  });

  return lines.length ? lines : splitLines(text);
}

function buildSegmentedText(text) {
  return autoSegmentScript(text)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const FONT_OPTIONS = {
  system: {
    name: '系统',
    family: '-apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif',
  },
  hei: {
    name: '黑体',
    family: '"PingFang SC", "Microsoft YaHei", sans-serif',
  },
  song: {
    name: '宋体',
    family: 'SimSun, "Songti SC", serif',
  },
  mono: {
    name: '等宽',
    family: '"SF Mono", Menlo, Consolas, monospace',
  },
};

const FONT_CHOICES = [
  { key: 'system', name: FONT_OPTIONS.system.name, family: FONT_OPTIONS.system.family },
  { key: 'hei', name: FONT_OPTIONS.hei.name, family: FONT_OPTIONS.hei.family },
  { key: 'song', name: FONT_OPTIONS.song.name, family: FONT_OPTIONS.song.family },
  { key: 'mono', name: FONT_OPTIONS.mono.name, family: FONT_OPTIONS.mono.family },
];

const COLOR_CHOICES = [
  { name: '雾白', value: '#f2f2f7' },
  { name: '纯白', value: '#ffffff' },
  { name: '暖白', value: '#fffaf2' },
  { name: '冰蓝', value: '#dceeff' },
  { name: '薄荷', value: '#dff7ec' },
  { name: '浅金', value: '#fff3d9' },
];

const COUNTDOWN_OPTIONS = [5, 15, 30, 60];

Page({
  data: {
    mode: 'edit',
    showSettings: false,
    screenMode: 'portrait',
    scriptText: '',
    stats: {
      chars: 0,
      sentences: 0,
      paragraphs: 0,
    },
    drafts: [],
    playing: false,
    paused: false,
    scriptLines: [],
    speed: 42,
    fontSize: 36,
    lineHeight: 58,
    letterSpacing: 0,
    fontKey: 'system',
    fontName: FONT_OPTIONS.system.name,
    fontFamily: FONT_OPTIONS.system.family,
    textColor: '#f2f2f7',
    fontOptions: FONT_CHOICES,
    colorOptions: COLOR_CHOICES,
    countdownOptions: COUNTDOWN_OPTIONS,
    countdownSeconds: 5,
    countdownActive: false,
    countdownRemaining: 0,
    mirror: false,
    loop: true,
    focusLine: true,
    autoParagraph: true,
    scrollY: 0,
    progressText: '0%',
    progressValue: 0,
  },

  onLoad() {
    this.applyPageOrientation('portrait');
  },

  onShow() {
    if (this.data.mode === 'edit') {
      this.applyPageOrientation('portrait');
    }
  },

  onUnload() {
    this.stopCountdown();
    this.stopAnimation();
    this.applyPageOrientation('portrait');
    // 清理可能的临时数据（如倒计时定时器）
    try {
      if (this._countdownTimer) {
        clearInterval(this._countdownTimer);
        this._countdownTimer = null;
      }
    } catch (err) {
      console.warn('卸载时清理资源失败：', err);
    }
  },

  onHide() {
    this.stopCountdown();
    this.stopAnimation();
    if (this.data.countdownActive) {
      this.setData({
        countdownActive: false,
        countdownRemaining: 0,
        playing: false,
        paused: true,
      });
    }
    this.applyPageOrientation('portrait');
  },

  applyPageOrientation(screenMode, callback) {
    const orientation = screenMode === 'landscape' ? 'landscape' : 'portrait';
    if (!wx.setPageOrientation) {
      if (callback) {
        callback();
      }
      return;
    }

    wx.setPageOrientation({
      orientation,
      complete: () => {
        if (callback) {
          callback();
        }
      },
    });
  },

  onTextInput(e) {
    const scriptText = e.detail.value || '';
    this.setData({
      scriptText,
      stats: countStats(scriptText),
    });
  },

  pasteClipboard() {
    wx.getClipboardData({
      success: (res) => {
        const scriptText = res.data || '';
        this.setData({
          scriptText,
          stats: countStats(scriptText),
        });
      },
      fail: (err) => {
        // 读取剪贴板失败，提示用户手动粘贴
        console.warn('读取剪贴板失败：', err);
        wx.showToast({
          title: '读取剪贴板失败，请手动粘贴',
          icon: 'none',
        });
      },
    });
  },

  saveDraft() {
    const text = (this.data.scriptText || '').trim();
    if (!text) {
      wx.showToast({
        title: '先输入台本',
        icon: 'none',
      });
      return;
    }

    try {
      const draft = buildDraft(text);
      const drafts = [draft, ...this.data.drafts.filter((item) => item.fullText !== draft.fullText)].slice(0, 8);
      this.setData({ drafts });
      wx.showToast({
        title: '已保存',
        icon: 'success',
      });
    } catch (err) {
      // 保存草稿失败（如存储满）
      console.error('保存草稿失败：', err);
      wx.showToast({
        title: '保存失败，请重试',
        icon: 'none',
      });
    }
  },

  loadDraft(e) {
    const { text } = e.currentTarget.dataset;
    if (!text) {
      return;
    }
    this.setData({
      scriptText: text,
      stats: countStats(text),
    });
  },

  startPrompter() {
    const text = (this.data.scriptText || '').trim();
    if (!text) {
      wx.showToast({
        title: '先粘贴文案',
        icon: 'none',
      });
      return;
    }

    this.setData(
      {
        mode: 'play',
        showSettings: false,
        playing: false,
        paused: true,
        countdownActive: true,
        countdownRemaining: this.data.countdownSeconds,
        scriptLines: this.data.autoParagraph ? autoSegmentScript(text) : splitLines(text),
        scrollY: 0,
        progressText: '0%',
        progressValue: 0,
      },
      () => {
        this.applyPageOrientation(this.data.screenMode, () => {
          wx.nextTick(() => {
            this.prepareAnimation();
            this.startCountdown();
          });
        });
      },
    );
  },

  backToEdit() {
    this.stopCountdown();
    this.stopAnimation();
    this.setData({
      mode: 'edit',
      showSettings: false,
      playing: false,
      paused: false,
      countdownActive: false,
      countdownRemaining: 0,
      scrollY: 0,
      progressText: '0%',
      progressValue: 0,
    }, () => {
      this.applyPageOrientation('portrait');
    });
  },

  toggleSettings() {
    this.setData({
      showSettings: !this.data.showSettings,
    });
  },

  setCountdown(e) {
    const seconds = Number(e.currentTarget.dataset.seconds) || 5;
    this.setData({ countdownSeconds: seconds });
  },

  setScreenMode(e) {
    const screenMode = e.currentTarget.dataset.mode || 'portrait';
    const isPlayingPage = this.data.mode === 'play';
    const shouldKeepRunning = isPlayingPage && this.data.playing && !this.data.paused;
    const shouldRealignCountdown = isPlayingPage && this.data.countdownActive;

    this.setData({ screenMode }, () => {
      if (!isPlayingPage) {
        return;
      }

      this.applyPageOrientation(screenMode, () => {
        wx.nextTick(() => {
          if (shouldKeepRunning) {
            this.prepareAnimation({ preserveProgress: true });
          } else if (shouldRealignCountdown) {
            this.prepareAnimation();
          }
        });
      });
    });
  },

  setFontFamily(e) {
    const fontKey = e.currentTarget.dataset.font || 'system';
    const selected = FONT_OPTIONS[fontKey] || FONT_OPTIONS.system;
    this.setData(
      {
        fontKey,
        fontName: selected.name,
        fontFamily: selected.family,
      },
      () => {
        if (this.data.mode === 'play' && ((this.data.playing && !this.data.paused) || this.data.countdownActive)) {
          this.prepareAnimation({ preserveProgress: true });
        }
      },
    );
  },

  setTextColor(e) {
    const textColor = e.currentTarget.dataset.color || '#f2f2f7';
    this.setData({ textColor });
  },

  toggleMirror(e) {
    this.setData({ mirror: !!e.detail.value });
  },

  toggleLoop(e) {
    this.setData({ loop: !!e.detail.value });
  },

  toggleFocusLine(e) {
    this.setData({ focusLine: !!e.detail.value });
  },

  toggleAutoParagraph(e) {
    const autoParagraph = !!e.detail.value;
    this.setData(
      {
        autoParagraph,
        scriptLines: this.data.mode === 'play'
          ? (autoParagraph ? autoSegmentScript(this.data.scriptText) : splitLines(this.data.scriptText))
          : this.data.scriptLines,
      },
      () => {
        if (this.data.mode === 'play') {
          this.prepareAnimation({ preserveProgress: !this.data.countdownActive });
        }
      },
    );
  },

  formatParagraphs() {
    const text = (this.data.scriptText || '').trim();
    if (!text) {
      wx.showToast({
        title: '先输入台本',
        icon: 'none',
      });
      return;
    }

    const scriptText = buildSegmentedText(text);
    this.setData({
      scriptText,
      stats: countStats(scriptText),
      autoParagraph: true,
    });
    wx.showToast({
      title: '已智能分段',
      icon: 'success',
    });
  },

  onSpeedChange(e) {
    this.setData({ speed: Number(e.detail.value) || 0 });
  },

  onFontSizeChange(e) {
    const fontSize = Number(e.detail.value) || 16;
    const lineHeight = Math.max(this.data.lineHeight, fontSize + 12);
    this.setData({ fontSize, lineHeight }, () => {
      if (this.data.mode === 'play' && ((this.data.playing && !this.data.paused) || this.data.countdownActive)) {
        this.prepareAnimation({ preserveProgress: !this.data.countdownActive });
      }
    });
  },

  onLineHeightChange(e) {
    const lineHeight = Math.max(Number(e.detail.value) || 24, this.data.fontSize + 12);
    this.setData({ lineHeight }, () => {
      if (this.data.mode === 'play' && ((this.data.playing && !this.data.paused) || this.data.countdownActive)) {
        this.prepareAnimation({ preserveProgress: !this.data.countdownActive });
      }
    });
  },

  onLetterSpacingChange(e) {
    const letterSpacing = Number(e.detail.value) || 0;
    this.setData({ letterSpacing }, () => {
      if (this.data.mode === 'play' && ((this.data.playing && !this.data.paused) || this.data.countdownActive)) {
        this.prepareAnimation({ preserveProgress: !this.data.countdownActive });
      }
    });
  },

  stopCountdown() {
    if (this._countdownTimer) {
      clearInterval(this._countdownTimer);
      this._countdownTimer = null;
    }
  },

  startCountdown() {
    this.stopCountdown();
    if (!this.data.countdownSeconds) {
      this.beginPlaybackAfterCountdown();
      return;
    }

    this.setData({
      countdownActive: true,
      countdownRemaining: this.data.countdownSeconds,
    });

    this._countdownTimer = setInterval(() => {
      const countdownRemaining = this.data.countdownRemaining - 1;
      if (countdownRemaining <= 0) {
        this.stopCountdown();
        this.beginPlaybackAfterCountdown();
        return;
      }
      this.setData({ countdownRemaining });
    }, 1000);
  },

  beginPlaybackAfterCountdown() {
    this.setData({
      countdownActive: false,
      countdownRemaining: 0,
      playing: true,
      paused: false,
    }, () => {
      if (!this._playState || !this._playState.active) {
        this.prepareAnimation({ preserveProgress: true });
        return;
      }
      this.runAnimation();
    });
  },

  getProgressRatio() {
    if (!this._playState || !this._playState.total) {
      return 0;
    }
    const ratio = (this._playState.startY - this._playState.currentY) / this._playState.total;
    return clamp(ratio, 0, 1);
  },

  updateProgressFromCurrent(currentY) {
    if (!this._playState || !this._playState.total) {
      return;
    }

    const progress = ((this._playState.startY - currentY) / this._playState.total) * 100;
    const progressValue = Math.round(clamp(progress, 0, 100));
    this.setData({
      scrollY: currentY,
      progressValue,
      progressText: `${progressValue}%`,
    });
  },

  seekToProgress(progressValue) {
    if (!this._playState || !this._playState.total) {
      return;
    }

    const ratio = clamp(progressValue, 0, 100) / 100;
    const currentY = this._playState.startY - this._playState.total * ratio;
    this._playState.currentY = clamp(currentY, this._playState.endY, this._playState.startY);
    this._playState.active = this._playState.currentY > this._playState.endY;
    this.updateProgressFromCurrent(this._playState.currentY);
  },

  onProgressChange(e) {
    if (!this.data.paused) {
      return;
    }
    this.seekToProgress(Number(e.detail.value) || 0);
  },

  onReaderTouchStart(e) {
    if (!this.data.paused || this.data.showSettings || !this._playState) {
      this._dragState = null;
      return;
    }

    const touch = e.touches && e.touches[0];
    if (!touch) {
      return;
    }

    this._dragState = {
      startY: touch.clientY,
      startScrollY: this._playState.currentY,
      moved: false,
    };
  },

  onReaderTouchMove(e) {
    if (!this.data.paused || !this._dragState || !this._playState) {
      return;
    }

    const touch = e.touches && e.touches[0];
    if (!touch) {
      return;
    }

    const deltaY = touch.clientY - this._dragState.startY;
    if (Math.abs(deltaY) > 4) {
      this._dragState.moved = true;
      this._suppressNextTap = true;
    }

    const currentY = clamp(
      this._dragState.startScrollY + deltaY,
      this._playState.endY,
      this._playState.startY,
    );
    this._playState.currentY = currentY;
    this._playState.active = currentY > this._playState.endY;
    this.updateProgressFromCurrent(currentY);
  },

  onReaderTouchEnd() {
    if (this._dragState && this._dragState.moved) {
      this._suppressNextTap = true;
      setTimeout(() => {
        this._suppressNextTap = false;
      }, 80);
    }
    this._dragState = null;
  },

  onReaderTap() {
    if (this._suppressNextTap) {
      this._suppressNextTap = false;
      return;
    }
    this.togglePlay();
  },

  prepareAnimation(options = {}) {
    const preserveProgress = !!options.preserveProgress;
    const progressRatio = preserveProgress ? this.getProgressRatio() : 0;

    this.stopAnimation();

    const query = wx.createSelectorQuery();
    query.select('.reader-window').boundingClientRect();
    query.select('.teleprompter-track').boundingClientRect();
    query.exec((res) => {
      const viewport = res && res[0];
      const track = res && res[1];
      if (!viewport || !track) {
        return;
      }

      const startY = Math.max(0, viewport.height / 2 - this.data.lineHeight / 2);
      const endY = -(track.height + 32);
      const total = startY - endY || 1;
      const currentY = startY - total * progressRatio;

      this._playState = {
        raf: 0,
        lastTime: 0,
        startY,
        endY,
        total,
        currentY,
        active: currentY > endY,
      };

      this.setData({
        scrollY: currentY,
        progressText: `${Math.round(progressRatio * 100)}%`,
        progressValue: Math.round(progressRatio * 100),
      });

      if (this.data.playing && !this.data.paused && this._playState.active) {
        this.runAnimation();
      }
    });
  },

  runAnimation() {
    const state = this._playState;
    if (!state || !state.active || this.data.paused) {
      return;
    }

    const step = () => {
      const current = this._playState;
      if (!current || !current.active || this.data.paused) {
        return;
      }

      const now = Date.now();
      const elapsed = current.lastTime ? now - current.lastTime : 16;
      current.lastTime = now;

      const delta = (this.data.speed * elapsed) / 1000;
      current.currentY -= delta;

      if (current.currentY <= current.endY) {
        if (this.data.loop) {
          current.currentY = current.startY;
          current.lastTime = now;
          this.setData({
            scrollY: current.currentY,
            progressText: '0%',
            progressValue: 0,
          });
          current.raf = requestFrame(step);
          return;
        }

        current.currentY = current.endY;
        current.active = false;
        this.setData({
          scrollY: current.currentY,
          playing: false,
          paused: false,
          progressText: '100%',
          progressValue: 100,
        });
        return;
      }

      const progress = 100 - ((current.currentY - current.endY) / current.total) * 100;
      this.setData({
        scrollY: current.currentY,
        progressText: `${clamp(progress, 0, 100).toFixed(0)}%`,
        progressValue: Math.round(clamp(progress, 0, 100)),
      });
      current.raf = requestFrame(step);
    };

    state.lastTime = Date.now();
    state.raf = requestFrame(step);
  },

  stopAnimation() {
    if (this._playState && this._playState.raf) {
      cancelFrame(this._playState.raf);
    }
    this._playState = null;
  },

  togglePlay() {
    if (this.data.countdownActive) {
      return;
    }

    if (!this.data.playing) {
      this.startPrompter();
      return;
    }

    const nextPaused = !this.data.paused;
    this.setData({ paused: nextPaused }, () => {
      if (nextPaused) {
        return;
      }
      if (!this._playState || !this._playState.active) {
        this.prepareAnimation({ preserveProgress: true });
      } else {
        this.runAnimation();
      }
    });
  },

  exitPlayer() {
    this.backToEdit();
  },
});
