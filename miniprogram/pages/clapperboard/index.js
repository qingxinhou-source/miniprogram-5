const { playClap, cleanupAudioFiles } = require('../../utils/audio');

const SOUND_OPTIONS = [
  { key: 'classic', name: '拟真打板' },
  { key: 'sharp', name: '清脆击中' },
  { key: 'deep', name: '低频重击' },
  { key: 'beep', name: '电子提示' },
];

// 加速度传感器触发阈值常量
const MOTION_MAGNITUDE_THRESHOLD = 2.45;  // 加速度合量阈值，超过此值判定为打板动作
const MOTION_DELTA_THRESHOLD = 1.28;      // 加速度变化量阈值， sudden movement 判定
const MOTION_COOLDOWN_MS = 950;           // 打板动作冷却时间（毫秒），防止重复触发
const CLOCK_UPDATE_INTERVAL_MS = 200;     // 时钟更新间隔（毫秒）
const FLASH_DURATION_MS = 100;             // 打板闪光持续时间（毫秒）

function pad(value, size = 2) {
  return String(value).padStart(size, '0');
}

function formatTimestamp(date = new Date()) {
  return {
    timestampDate: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    timestampTime: `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`,
    timestampMs: pad(date.getMilliseconds(), 3),
  };
}

Page({
  data: {
    statusBarHeight: 0,
    screenMode: 'portrait',
    scene: 1,
    take: 1,
    flash: false,
    flashKey: 0,
    soundEnabled: true,
    gestureEnabled: true,
    gestureStatus: '动作打板已开启',
    soundKey: 'classic',
    soundName: SOUND_OPTIONS[0].name,
    soundOptions: SOUND_OPTIONS,
    timestampDate: '',
    timestampTime: '',
    timestampMs: '000',
    lastHitTime: '--:--:--.---',
  },

  onLoad() {
    const app = getApp();
    this.setData({
      statusBarHeight: app.globalData.statusBarHeight || 0,
      ...formatTimestamp(),
    });
    this.applyPageOrientation('portrait');
    this.startClock();
    this.startMotionClap();
  },

  onUnload() {
    this.stopClock();
    this.stopMotionClap();
    this.removeMotionHandler();
    this.applyPageOrientation('portrait');
    if (this._flashTimer) {
      clearTimeout(this._flashTimer);
      this._flashTimer = null;
    }
    // 清理生成的临时音频文件，释放存储空间
    try {
      cleanupAudioFiles();
    } catch (err) {
      console.warn('清理音频文件失败：', err);
    }
  },

  onHide() {
    this.stopClock();
    this.stopMotionClap();
    this.applyPageOrientation('portrait');
    if (this._flashTimer) {
      clearTimeout(this._flashTimer);
      this._flashTimer = null;
    }
  },

  onShow() {
    this.applyPageOrientation(this.data.screenMode);
    this.startClock();
    this.startMotionClap();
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

  startClock() {
    this.stopClock();
    this.setData(formatTimestamp());
    // 每200ms更新一次时间戳显示
    this._clockTimer = setInterval(() => {
      this.setData(formatTimestamp());
    }, CLOCK_UPDATE_INTERVAL_MS);
  },

  stopClock() {
    if (this._clockTimer) {
      clearInterval(this._clockTimer);
      this._clockTimer = null;
    }
  },

  tapFeedback() {
    if (wx.vibrateShort) {
      wx.vibrateShort({ type: 'light' });
    }
  },

  setScreenMode(e) {
    const screenMode = e.currentTarget.dataset.mode || 'portrait';
    this.tapFeedback();
    this.setData({ screenMode }, () => {
      this.applyPageOrientation(screenMode);
    });
  },

  startMotionClap() {
    if (!this.data.gestureEnabled || this._motionStarted || !wx.startAccelerometer) {
      return;
    }

    this._motionStarted = true;
    this._lastMotionMagnitude = 0;
    wx.startAccelerometer({
      interval: 'game',
      success: () => {
        this.setData({ gestureStatus: '挥动手机即可打板' });
      },
      fail: () => {
        this._motionStarted = false;
        this.setData({ gestureStatus: '当前设备不支持动作打板' });
      },
    });

    if (wx.onAccelerometerChange && !this._motionHandler) {
      this._motionHandler = (res) => {
        this.handleMotionChange(res);
      };
      wx.onAccelerometerChange(this._motionHandler);
    }
  },

  stopMotionClap() {
    this._motionStarted = false;
    this._lastMotionMagnitude = 0;
    if (wx.stopAccelerometer) {
      wx.stopAccelerometer();
    }
  },

  removeMotionHandler() {
    if (this._motionHandler && wx.offAccelerometerChange) {
      wx.offAccelerometerChange(this._motionHandler);
    }
    this._motionHandler = null;
  },

  handleMotionChange(res) {
    if (!this.data.gestureEnabled || this.data.flash) {
      return;
    }

    const x = Number(res.x) || 0;
    const y = Number(res.y) || 0;
    const z = Number(res.z) || 0;
    const magnitude = Math.sqrt(x * x + y * y + z * z);
    const previous = this._lastMotionMagnitude || magnitude;
    const delta = Math.abs(magnitude - previous);
    this._lastMotionMagnitude = magnitude;

    const now = Date.now();
    // 防抖：在冷却时间内忽略新的打板动作
    if (now - (this._lastMotionClapAt || 0) < MOTION_COOLDOWN_MS) {
      return;
    }

    // 触发条件：加速度合量超过阈值 或 加速度变化量超过阈值
    if (magnitude > MOTION_MAGNITUDE_THRESHOLD || delta > MOTION_DELTA_THRESHOLD) {
      this._lastMotionClapAt = now;
      this.tapBoard('motion');
    }
  },

  incScene() {
    this.tapFeedback();
    this.setData({ scene: this.data.scene + 1 });
  },

  decScene() {
    this.tapFeedback();
    this.setData({ scene: Math.max(1, this.data.scene - 1) });
  },

  incTake() {
    this.tapFeedback();
    this.setData({ take: this.data.take + 1 });
  },

  decTake() {
    this.tapFeedback();
    this.setData({ take: Math.max(1, this.data.take - 1) });
  },

  toggleSound(e) {
    this.tapFeedback();
    this.setData({ soundEnabled: !!e.detail.value });
  },

  toggleGesture(e) {
    const gestureEnabled = !!e.detail.value;
    this.tapFeedback();
    this.setData({
      gestureEnabled,
      gestureStatus: gestureEnabled ? '挥动手机即可打板' : '动作打板已关闭',
    }, () => {
      if (gestureEnabled) {
        this.startMotionClap();
      } else {
        this.stopMotionClap();
      }
    });
  },

  selectSound(e) {
    const soundKey = e.currentTarget.dataset.sound || 'classic';
    const selected = SOUND_OPTIONS.find((item) => item.key === soundKey) || SOUND_OPTIONS[0];
    this.tapFeedback();
    this.setData({
      soundKey,
      soundName: selected.name,
    });
    if (this.data.soundEnabled) {
      playClap(soundKey);
    }
  },

  tapBoard(source) {
    const timestamp = formatTimestamp();
    if (source !== 'motion') {
      this._lastMotionClapAt = Date.now();
    }
    if (wx.vibrateLong) {
      wx.vibrateLong();
    }
    if (this.data.soundEnabled) {
      playClap(this.data.soundKey);
    }

    if (this._flashTimer) {
      clearTimeout(this._flashTimer);
    }

    const nextKey = this.data.flashKey + 1;
    this.setData({
      ...timestamp,
      flash: true,
      flashKey: nextKey,
      lastHitTime: `${timestamp.timestampTime}.${timestamp.timestampMs}`,
    });

    // 闪光效果持续100ms后消失
    this._flashTimer = setTimeout(() => {
      this.setData({ flash: false });
      this._flashTimer = null;
    }, FLASH_DURATION_MS);
  },
});
