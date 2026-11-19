import { BOUNDS, BUILDINGS, GROUND_Y, RELAY, SKY_TOP, WORLD, type Building, roofOverhang, roofSpan } from "./map";
import { EDGES } from "./physics";

const LIGHT = { cyan: "#65dfff", violet: "#9188e8", magenta: "#f486ff", teal: "#60e9cf" };
const ROOF_LIGHTS = ["#6475b5", "#c2a3ed", "#80ecff", "#798ba7", "#607caa"];
const roofInset = (width: number) => Math.round(width * 0.16);

/** 처마 양끝만 솟고 지붕 중앙은 발판과 같은 높이를 따른다. */
function buildingOutline({ left, right, top, layer }: Building) {
  const overhang = roofOverhang(left);
  const leftTip = 4 + (right % 5);
  const rightTip = 4 + (left % 6);
  const inset = roofInset(right - left);
  const shoulder = 18 + layer;
  const band = top + Math.round((right - left) * 0.68);
  const roof = `M${left - overhang} ${top - leftTip}
    C${left + 1} ${top + 6} ${left + 12} ${top + 5} ${left + inset} ${top}
    H${right - inset}
    C${right - 12} ${top + 4} ${right + 1} ${top + 6} ${right + overhang} ${top - rightTip}`;
  const body = `${roof}
    C${right + overhang + 2} ${top + 6} ${right + 6} ${top + 13} ${right + 1} ${top + 15}
    Q${right - 5} ${top + 16} ${right - 5} ${top + shoulder}
    L${right - 6} ${band}
    Q${right - 6} ${band + 5} ${right - 2} ${band + 9}
    L${right - 3} ${GROUND_Y} H${left + 3}
    L${left + 2} ${band + 25}
    Q${left + 2} ${band + 21} ${left + 7} ${band + 16}
    L${left + 5} ${top + shoulder + 3}
    Q${left + 5} ${top + 18} ${left - 2} ${top + 16}
    C${left - 7} ${top + 13} ${left - overhang - 2} ${top + 7} ${left - overhang} ${top - leftTip}Z`;
  return { body, roof, overhang };
}

