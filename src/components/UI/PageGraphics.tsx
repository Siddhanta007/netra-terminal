import type { ReactNode } from 'react';

type PageGraphicVariant =
  | 'home'
  | 'terminal'
  | 'portfolio'
  | 'profile'
  | 'auth'
  | 'model-pinaka'
  | 'model-trishul';

type Props = {
  variant?: PageGraphicVariant;
  accent?: string;
  muted?: string;
  opacity?: number;
};

const BLUE = '#4169E1';
const ICE = '#dce8fb';
const ICE_DEEP = '#9fb2e8';
const PLUM = '#9b87d4';
const CORAL = '#d9a1a3';
const ORANGE = '#d49a5b';
const SKY = '#8cc6e8';
const VIOLET = '#8a78b8';
const STEEL = '#7aa7d9';
const AMBER_SOFT = '#efd0a6';
const ROSE_SOFT = '#e4b3c2';
const SLATE_SOFT = '#b7c0d4';
const INK = '#111827';
const GRAD_A = 'url(#pg-grad-a)';
const GRAD_B = 'url(#pg-grad-b)';
const GRAD_C = 'url(#pg-grad-c)';

function Shell({ children, opacity = 1 }: { children: ReactNode; opacity?: number }) {
  return (
    <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 0, overflow: 'hidden', opacity }}>
      {children}
    </div>
  );
}

function CornerSvg({
  corner,
  viewBox,
  children,
  width,
}: {
  corner: 'tr' | 'bl';
  viewBox: string;
  children: ReactNode;
  width?: string;
}) {
  return (
    <svg
      viewBox={viewBox}
      fill="none"
      style={{
        position: 'absolute',
        display: 'block',
        width: width || (corner === 'tr' ? 'min(900px, 58vw)' : 'min(760px, 50vw)'),
        height: 'auto',
        top: corner === 'tr' ? 0 : undefined,
        right: corner === 'tr' ? 0 : undefined,
        bottom: corner === 'bl' ? 0 : undefined,
        left: corner === 'bl' ? 0 : undefined,
      }}
    >
      <defs>
        <linearGradient id="pg-grad-a" x1="0" y1="0" x2="760" y2="420" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4169E1" />
          <stop offset="52%" stopColor="#8cc6e8" />
          <stop offset="100%" stopColor="#9b87d4" />
        </linearGradient>
        <linearGradient id="pg-grad-b" x1="0" y1="420" x2="760" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#d49a5b" />
          <stop offset="50%" stopColor="#d9a1a3" />
          <stop offset="100%" stopColor="#8a78b8" />
        </linearGradient>
        <linearGradient id="pg-grad-c" x1="0" y1="200" x2="760" y2="200" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#dce8fb" />
          <stop offset="46%" stopColor="#8cc6e8" />
          <stop offset="100%" stopColor="#4169E1" />
        </linearGradient>
      </defs>
      {children}
    </svg>
  );
}

function hexPoints(cx: number, cy: number, r: number) {
  return Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 180) * (30 + i * 60);
    return `${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`;
  }).join(' ');
}

function triPoints(cx: number, cy: number, r: number, flip = false) {
  const offset = flip ? 180 : 0;
  return Array.from({ length: 3 }, (_, i) => {
    const a = (Math.PI / 180) * (offset - 90 + i * 120);
    return `${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`;
  }).join(' ');
}

function HexTile({
  cx,
  cy,
  r,
  color = ICE,
  opacity = 0.78,
  width = 6,
  fill = 'none',
}: {
  cx: number;
  cy: number;
  r: number;
  color?: string;
  opacity?: number;
  width?: number;
  fill?: string;
}) {
  return <polygon points={hexPoints(cx, cy, r)} stroke={color} strokeOpacity={opacity} strokeWidth={width} fill={fill} />;
}

function TriangleTile({
  cx,
  cy,
  r,
  color = ICE,
  opacity = 0.72,
  flip = false,
  fill = 'none',
  width = 6,
}: {
  cx: number;
  cy: number;
  r: number;
  color?: string;
  opacity?: number;
  flip?: boolean;
  fill?: string;
  width?: number;
}) {
  return <polygon points={triPoints(cx, cy, r, flip)} stroke={color} strokeOpacity={opacity} strokeWidth={width} fill={fill} />;
}

