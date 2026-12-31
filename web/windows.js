// Several windows of the app can be open at once. They share what is saved on
// this device, and tell each other here when something in it has changed.
const line = 'BroadcastChannel' in self ? new BroadcastChannel('pdf-reader') : null, on = {};
if (line) line.onmessage = e => { const [k, ...a] = e.data || []; on[k]?.(...a); };
export const tell = (...m) => line?.postMessage(m);
export const hear = o => Object.assign(on, o);
