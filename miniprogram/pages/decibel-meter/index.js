const { pcmFrameToDb, getDecibelRemark } = require('../../utils/audio-meter');

Page({
  data: {
    statusBarHeight: 0,
    dB: 0,
    remark: '等待开始监测。',
    listening: false,
    meterLevel: 0,
    permissionDenied: false,
  },

  onLoad() {
    const app = getApp();
    this.setData({
      statusBarHeight: app.globalData.statusBarHeight || 0,
    });
  },

  onReady() {
    this.setupRecorder();
  },

  onUnload() {
    this.teardownRecorder();
  },

  onHide() {
    this.teardownRecorder();
  },

  setupRecorder() {
    if (this._recorder) {
      return;
    }

    const recorder = wx.getRecorderManager();
    this._recorder = recorder;

    recorder.onFrameRecorded((res) => {
      const dB = pcmFrameToDb(res.frameBuffer);
      this.setData({
        dB,
        remark: getDecibelRemark(dB),
        meterLevel: Math.min(100, Math.max(0, dB)),
      });
    });

    recorder.onError(() => {
      this.setData({
        listening: false,
        permissionDenied: true,
        remark: '未拿到录音权限或设备不支持。',
      });
    });

    wx.authorize({
      scope: 'scope.record',
      success: () => this.startMeter(),
      fail: () => {
        this.setData({
          permissionDenied: true,
          listening: false,
          remark: '需要麦克风权限才能查看分贝。',
        });
      },
    });
  },

  startMeter() {
    if (!this._recorder) {
      return;
    }

    try {
      this._recorder.start({
        duration: 600000,
        format: 'PCM',
        sampleRate: 16000,
        numberOfChannels: 1,
        encodeBitRate: 16000,
        frameSize: 50,  // 降低采集频率从10ms到50ms，减少性能消耗
      });
      this.setData({
        listening: true,
        permissionDenied: false,
        remark: '正在本地监听环境音量。',
      });
    } catch (err) {
      console.error('启动分贝监测失败：', err);
      this.setData({
        listening: false,
        permissionDenied: true,
        remark: '当前机型暂不支持实时监听。',
      });
    }
  },

  teardownRecorder() {
    if (this._recorder) {
      try {
        this._recorder.stop();
      } catch (err) {}
      this._recorder = null;
    }
  },

  restartMeter() {
    this.teardownRecorder();
    this.setupRecorder();
  },
});
