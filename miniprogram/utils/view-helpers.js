function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function requestFrame(callback) {
  if (typeof requestAnimationFrame === 'function') {
    return requestAnimationFrame(callback);
  }
  return setTimeout(() => callback(Date.now()), 16);
}

function cancelFrame(id) {
  if (typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(id);
    return;
  }
  clearTimeout(id);
}

module.exports = {
  clamp,
  requestFrame,
  cancelFrame,
};
