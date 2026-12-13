// Keep local play self-contained under file://. GLTFLoader can parse the embedded buffers directly.
export function readAsset(file) {
  const encoded = window.RizziData.data[file];
  if (!encoded) throw Error('Нет данных для ' + file);
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(encoded).buffer;
  const bin = atob(encoded);
  const data = new Uint8Array(bin.length);
  for (let i=0; i<bin.length; i++) data[i] = bin.charCodeAt(i);
  return data.buffer;
}
