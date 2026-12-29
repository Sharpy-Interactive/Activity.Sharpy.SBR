import React, { useId } from 'react';
import type { RelicId } from './frontier-types.js';
import './frontier-relic-art.css';

type Ids = { bone: string; flesh: string; hatch: string; cross: string; haze: string };
type PartProps = { g: Ids; found: boolean };
type ShapeProps = { g: Ids; d: string };

const ref = (id: string): string => `url(#${id})`;

function Bone({ g, d }: ShapeProps): React.JSX.Element {
  return <path className="rl-line" fill={ref(g.bone)} d={d} />;
}
function Flesh({ g, d }: ShapeProps): React.JSX.Element {
  return <path className="rl-line" fill={ref(g.flesh)} d={d} />;
}
function Shade({ g, d, cross = false }: ShapeProps & { cross?: boolean }): React.JSX.Element {
  return <path fill={ref(cross ? g.cross : g.hatch)} stroke="none" opacity={0.85} d={d} />;
}
function Thin({ d }: { d: string }): React.JSX.Element {
  return <path className="rl-thin" d={d} />;
}
function Crack({ d }: { d: string }): React.JSX.Element {
  return <path className="rl-crack" d={d} />;
}
function Fibres({ d }: { d: string }): React.JSX.Element {
  return <path className="rl-fibre" d={d} />;
}
function Tube({ d, w, kind }: { d: string; w: number; kind: 'flesh' | 'bone' | 'cart' }): React.JSX.Element {
  return (
    <>
      <path className="rl-tube-ink" strokeWidth={w + 1.4} d={d} />
      <path className={`rl-tube-${kind}`} strokeWidth={w} d={d} />
    </>
  );
}
function Stain({ found, children }: { found: boolean; children: React.ReactNode }): React.JSX.Element | null {
  return found ? <g>{children}</g> : null;
}
function Drip({ d, x, y }: { d: string; x: number; y: number }): React.JSX.Element {
  return (
    <>
      <path className="rl-blood-line" d={d} />
      <ellipse className="rl-blood" cx={x} cy={y} rx={1.3} ry={1.8} />
    </>
  );
}

function Skull({ g, found }: PartProps): React.JSX.Element {
  return (
    <>
      <Bone g={g} d="M18 40L20 51Q32 58 44 51L46 40Z" />
      <Bone g={g} d="M32 4C18 4 10 14 11 26C11 32 14 36 18 38L19 45L24 48H40L45 45L46 38C50 36 53 32 53 26C54 14 46 4 32 4Z" />
      <Shade g={g} d="M11 26C10 14 18 5 27 4C19 12 17 22 18 31L18 38C14 36 11 32 11 26Z" />
      <Shade g={g} d="M53 26C54 14 46 4 37 4C45 12 47 22 46 31L46 38C50 36 53 32 53 26Z" cross />
      <Shade g={g} d="M17 37Q24 42 30 37L30 41Q24 45 17 41Z" cross />
      <Thin d="M13 18Q17 14 21 15Q25 11 29 13Q32 10 35 13Q39 11 43 15Q47 14 51 18M32 4L33 8L31 12L32 16M14 33Q16 40 22 41M50 33Q48 40 42 41M13 24Q16 22 19 24" />
      <path className="rl-line" fill="none" d="M17 24Q24 20 30 24M34 24Q40 20 47 24" />
      <ellipse className="rl-ink" cx={24} cy={29} rx={6} ry={5.2} />
      <ellipse className="rl-ink" cx={40} cy={29} rx={6} ry={5.2} />
      <path className="rl-thin" d="M19 31Q24 35 29 31M35 31Q40 35 45 31" />
      <path className="rl-line" fill={ref(g.bone)} d="M30 25Q32 23 34 25L33.5 32H30.5Z" />
      <path className="rl-ink" d="M32 32L28.5 41L30.5 40L32 41.5L33.5 40L35.5 41Z" />
      <path className="rl-line" fill={ref(g.bone)} d="M23.5 42h17v4.6h-17z" />
      <path className="rl-thin" d="M26 42v4.6M28.5 42v4.6M31 42v4.6M33 42v4.6M35.5 42v4.6M38 42v4.6M24.5 49.5h15M27 47v3M29.5 47v3M32 47v3M34.5 47v3M37 47v3" />
      <Crack d="M38 5L35 12L38 16L35 22L37 26M14 33L17 35L16 38" />
      <Stain found={found}>
        <Drip d="M21 33C20 38 21 43 22 47" x={22} y={49} />
        <Drip d="M41 33C42 37 41 41 42 44" x={42} y={46} />
        <path className="rl-blood" d="M38 7C41 6 44 9 43 12C42 15 38 14 37 11C36 9 36 8 38 7ZM29 43h2v3.6h-2zM34 47h2v3h-2z" />
        <path className="rl-blood-line" d="M35 12L38 16L35 22" />
      </Stain>
    </>
  );
}

