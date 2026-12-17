import * as T from '../../vendor/three.module.js';

// Meshopt already clusters neighbouring triangles in the index buffer.
// Bound small contiguous runs rather than building a second copy of the
// mesh. A hit still tests the original, double-sided triangles. This path
// assumes static indexed geometry with no skinning or vertex displacement.
export function indexSurface(mesh) {
  const { geometry: g } = mesh;
  const vertices = g.attributes.position,
    indices = g.index.array;
  const block = 48 * 3;
  const bounds = [];
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3();
  for (let start = 0; start < indices.length; start += block) {
    const box = new T.Box3();
    const end = Math.min(start + block, indices.length);
    for (let i = start; i < end; i++)
      box.expandByPoint(a.fromBufferAttribute(vertices, indices[i]));
    bounds.push(box);
  }
  const local = new T.Ray(),
    inverse = new T.Matrix4(),
    point = new T.Vector3();
  mesh.raycast = function (raycaster, intersections) {
    local.copy(raycaster.ray).applyMatrix4(inverse.copy(mesh.matrixWorld).invert());
    if (!local.intersectsBox(g.boundingBox)) return;
    for (let k = 0; k < bounds.length; k++) {
      if (!local.intersectsBox(bounds[k])) continue;
      const end = Math.min((k + 1) * block, indices.length);
      for (let i = k * block; i < end; i += 3) {
        a.fromBufferAttribute(vertices, indices[i]);
        b.fromBufferAttribute(vertices, indices[i + 1]);
        c.fromBufferAttribute(vertices, indices[i + 2]);
        if (!local.intersectTriangle(a, b, c, false, point)) continue;
        point.applyMatrix4(mesh.matrixWorld);
        const distance = point.distanceTo(raycaster.ray.origin);
        if (distance < raycaster.near || distance > raycaster.far) continue;
        intersections.push({
          distance,
          point: point.clone(),
          object: mesh,
          faceIndex: i / 3,
          face: { a: indices[i], b: indices[i + 1], c: indices[i + 2] },
        });
      }
    }
  };
}
