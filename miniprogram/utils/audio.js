const audioPaths = {};
let audioContext = null;

function writeString(view, offset, value) {
  for (let i = 0; i < value.length; i += 1) {
    view.setUint8(offset + i, value.charCodeAt(i));
  }
}

/**
 * 生成打板音效的WAV音频Buffer（纯算法合成，无需音频文件）
 * 
 * WAV文件格式（44字节头部 + PCM数据）：
 *   字节0-3：   "RIFF" 标记
 *   字节4-7：   文件总大小 - 8
 *   字节8-11：  "WAVE" 格式标记
 *   字节12-15： "fmt " 块标记
 *   字节16-19： fmt块大小（16表示PCM）
 *   字节20-21： 音频格式（1=PCM）
 *   字节22-23： 声道数（1=单声道）
 *   字节24-27： 采样率（22050Hz）
 *   字节28-31： 字节率（采样率 * 字节数 * 声道数）
 *   字节32-33： 块对齐（声道数 * 字节数）
 *   字节34-35： 位深度（16位）
 *   字节36-39： "data" 数据块标记
 *   字节40-43： 数据块大小
 *   字节44+：   PCM音频采样数据
 * 
 * 音色合成原理（classic预设）：
 *   - firstHit：模拟木板撞击瞬间（高频成分）
 *   - secondHit：模拟撞击后的共鸣（中频成分）
 *   - woodBodyTail：模拟木板自身的共振（低频成分）
 *   - envelope：指数衰减包络，模拟声音的自然衰减
 * 
 * @param {string} preset - 音效预设：'classic' | 'sharp' | 'deep' | 'beep'
 * @returns {ArrayBuffer} WAV格式的音频数据
 */
function createClapWavBuffer(preset = 'classic') {
  const sampleRate = 22050;
  const durationMap = {
    classic: 0.22,
    sharp: 0.1,
    deep: 0.28,
    beep: 0.18,
  };
  const durationSeconds = durationMap[preset] || durationMap.classic;
  const sampleCount = Math.floor(sampleRate * durationSeconds);
  const bytesPerSample = 2;
  const dataSize = sampleCount * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * bytesPerSample, true);
  view.setUint16(32, bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeString(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  function pulse(t, center, width) {
    const x = (t - center) / width;
    return Math.exp(-x * x);
  }

  function woodBody(t, baseFreq, decay) {
    return Math.sin(2 * Math.PI * baseFreq * t) * Math.exp(-t * decay);
  }

  for (let i = 0; i < sampleCount; i += 1) {
    const t = i / sampleRate;
    const envelope = Math.exp(-t * (preset === 'deep' ? 11 : 18));
    let sample = 0;

    if (preset === 'sharp') {
      const snap = pulse(t, 0.001, 0.0016) * (Math.random() * 2 - 1);
      const click = woodBody(t, 980, 42) * 0.4 + woodBody(t, 1680, 58) * 0.25;
      sample = (snap * 0.75 + click) * Math.exp(-t * 42);
    } else if (preset === 'deep') {
      const body = woodBody(t, 150, 8) * 0.85 + woodBody(t, 260, 10) * 0.55;
      const crack = pulse(t, 0.002, 0.002) * (Math.random() * 2 - 1) * 0.18;
      sample = (body + crack) * envelope;
    } else if (preset === 'beep') {
      const tone = Math.sin(2 * Math.PI * 880 * t);
      sample = tone * 0.62 * Math.exp(-t * 10);
    } else {
      const firstHit = pulse(t, 0.0015, 0.0018) * (
        woodBody(t, 1250, 34) * 0.5 +
        woodBody(t, 1840, 48) * 0.35 +
        (Math.random() * 2 - 1) * 0.22
      );
      const secondHit = pulse(t, 0.018, 0.0032) * (
        woodBody(t, 760, 24) * 0.72 +
        woodBody(t, 1480, 36) * 0.18
      );
      const woodBodyTail = woodBody(t, 340, 7) * 0.28 + woodBody(t, 520, 12) * 0.12;
      sample = (firstHit + secondHit + woodBodyTail) * envelope;
    }

    const gainMap = {
      classic: 2.4,
      sharp: 1.7,
      deep: 1.5,
      beep: 0.9,
    };
    sample *= gainMap[preset] || gainMap.classic;
    sample = Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + i * 2, sample * 32767, true);
  }

  return buffer;
}

function ensureClapAudioPath(preset = 'classic') {
  const key = preset || 'classic';
  if (audioPaths[key]) {
    return audioPaths[key];
  }

  const fs = wx.getFileSystemManager();
  const targetPath = `${wx.env.USER_DATA_PATH}/nostutter-clap-v2-${key}.wav`;

  try {
    fs.accessSync(targetPath);
    audioPaths[key] = targetPath;
    return audioPaths[key];
  } catch (err) {
    const wavBuffer = createClapWavBuffer(key);
    fs.writeFileSync(targetPath, wavBuffer);
    audioPaths[key] = targetPath;
    return audioPaths[key];
  }
}

function playClap(preset) {
  try {
    if (audioContext) {
      audioContext.destroy();
      audioContext = null;
    }
    audioContext = wx.createInnerAudioContext();
    audioContext.autoplay = false;
    audioContext.src = ensureClapAudioPath(preset);
    audioContext.volume = 1;
    audioContext.onEnded(() => {
      if (audioContext) {
        audioContext.destroy();
        audioContext = null;
      }
    });
    audioContext.onError(() => {
      if (audioContext) {
        audioContext.destroy();
        audioContext = null;
      }
    });
    audioContext.play();
  } catch (err) {}
}

/**
 * 清理生成的临时音频文件，避免占用存储空间
 * 应在适当时机调用（如页面卸载、音频播放完成后）
 */
function cleanupAudioFiles() {
  try {
    const fs = wx.getFileSystemManager();
    const keys = Object.keys(audioPaths);
    keys.forEach((key) => {
      try {
        const path = audioPaths[key];
        fs.unlinkSync(path);
        delete audioPaths[key];
      } catch (e) {
        // 文件可能已被删除，忽略错误
      }
    });
  } catch (err) {
    console.warn('清理音频临时文件失败：', err);
  }
}

module.exports = {
  playClap,
  cleanupAudioFiles,
};