function Eyeball({ g, x, found }: { g: Ids; x: number; found: boolean }): React.JSX.Element {
  return (
    <g transform={`translate(${x} 25)`}>
      <circle className="rl-line" r={11} fill={ref(g.bone)} />
      <path fill={ref(g.hatch)} d="M-10.5 -3A11 11 0 0 0 8 8.5A9 9 0 0 1 -10.5 -3Z" />
      <path className="rl-vein" d="M11 -2Q6 -3 5 -1M-11 3Q-7 4 -6 2M3 -11Q4 -7 2 -6M-3 11Q-4 8 -2 6M10 5Q7 4 6 5M8 -7Q6 -5 6 -3M-9 -6Q-7 -4 -6 -3" />
      <circle r={5.2} fill={ref(g.flesh)} stroke="var(--relic-ink)" strokeWidth={0.7} />
      <circle className="rl-ink" r={2.2} />
      <circle className="rl-hi" cx={-1.6} cy={-1.8} r={0.9} />
      <path className="rl-thin" d="M0 -5.2V-3.2M3.7 -3.7L2.3 -2.3M5.2 0H3.2M-3.7 -3.7L-2.3 -2.3M-5.2 0H-3.2" />
      {found && <path className="rl-blood" d={x < 32 ? 'M-9 -2C-6 -5 -3 -3 -4 0C-5 3 -9 3 -9 -2Z' : 'M5 4C8 2 10 5 8 7C6 9 3 7 5 4Z'} />}
    </g>
  );
}

function Eyes({ g, found }: PartProps): React.JSX.Element {
  return (
    <>
      <Tube d="M17 14L19 5M47 14L45 5" w={3} kind="flesh" />
      <Tube d="M20 35C24 42 28 46 32 50C36 46 40 42 44 35M32 50V61" w={3.2} kind="flesh" />
      <Fibres d="M22 38C25 43 29 47 31 50M42 38C39 43 35 47 33 50M32 52V60" />
      <Thin d="M25 44Q22 48 19 49M39 44Q42 48 45 49M28 47Q26 52 22 54M36 47Q38 52 42 54" />
      <path className="rl-vein" d="M25 44Q22 48 19 49M39 44Q42 48 45 49" />
      <Eyeball g={g} x={17} found={found} />
      <Eyeball g={g} x={47} found={found} />
      <Stain found={found}>
        <Drip d="M17 31C16 38 18 44 17 50" x={17} y={52} />
        <Drip d="M49 31C50 37 49 43 50 49" x={50} y={51} />
        <path className="rl-blood" d="M28 59h8l-1 2h-6z" />
      </Stain>
    </>
  );
}

