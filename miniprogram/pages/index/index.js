Page({
  data: {
    pressedId: '',
    tools: [
      {
        id: 'teleprompter',
        title: '智能提词器',
        desc: '粘贴文案后直接全屏滚动提词，支持镜像和调速。',
        path: '/pages/teleprompter/index',
        symbol: 'TP',
        tone: 'mint',
      },
      {
        id: 'clapperboard',
        title: '全屏场记板',
        desc: '现场快速打板，配合震动和闪白反馈更直观。',
        path: '/pages/clapperboard/index',
        symbol: 'CB',
        tone: 'ink',
      },
      {
        id: 'text-checker',
        title: '字数与敏感词',
        desc: '统计字数并离线标出常见敏感表达。',
        path: '/pages/text-checker/index',
        symbol: 'TC',
        tone: 'rose',
      },
      {
        id: 'decibel-meter',
        title: '环境分贝仪',
        desc: '本地查看现场噪音大概水平，方便决定是否开录。',
        path: '/pages/decibel-meter/index',
        symbol: 'dB',
        tone: 'sun',
      },
    ],
  },

  onToolPress(e) {
    const { id, path } = e.currentTarget.dataset;
    this.setData({ pressedId: id });
    setTimeout(() => {
      wx.navigateTo({ url: path });
      this.setData({ pressedId: '' });
    }, 90);
  },

  onToolRelease() {
    this.setData({ pressedId: '' });
  },
});
