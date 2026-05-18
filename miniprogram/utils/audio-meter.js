function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/**
 * 将PCM音频帧数据转换为分贝（dB）值
 * 计算流程：
 *   1. 将frameBuffer转为DataView（支持ArrayBuffer或TypedArray）
 *   2. 遍历所有采样点，读取16位PCM采样值并归一化到[-1, 1]
 *   3. 计算平方和（sumSquares）
 *   4. 计算RMS（均方根）：sqrt(sumSquares / sampleCount)
 *   5. 转换为dBFS：20 * log10(rms)
 *   6. 加上90让数值为正（dBFS范围约为-90到0，偏移后变为0-90）
 * @param {ArrayBuffer|TypedArray} frameBuffer - PCM音频数据（16位有符号，小端）
 * @returns {number} 分贝值（0-120范围）
 */
function pcmFrameToDb(frameBuffer) {
  if (!frameBuffer) {
    return 0;
  }

  let view;
  if (frameBuffer instanceof ArrayBuffer) {
    view = new DataView(frameBuffer);
  } else if (ArrayBuffer.isView(frameBuffer)) {
    // 支持TypedArray（如Int16Array）—— 需要正确的byteOffset和byteLength
    view = new DataView(
      frameBuffer.buffer,
      frameBuffer.byteOffset,
      frameBuffer.byteLength,
    );
  } else {
    return 0;
  }

  const sampleCount = Math.floor(view.byteLength / 2);
  if (!sampleCount) {
    return 0;
  }

  let sumSquares = 0;
  for (let i = 0; i < sampleCount; i += 1) {
    // 读取16位有符号PCM采样值，归一化到[-1, 1]范围
    const sample = view.getInt16(i * 2, true) / 32768;
    sumSquares += sample * sample;
  }

  // 计算RMS（均方根）
  const rms = Math.sqrt(sumSquares / sampleCount);
  if (!rms) {
    return 0;
  }

  // 转换为dBFS，然后加90让数值为正
  const dbfs = 20 * Math.log10(rms);
  // 限制输出范围在0-120之间
  return Math.round(clamp(dbfs + 90, 0, 120));
}

function getDecibelRemark(db) {
  if (db < 30) {
    return '极安静，适合收声。';
  }
  if (db < 50) {
    return '环境较稳，适合录音。';
  }
  if (db < 60) {
    return '有背景声，建议再确认。';
  }
  return '噪音偏大，不太适合录制。';
}

module.exports = {
  pcmFrameToDb,
  getDecibelRemark,
};
