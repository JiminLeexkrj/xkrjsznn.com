import Link from "next/link";
import { Playground } from "@/components/landing/Playground";
import { Scenery } from "@/components/landing/Scenery";
import { profile } from "@/content/profile";

/** 첫 화면. 건물 위를 뛰어다니는 놀이터와, 소개 페이지로 넘어가는 버튼 하나. */
export default function Landing() {
  return (
    <main className="h-svh overflow-hidden">
      <h1 className="sr-only">
        {profile.code} — {profile.name.ko} ({profile.name.en})
      </h1>
      <p className="sr-only">방향키나 A, D로 움직이고 스페이스, 위쪽 방향키, W로 뛰어오릅니다.</p>

      <Playground world={<Scenery />} />

      <Link
        href="/about"
        className="landing-about-link group fixed right-4 bottom-[max(1.5rem,env(safe-area-inset-bottom))] flex min-h-11 items-center gap-3 rounded-full border border-cyan-200/65 bg-slate-950/80 px-4 font-ko text-xs font-medium text-cyan-50 shadow-[0_0_18px_rgb(56_213_255/0.18)] backdrop-blur-sm transition-colors hover:border-cyan-100 hover:bg-cyan-950 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-100 sm:right-8 sm:px-5 sm:text-sm"
      >
        소개 보기
        <span aria-hidden className="transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none">↗</span>
      </Link>
    </main>
  );
}
