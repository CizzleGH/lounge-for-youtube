const pending = new Map();
let serial = 0;
export const native = !!window.ipc;
window.loungeReply = (id, data, error) => {
  const entry = pending.get(id);
  if (!entry) return;
  pending.delete(id);
  if (error) entry.reject(new Error(error));
  else entry.resolve(data);
};
export function call(method, args = {}) {
  if (!native)
    return Promise.reject(
      new Error("Open Lounge.exe to use this desktop feature."),
    );
  const id = ++serial;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    window.ipc.postMessage(JSON.stringify({ id, method, args }));
  });
}
