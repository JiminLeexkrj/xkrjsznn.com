import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Not Found",
};

/** 없는 주소. 검은 화면 한가운데에 블랙레터로 4X4와 not found만 적는다. */
export default function NotFound() {
  return (
    <main className="grid min-h-svh place-content-center bg-void px-6 text-center font-blackletter text-bone">
      <h1 className="text-[clamp(7rem,26vw,18rem)] leading-[0.9]">4X4</h1>
      <p className="mt-[clamp(0.5rem,2vw,1.5rem)] text-[clamp(1.75rem,5vw,3.5rem)] leading-none">not found</p>
    </main>
  );
}
