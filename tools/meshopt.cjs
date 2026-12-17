/* Pack the derivative atlas meshes as EXT_meshopt_compression GLBs.
 * Requires meshoptimizer 0.23.0 only during asset preparation. */
const fs = require('node:fs');
const { MeshoptEncoder: encoder } = require('meshoptimizer');

const align = (n) => (n + 3) & ~3;
async function pack(filename, output) {
  await encoder.ready;
  const ext = 'EXT_meshopt_compression';
  const extensions = [ext, 'KHR_mesh_quantization'];
  const fallback = { byteLength: 0, extensions: { [ext]: { fallback: true } } };
  const json = {
    asset: {
      version: '2.0',
      generator: 'NeuroQuest • modified FreeSurfer fsaverage, see BRAIN_MODEL_LICENSE.md',
    },
    extensionsRequired: extensions,
    extensionsUsed: extensions,
    scene: 0,
    scenes: [{ nodes: [] }],
    nodes: [],
    meshes: [],
    buffers: [{ byteLength: 0 }, fallback],
    accessors: [],
    bufferViews: [],
  };
  const binary = [];
  function view(bytes, byteStride, mode) {
    const count = bytes.length / byteStride;
    const data = encoder.encodeGltfBuffer(bytes, count, byteStride, mode);
    const dst = {
      buffer: 0,
      byteOffset: json.buffers[0].byteLength,
      byteLength: data.length,
      byteStride,
      count,
      mode,
    };
    binary.push(data, Buffer.alloc(align(data.length) - data.length));
    json.buffers[0].byteLength += align(data.length);
    const out = {
      buffer: 1,
      byteOffset: fallback.byteLength,
      byteLength: bytes.length,
      extensions: { [ext]: dst },
    };
    if (mode === 'ATTRIBUTES') Object.assign(out, { byteStride, target: 34962 });
    else out.target = 34963;
    fallback.byteLength += align(bytes.length);
    return json.bufferViews.push(out) - 1;
  }
  const access = (bufferView, count, type, componentType, byteOffset, extra = {}) =>
    json.accessors.push({ bufferView, count, type, componentType, byteOffset, ...extra }) - 1;
  const input = fs.readFileSync(filename);
  for (let i = 0; i < input.length; ) {
    const name = input.toString('ascii', i, i + 32).replace(/\x00+$/, '');
    const n = input.readUInt32LE(i + 32),
      k = input.readUInt32LE(i + 36);
    i += 40;
    const src = input.subarray(i, i + n * 16);
    i += n * 16;
    const idx = new Uint32Array(input.buffer, input.byteOffset + i, k);
    i += k * 4;
    const [order, unique] = encoder.reorderMesh(idx, true, true);
    const b = new Uint8Array(unique * 16);
    const min = [1e9, 1e9, 1e9],
      max = [-1e9, -1e9, -1e9];
    for (let j = 0; j < n; j++) {
      if (order[j] >= unique) continue;
      b.set(src.subarray(16 * j, 16 * j + 16), 16 * order[j]);
      for (let a = 0; a < 3; a++) {
        const p = src.readInt16LE(j * 16 + a * 2);
        min[a] = Math.min(min[a], p);
        max[a] = Math.max(max[a], p);
      }
    }
    const short = unique < 65535;
    const compact = short ? Uint16Array.from(idx) : idx;
    const indices = new Uint8Array(compact.buffer, compact.byteOffset, compact.byteLength);
    const va = view(b, 16, 'ATTRIBUTES');
    const ia = view(indices, short ? 2 : 4, 'TRIANGLES');
    const primitive = {
      attributes: {
        POSITION: access(va, unique, 'VEC3', 5122, 0, { min, max }),
        NORMAL: access(va, unique, 'VEC3', 5120, 8, { normalized: true }),
        _ATLAS: access(va, unique, 'VEC4', 5121, 12),
      },
      indices: access(ia, k, 'SCALAR', short ? 5123 : 5125, 0),
    };
    json.scenes[0].nodes.push(json.nodes.length);
    json.nodes.push({ name, mesh: json.meshes.length, scale: [0.00001, 0.00001, 0.00001] });
    json.meshes.push({ name, primitives: [primitive] });
  }
  const body = Buffer.from(JSON.stringify(json));
  const header = (...args) => Buffer.from(new Uint32Array(args).buffer);
  const glb = Buffer.concat([
    header(0x46546c67, 2, 0, align(body.length), 0x4e4f534a),
    body,
    Buffer.alloc(align(body.length) - body.length, 32),
    header(json.buffers[0].byteLength, 0x004e4942),
    ...binary,
  ]);
  glb.writeUInt32LE(glb.length, 8);
  fs.writeFileSync(output, glb);
  console.log(output, glb.length);
}
pack(...process.argv.slice(2));