function HexMarket({ accent = BLUE, whiteAccents = true }: { accent?: string; whiteAccents?: boolean }) {
  const topHexes = [
    [210, 44, 74, ICE], [338, 44, 74, SKY], [466, 44, 74, PLUM],
    [594, 44, 74, ICE], [274, 154, 74, AMBER_SOFT], [402, 154, 74, '#ffffff'],
    [530, 154, 74, STEEL], [658, 154, 74, ICE], [338, 264, 74, ROSE_SOFT],
    [466, 264, 74, ICE], [594, 264, 74, CORAL],
  ] as const;
  const bottomHexes = [
    [78, 324, 74, ICE], [206, 324, 74, SKY], [334, 324, 74, AMBER_SOFT],
    [142, 214, 74, PLUM], [270, 214, 74, '#ffffff'], [398, 214, 74, ICE],
    [78, 104, 74, STEEL], [206, 104, 74, CORAL], [334, 104, 74, SLATE_SOFT],
  ] as const;

  return (
    <>
      <CornerSvg corner="tr" viewBox="0 0 760 420" width="min(880px, 58vw)">
        {topHexes.filter(([, , , color]) => whiteAccents || color !== '#ffffff').map(([cx, cy, r, color]) => (
          <HexTile key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} color={!whiteAccents && color === ICE ? ICE_DEEP : color} opacity={color === '#ffffff' ? 0.92 : 0.62} width={5} />
        ))}
        {whiteAccents && <path d="M160 208H316L388 82H542L620 218" stroke="#ffffff" strokeOpacity="0.88" strokeWidth="8" />}
        <path d="M84 102L210 320H466L656 210" stroke={GRAD_A} strokeOpacity="0.62" strokeWidth="10" />
        <HexTile cx={466} cy={264} r={74} color={GRAD_A} opacity={0.76} width={7} />
      </CornerSvg>
      <CornerSvg corner="bl" viewBox="0 0 560 420" width="min(720px, 48vw)">
        {bottomHexes.filter(([, , , color]) => whiteAccents || color !== '#ffffff').map(([cx, cy, r, color]) => (
          <HexTile key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} color={!whiteAccents && color === ICE ? ICE_DEEP : color} opacity={color === '#ffffff' ? 0.8 : 0.56} width={5} />
        ))}
        <path d="M0 384H184L270 214L450 214" stroke={GRAD_C} strokeOpacity="0.5" strokeWidth="10" />
        <path d="M30 104H206L334 324" stroke={GRAD_A} strokeOpacity="0.42" strokeWidth="9" />
      </CornerSvg>
    </>
  );
}

function TriangleMarket({ accent = ORANGE }: { accent?: string }) {
  const top = [
    [240, 58, 64, false, ICE], [354, 58, 64, true, SKY], [468, 58, 64, false, PLUM],
    [582, 58, 64, true, AMBER_SOFT], [410, 188, 138, true, ICE], [570, 236, 86, false, ROSE_SOFT],
    [640, 336, 62, true, STEEL],
  ] as const;
  const bottom = [
    [50, 330, 92, false, ICE], [178, 278, 88, true, SKY], [300, 334, 92, false, AMBER_SOFT],
    [118, 158, 66, false, accent], [236, 152, 66, true, PLUM],
  ] as const;
  return (
    <>
      <CornerSvg corner="tr" viewBox="0 0 760 440" width="min(860px, 56vw)">
        {top.map(([cx, cy, r, flip, color], i) => (
          <g key={`${cx}-${cy}`}>
            <TriangleTile cx={cx} cy={cy} r={r} flip={flip} color={color} opacity={i === 1 || i === 3 || i === 6 ? 0.78 : 0.54} width={7} />
            {i < 5 && <TriangleTile cx={cx} cy={cy} r={r * 0.52} flip={!flip} color={ICE} opacity={0.46} width={5} />}
          </g>
        ))}
        <path d="M190 70H640L514 296H690" stroke={GRAD_B} strokeOpacity="0.54" strokeWidth="9" />
      </CornerSvg>
      <CornerSvg corner="bl" viewBox="0 0 520 420" width="min(640px, 45vw)">
        {bottom.map(([cx, cy, r, flip, color], i) => (
          <g key={`${cx}-${cy}`}>
            <TriangleTile cx={cx} cy={cy} r={r} flip={flip} color={color} opacity={i === 3 ? 0.62 : 0.48} width={7} />
            <TriangleTile cx={cx} cy={cy} r={r * 0.48} flip={!flip} color={ICE} opacity={0.4} width={4} />
          </g>
        ))}
        <path d="M0 390L118 158L300 334" stroke={GRAD_B} strokeOpacity="0.46" strokeWidth="8" />
      </CornerSvg>
    </>
  );
}