function EarShape({ g, found }: PartProps): React.JSX.Element {
  return (
    <>
      <Bone g={g} d="M20 7C9 6 5 18 8 31C10 41 16 47 21 50C25 52 28 48 27 44C31 38 32 28 30 20C28 12 25 7 20 7Z" />
      <Shade g={g} d="M9 22C8 30 10 38 15 44L13 45C8 40 6 30 7 22Z" />
      <Shade g={g} d="M22 47C25 49 27 47 27 44L30 38C28 45 26 50 22 47Z" cross />
      <path className="rl-thin" d="M19 11C11 11 9 20 11 30C12 36 16 42 20 45M20 17C14 17 13 25 16 31C18 35 22 36 24 33C26 29 25 24 22 22" />
      <path className="rl-ink" opacity={0.55} d="M18 26C16 31 19 35 23 34C24 31 22 27 18 26Z" />
      <path className="rl-line" fill={ref(g.bone)} d="M27 33C30 33 31 37 28 39Z" />
      <Crack d="M9 24L12 27L10 31L13 34" />
      <Stain found={found}>
        <Drip d="M23 49C23 53 24 56 24 59" x={24} y={61} />
        <path className="rl-blood" d="M14 18C17 16 19 19 17 22C15 23 12 21 14 18Z" />
      </Stain>
    </>
  );
}

function Ears({ g, found }: PartProps): React.JSX.Element {
  return (
    <>
      <g transform="translate(2 2) scale(.8)"><EarShape g={g} found={found} /></g>
      <g transform="translate(62 2) scale(-.8 .8)"><EarShape g={g} found={false} /></g>
      <path className="rl-thin" d="M28 47C26 41 30 39 32 43C34 39 38 41 36 47" />
      <circle className="rl-line" cx={32} cy={53} r={7} fill={ref(g.bone)} />
      <path className="rl-line" fill="none" d="M32 53m-1 0a1 1 0 1 1 1.5 .8a3 3 0 1 1 -3.2 -3a5 5 0 0 1 5.8 6a6.4 6.4 0 0 1 -8 3" />
      <circle className="rl-ink" cx={36} cy={57} r={1} />
    </>
  );
}

function Heart({ g, found }: PartProps): React.JSX.Element {
  return (
    <>
      <Tube d="M30 24C28 12 34 6 42 8C47 10 47 15 44 15M38 24C42 20 48 20 53 23M24 22L22 8" w={4.4} kind="flesh" />
      <Flesh g={g} d="M32 57C20 47 13 37 15 28C17 20 26 20 30 24H34C40 19 48 22 49 29C51 38 42 49 32 57Z" />
      <Shade g={g} d="M49 29C51 38 42 49 32 57C42 46 44 36 40 26C44 24 48 25 49 29Z" cross />
      <Shade g={g} d="M15 28C13 36 20 46 32 57C22 46 19 36 22 26C18 22 15 24 15 28Z" />
      <path className="rl-thin" d="M30 26C30 36 32 46 33 54" />
      <Fibres d="M20 28C20 36 25 44 30 50M24 26C24 34 27 42 31 48M36 27C40 32 43 38 43 42M40 26C45 31 46 37 44 43M17 31C18 38 23 45 28 51" />
      <path className="rl-vein" d="M30 28C24 30 20 34 20 42M31 31C38 29 44 32 45 38M22 34C19 35 18 38 18 40M26 31C27 36 25 40 24 44M40 30C42 32 44 33 46 33" />
      <path className="rl-thin" d="M44 15C42 13 38 14 38 19" />
      <Stain found={found}>
        <path className="rl-blood" d="M20 36C24 34 26 38 24 42C22 44 18 42 20 36ZM38 44C41 43 43 46 41 48C39 49 36 47 38 44Z" />
        <Drip d="M32 57C31 59 33 61 32 62" x={32} y={62.5} />
        <path className="rl-blood-line" d="M52 23C54 26 53 29 54 32M22 8L21 4" />
      </Stain>
    </>
  );
}

const RIB_OUT = [11, 8, 6, 7, 10, 15];

