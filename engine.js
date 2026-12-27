(function (root) {
  'use strict';
  function createTracker(stride) {
    if (!Number.isFinite(stride) || stride < 0.2 || stride > 1.5) throw new Error('步长需在 0.2 至 1.5 米之间。');
    let filtered = null, above = false, lastStep = -Infinity, steps = 0, x = 0, y = 0, originHeading = null, headingGap = false;
    const points = [{ x: 0, y: 0 }];
    return {
      update(timestamp, magnitude, heading) {
        if (!Number.isFinite(timestamp) || !Number.isFinite(magnitude)) return false;
        if (filtered === null) { filtered = magnitude; return false; }
        filtered = 0.8 * filtered + 0.2 * magnitude;
        const signal = magnitude - filtered;
        if (signal < 0.3) above = false;
        if (signal > 1.2 && !above && timestamp - lastStep >= 350) {
          above = true; lastStep = timestamp; steps++;
          if (Number.isFinite(heading)) {
            if (originHeading === null) originHeading = heading;
            const radians = (heading - originHeading) * Math.PI / 180;
            x += stride * Math.sin(radians); y += stride * Math.cos(radians);
            points.push({ x, y, gapBefore: headingGap }); headingGap = false;
          } else headingGap = true;
          return true;
        }
        return false;
      },
      get steps() { return steps; },
      get points() { return points.slice(); }
    };
  }
  root.RouteBackEngine = { createTracker };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.RouteBackEngine;
})(typeof globalThis !== 'undefined' ? globalThis : this);
