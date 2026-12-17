// Export the actual V2 surface, including its anatomical coordinate frame,
// for the offline title photograph. No alternate brain assets are needed.
import { readFile, writeFile } from 'node:fs/promises';
import { readMeshes } from '../../src/core/assets.js';
globalThis.fetch = async (url) => new Response(await readFile(url));
const parts = await readMeshes('detail');
const bytes = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
const result = [];
for (const { geometry: g, name } of parts) {
  const p = g.attributes.position.array;
  const index = Uint32Array.from(g.index.array);
  console.log(name, p.length / 3, index.length / 3);
  result.push(bytes(Uint32Array.of(p.length, index.length)), bytes(p), bytes(index));
}
await writeFile(process.argv[2], Buffer.concat(result));
