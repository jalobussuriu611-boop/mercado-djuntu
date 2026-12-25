import { getToken } from './api.js';

let source = null;
let sourceToken = null;
const listeners = new Set();

function emit(type, data) {
  listeners.forEach((listener) => listener(type, data));
}

function ensureSource() {
  const token = getToken();
  if (!token) return;
  if (source && sourceToken === token) return;
  if (source) source.close();
  sourceToken = token;
  source = new EventSource(`/api/events?token=${token}`);
  source.addEventListener('notification', (e) => emit('notification', JSON.parse(e.data)));
  source.addEventListener('message', (e) => emit('message', JSON.parse(e.data)));
}

export function subscribeEvents(listener) {
  listeners.add(listener);
  ensureSource();
  return () => listeners.delete(listener);
}

export function closeEvents() {
  source?.close();
  source = null;
  sourceToken = null;
}
