"use client";

import Link from "next/link";
import { useEffect, useId, useRef } from "react";
import { CURRENT_SEASON } from "@/content/seasons";

// 스크롤 구간 중 이 비율 사이에서 케이스가 닫힘 → 열림으로 바뀐다
const OPEN_START = 0;
const OPEN_END = 0.6;

// 부클릿의 트랙리스트. 누르면 하위 페이지로 간다.
const TRACKS = [
  { title: "About", href: "/about" },
  { title: "Blog", href: "/blog" },
  { title: "Works", href: "/works" },
  { title: "Guestbook", href: "/guestbook" },
];

function smoothstep(t: number) {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

/**
 * 스크롤하면 열리는 CD 쥬얼 케이스. 내용은 아직 비어 있다.
 * 바닥 케이스와 뚜껑을 두께가 있는 상자로 쌓고, 투명 플라스틱의 반사와 경첩 띠,
 * 트레이의 허브와 CD까지 실제 쥬얼 케이스(142 × 125 × 10mm)를 따라 그린다.
 * 가로 화면에서는 왼쪽 경첩으로 열려 부클릿이 왼쪽, CD가 오른쪽에 놓인다.
 * 세로 화면에서는 위쪽 경첩으로 열려 부클릿이 위, CD가 아래에 놓인다.
 */
export function JewelCase() {
  const section = useRef<HTMLElement>(null);
  const tracks = useRef<HTMLElement>(null);
  const rim = useId();
  const hub = useId();

  useEffect(() => {
    const el = section.current;
    if (!el) return;
    let frame = 0;

    function update() {
      frame = 0;
      const rect = el!.getBoundingClientRect();
      const travel = rect.height - window.innerHeight;
      const progress = travel > 0 ? Math.min(1, Math.max(0, -rect.top / travel)) : 1;
      const open = smoothstep((progress - OPEN_START) / (OPEN_END - OPEN_START));
      el!.style.setProperty("--open", open.toFixed(4));
      // 뚜껑이 덮여 있는 동안에는 트랙리스트를 누르거나 탭으로 갈 수 없게 한다
      if (tracks.current) tracks.current.inert = open < 0.5;
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }

    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);

  return (
    <section ref={section} className="jc-scroll">
      <div className="jc-stage">
        <div className="jc-case">
          {/* 바닥 케이스: 뒤판, 옆면 넷, 그 안에 꺼진 트레이와 CD */}
          <div className="jc-base">
            <div className="jc-plane jc-base-back" />
            <div className="jc-plane jc-base-side jc-base-l" />
            <div className="jc-plane jc-base-side jc-base-r" />
            <div className="jc-plane jc-base-side jc-base-t" />
            <div className="jc-plane jc-base-side jc-base-b" />
            <div className="jc-plane jc-tray">
              <div className="jc-tray-strip" />
              <div className="jc-tray-well">
                <div className="jc-notch jc-notch-a" />
                <div className="jc-notch jc-notch-b" />
                <div className="jc-hub" />
                {/* 지금 시즌의 CD. 빛(광택·무지개)은 멈춰 있고, 판에 새긴 글자만 돈다 */}
                <div className="jc-disc" aria-hidden>
                  <div className="jc-disc-metal" />
                  <svg className="jc-disc-spin" viewBox="0 0 100 100">
                    <defs>
                      <path id={rim} d="M50 50m-45.6 0a45.6 45.6 0 1 1 91.2 0a45.6 45.6 0 1 1 -91.2 0" />
                      <path id={hub} d="M50 50m-10.6 0a10.6 10.6 0 1 1 21.2 0a10.6 10.6 0 1 1 -21.2 0" />
                    </defs>

                    {/* 가장자리의 시즌 코드 */}
                    <text className="jc-disc-season">
                      <textPath href={`#${rim}`} startOffset="25%" textAnchor="middle">
                        {CURRENT_SEASON.code}
                      </textPath>
                    </text>
                    {/* 가운데 투명 링에 찍힌 매트릭스 코드 */}
                    <text className="jc-disc-matrix">
                      <textPath href={`#${hub}`} startOffset="75%" textAnchor="middle">
                        {`${CURRENT_SEASON.catalog.toUpperCase()}  ${CURRENT_SEASON.code}`}
                      </textPath>
                    </text>
                  </svg>
                </div>
              </div>
            </div>
          </div>

          {/* 뚜껑: 투명 플라스틱 상자. 앞면 너머로 커버가, 안쪽에는 탭에 끼운 부클릿이 보인다 */}
          <div className="jc-lid">
            <div className="jc-plane jc-lid-side jc-lid-l" />
            <div className="jc-plane jc-lid-side jc-lid-r" />
            <div className="jc-plane jc-lid-side jc-lid-t" />
            <div className="jc-plane jc-lid-side jc-lid-b" />
            <div className="jc-plane jc-lid-face jc-lid-front">
              <div className="jc-strip" />
              <div className="jc-paper jc-cover">
                {/* 앨범 뒷면 크레딧처럼, 커버 오른쪽 아래에 작게 */}
                <p className="jc-credit">
                  <span className="jc-credit-name">Jimin Lee</span>
                  <span>Seoul</span>
                  <span>{CURRENT_SEASON.catalog}</span>
                </p>
              </div>
              <div className="jc-shade" />
            </div>
            <div className="jc-plane jc-lid-face jc-lid-in">
              <div className="jc-strip" />
              <div className="jc-paper">
                <nav ref={tracks} className="jc-tracks" aria-label="트랙리스트">
                  <ol>
                    {TRACKS.map((track) => (
                      <li key={track.href}>
                        <Link href={track.href} className="jc-track">
                          {track.title}
                        </Link>
                      </li>
                    ))}
                  </ol>
                </nav>
              </div>
              <div className="jc-tab jc-tab-a" />
              <div className="jc-tab jc-tab-b" />
              <div className="jc-shade" />
            </div>
          </div>
        </div>

        <p className="jc-hint" aria-hidden>
          <span>SCROLL</span>
          <svg className="jc-hint-arrow" viewBox="0 0 12 7" fill="none">
            <path d="M1 1l5 5 5-5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </p>
      </div>
    </section>
  );
}
