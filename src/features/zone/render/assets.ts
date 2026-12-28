// Завантаження зібраних ресурсів локації. Формат — власний і простий: стиснутий
// gzip файл, у ньому заголовок JSON і одразу за ним сирі масиви вершин. Збирає
// його `tools/zone_assets`: `scene.py` — місто, `lis.py` — ліс.
import * as THREE from 'three';

interface PackedMesh {
  readonly name: string;
  readonly vertices: number;
  readonly indices: number;
  readonly low: readonly [number, number, number];
  readonly span: readonly [number, number, number];
  readonly position: number;
  readonly normal: number;
  readonly uv: number;
  readonly light: number;
  readonly color: number;
  readonly index: number;
  /** Є лише там, де в сітці стоять окремі речі: корінь (x, z) і ознака. */
  readonly stand?: number;
}

export type Cell = readonly [x: number, y: number, w: number, h: number, metresWide: number, metresHigh: number];

/** Рослина: вид, x, y, z, висота, поворот, тон (r, g, b), небо, сонце. */
export type Plant = readonly [number, number, number, number, number, number, number, number, number, number, number];

export interface PackHeader {
  readonly meshes: readonly PackedMesh[];
  readonly plants: Readonly<Record<'now' | 'then', readonly Plant[]>>;
  readonly kinds: Readonly<Record<string, Cell>>;
}

/** `Own` — те, що кладе в заголовок лише ця локація. */
export interface Pack<Own = unknown> {
  readonly header: PackHeader & Own;
  geometry(name: string): THREE.BufferGeometry;
}

export function readPack<Own = unknown>(buffer: ArrayBuffer): Pack<Own> {
  const size = new DataView(buffer).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size))) as PackHeader & Own;
  const start = 4 + size;
  const byName = new Map(header.meshes.map((mesh) => [mesh.name, mesh]));
  return {
    header,
    geometry(name) {
      const mesh = byName.get(name);
      if (!mesh) throw new Error(`zone: no mesh ${name}`);
      const n = mesh.vertices;
      const packed = new Uint16Array(buffer, start + mesh.position, n * 4);
      // Позиції розпаковуємо в метри: шейдерам потрібні світові координати.
      const position = new Float32Array(n * 3);
      for (let i = 0; i < n; i += 1) {
        for (let k = 0; k < 3; k += 1) position[i * 3 + k] = mesh.low[k]! + (packed[i * 4 + k]! / 65535) * mesh.span[k]!;
      }
      const uv = new Float32Array(n * 2);
      const packedUv = new Uint16Array(buffer, start + mesh.uv, n * 2);
      for (let i = 0; i < uv.length; i += 1) uv[i] = packedUv[i]! / 1024;
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
      geometry.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Int8Array(buffer, start + mesh.normal, n * 4), 4), 3, 0, true));
      geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geometry.setAttribute('aLight', new THREE.BufferAttribute(new Uint16Array(buffer, start + mesh.light, n * 2), 2, true));
      geometry.setAttribute('aTint', new THREE.BufferAttribute(new Uint8Array(buffer, start + mesh.color, n * 4), 4, true));
      if (mesh.stand !== undefined) geometry.setAttribute('aStand', new THREE.BufferAttribute(new Float32Array(buffer, start + mesh.stand, n * 3), 3));
      const Index = n > 65535 ? Uint32Array : Uint16Array;
      geometry.setIndex(new THREE.BufferAttribute(new Index(buffer, start + mesh.index, mesh.indices), 1));
      return geometry;
    },
  };
}

/** Слабкий інтернет губить поодинокі файли: три спроби, перш ніж здатись. */
async function patiently<T>(load: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await load();
    } catch (error) {
      if (attempt === 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 900));
    }
  }
}

export function loadPack<Own = unknown>(url: string): Promise<Pack<Own>> {
  return patiently(async () => {
    const response = await fetch(url);
    if (!response.ok || !response.body) throw new Error(`zone: ${url} → ${response.status}`);
    return readPack<Own>(await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  });
}

export interface TextureOptions {
  /** Числа, а не колір: маска, світло, хмари. */
  readonly data?: boolean;
  readonly repeat?: boolean;
  readonly mipmaps?: boolean;
}

export async function loadTexture(url: string, { data = false, repeat = true, mipmaps = true }: TextureOptions = {}): Promise<THREE.Texture> {
  const texture = await patiently(() => new THREE.TextureLoader().loadAsync(url));
  texture.colorSpace = data ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  texture.anisotropy = repeat ? 4 : 1;
  texture.generateMipmaps = mipmaps;
  if (!mipmaps) texture.minFilter = THREE.LinearFilter;
  return texture;
}
