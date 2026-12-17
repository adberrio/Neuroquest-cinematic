import { grayMatter, whiteMatter } from './morphology.js';
import { batch } from './batches.js';

self.onmessage = ({ data: { lean } }) => {
  for (const [name, grow] of [
    ['cortex', grayMatter],
    ['myelin', whiteMatter],
  ]) {
    const blocks = batch(grow(lean));
    const transfers = blocks.flatMap((block) =>
      Object.values(block)
        .filter(ArrayBuffer.isView)
        .map((a) => a.buffer),
    );
    self.postMessage({ name, blocks }, transfers);
  }
  self.close();
};
