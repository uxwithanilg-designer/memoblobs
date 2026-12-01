// The road bends. Getaway Gunner's road is straight in the game's own space (everything drives along +z), and the
// world is curved when it's drawn: every vertex is pushed sideways and up or down by the square of its distance
// from the camera along the road, so the road behind you sweeps away round long bends and over hills and dips, and the
// country curves with it. The bend changes slowly as you drive. Hit tests use the same formula (bendPoint) so what you
// aim at is where it's drawn.
import * as THREE from "three";

/** x: sideways curvature, y: up/down curvature, z: the camera's z (the bend is zero there) */
export const bendU = { value: new THREE.Vector3(0, 0, 0) };

const PROJECT = `vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
vec4 bendW = modelMatrix * mvPosition;
float bendD = bendW.z - uBend.z;
bendW.x += uBend.x * bendD * bendD;
bendW.y += uBend.y * bendD * bendD;
mvPosition = viewMatrix * bendW;
gl_Position = projectionMatrix * mvPosition;`;

/** make a material bend with the road */
export function bent<T extends THREE.Material>(m: T, extra?: (sh: THREE.WebGLProgramParametersWithUniforms) => void): T {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBend = bendU;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform vec3 uBend;").replace("#include <project_vertex>", PROJECT);
    extra?.(sh);
  };
  const key = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => key() + "|bend" + (extra ? "+" + extra.toString().length : "");
  return m;
}

/** where a point in road space is drawn */
export function bendPoint(v: THREE.Vector3) {
  const b = bendU.value, d = v.z - b.z;
  v.x += b.x * d * d; v.y += b.y * d * d;
  return v;
}
export function bendX(z: number) { const b = bendU.value, d = z - b.z; return b.x * d * d; }
export function bendY(z: number) { const b = bendU.value, d = z - b.z; return b.y * d * d; }
