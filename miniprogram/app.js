App({
  onLaunch() {
    this.globalData = {
      statusBarHeight: 0,
    };
    try {
      const info = wx.getSystemInfoSync();
      this.globalData.statusBarHeight = info.statusBarHeight || 0;
    } catch (err) {
      this.globalData.statusBarHeight = 0;
    }
  },
});