function RectMarket({ accent = BLUE, secondary = VIOLET }: { accent?: string; secondary?: string }) {
  return (
    <>
      <CornerSvg corner="tr" viewBox="0 0 760 620" width="min(920px, 60vw)">
        {/* Interlocking allocation frames give Portfolio its own geometric identity. */}
        <rect x="430" y="-52" width="268" height="244" stroke={accent} strokeOpacity=".36" strokeWidth="10" />
        <rect x="542" y="94" width="264" height="324" stroke={secondary} strokeOpacity=".29" strokeWidth="8" />
        <rect x="358" y="248" width="246" height="176" stroke={accent} strokeOpacity=".30" strokeWidth="8" />
        <rect x="640" y="340" width="170" height="216" stroke={SLATE_SOFT} strokeOpacity=".56" strokeWidth="10" />
        <rect x="472" y="-14" width="184" height="164" stroke={accent} strokeOpacity=".17" strokeWidth="2" />
        <path d="M300 66h80v142h112v250h226" stroke={accent} strokeOpacity=".20" strokeWidth="2" />
        <path d="M414 424v76h158v100" stroke={secondary} strokeOpacity=".34" strokeWidth="6" />
        <rect x="349" y="239" width="18" height="18" fill={accent} fillOpacity=".50" />
        <rect x="689" y="183" width="18" height="18" fill={secondary} fillOpacity=".40" />
        <rect x="562" y="490" width="20" height="20" fill={accent} fillOpacity=".38" />
      </CornerSvg>
      <CornerSvg corner="bl" viewBox="0 0 520 480" width="min(640px, 44vw)">
        <rect x="-72" y="136" width="212" height="244" stroke={accent} strokeOpacity=".32" strokeWidth="9" />
        <rect x="62" y="286" width="242" height="220" stroke={secondary} strokeOpacity=".29" strokeWidth="8" />
        <rect x="192" y="366" width="194" height="150" stroke={accent} strokeOpacity=".30" strokeWidth="7" />
        <rect x="-34" y="174" width="136" height="168" stroke={accent} strokeOpacity=".18" strokeWidth="2" />
        <path d="M0 94h186v142h164v164h128" stroke={accent} strokeOpacity=".23" strokeWidth="2" />
        <rect x="131" y="127" width="18" height="18" fill={accent} fillOpacity=".44" />
        <rect x="295" y="277" width="18" height="18" fill={secondary} fillOpacity=".38" />
      </CornerSvg>
    </>
  );
}

function OrbitSketch({ accent = BLUE }: { accent?: string }) {
  const ringColors = [SKY, ICE_DEEP, PLUM, SLATE_SOFT];
  return (
    <>
      <CornerSvg corner="tr" viewBox="0 0 760 420" width="min(900px, 58vw)">
        {[46, 70, 94, 122].map((r, i) => (
          <circle key={r} cx="410" cy="160" r={r} stroke={ringColors[i]} strokeOpacity={0.48 - i * 0.03} strokeWidth="6" />
        ))}
        <circle cx="410" cy="160" r="16" stroke={GRAD_A} strokeOpacity="0.82" strokeWidth="8" />
        <path d="M116 326C220 226 300 230 410 160C520 90 610 110 720 38" stroke={GRAD_A} strokeOpacity="0.48" strokeWidth="9" />
        <path d="M190 42L678 318" stroke={ROSE_SOFT} strokeOpacity="0.48" strokeWidth="5" />
        <path d="M278 24L724 238M104 190H720" stroke={SKY} strokeOpacity="0.42" strokeWidth="5" />
        <path d="M488 58C552 126 596 148 702 142" stroke={GRAD_B} strokeOpacity="0.72" strokeWidth="9" />
      </CornerSvg>
      <CornerSvg corner="bl" viewBox="0 0 560 420" width="min(680px, 46vw)">
        {[42, 64, 88, 112].map((r, i) => (
          <circle key={r} cx="154" cy="338" r={r} stroke={ringColors[(i + 1) % ringColors.length]} strokeOpacity={0.46 - i * 0.035} strokeWidth="6" />
        ))}
        <path d="M0 382C88 300 160 298 258 262C362 224 432 140 560 80" stroke={GRAD_A} strokeOpacity="0.42" strokeWidth="8" />
        <path d="M70 108L438 360" stroke={AMBER_SOFT} strokeOpacity="0.44" strokeWidth="5" />
        <path d="M0 260H442" stroke={SLATE_SOFT} strokeOpacity="0.48" strokeWidth="5" />
        <path d="M76 390C138 338 228 344 298 302" stroke={GRAD_B} strokeOpacity="0.68" strokeWidth="9" />
      </CornerSvg>
    </>
  );
}

