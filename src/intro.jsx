import { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ChevronRight,
  Snowflake,
  VolumeX,
} from "lucide-react";
import { random } from "./random";

export function Intro({ blocked, onUnlock, onReveal, onFinish }) {
  const canvasRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [closing, setClosing] = useState(false);
  const timers = useRef([]);
  const didClose = useRef(false);
  const closeStartRef = useRef(null);
  const callbacks = useRef(null);
  callbacks.current = { onUnlock, onReveal, onFinish };
  function finish(skip = false) {
    if (didClose.current) return;
    didClose.current = true;
    callbacks.current.onUnlock();
    callbacks.current.onReveal(skip);
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (skip || reduce) {
      callbacks.current.onFinish();
      return;
    }
    closeStartRef.current = performance.now();
    setClosing(true);
    timers.current.push(setTimeout(() => callbacks.current.onFinish(), 1050));
  }
  useEffect(() => {
    const canvas = canvasRef.current,
      context = canvas.getContext("2d");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = 0,
      height = 0,
      scale = 1,
      frame = 0;
    let pointerX = 0,
      pointerY = 0;
    const start = performance.now(),
      rng = random(6196);
    const particles = Array.from({ length: 268 }, () => ({
      x: rng(),
      y: rng(),
      a: rng(),
      speed: 0.15 + rng() * 0.52,
      phase: rng() * Math.PI * 2,
      size: 0.6 + Math.pow(rng(), 5) * 5.2,
      glyph: rng() > 0.87,
      tint: rng() > 0.77,
    }));
    function size() {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      scale = Math.min(1.65, devicePixelRatio);
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      context.setTransform(scale, 0, 0, scale, 0, 0);
      if (reduced) paint(start);
    }
    function paint(now) {
      if (!width || !height) return;
      const time = (now - start) / 1000;
      const closeT =
        closeStartRef.current === null
          ? 0
          : Math.min(1, (now - closeStartRef.current) / 1050);
      const warp = closeT * closeT;
      const cx = width * 0.5;
      const cy = height * 0.5;
      context.globalCompositeOperation = "source-over";
      context.clearRect(0, 0, width, height);
      context.globalCompositeOperation = "lighter";
      if (closeT > 0) {
        const flash = Math.sin(closeT * Math.PI);
        const grad = context.createRadialGradient(
          cx,
          cy,
          8,
          cx,
          cy,
          Math.max(width, height) * (0.28 + closeT * 0.52),
        );
        grad.addColorStop(0, `rgba(218,255,246,${flash * 0.24})`);
        grad.addColorStop(0.45, `rgba(246,204,132,${flash * 0.12})`);
        grad.addColorStop(1, "rgba(0,0,0,0)");
        context.fillStyle = grad;
        context.fillRect(0, 0, width, height);
      }
      for (const p of particles) {
        const baseX =
          p.x * width +
          pointerX * p.a * 20 +
          Math.sin(time * 0.26 + p.phase) * 12;
        const baseY =
          ((p.y + time * p.speed * 0.025) % 1) * height + pointerY * p.a * 14;
        const radial = 1 + warp * (0.45 + p.a * 1.45);
        const x = cx + (baseX - cx) * radial;
        const y = cy + (baseY - cy) * radial;
        const boost = 1 + warp * 0.55;
        context.fillStyle = p.tint ? "#f3c88f" : "#b8fff0";
        context.globalAlpha =
          Math.min(
            1,
            (0.23 + p.a * 0.65) *
              (0.64 + 0.36 * Math.sin(time * 0.77 + p.phase)) *
              (1 - closeT * 0.65),
          );
        if (p.glyph) {
          context.font = (5 + p.size * 2.15) * boost + "px Georgia";
          context.fillText("✦", x, y);
        } else {
          context.beginPath();
          context.arc(x, y, p.size * 0.55 * boost, 0, Math.PI * 2);
          context.fill();
        }
      }
      context.globalAlpha = 1;
      if (!reduced) frame = requestAnimationFrame(paint);
    }
    function pointer(event) {
      pointerX = event.clientX / innerWidth - 0.5;
      pointerY = event.clientY / innerHeight - 0.5;
    }
    window.addEventListener("resize", size);
    window.addEventListener("pointermove", pointer);
    size();
    if (!reduced) frame = requestAnimationFrame(paint);
    timers.current.push(
      setTimeout(
        () => (reduced ? finish() : setReady(true)),
        reduced ? 1600 : 4400,
      ),
    );
    return () => {
      window.removeEventListener("resize", size);
      window.removeEventListener("pointermove", pointer);
      cancelAnimationFrame(frame);
      timers.current.forEach(clearTimeout);
    };
  }, []);

  return (
    <section
      className={"intro " + (closing ? "intro-closing" : "")}
      aria-label="圣诞开场动画"
      onClick={() => {
        if (ready) finish();
      }}
    >
      <canvas ref={canvasRef} aria-hidden="true" />
      <button
        className="intro-skip"
        onClick={(event) => {
          event.stopPropagation();
          finish(true);
        }}
      >
        跳过 <ChevronRight size={15} />
      </button>
      <div className="intro-copy">
        <Snowflake
          className="intro-flake"
          size={36}
          strokeWidth={0.8}
          aria-hidden="true"
        />
        <h1>
          圣诞快乐<em> 林海玲</em>
        </h1>
        <p>愿我化作星光，陪伴在你身旁。</p>
        <div className="intro-rule">
          <span>✦</span>
        </div>
      </div>
      <div className="intro-enter">
        {ready && (
          <button
            onClick={(event) => {
              event.stopPropagation();
              finish();
            }}
          >
            {blocked && <VolumeX size={17} />}
            {blocked
              ? "点击任意处进入并开启音乐"
              : "进入璀璨圣诞树"}
            <ArrowRight size={16} />
          </button>
        )}
      </div>
    </section>
  );
}
