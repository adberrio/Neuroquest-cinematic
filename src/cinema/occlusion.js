// A small, temporary occupancy field in the construction worker. Bake
// near-contact occlusion between dendrites and between large fibers. This
// costs one byte per vertex at runtime, with no screen-space effects.
export function occlusion(blocks) {
  const size = 144,
    stride = size * size,
    scale = 10.5;
  const grid = new Uint8Array(size ** 3);
  const index = (x, y, z) =>
    Math.floor(x * scale + 72) +
    Math.floor(y * scale + 72) * size +
    Math.floor(z * scale + 72) * stride;
  for (const { position: p } of blocks) {
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i],
        y = p[i + 1],
        z = p[i + 2];
      if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) < 6.76) {
        const j = index(x, y, z);
        grid[j] = Math.min(5, grid[j] + 1);
      }
    }
  }
  const blur = new Uint8Array(grid.length);
  for (let i = stride; i < grid.length - stride; i++) {
    blur[i] =
      4 * grid[i] +
      grid[i - 1] +
      grid[i + 1] +
      grid[i - size] +
      grid[i + size] +
      grid[i - stride] +
      grid[i + stride];
  }
  for (const block of blocks) {
    const { position: p, normal: n } = block;
    const shade = (block.shade = new Uint8Array(p.length / 3));
    shade.fill(255);
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i],
        y = p[i + 1],
        z = p[i + 2];
      if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) > 6.19) continue;
      const dx = n[i] / 127,
        dy = n[i + 1] / 127,
        dz = n[i + 2] / 127;
      const contact = blur[index(x + 0.112 * dx, y + 0.112 * dy, z + 0.112 * dz)];
      const fill = blur[index(x + 0.249 * dx, y + 0.249 * dy, z + 0.249 * dz)];
      shade[i / 3] = Math.round(255 / (1 + 0.024 * contact + 0.011 * fill));
    }
  }
  return blocks;
}
