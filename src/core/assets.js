import * as T from '../../vendor/three.module.js';
import { MeshoptDecoder } from '../../vendor/meshopt_decoder.module.js';

export async function resource(file) {
  const response = await fetch(new URL('../../' + file, import.meta.url));
  if (!response.ok) throw new Error(file + ' • HTTP ' + response.status);
  return response;
}
export async function readJSON(file) {
  return (await resource(file)).json();
}
export async function unpack(file) {
  const response = await resource(file);
  const bytes = await response.arrayBuffer();
  // Some hosts serve .gz with Content-Encoding and browsers decompress it first.
  if (new DataView(bytes).getUint16(0) !== 0x1f8b) return bytes;
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

// Deliberately narrow GLB reader for the layout emitted by tools/meshopt.cjs.
// Positions are converted to millimetres. _ATLAS contains two annotation IDs,
// directional visibility and a local curvature term, all unsigned bytes.
export async function readMeshes(level) {
  const file = 'assets/anatomy/' + level + '.glb';
  if (!MeshoptDecoder.supported) throw new Error('WebAssembly unavailable');
  const bytes = await (await resource(file)).arrayBuffer();
  const h = new DataView(bytes);
  if (h.getUint32(0, true) !== 0x46546c67 || h.getUint32(8, true) !== bytes.byteLength)
    throw new Error('Invalid brain model');
  const n = h.getUint32(12, true);
  const asset = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, n)));
  await MeshoptDecoder.ready;
  const decode = (id) => {
    const a = asset.accessors[id];
    const v = asset.bufferViews[a.bufferView];
    const { count, byteOffset, byteLength, byteStride, mode } =
      v.extensions.EXT_meshopt_compression;
    if (count !== a.count || count > 1000000 || ![2, 4, 16].includes(byteStride))
      throw new Error('Unexpected mesh layout');
    const result = new Uint8Array(count * byteStride);
    const src = new Uint8Array(bytes, 28 + n + byteOffset, byteLength);
    MeshoptDecoder.decodeGltfBuffer(result, count, byteStride, src, mode);
    return result;
  };
  return asset.meshes.map(({ name, primitives: [p] }) => {
    const raw = decode(p.attributes.POSITION);
    const indices = decode(p.indices);
    const count = raw.byteLength / 16;
    const shorts = new Int16Array(raw.buffer);
    const positions = new Float32Array(count * 3);
    const normals = new Int8Array(count * 3);
    const ids = new Uint8Array(count * 2);
    const shading = new Uint8Array(count * 2);
    for (let i = 0; i < count; i++) {
      for (let j = 0; j < 3; j++) {
        positions[i * 3 + j] = shorts[i * 8 + j] / 100;
        normals[i * 3 + j] = raw[i * 16 + 8 + j];
      }
      ids[2 * i] = raw[i * 16 + 12];
      ids[2 * i + 1] = raw[i * 16 + 13];
      shading[2 * i] = raw[i * 16 + 14];
      shading[2 * i + 1] = raw[i * 16 + 15];
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(positions, 3));
    g.setAttribute('normal', new T.BufferAttribute(normals, 3, true));
    g.setAttribute('shading', new T.BufferAttribute(shading, 2, true));
    g.setAttribute('region', new T.BufferAttribute(new Uint8Array(count), 1, true));
    const Index = asset.accessors[p.indices].componentType === 5123 ? Uint16Array : Uint32Array;
    g.setIndex(new T.BufferAttribute(new Index(indices.buffer), 1));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return { name, geometry: g, ids };
  });
}
