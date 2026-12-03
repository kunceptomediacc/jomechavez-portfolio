/* Hero background: a live "liquid satin" surface drawn by a WebGL shader.
   Slow folds of pearl-white silk; the light follows the cursor, so highlights slide toward it,
   and the surface swells and ripples under the pointer with a faint orange glint.
   Renders at reduced resolution, pauses when the hero is off screen or the tab is hidden,
   draws one still frame for reduced-motion users, and leaves the plain paper if WebGL is missing. */
(() => {
  "use strict";

  const RENDER_SCALE = 0.6;        // fraction of CSS pixels rendered (the surface is soft, so this is invisible)
  const MAX_DPR = 1.5;
  const MOUSE_EASE = 0.06;         // how quickly the light catches up with the cursor
  const HOVER_EASE = 0.04;         // how quickly the swell grows / settles
  const IDLE_ORBIT_SPEED = 0.00015; // touch / no pointer: the light drifts on its own

  const VERT = `
    attribute vec2 aPos;
    void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
  `;

  const FRAG = `
    precision highp float;
    uniform vec2 uRes;
    uniform float uTime;
    uniform vec2 uMouse;   // 0..1, y up
    uniform float uHover;  // 0..1, cursor over the hero

    const vec3 PAPER  = vec3(0.925, 0.922, 0.902);
    const vec3 SHADE  = vec3(0.70, 0.685, 0.65);
    const vec3 ACCENT = vec3(0.918, 0.353, 0.122);

    vec2 toSpace(vec2 uv) { return (uv - 0.5) * vec2(uRes.x / uRes.y, 1.0) * 2.6; }

    float height(vec2 p, vec2 m) {
      float t = uTime * 0.07;
      vec2 q = p + 0.45 * vec2(sin(p.y * 1.4 + t * 3.0), cos(p.x * 1.1 - t * 2.3));
      q += 0.25 * vec2(sin(q.y * 2.3 - t * 1.7), cos(q.x * 2.0 + t * 2.1));
      float v = sin(q.x * 1.9 + t * 4.0) * 0.55
              + sin(q.y * 2.7 - t * 3.0) * 0.35
              + sin((q.x + q.y) * 1.3 + t * 2.0) * 0.45;
      float r = length(p - m);
      v += uHover * (0.55 * exp(-r * r * 2.2) + 0.06 * sin(r * 13.0 - uTime * 2.6) * exp(-r * 2.2));
      return v;
    }

    void main() {
      vec2 uv = gl_FragCoord.xy / uRes;
      vec2 p = toSpace(uv);
      vec2 m = toSpace(uMouse);

      float e = 0.01;
      float h = height(p, m);
      vec3 n = normalize(vec3(height(p - vec2(e, 0.0), m) - height(p + vec2(e, 0.0), m),
                              height(p - vec2(0.0, e), m) - height(p + vec2(0.0, e), m),
                              e * 9.0));

      vec3 L = normalize(vec3((m - p) * 0.55, 1.0));     // light hangs over the cursor
      vec3 V = vec3(0.0, 0.0, 1.0);
      float diff = clamp(dot(n, L), 0.0, 1.0);
      float rv = clamp(dot(reflect(-L, n), V), 0.0, 1.0);
      float spec = pow(rv, 38.0);
      float glint = pow(rv, 160.0);       // tight mirror-like hotspot
      float sheen = pow(rv, 6.0);
      float fres = pow(1.0 - clamp(n.z, 0.0, 1.0), 2.0);

      vec3 col = mix(SHADE, PAPER, smoothstep(0.35, 1.0, diff));
      vec3 pearl = 0.5 + 0.5 * cos(6.2832 * (n.x * 0.9 + n.y * 0.6 + h * 0.12 + vec3(0.0, 0.33, 0.67)));
      col = mix(col, col * (0.82 + 0.36 * pearl), 0.6 * fres + 0.16);
      col += vec3(1.0) * (spec * 0.75 + glint * 0.9 + sheen * 0.18);

      float near = exp(-dot(p - m, p - m) * 1.6);
      col = mix(col, ACCENT, clamp((spec * 0.45 + glint * 0.6) * near * (0.4 + 0.6 * uHover), 0.0, 0.6));

      // keep the edges calm and the centre readable
      float vign = smoothstep(1.25, 0.25, length((uv - 0.5) * vec2(1.1, 1.4)));
      col = mix(PAPER, col, 0.7 + 0.3 * vign);
      gl_FragColor = vec4(col, 1.0);
    }
  `;

  function compile(gl, type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s);
      gl.deleteShader(s);
      throw new Error(`shine: shader failed to compile: ${log}`);
    }
    return s;
  }

  function createProgram(gl) {
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(`shine: program failed to link: ${gl.getProgramInfoLog(prog)}`);
    }
    return prog;
  }

  function start() {
    const canvas = document.querySelector("[data-shine]");
    const hero = canvas && canvas.closest(".hero");
    if (!canvas || !hero) return;
    const gl = canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
    if (!gl) return;   // no WebGL: the paper background stays

    let prog;
    try { prog = createProgram(gl); } catch (err) {
      console.warn(err.message);   // eslint-disable-line no-console
      return;
    }
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(prog, "aPos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    const u = {
      res: gl.getUniformLocation(prog, "uRes"),
      time: gl.getUniformLocation(prog, "uTime"),
      mouse: gl.getUniformLocation(prog, "uMouse"),
      hover: gl.getUniformLocation(prog, "uHover"),
    };

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const target = { x: 0.62, y: 0.6, hover: 0 };
    const now = { x: target.x, y: target.y, hover: 0 };
    let pointerSeen = false;

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR) * RENDER_SCALE;
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w; canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    }

    function draw(ms) {
      if (!pointerSeen) {   // no mouse yet (or a touch screen): let the light drift slowly
        const a = ms * IDLE_ORBIT_SPEED;
        target.x = 0.5 + Math.cos(a) * 0.22;
        target.y = 0.55 + Math.sin(a * 1.3) * 0.18;
      }
      now.x += (target.x - now.x) * MOUSE_EASE;
      now.y += (target.y - now.y) * MOUSE_EASE;
      now.hover += (target.hover - now.hover) * HOVER_EASE;
      gl.uniform2f(u.res, canvas.width, canvas.height);
      gl.uniform1f(u.time, ms / 1000);
      gl.uniform2f(u.mouse, now.x, now.y);
      gl.uniform1f(u.hover, now.hover);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    resize();
    new ResizeObserver(() => { resize(); if (reduced) draw(0); }).observe(canvas);
    if (reduced) { draw(0); return; }

    window.addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch") return;
      const r = canvas.getBoundingClientRect();
      pointerSeen = true;
      target.x = (e.clientX - r.left) / r.width;
      target.y = 1 - (e.clientY - r.top) / r.height;
      target.hover = e.clientY >= r.top && e.clientY <= r.bottom ? 1 : 0;
    }, { passive: true });
    document.addEventListener("pointerleave", () => { target.hover = 0; });

    let raf = 0;
    let onScreen = true;
    const loop = (ms) => { draw(ms); raf = requestAnimationFrame(loop); };
    const run = () => {
      const want = onScreen && !document.hidden;
      if (want && !raf) raf = requestAnimationFrame(loop);
      if (!want && raf) { cancelAnimationFrame(raf); raf = 0; }
    };
    new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; run(); }).observe(hero);
    document.addEventListener("visibilitychange", run);
    run();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