function Ribcage({ g, found }: PartProps): React.JSX.Element {
  const ribs = RIB_OUT.flatMap((out, i) => {
    const y = 13 + i * 6.4;
    const left = `M30 ${y}C${24 - i} ${y - 5} ${out} ${y - 3} ${out + 2} ${y + 13}`;
    const right = `M34 ${y}C${40 + i} ${y - 5} ${64 - out} ${y - 3} ${62 - out} ${y + 13}`;
    return [left, right];
  });
  return (
    <>
      <Tube d="M29 11C22 6 14 7 7 10M35 11C42 6 50 7 57 10" w={2.4} kind="bone" />
      {ribs.map((d) => <path key={d} className="rl-tube-ink" strokeWidth={4.4} d={d} />)}
      {ribs.map((d) => <path key={`b${d}`} className="rl-tube-bone" strokeWidth={3} d={d} />)}
      {ribs.map((d) => <path key={`c${d}`} className="rl-tube-cart" strokeWidth={3} pathLength={100} strokeDasharray="24 100" d={d} />)}
      {ribs.map((d) => <path key={`s${d}`} className="rl-thin" strokeWidth={0.6} transform="translate(0 1.1)" d={d} />)}
      <Bone g={g} d="M28.5 8H35.5L36 16L34.5 17V42L32 49L29.5 42V17L28 16Z" />
      <Shade g={g} d="M33 17H34.5V42L32 49Z" cross />
      <Thin d="M28.5 16H35.5" />
      <Crack d="M32 20L33.5 25L31.5 30M15 25L12 29L14 33" />
      <Stain found={found}>
        <path className="rl-blood" d="M30 24C33 22 35 25 33 28C31 30 28 27 30 24Z" />
        <Drip d="M12 40C11 46 12 52 11 56" x={11} y={58} />
        <Drip d="M50 38C51 43 50 48 51 51" x={51} y={53} />
        <path className="rl-blood-line" d="M14 31L12 36" />
      </Stain>
    </>
  );
}

function Vertebra({ g, i, found }: { g: Ids; i: number; found: boolean }): React.JSX.Element {
  const y = 3 + i * 7.6;
  const cx = 32 + 3 * Math.sin(i * 0.8);
  const w = 8 + i * 1.1;
  const t = w / 2 + 5 + i * 0.4;
  return (
    <g transform={`translate(${cx - 32} 0)`}>
      <Bone g={g} d={`M${32 - w / 2} ${y + 2}L${32 - t} ${y + 1}L${32 - t + 1} ${y + 3.4}L${32 - w / 2} ${y + 4.4}ZM${32 + w / 2} ${y + 2}L${32 + t} ${y + 1}L${32 + t - 1} ${y + 3.4}L${32 + w / 2} ${y + 4.4}Z`} />
      <Bone g={g} d={`M${32 - w / 2} ${y}H${32 + w / 2}Q${33 + w / 2} ${y + 2.6} ${32 + w / 2} ${y + 5.4}H${32 - w / 2}Q${31 - w / 2} ${y + 2.6} ${32 - w / 2} ${y}Z`} />
      <Shade g={g} d={`M${32 + 1} ${y + 0.4}H${32 + w / 2 - 0.4}V${y + 5}H${33}Z`} cross />
      <path className="rl-line" fill={ref(g.bone)} d={`M30.6 ${y - 0.6}Q32 ${y - 1.4} 33.4 ${y - 0.6}L33 ${y + 6.4}H31Z`} />
      <Flesh g={g} d={`M${32 - w / 2 + 0.6} ${y + 5.6}Q32 ${y + 7.4} ${32 + w / 2 - 0.6} ${y + 5.6}L${32 + w / 2 - 1} ${y + 6.8}Q32 ${y + 8.2} ${32 - w / 2 + 1} ${y + 6.8}Z`} />
      {i === 3 && <Crack d={`M${32 - w / 2} ${y + 1}L${30} ${y + 3}L${31} ${y + 5}`} />}
      {found && i === 2 && <Drip d={`M${32 + t - 1} ${y + 3}C${32 + t} ${y + 6} ${32 + t - 1} ${y + 9} ${32 + t} ${y + 11}`} x={32 + t} y={y + 13} />}
      {found && i === 5 && <path className="rl-blood" d={`M27 ${y + 1}C31 ${y - 1} 35 ${y + 2} 32 ${y + 4}C29 ${y + 6} 25 ${y + 4} 27 ${y + 1}Z`} />}
    </g>
  );
}

