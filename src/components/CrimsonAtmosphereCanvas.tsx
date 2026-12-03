import { useEffect, useRef, useState } from 'react';
import { speechBus } from '../audio/speechReactiveBus';

const VERT_SRC = `#version 300 es
void main() {
  float x = -1.0 + float((gl_VertexID & 1) << 2);
  float y = -1.0 + float((gl_VertexID & 2) << 1);
  gl_Position = vec4(x, y, 0.0, 1.0);
}`;

// Smooth gradient dithering & soft top/bottom perimeter feather -> ZERO visible border seam at Hero bottom rule!
const FRAG_SRC = `#version 300 es
precision highp float;
out vec4 fragColor;

uniform vec2 uRes;
uniform float uTime;
uniform float uEnergy;

float waveMist(vec2 p, float t) {
  vec2 q = vec2(
    sin(p.x * 1.4 + t * 0.18 + cos(p.y * 1.1 - t * 0.14)),
    cos(p.y * 1.6 - t * 0.15 + sin(p.x * 1.2 + t * 0.11))
  );
  float d = dot(q, vec2(0.7, 0.55));
  return 0.5 + 0.5 * sin(d * 2.2 + p.x * 0.8 - p.y * 0.6);
}

void main() {
  vec2 uv = gl_FragCoord.xy / max(vec2(1.0), uRes);
  float aspect = uRes.x / max(1.0, uRes.y);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

  float m1 = waveMist(p * 1.25, uTime);
  float m2 = waveMist(p * 2.1 + vec2(1.7, -0.9), uTime * 0.72);
  float fog = clamp(m1 * 0.62 + m2 * 0.38, 0.0, 1.0);

  float spot = exp(-dot(p - vec2(0.28, 0.03), p - vec2(0.28, 0.03)) * 2.4);
  float verticalSoft = smoothstep(0.0, 0.28, uv.y) * smoothstep(1.0, 0.68, uv.y);
  float radialSoft = 1.0 - smoothstep(0.32, 0.98, length(p * vec2(0.76, 1.05)));
  float density = fog * (0.22 + 0.78 * spot) * verticalSoft * radialSoft * (0.85 + 0.45 * uEnergy);

  vec3 pitchVoid = vec3(0.0196, 0.0196, 0.0235);
  vec3 oxbloodDeep = vec3(0.141, 0.016, 0.024);
  vec3 crimsonCore = vec3(0.353, 0.024, 0.024);

  vec3 col = mix(pitchVoid, oxbloodDeep, smoothstep(0.05, 0.48, density));
  col = mix(col, crimsonCore, smoothstep(0.45, 0.94, density));

  // Micro temporal noise dither removes 8-bit band quantization in dark gradients!
  float dither = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  fragColor = vec4(max(pitchVoid, col + dither), 1.0);
}`;

interface GLState {
  vs: WebGLShader;
  fs: WebGLShader;
  prog: WebGLProgram;
  vao: WebGLVertexArrayObject;
  uRes: WebGLUniformLocation | null;
  uTime: WebGLUniformLocation | null;
  uEnergy: WebGLUniformLocation | null;
}

export function CrimsonAtmosphereCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [fallbackCss, setFallbackCss] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const motionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = motionMq.matches;

    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'default',
    });

    if (!gl) {
      setFallbackCss(true);
      return;
    }

    const compileShader = (type: number, src: string): WebGLShader | null => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const initGL = (): GLState | null => {
      const vs = compileShader(gl.VERTEX_SHADER, VERT_SRC);
      if (!vs) return null;
      const fs = compileShader(gl.FRAGMENT_SHADER, FRAG_SRC);
      if (!fs) {
        gl.deleteShader(vs);
        return null;
      }
      const prog = gl.createProgram();
      if (!prog) {
        gl.deleteShader(vs);
        gl.deleteShader(fs);
        return null;
      }
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        gl.deleteProgram(prog);
        gl.deleteShader(vs);
        gl.deleteShader(fs);
        return null;
      }
      const vao = gl.createVertexArray();
      if (!vao) {
        gl.deleteProgram(prog);
        gl.deleteShader(vs);
        gl.deleteShader(fs);
        return null;
      }
      return {
        vs,
        fs,
        prog,
        vao,
        uRes: gl.getUniformLocation(prog, 'uRes'),
        uTime: gl.getUniformLocation(prog, 'uTime'),
        uEnergy: gl.getUniformLocation(prog, 'uEnergy'),
      };
    };

    const destroyGL = (st: GLState | null) => {
      if (!st) return;
      gl.deleteVertexArray(st.vao);
      gl.deleteProgram(st.prog);
      gl.deleteShader(st.vs);
      gl.deleteShader(st.fs);
    };

    let glState = initGL();
    if (!glState) {
      setFallbackCss(true);
      return;
    }

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect();
      const cw = Math.max(160, rect.width);
      const ch = Math.max(120, rect.height);
      const scale = Math.min(0.5, 960 / cw, 600 / ch);
      const targetW = Math.max(1, Math.floor(cw * scale));
      const targetH = Math.max(1, Math.floor(ch * scale));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    syncSize();
    const ro = new ResizeObserver(() => {
      syncSize();
      if (reducedMotion) renderOnce(2400);
    });
    ro.observe(canvas);

    let inView = true;
    let visible = !document.hidden;
    let lost = false;
    let rafId = 0;

    const renderOnce = (nowMs: number) => {
      if (lost || !glState) return;
      const t = reducedMotion ? 2.4 : (nowMs * 0.001) % 628.3185;
      const energy = reducedMotion ? 0 : speechBus.read().energy;
      gl.useProgram(glState.prog);
      gl.bindVertexArray(glState.vao);
      gl.uniform2f(glState.uRes, canvas.width, canvas.height);
      gl.uniform1f(glState.uTime, t);
      gl.uniform1f(glState.uEnergy, energy);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const stop = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const loop = (nowMs: number) => {
      rafId = 0;
      if (!inView || !visible || lost || reducedMotion || !glState) return;
      renderOnce(nowMs);
      rafId = requestAnimationFrame(loop);
    };

    const kick = () => {
      if (!glState) return;
      if (reducedMotion) {
        stop();
        renderOnce(2400);
        return;
      }
      if (!rafId && inView && visible && !lost) {
        rafId = requestAnimationFrame(loop);
      }
    };

    const io = new IntersectionObserver(
      (entries) => {
        inView = entries[0]?.isIntersecting ?? true;
        if (inView) kick();
        else stop();
      },
      { threshold: 0.02 },
    );
    io.observe(canvas);

    const onVis = () => {
      visible = !document.hidden;
      if (visible) kick();
      else stop();
    };
    document.addEventListener('visibilitychange', onVis);

    const onMotion = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      kick();
    };
    motionMq.addEventListener('change', onMotion);

    const onLost = (e: Event) => {
      e.preventDefault();
      lost = true;
      stop();
      glState = null;
      setFallbackCss(true);
    };
    const onRestored = () => {
      lost = false;
      glState = initGL();
      if (!glState) {
        setFallbackCss(true);
        return;
      }
      syncSize();
      setFallbackCss(false);
      kick();
    };
    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onRestored);

    kick();

    return () => {
      stop();
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      motionMq.removeEventListener('change', onMotion);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      destroyGL(glState);
    };
  }, []);

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      />
      {fallbackCss && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_68%_45%,rgba(90,6,6,0.52),rgba(36,4,6,0.58)_40%,#050506_82%)]"
        />
      )}
    </>
  );
}
