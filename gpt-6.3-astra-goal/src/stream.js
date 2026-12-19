'use strict';
// The first lines, speaker labels and subtitle timings live in the index.
// Seek by *byte*, not by JS character, across the original Cyrillic file.
// The monolithic pack remains the authoring source and the file:// fallback.
const voiceLibrary = {
  url: 'assets/voices.js',
  offline() {
    if (location.protocol === 'file:') return this.load();
  },
  load() {
    if (!this.pending)
      this.pending = new Promise((resolve, reject) => {
        const tag = document.createElement('script');
        tag.src = this.url;
        tag.onload = () => {
          this.loaded = true;
          resolve();
        };
        tag.onerror = () => {
          this.pending = null;
          reject(Error('Не удалось загрузить реплики'));
        };
        document.head.appendChild(tag);
      });
    return this.pending;
  },
  async bytes(code) {
    const line = window.lines[code];
    if (line[3]) return unitsToBytes(line[3]);
    if (!this.pending) {
      const at = line[4],
        end = at + line[5] - 1;
      try {
        const response = await fetch(this.url, { headers: { Range: 'bytes=' + at + '-' + end } });
        if (
          response.status === 206 &&
          response.headers.get('Content-Range')?.startsWith('bytes ' + at + '-' + end + '/')
        ) {
          const data = await response.text();
          if (data.length === line[5] && /^[a-zA-Z0-9+/]+=*$/.test(data)) return unitsToBytes(data);
        } else if (response.status === 200) {
          // A small static server may ignore Range. Reuse its response.
          if (!this.pending) {
            this.pending = response
              .text()
              .then((text) => {
                const all = JSON.parse(text.split('window.lines=')[1].trim().replace(/;$/, ''));
                if (!all[code]?.[3]) throw Error('Нет записи');
                window.lines = all;
                this.loaded = true;
              })
              .catch(() => {
                this.pending = null;
                return this.load();
              });
          } else await response.body?.cancel();
        }
      } catch {
        /* An encoded response cannot always be byte-addressed. */
      }
    }
    await this.load();
    return unitsToBytes(window.lines[code][3]);
  },
};
