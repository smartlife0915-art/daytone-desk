const canvas = document.getElementById("orbit");
const ctx = canvas.getContext("2d");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const tau = Math.PI * 2;
let width=0, height=0, frame=0, lastPaint=0, visible=true, elapsed=0;
function draw(time) {
  if (!ctx || !width || !height) return;
  ctx.clearRect(0, 0, width, height);
  const scale = Math.min(width, height) * .408;
  const phase = time * .00013;
  const tilt = .37 + .06 * Math.sin(phase * .39);
  const angle = -.75 + .08 * Math.sin(phase * .28);
  const cosA = Math.cos(angle), sinA = Math.sin(angle);
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.scale(scale, scale);
  const glow = ctx.createRadialGradient(0, 0, .56, 0, 0, 1.08);
  glow.addColorStop(0, "#ffffff00");
  glow.addColorStop(.83, "#b5dce91f");
  glow.addColorStop(1, "#ffffff00");
  ctx.fillStyle = glow;
  ctx.fillRect(-1.1, -1.1, 2.2, 2.2);

  // The inner scale marks the final sixty minutes before the next action.
  const remaining = Math.min(60, Number(canvas.dataset.focusMarks ?? canvas.dataset.minutes) || 0);
  for (let i = 0; i < 60; i++) {
    const a = -Math.PI / 2 + tau * i / 60;
    const inner = i % 5 === 0 ? .567 : .588;
    ctx.lineWidth = i % 5 === 0 ? .008 : .004;
    ctx.strokeStyle = i < remaining ? "#c2edffe0" : "#c7d2d34b";
    ctx.beginPath();
    ctx.moveTo(inner * Math.cos(a), inner * Math.sin(a));
    ctx.lineTo(.616 * Math.cos(a), .616 * Math.sin(a));
    ctx.stroke();
  }
  // A shallow tilt keeps the dial legible throughout the mesh's rotation.
  function surface(u, v) {
    const twist = v + .9 * Math.sin(2 * u + phase);
    const r = .934 + .115 * Math.cos(twist);
    const x = r * Math.cos(u);
    const y = r * Math.sin(u) * Math.cos(tilt) - .20 * Math.sin(twist) * Math.sin(tilt);
    return [x * cosA - y * sinA, x * sinA + y * cosA];
  }
  function trace(u0, u1, v0, v1, steps) {
    ctx.beginPath();
    for (let k = 0; k <= steps; k++) {
      const f = k / steps;
      const [x, y] = surface(u0 + (u1 - u0) * f, v0 + (v1 - v0) * f);
      if (k) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.stroke();
  }
  for (let band = 0; band < 24; band++) {
    const v = tau * band / 24;
    ctx.lineWidth = band % 6 === 0 ? .008 : .004;
    for (let segment = 0; segment < 12; segment++) {
      const u = tau * segment / 12;
      const light = .34 + .52 * Math.pow(Math.abs(Math.cos(u - phase * .28 + v * .3)), 5);
      ctx.strokeStyle = "rgba(248,249,244," + light + ")";
      trace(u, u + tau / 12, v, v, 7);
    }
  }
  ctx.lineWidth = .0033;
  ctx.strokeStyle = "#e3e4df85";
  for (let lane = 0; lane < 80; lane++) {
    const u = tau * lane / 80;
    trace(u, u, 0, tau, 24);
  }
  // A fine grain follows the moving surface so the rim reads as a physical material.
  ctx.fillStyle = "rgba(193,225,235,.68)";
  for (let i=0; i<900; i++) {
    const u=tau*i/900, v=i*2.39996323;
    const [x,y]=surface(u,v);
    ctx.fillRect(x,y,.006,.006);
  }
  for (let j = 0; j < 2; j++) {
    const [x,y] = surface(phase * .19 + j * Math.PI + .55, .3);
    const shine = ctx.createRadialGradient(x,y,0,x,y,.085);
    shine.addColorStop(0,"#fff"); shine.addColorStop(.16,"#ffffffcc"); shine.addColorStop(1,"#ffffff00");
    ctx.fillStyle = shine; ctx.fillRect(x-.085,y-.085,.17,.17);
  }
  ctx.restore();
}
function run(now){frame=0;if(document.hidden||!visible||reduced.matches)return;
  if(!lastPaint||now-lastPaint>48){elapsed+=lastPaint?Math.min(now-lastPaint,100):0;draw(elapsed);lastPaint=now}
  frame=requestAnimationFrame(run)
}
function resume(){cancelAnimationFrame(frame);lastPaint=0;draw(elapsed);if(visible&&!document.hidden&&!reduced.matches&&ctx)frame=requestAnimationFrame(run)}
new ResizeObserver(()=>{const r=canvas.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,2);width=r.width;height=r.height;canvas.width=Math.max(1,Math.round(width*d));canvas.height=Math.max(1,Math.round(height*d));ctx?.setTransform(d,0,0,d,0,0);resume()}).observe(canvas);
new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;resume()}).observe(canvas);
document.addEventListener("visibilitychange",resume);reduced.addEventListener("change",resume);


canvas.addEventListener("countdownchange",()=>{if(reduced.matches && visible && !document.hidden)draw(elapsed)});
