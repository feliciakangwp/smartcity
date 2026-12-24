// Data passed between a system's own modules: for each from → to module pair, one
// trolley carries documents from the sending pod round the campus to the receiving pod,
// hands them over and returns. Pod positions match ModuleCampus.
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { System } from '@/types/domain';
import { moduleFlowPairs, type ModuleFlowPair } from '@/lib/dataFlows';
import { useWorld } from '@/store/world';
import { boxGeo, cylGeo, mat } from '../materials';

const HANDOVER = 2;

/** Local position of module pod `i` of `n` in a campus of footprint `f` (see ModuleCampus). */
export const podAngle = (i: number, n: number) => (i / n) * Math.PI * 2;

interface Path {
  pts: THREE.Vector2[];
  cum: number[];
  total: number;
}

/** From the front of the sending pod, round the outside of the campus by the shorter way, to the front of the receiving pod. */
function podPath(a: number, b: number, f: number): Path {
  const door = f * 0.47;
  const ring = f * 0.52;
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  const steps = Math.max(2, Math.ceil(Math.abs(d) / 0.25));
  const pts = [new THREE.Vector2(Math.cos(a) * door, Math.sin(a) * door)];
  for (let k = 0; k <= steps; k++) {
    const t = a + (d * k) / steps;
    pts.push(new THREE.Vector2(Math.cos(t) * ring, Math.sin(t) * ring));
  }
  pts.push(new THREE.Vector2(Math.cos(b) * door, Math.sin(b) * door));
  const cum = [0];
  for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + pts[k].distanceTo(pts[k - 1]));
  return { pts, cum, total: cum[cum.length - 1] || 1 };
}

function at(p: Path, dist: number, reverse: boolean, out: { x: number; z: number; heading: number }) {
  const d = reverse ? p.total - dist : dist;
  let k = 1;
  while (k < p.pts.length - 1 && p.cum[k] < d) k++;
  const a = p.pts[k - 1];
  const b = p.pts[k];
  const t = Math.min(1, Math.max(0, (d - p.cum[k - 1]) / (p.cum[k] - p.cum[k - 1] || 1)));
  out.x = a.x + (b.x - a.x) * t;
  out.z = a.y + (b.y - a.y) * t;
  const dx = (b.x - a.x) * (reverse ? -1 : 1);
  const dz = (b.y - a.y) * (reverse ? -1 : 1);
  out.heading = Math.atan2(-dz, dx);
  return out;
}

export function ModuleCouriers({ system, f, accent }: { system: System; f: number; accent: string }) {
  const modules = system.modules ?? [];
  // Only data between two built modules is carried; the rest waits for its modules to be built.
  const pairs = useMemo(() => moduleFlowPairs(system).filter((p) => p.built), [system]);
  if (!pairs.length) return null;
  const index = new Map(modules.map((m, i) => [m.id, i]));
  return (
    <group>
      {pairs.map((p, k) => (
        <Courier
          key={`${p.fromModuleId}>${p.toModuleId}`}
          pair={p}
          path={podPath(podAngle(index.get(p.fromModuleId)!, modules.length), podAngle(index.get(p.toModuleId)!, modules.length), f)}
          scale={Math.max(0.8, f * 0.06)}
          offset={k * 1.7}
          systemId={system.id}
          accent={accent}
        />
      ))}
    </group>
  );
}

const PAPER = mat('#ffffff', { roughness: 0.9 });

function Courier({ pair, path, scale, offset, systemId, accent }: { pair: ModuleFlowPair; path: Path; scale: number; offset: number; systemId: string; accent: string }) {
  const group = useRef<THREE.Group>(null);
  const docs = useRef<THREE.Group>(null);
  const clock = useRef(offset);
  const pos = useMemo(() => ({ x: 0, z: 0, heading: 0 }), []);
  const selectModule = useWorld((s) => s.selectModule);
  const speed = 5 * scale;
  const drive = path.total / speed;
  const cycle = drive * 2 + HANDOVER * 2;

  useFrame((_, dt) => {
    const w = useWorld.getState();
    if (w.showAmbient) clock.current += Math.min(dt, 0.1) * Math.max(w.speed, 0);
    const t = clock.current % cycle;
    let loaded: boolean;
    if (t < HANDOVER) {
      at(path, 0, false, pos);
      loaded = t > HANDOVER / 2;
    } else if (t < HANDOVER + drive) {
      at(path, (t - HANDOVER) * speed, false, pos);
      loaded = true;
    } else if (t < HANDOVER * 2 + drive) {
      at(path, path.total, false, pos);
      loaded = t < HANDOVER * 1.5 + drive;
    } else {
      at(path, (t - HANDOVER * 2 - drive) * speed, true, pos);
      loaded = false;
    }
    if (!group.current) return;
    group.current.position.set(pos.x, 0.2, pos.z);
    group.current.rotation.y = pos.heading;
    if (docs.current) docs.current.visible = loaded;
  });

  return (
    <group
      ref={group}
      onClick={(e) => {
        e.stopPropagation();
        selectModule(systemId, pair.toModuleId);
      }}
    >
      <group scale={scale}>
        {/* Small electric trolley in the system's colour, with a stack of documents while loaded */}
        <mesh geometry={boxGeo(1.6, 0.5, 0.9)} position={[0, 0.55, 0]} material={mat(accent, { roughness: 0.5 })} castShadow />
        <mesh geometry={boxGeo(0.5, 0.7, 0.86)} position={[0.6, 1.1, 0]} material={mat('#f3f6f9', { roughness: 0.5 })} />
        {[-0.5, 0.5].map((x) =>
          [-0.42, 0.42].map((z) => <mesh key={`${x}${z}`} geometry={cylGeo(0.2, 0.2, 0.14, 10)} position={[x, 0.2, z]} rotation-x={Math.PI / 2} material={mat('#16191c')} />),
        )}
        <group ref={docs} position={[-0.25, 0.85, 0]}>
          <mesh geometry={boxGeo(0.8, 0.1, 0.6)} material={mat('#f2b705', { roughness: 0.7 })} />
          <mesh geometry={boxGeo(0.72, 0.2, 0.52)} position={[0, 0.15, 0]} material={PAPER} />
        </group>
      </group>
    </group>
  );
}
