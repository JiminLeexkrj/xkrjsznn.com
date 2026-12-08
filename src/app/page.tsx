import { JewelCase } from "@/components/case/JewelCase";
import { SecretLogin } from "@/components/case/SecretLogin";
import { Smoke } from "@/components/case/Smoke";

/** 공개 첫 화면. 연기 낀 어둠 속에서 스크롤하면 열리는 CD 케이스 하나. 로그인 입구는 키보드로만 연다. */
export default function Home() {
  return (
    <main>
      {/* 고정된 연기 캔버스 위로, 위치가 잡힌 케이스가 문서 순서대로 겹친다 */}
      <Smoke />
      <JewelCase />
      <SecretLogin />
    </main>
  );
}
