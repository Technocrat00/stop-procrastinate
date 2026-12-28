import type { CSSProperties } from "react";
import type { Mood } from "@/lib/types";

type AuroraBackgroundProps = {
  mood?: Mood;
  isThinking?: boolean;
  cursor?: { x: number; y: number };
};

const moodColors: Record<Mood, [string, string, string]> = {
  auto: ["#60a5fa", "#c084fc", "#22d3ee"],
  overwhelmed: ["#2dd4bf", "#34d399", "#38bdf8"],
  tired: ["#fbbf24", "#fb923c", "#fb7185"],
  confused: ["#22d3ee", "#60a5fa", "#818cf8"],
  distracted: ["#a78bfa", "#e879f9", "#818cf8"],
};

export default function AuroraBackground({ mood = "auto", isThinking = false, cursor = { x: 0, y: 0 } }: AuroraBackgroundProps) {
  const [blue, violet, teal] = moodColors[mood];
  const leftStyle: CSSProperties = {
    background: `radial-gradient(ellipse 48% 42% at 62% 50%, ${blue}c9 0%, ${violet}96 34%, transparent 78%), radial-gradient(ellipse 36% 38% at 56% 57%, ${teal}80 0%, transparent 76%)`,
  };
  const rightStyle: CSSProperties = {
    background: `radial-gradient(ellipse 48% 42% at 38% 48%, ${violet}bd 0%, ${teal}80 36%, transparent 78%), radial-gradient(ellipse 36% 38% at 44% 56%, ${blue}80 0%, transparent 76%)`,
  };
  const sweepStyle: CSSProperties = {
    opacity: isThinking ? 0.38 : 0.25,
    background: `conic-gradient(from 0deg at 50% 50%, transparent 0deg, ${blue}55 42deg, transparent 98deg, ${violet}5c 158deg, transparent 218deg, ${teal}4d 285deg, transparent 342deg)`,
    maskImage: "radial-gradient(ellipse, transparent 18%, black 43%, transparent 76%)",
  };
  const leftEnergy: CSSProperties = {
    opacity: isThinking ? 0.45 : 0.4,
    transform: `translate3d(${cursor.x * 30}px, ${cursor.y * 20}px, 0) scale(${isThinking ? 1.05 : 1})`,
  };
  const rightEnergy: CSSProperties = {
    opacity: isThinking ? 0.42 : 0.38,
    transform: `translate3d(${cursor.x * -25}px, ${cursor.y * 16}px, 0) scale(${isThinking ? 1.05 : 1})`,
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#05060b]" aria-hidden="true">
      <div className="absolute -left-[28vw] -top-[12vh] h-[124vh] w-[82vw] rounded-[48%] transition-[opacity,transform] duration-[1400ms] ease-out will-change-transform" style={leftEnergy}>
        <div className={`h-full w-full rounded-[48%] blur-[85px] mix-blend-screen transition-[background] duration-1000 ease-out will-change-transform ${isThinking ? "aurora-float-one-thinking" : "aurora-float-one"}`} style={leftStyle} />
      </div>
      <div className="absolute -right-[28vw] -top-[12vh] h-[124vh] w-[82vw] rounded-[48%] transition-[opacity,transform] duration-[1600ms] ease-out will-change-transform" style={rightEnergy}>
        <div className={`h-full w-full rounded-[48%] blur-[95px] mix-blend-screen transition-[background] duration-1000 ease-out will-change-transform ${isThinking ? "aurora-float-two-thinking" : "aurora-float-two"}`} style={rightStyle} />
      </div>
      <div className={`absolute -left-[20vw] -top-[40vh] h-[180vh] w-[140vw] rounded-full blur-[100px] mix-blend-screen will-change-transform ${isThinking ? "aurora-sweep-thinking" : "aurora-sweep"}`} style={sweepStyle} />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_45%,rgba(5,6,11,0.55)_100%)]" />
    </div>
  );
}