function Spine({ g, found }: PartProps): React.JSX.Element {
  return (
    <>
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <Vertebra key={i} g={g} i={i} found={found} />)}
      <Stain found={found}>
        <path className="rl-blood-line" d="M32 58L31 62" />
      </Stain>
    </>
  );
}

function ArmBones({ g }: { g: Ids }): React.JSX.Element {
  return (
    <>
      <g transform="translate(14 8) rotate(55)">
        <Bone g={g} d="M-1 0A3.6 3.6 0 1 1 3 -3L6 -1.6H21L24 -4.4L27 -2.6L26 0L27 2.6L24 4.4L21 1.6H6Z" />
        <Shade g={g} d="M6 0.4H21L24 3.6L21 1.6H6Z" cross />
        <Thin d="M8 -0.4H20" />
        <Flesh g={g} d="M3 -4C9 -11 19 -10 24 -4.6L21 -2.4C17 -5.4 10 -5.8 5 -2.4Z" />
        <Fibres d="M5 -6C10 -9 17 -8 22 -5M6 -4.6C11 -7 16 -6 20.6 -3.6M9 -8.6C14 -10 18 -8 22 -6M7 -3.4C12 -5 16 -4.4 19 -2.8" />
      </g>
      <g transform="translate(27.8 27.7) rotate(40)">
        <Bone g={g} d="M-2 -2.6Q-3 -0.4 -2 1.6L2 1.2H24L26 0.2V-1.6L24 -2.4H3Z" />
        <Bone g={g} d="M1 2.2H23L27 3L26.4 5L23 4.4H4Z" />
        <Flesh g={g} d="M0 -3C6 -10 18 -9.6 25 -3.4L23 -2.4C16 -6 8 -6 3 -2.2Z" />
        <Fibres d="M3 -4.4C9 -8 17 -8 23 -4M6 -5.4C11 -8 17 -7.4 21 -5M5 -3.4C11 -6 16 -5.6 22 -3.6M10 -8.6C14 -9 18 -8 22 -6" />
        <Thin d="M5 -0.6H22M5 3.4H22" />
        <path className="rl-line" fill={ref(g.bone)} d="M27 -2L29 -3L35 -3.4L35 -1.8L29 -1ZM27 0L35 0.2V1.6H27ZM27 2.4L34 3V4.4L27 4.2Z" />
        <Thin d="M30 -3.4V4M32.4 -3.4V4" />
      </g>
    </>
  );
}

function Arm({ g, found, mirror }: PartProps & { mirror: boolean }): React.JSX.Element {
  return (
    <g transform={mirror ? 'translate(64 0) scale(-1 1)' : undefined}>
      <ArmBones g={g} />
      <Crack d="M20 21L23 23L22 27" />
      <Stain found={found}>
        <path className="rl-blood" d="M20 12C24 10 27 13 25 16C22 18 18 16 20 12ZM38 33C41 32 44 35 42 38C39 39 36 36 38 33Z" />
        <Drip d="M31 40C32 45 31 49 32 52" x={32} y={54} />
        <Drip d="M49 50C50 54 49 57 50 60" x={50} y={61.6} />
        <path className="rl-blood-line" d="M12 16L10 22" />
      </Stain>
    </g>
  );
}

