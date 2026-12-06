// The dune height field, shared by the sand mesh, the caravan and the footprints.
import * as THREE from 'three';

/** Dune height: flat sand along the path (|x| < 4.5), dunes rising on both sides. */
export function duneHeight(x: number, z: number) {
  const d = 0.9 * Math.sin(x * 0.16 + z * 0.06) + 0.6 * Math.sin(x * 0.07 - z * 0.12 + 1.3) + 0.25 * Math.sin(x * 0.45 + z * 0.27);
  const rise = THREE.MathUtils.smoothstep(Math.abs(x), 4.5, 16);
  const ripple = 0.025 * Math.sin(z * 2.6 + x * 0.8) * Math.sin(x * 1.3);
  return Math.max(0, d + 0.9) * 2.2 * rise + ripple;
}
