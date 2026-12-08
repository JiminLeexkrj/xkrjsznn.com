"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const WORD = "login";

/** 화면에 보이지 않는 로그인 입구. 키보드로 login을 치면 로그인 페이지로 넘어간다. */
export function SecretLogin() {
  const router = useRouter();

  useEffect(() => {
    let typed = "";

    function onKey(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.target instanceof HTMLElement && event.target.closest("input, textarea, [contenteditable]")) return;
      // 글자 대신 눌린 자판 위치(KeyL 등)를 본다. 한글 입력 상태여도 같은 키면 통한다.
      if (!/^Key[A-Z]$/.test(event.code)) return;

      typed = (typed + event.code.slice(3).toLowerCase()).slice(-WORD.length);
      if (typed === WORD) {
        typed = "";
        router.push("/login");
      }
    }

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  return null;
}