function Leg({ g, found, x, flip }: PartProps & { x: number; flip: boolean }): React.JSX.Element {
  return (
    <g transform={`translate(${x} 0)${flip ? ' scale(-1 1)' : ''}`}>
      <Flesh g={g} d="M-3 11C-9 14 -11 24 -7 31L-2.4 30C-5 23 -4 16 -1.6 12Z" />
      <Fibres d="M-3 13C-7 17 -8 24 -6 29M-5.6 14C-9 18 -9.4 24 -7 29.6M-1.6 15C-4 19 -4.4 24 -3 28" />
      <Bone g={g} d="M-2 7C-6 8 -7.6 4 -5 2C-2 0 1 2.4 0.6 5L2.4 11L2 29C5 29.4 6 31 5 32.4L-5 32.4C-6 30.6 -4 29 -2 29.2L-1.6 11Z" />
      <Shade g={g} d="M0.6 12L2 29L0 29L0.2 12Z" cross />
      <ellipse className="rl-line" cx={0} cy={36} rx={3.2} ry={3.6} fill={ref(g.bone)} />
      <Bone g={g} d="M-5 40.6H5L4.4 43L1.8 44L1.8 55C4 55.6 4.4 58 3 59.6H-3C-4.4 58 -3.4 56 -1.6 55L-1.6 44L-4.4 43Z" />
      <Bone g={g} d="M6 41.6L8.6 41.6L8.2 57L6.2 58.4L5.6 55Z" />
      <Shade g={g} d="M0.2 45L1.8 55L0 55Z" cross />
      <Thin d="M-3 21H1M-3 24H1M-3 26.6H1M-0.8 47H0.6M-0.8 50H0.6" />
      <Crack d="M-1 17L1 19L-0.6 22" />
      <Stain found={found}>
        <path className="rl-blood" d="M-5 13C-2 12 0 14 -2 17C-4 18 -6 16 -5 13Z" />
        <Drip d="M3 30C4 35 3 38 4 41" x={4} y={43} />
        <path className="rl-blood-line" d="M-1.6 46L-1 52" />
      </Stain>
    </g>
  );
}

function Legs({ g, found }: PartProps): React.JSX.Element {
  return (
    <>
      <Leg g={g} found={found} x={18} flip={false} />
      <Leg g={g} found={false} x={46} flip />
    </>
  );
}

function renderPart(id: RelicId, props: PartProps): React.JSX.Element {
  switch (id) {
    case 'head': return <Skull {...props} />;
    case 'eyes': return <Eyes {...props} />;
    case 'ears': return <Ears {...props} />;
    case 'heart': return <Heart {...props} />;
    case 'ribcage': return <Ribcage {...props} />;
    case 'spine': return <Spine {...props} />;
    case 'left_arm': return <Arm {...props} mirror={false} />;
    case 'right_arm': return <Arm {...props} mirror />;
    case 'legs': return <Legs {...props} />;
  }
}

export function FrontierRelicArt({ id, found = true, size = 44 }: { id: RelicId; found?: boolean; size?: number }): React.JSX.Element {
  const uid = `fra${useId().replace(/:/g, '')}`;
  const g: Ids = { bone: `${uid}b`, flesh: `${uid}f`, hatch: `${uid}h`, cross: `${uid}x`, haze: `${uid}z` };
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false" className={`frontier-relic-art${found ? '' : ' is-locked'}`}>
      <defs>
        <linearGradient id={g.bone} x1="0" y1="0" x2="1" y2="1">
          <stop className="rl-s-hi" offset="0" /><stop className="rl-s-mid" offset=".5" /><stop className="rl-s-lo" offset="1" />
        </linearGradient>
        <linearGradient id={g.flesh} x1="0" y1="0" x2="1" y2="1">
          <stop className="rl-f-hi" offset="0" /><stop className="rl-f-lo" offset="1" />
        </linearGradient>
        <radialGradient id={g.haze}>
          <stop className="rl-g-in" offset="0" /><stop className="rl-g-mid" offset=".6" /><stop className="rl-g-out" offset="1" />
        </radialGradient>
        <pattern id={g.hatch} width="2.2" height="2.2" patternUnits="userSpaceOnUse" patternTransform="rotate(40)">
          <path className="rl-hatch-line" d="M0 0V2.2" />
        </pattern>
        <pattern id={g.cross} width="2" height="2" patternUnits="userSpaceOnUse" patternTransform="rotate(40)">
          <path className="rl-hatch-line" d="M0 0V2M0 0H2" />
        </pattern>
      </defs>
      {found && <circle className="frontier-relic-haze" cx={32} cy={32} r={31} fill={ref(g.haze)} />}
      {renderPart(id, { g, found })}
    </svg>
  );
}
