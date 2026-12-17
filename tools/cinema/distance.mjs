// Reuse the real geometry to bake the diffuse impression of more distant
// tissue, beyond the stereo meshes. No signals are baked into the lighting.
import { writeFile } from 'node:fs/promises';
import { grayMatter, whiteMatter } from '../../src/cinema/morphology.js';

const bytes = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
for (const [name, grow] of [
  ['cortex', grayMatter],
  ['myelin', whiteMatter],
]) {
  const result = [];
  const blocks = grow(true);
  result.push(bytes(Uint32Array.of(blocks.length)));
  for (const { position, index, traits } of blocks) {
    const colors = Uint8Array.from({ length: index.length / 3 }, (_, i) =>
      Math.floor(traits[index[i * 3] * 4]),
    );
    result.push(
      bytes(Uint32Array.of(position.length, index.length)),
      bytes(position),
      bytes(Uint32Array.from(index)),
      bytes(colors),
    );
  }
  await writeFile(process.argv[2] + '/' + name + '.raw', Buffer.concat(result));
}