function RouteMesh({ accent = BLUE, secondary = PLUM }: { accent?: string; secondary?: string }) {
  const meshColors = [ICE, SKY, SLATE_SOFT, PLUM, ROSE_SOFT, AMBER_SOFT];
  return (
    <>
      <CornerSvg corner="tr" viewBox="0 0 760 420" width="min(880px, 58vw)">
        {[0, 1, 2, 3].map(row => (
          [0, 1, 2, 3, 4].map(col => {
            const x = 238 + col * 92 + (row % 2 ? 46 : 0);
            const y = 40 + row * 78;
            return <HexTile key={`${row}-${col}`} cx={x} cy={y} r={52} color={meshColors[(row * 2 + col) % meshColors.length]} opacity={0.44} width={5} />;
          })
        ))}
        <path d="M238 40L376 118L422 196L560 274L698 196" stroke={GRAD_B} strokeOpacity="0.62" strokeWidth="10" />
        <path d="M330 274L422 196L514 118L652 40" stroke={GRAD_A} strokeOpacity="0.54" strokeWidth="9" />
      </CornerSvg>
      <CornerSvg corner="bl" viewBox="0 0 560 420" width="min(680px, 46vw)">
        {[0, 1, 2].map(row => (
          [0, 1, 2].map(col => {
            const x = 68 + col * 104 + (row % 2 ? 52 : 0);
            const y = 326 - row * 88;
            return <HexTile key={`${row}-${col}`} cx={x} cy={y} r={58} color={meshColors[(row + col + 2) % meshColors.length]} opacity={0.44} width={5} />;
          })
        ))}
        <path d="M0 326H68L224 238L328 326" stroke={GRAD_A} strokeOpacity="0.5" strokeWidth="9" />
        <path d="M68 326L172 150L328 238" stroke={GRAD_B} strokeOpacity="0.38" strokeWidth="8" />
      </CornerSvg>
    </>
  );
}

function AuthCircuit() {
  return (
    <>
      <CornerSvg corner="tr" viewBox="0 0 760 420" width="min(820px, 54vw)">
        <path d="M360 80h210v210H360V80Z" stroke={GRAD_A} strokeOpacity="0.58" strokeWidth="8" />
        <path d="M412 80V40h108v40M412 290v48h108v-48" stroke={INK} strokeOpacity="0.2" strokeWidth="7" />
        <path d="M420 150h52v52h-52ZM502 188h52v52h-52ZM470 256h52v52h-52Z" stroke={GRAD_B} strokeOpacity="0.66" strokeWidth="6" />
      </CornerSvg>
      <CornerSvg corner="bl" viewBox="0 0 560 420" width="min(620px, 44vw)">
        <path d="M0 348h100v-74h84v-74h110v-84h122" stroke={SKY} strokeOpacity="0.46" strokeWidth="11" />
        <path d="M70 388v-84h92v-84h98" stroke={GRAD_A} strokeOpacity="0.52" strokeWidth="9" />
        <path d="M258 116h82v82h-82Z" stroke={GRAD_B} strokeOpacity="0.62" strokeWidth="7" />
        <path d="M128 84h76v76h-76ZM206 238h70v70h-70Z" stroke={ROSE_SOFT} strokeOpacity="0.5" strokeWidth="7" />
      </CornerSvg>
    </>
  );
}

function PlatformGraphic({ accent = BLUE }: { accent?: string }) {
  return <HexMarket accent={accent} />;
}

function ModelGraphic({ accent = BLUE, alternate = false }: { accent?: string; alternate?: boolean }) {
  return alternate ? <TriangleMarket accent={accent || ORANGE} /> : <RouteMesh accent={accent} secondary={PLUM} />;
}

function PortfolioGraphic({ accent = '#aa9764' }: { accent?: string }) {
  return <RectMarket accent={accent} secondary={STEEL} />;
}

function ProfileGraphic({ accent = BLUE }: { accent?: string }) {
  return <OrbitSketch accent={accent} />;
}

function AuthGraphic() {
  return <AuthCircuit />;
}

export function PageGraphics({ variant = 'home', accent = BLUE, opacity = 1 }: Props) {
  const content =
    variant === 'home' ? <HexMarket accent={accent} whiteAccents={false} /> :
    variant === 'portfolio' ? <PortfolioGraphic accent={accent} /> :
    variant === 'profile' ? <ProfileGraphic accent={accent} /> :
    variant === 'auth' ? <AuthGraphic /> :
    variant === 'model-pinaka' ? <ModelGraphic accent={accent} /> :
    variant === 'model-trishul' ? <ModelGraphic accent={accent} alternate /> :
    variant === 'terminal' ? <PlatformGraphic accent={accent} /> :
    <PlatformGraphic accent={accent} />;

  return <Shell opacity={opacity}>{content}</Shell>;
}
