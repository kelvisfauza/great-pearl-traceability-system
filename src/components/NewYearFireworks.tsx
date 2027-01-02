import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";

// Shown once per sign-in, until the end of January.
const SEASON_END = new Date("2027-02-01T00:00:00+03:00").getTime();
const SHOWN_KEY = "new-year-2027-shown";
const COLORS = ["#c9a84c", "#f5f0e0", "#34d399", "#fde68a", "#6ee7b7", "#fca5a5"];

type Spark = { x: number; y: number; vx: number; vy: number; life: number; color: string };

const NewYearFireworks = () => {
  const { user, employee, loading } = useAuth();
  const [open, setOpen] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      sessionStorage.removeItem(SHOWN_KEY);
      setOpen(false);
      return;
    }
    if (Date.now() >= SEASON_END) return;
    if (sessionStorage.getItem(SHOWN_KEY) === user.id) return;
    sessionStorage.setItem(SHOWN_KEY, user.id);
    setOpen(true);
  }, [user, loading]);

  useEffect(() => {
    if (!open) return;
    const close = window.setTimeout(() => setOpen(false), 8000);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!canvas || !ctx || still) return () => window.clearTimeout(close);

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);

    let sparks: Spark[] = [];
    const burst = () => {
      const x = canvas.width * (0.15 + Math.random() * 0.7);
      const y = canvas.height * (0.12 + Math.random() * 0.45);
      const color = COLORS[Math.floor(Math.random() * COLORS.length)] ?? "#c9a84c";
      for (let i = 0; i < 70; i++) {
        const angle = (Math.PI * 2 * i) / 70;
        const speed = 2 + Math.random() * 4.5;
        sparks.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 1, color });
      }
    };
    burst();
    burst();
    const launcher = window.setInterval(burst, 420);

    let frame = 0;
    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      sparks = sparks.filter((s) => s.life > 0.02);
      for (const s of sparks) {
        s.x += s.vx;
        s.y += s.vy;
        s.vy += 0.045;
        s.vx *= 0.985;
        s.vy *= 0.985;
        s.life -= 0.012;
        ctx.globalAlpha = Math.max(s.life, 0);
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      frame = window.requestAnimationFrame(draw);
    };
    frame = window.requestAnimationFrame(draw);

    return () => {
      window.clearTimeout(close);
      window.clearInterval(launcher);
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
    };
  }, [open]);

  if (!open) return null;
  const firstName = employee?.name?.split(" ")[0];

  return (
    <div
      role="dialog"
      aria-label="Happy New Year"
      data-testid="new-year-fireworks"
      onClick={() => setOpen(false)}
      className="fixed inset-0 z-[200] flex cursor-pointer items-center justify-center px-6 text-center"
      style={{ background: "rgba(2, 30, 23, 0.88)" }}
    >
      <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />
      <div className="relative">
        <p className="mb-4 text-xs uppercase tracking-[0.4em]" style={{ color: "#c9a84c" }}>
          ✦ 2027 ✦
        </p>
        <h2
          className="text-5xl leading-tight sm:text-7xl"
          style={{ fontFamily: "'DM Serif Display', Georgia, serif", color: "#f5f0e0" }}
        >
          Happy New Year{firstName ? `, ${firstName}` : ""}!
        </h2>
        <p className="mt-5 text-base sm:text-lg" style={{ color: "rgba(245,240,224,0.8)" }}>
          Wishing you a prosperous 2027 from all of us at Great Agro Coffee.
        </p>
        <p className="mt-8 text-xs" style={{ color: "rgba(245,240,224,0.55)" }}>
          Tap anywhere to continue
        </p>
      </div>
    </div>
  );
};

export default NewYearFireworks;
