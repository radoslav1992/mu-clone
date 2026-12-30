import * as THREE from 'three';

/** The files of finished shapes and pictures that the game has to have before it can draw anybody. */
const at = (file: string) => `${import.meta.env.BASE_URL}models/${file}`;

/** The shapes are packed with gzip, because no server does that by itself for a file type it does not know. One that did would leave nothing to unpack. */
export async function shapes(file: string, tries = 3): Promise<ArrayBuffer> {
  try {
    const r = await fetch(at(file));
    if (!r.ok) throw new Error(`${file}: ${r.status}`);
    const raw = await r.arrayBuffer(), head = new Uint8Array(raw, 0, 2);
    if (head[0] !== 0x1f || head[1] !== 0x8b) return raw;
    return await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  } catch (e) {
    if (tries < 2) throw e;
    await new Promise((ok) => setTimeout(ok, 700));
    return shapes(file, tries - 1);
  }
}
/** A picture may be missing: people then go without a painted face, which is better than nobody at all. */
export const picture = (file: string) => new THREE.TextureLoader().loadAsync(at(file)).catch(() => null);