export function Scenery() {
  return (
    <svg
      width="100%"
      height="100%"
      viewBox={`0 ${SKY_TOP} ${WORLD.width} ${WORLD.height - SKY_TOP}`}
      className="block"
      aria-hidden
    >
      <defs>
        <linearGradient id="landing-facade-wash" x2="0" y2="1">
          <stop stopColor="#141b36" />
          <stop offset="0.28" stopColor="#0c1127" />
          <stop offset="1" stopColor="#070a18" />
        </linearGradient>
        <linearGradient id="landing-art-mask-fade" x2="0" y2="1">
          <stop offset="0.64" stopColor="white" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <mask id="landing-art-mask" maskContentUnits="objectBoundingBox" style={{ maskType: "alpha" }}>
          <rect width="1" height="1" fill="url(#landing-art-mask-fade)" />
        </mask>
        <linearGradient id="landing-street" x2="0" y2="1">
          <stop stopColor="#151536" />
          <stop offset="1" stopColor="#080914" />
        </linearGradient>
        <filter id="landing-neon-bloom" x="-15%" y="-120%" width="130%" height="340%">
          <feGaussianBlur stdDeviation="3" />
        </filter>
        <linearGradient id="landing-side" x2="1" y2="0">
          <stop stopColor="#020307" stopOpacity="0.65" />
          <stop offset="0.12" stopColor="#020307" stopOpacity="0" />
          <stop offset="0.87" stopColor="#020307" stopOpacity="0" />
          <stop offset="1" stopColor="#020307" stopOpacity="0.6" />
        </linearGradient>
        <linearGradient id="landing-roof-edge" x2="0" y2="1">
          <stop stopColor="#080d1e" stopOpacity="0.85" />
          <stop offset="1" stopColor="#0f1328" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="landing-relay-halo">
          <stop stopColor="#a872ff" stopOpacity="0.33" />
          <stop offset="0.52" stopColor="#873ded" stopOpacity="0.14" />
          <stop offset="1" stopColor="#873ded" stopOpacity="0" />
        </radialGradient>
      </defs>

      {BUILDINGS.map((building) => {
        const { left, right, top, layer, banner, material } = building;
        const key = `${left}-${layer}`;
        const outline = buildingOutline(building);
        const width = right - left;
        const height = GROUND_Y - top;
        const center = (left + right) / 2;
        const artHeight = Math.round(width * 0.52);
        const seam = right - Math.round(width * 0.18);
        const bayStep = 122 + (left % 37);
        const bayCount = Math.max(0, Math.floor((height - artHeight - 60) / bayStep));
        return (
          <g key={key}>
            <clipPath id={`landing-building-${key}`}>
              <path d={outline.body} />
            </clipPath>
            {building === RELAY && (
              <g>
                <ellipse className="landing-relay-halo" cx={center} cy={top - 112} rx="144" ry="146" fill="url(#landing-relay-halo)" />
                <image href="/landing/neon/relay.webp" x={center - 62} y={top - 158} width="124" height="158" preserveAspectRatio="xMidYMax meet" />
              </g>
            )}
            <path d={outline.body} fill="url(#landing-facade-wash)" />
            <g clipPath={`url(#landing-building-${key})`}>
              <path d={`M${left + 9} ${top + 31}V${GROUND_Y}M${seam} ${top + 38}V${GROUND_Y}`} fill="none" stroke="#060818" strokeWidth="5" opacity="0.7" />
              <path d={`M${seam + 3} ${top + artHeight * 0.72}v${artHeight * 0.83}`} stroke={LIGHT[material]} strokeWidth="1.5" opacity={layer === 1 ? 0.15 : 0.35} />
              {Array.from({ length: bayCount }, (_, index) => {
                const x = left + width * (index % 2 === 0 ? 0.29 : 0.48);
                const y = top + artHeight + 48 + index * bayStep;
                const lit = (left + index) % 3 !== 0;
                return (
                  <g key={y} transform={`translate(${x},${y})`}>
                    <path d="M0 7L7 0H37V52L30 59H0Z" fill="#0a1023" stroke="#20294a" strokeOpacity="0.56" />
                    <path d="M10 11v34m8-34v34m8-34v34" stroke="#293554" strokeOpacity="0.52" strokeWidth="2" />
                    {lit && <path d="M26 20v18" stroke={LIGHT[material]} strokeWidth="2" opacity={0.18 + layer * 0.045} />}
                  </g>
                );
              })}
              <image
                href={`/landing/neon/${material}.webp`}
                x={left - outline.overhang}
                y={top - 8}
                width={width + outline.overhang * 2}
                height={artHeight + 8}
                opacity={layer === 1 ? 0.66 : 1}
                mask="url(#landing-art-mask)"
                preserveAspectRatio="none"
              />
              <rect x={left - outline.overhang} y={top - 10} width={width + outline.overhang * 2} height={height + 10} fill="url(#landing-side)" />
              <rect x={left - outline.overhang} y={top - 10} width={width + outline.overhang * 2} height="19" fill="url(#landing-roof-edge)" />
            </g>
            <path d={outline.roof} fill="none" stroke={LIGHT[material]} strokeWidth="1.1" strokeOpacity={layer === 1 ? 0.24 : 0.42} strokeLinecap="round" />
            {banner && (
              <g transform={`translate(${center}, ${top + 69})`}>
                <rect x="-54" y="-13" width="108" height="26" rx="2" fill="#120c28" stroke="#a45ec8" />
                <rect x="-54" y="-13" width="108" height="26" rx="2" fill="none" stroke="#ef5fff" strokeWidth="3" opacity="0.55" filter="url(#landing-neon-bloom)" />
                <text
                  y="6"
                  textAnchor="middle"
                  fontSize="18"
                  fill="#fbd4ff"
                  style={{ fontFamily: "var(--font-unifraktur)" }}
                >
                  {banner}
                </text>
              </g>
            )}
          </g>
        );
      })}

      {/* 낮은 골목을 잇는 케이블. 이동 경로보다 아래에 놓는다. */}
      <g fill="none" strokeLinecap="round">
        <path d="M861 606 Q899 648 936 566 M1085 525 Q1114 565 1145 448" stroke="#080b20" strokeWidth="2" />
        <path d="M879 621 Q893 631 906 614 M1103 538 Q1113 537 1122 516" stroke="#837ae9" strokeOpacity="0.42" strokeWidth="1" />
        <path d="M889 623v7m11-7v10m12-17v7m202-92v8m9-27v7" stroke="#15132e" strokeWidth="2" />
        <path
          d="M889 630v2m11 1v2m12-12v2m202-86v2m9-22v2"
          stroke="#dfa4ff"
          strokeOpacity="0.76"
          strokeWidth="1.7"
          style={{ filter: "drop-shadow(0 0 3px #c165ff)" }}
        />
      </g>

      <rect x="0" y={GROUND_Y} width={WORLD.width} height={WORLD.height - GROUND_Y} fill="url(#landing-street)" />
      <rect x="0" y={SKY_TOP} width={BOUNDS.left} height={GROUND_Y - SKY_TOP} fill="#08091a" />
      <rect x={BOUNDS.right} y={SKY_TOP} width={WORLD.width - BOUNDS.right} height={GROUND_Y - SKY_TOP} fill="#08091a" />

      {/* 실제 착지선에 네온이 반사된다. */}
      <g fill="none" strokeWidth="1.35" strokeLinecap="round">
        {EDGES.floors.map(({ x1, x2, y, layer }) => {
          const color = ROOF_LIGHTS[layer - 1];
          const building = BUILDINGS.find((candidate) => {
            if (candidate.top !== y || candidate.layer !== layer) return false;
            const [left, right] = roofSpan(candidate);
            return left <= x1 && right >= x2;
          });
          const inset = building ? roofInset(building.right - building.left) : 0;
          const start = building ? Math.max(x1, building.left + inset) : x1;
          const end = building ? Math.min(x2, building.right - inset) : x2;
          if (end <= start) return null;
          return (
            <path
              key={`${x1}-${x2}-${y}`}
              d={`M${start} ${y}H${end}`}
              stroke={color}
              opacity={0.32 + layer * 0.08}
              style={{ filter: `drop-shadow(0 0 3px ${color})` }}
            />
          );
        })}
      </g>
    </svg>
  );
}
