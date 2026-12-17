import { failStatic } from './ui.js';

// If a module download fails before the renderer starts, keep the same
// clearly labelled MRI reference and retry path as a failed model load.
const phone = Boolean(document.getElementById('vr'));
const client = phone ? import('../vr/viewer.js') : import('../web/explorer.js');
client.catch((error) => {
  console.error('NeuroQuest modules unavailable', error);
  failStatic('The interactive viewer could not download. Check your connection and retry.');
});
