(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const canvas = $('track'), ctx = canvas.getContext('2d');
  let active = false, tracker = null, session = null, firstMotion = null, lastOrientation = null, visibilityLost = false;
  const MAX_RECORDS = 60000;
  function draw() {
    const w = canvas.width, h = canvas.height; ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = '#e1ece9'; ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y < h; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    const points = tracker ? tracker.points : [{x:0,y:0}];
    const extent = Math.max(3, ...points.map(p => Math.max(Math.abs(p.x), Math.abs(p.y))));
    const scale = Math.min(w, h) * 0.40 / extent, coords = p => [w/2 + p.x*scale,h/2 - p.y*scale];
    ctx.strokeStyle = '#147d6d'; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.beginPath();
    points.forEach((p,i) => { const [x,y]=coords(p); if(i===0 || p.gapBefore) ctx.moveTo(x,y); else ctx.lineTo(x,y); }); ctx.stroke();
    const [sx,sy]=coords(points[0]); ctx.fillStyle='#147d6d'; ctx.beginPath(); ctx.arc(sx,sy,7,0,Math.PI*2); ctx.fill();
    const [ex,ey]=coords(points[points.length-1]); ctx.fillStyle='#d58538'; ctx.beginPath(); ctx.arc(ex,ey,7,0,Math.PI*2); ctx.fill();
  }
  function saveEvent(event) { if (session && session.events.length < MAX_RECORDS) session.events.push(event); else if (active) stop('达到记录上限，已停止，请导出数据。'); }
  function orientation(e) {
    if (!active) return;
    const value = typeof e.webkitCompassHeading === 'number' ? e.webkitCompassHeading : (typeof e.alpha === 'number' ? e.alpha : null);
    if (value !== null && Number.isFinite(value)) { lastOrientation = { value, time: performance.now(), source: typeof e.webkitCompassHeading === 'number' ? 'webkitCompassHeading' : 'alpha_relative_unverified' }; $('heading').textContent = lastOrientation.source === 'webkitCompassHeading' ? '可用*' : '相对值*'; }
  }
  function motion(e) {
    if (!active) return;
    const a=e.accelerationIncludingGravity, t=performance.now();
    if (!a || ![a.x,a.y,a.z].every(Number.isFinite)) return;
    if (firstMotion === null) firstMotion=t;
    const magnitude=Math.hypot(a.x,a.y,a.z), heading=lastOrientation && t-lastOrientation.time < 1000 ? lastOrientation.value : null;
    tracker.update(t,magnitude,heading);
    saveEvent({type:'motion',elapsedMs:Math.round(t-session.startMonotonic),accelerationIncludingGravity:{x:a.x,y:a.y,z:a.z},heading,headingSource:heading === null ? null : lastOrientation.source});
    session.samples++; $('samples').textContent=session.samples; $('steps').textContent=tracker.steps;
    const seconds=(t-firstMotion)/1000; $('rate').textContent=seconds>0.5 ? (session.samples/seconds).toFixed(1)+' Hz' : '计算中';
    $('trackNote').textContent=heading === null ? '方向暂不可用：继续计步，但不绘制该步轨迹。' : '*方向未经校准；绿色为起点，橙色为当前估计点。';
    draw();
  }
  function stop(message) {
    if (!active) return;
    active=false; window.removeEventListener('devicemotion',motion); window.removeEventListener('deviceorientation',orientation);
    session.endedAt=new Date().toISOString(); session.steps=tracker.steps; session.points=tracker.points;
    $('start').disabled=false; $('stop').disabled=true; $('export').disabled=false; $('stride').disabled=false; $('status').textContent=message || '已停止。可以下载实验数据。';
  }
  $('start').addEventListener('click', async () => {
    if (active) return;
    if (!window.isSecureContext) { $('status').textContent='请通过 HTTPS 在 Safari 打开此页面。'; return; }
    const stride=Number($('stride').value);
    try { tracker=RouteBackEngine.createTracker(stride); } catch(error) { $('status').textContent=error.message; return; }
    if (!('DeviceMotionEvent' in window)) { $('status').textContent='此浏览器不支持运动数据。'; return; }
    try {
      const requests = [];
      if (typeof DeviceMotionEvent.requestPermission === 'function') requests.push(DeviceMotionEvent.requestPermission());
      if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') requests.push(DeviceOrientationEvent.requestPermission());
      const decisions = await Promise.all(requests);
      if (decisions.some(value => value !== 'granted')) { $('status').textContent='运动或方向权限未获允许，请检查 Safari 设置。'; return; }
    } catch(error) { $('status').textContent='授权失败：'+error.message; return; }
    session={schemaVersion:'web-demo-0.1',startedAt:new Date().toISOString(),startMonotonic:performance.now(),strideMeters:stride,userAgent:navigator.userAgent,samples:0,events:[],limitations:['foreground_only','estimated_steps','unverified_heading','no_barometer']};
    firstMotion=null; lastOrientation=null; visibilityLost=false; active=true; $('samples').textContent='0'; $('steps').textContent='0'; $('rate').textContent='—'; $('heading').textContent='等待';
    window.addEventListener('devicemotion',motion); window.addEventListener('deviceorientation',orientation);
    $('start').disabled=true; $('stop').disabled=false; $('export').disabled=true; $('stride').disabled=true; $('status').textContent='正在等待运动数据；请轻轻移动手机。'; draw();
    setTimeout(() => { if(active && session.samples===0) $('status').textContent='尚未收到运动数据。请确认 Safari 权限、HTTPS 和手机系统设置。'; }, 5000);
  });
  $('stop').addEventListener('click',()=>stop());
  document.addEventListener('visibilitychange',()=>{ if(active && document.hidden && !visibilityLost) { visibilityLost=true; saveEvent({type:'visibility_hidden',elapsedMs:Math.round(performance.now()-session.startMonotonic)}); stop('页面进入后台或屏幕锁定，记录已停止；请导出并重新采集。'); } });
  $('export').addEventListener('click',()=>{ if(!session || active)return; const blob=new Blob([JSON.stringify(session,null,2)],{type:'application/json'}); const url=URL.createObjectURL(blob), a=document.createElement('a'); a.href=url; a.download='routeback-web-'+session.startedAt.replace(/[:.]/g,'-')+'.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),1000); });
  draw();
})();
