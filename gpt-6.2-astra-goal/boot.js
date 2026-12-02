'use strict';
const editionBoot = (() => {
  let failed = false;
  const el = (id) => document.getElementById(id);

  async function load(manifest) {
    const scripts = [...manifest.querySelectorAll('script[src]')];
    const packs = scripts.filter(script => script.hasAttribute('data-pack')).length;
    const hints = new Map();
    let loadedPacks = 0;
    function preload(index) {
      if (location.protocol === 'file:' || index >= scripts.length) return;
      const link = document.createElement('link');
      link.rel = 'preload';
      link.as = 'script';
      link.href = scripts[index].getAttribute('src');
      document.head.append(link);
      hints.set(index, link);
    }
    // Overlap network transfers while executing each dependency only once and in order.
    const ahead = 6;
    for (let i = 0; i < ahead; i++) preload(i);
    for (let i = 0; i < scripts.length; i++) {
      const script = scripts[i];
      const loaded = await loadEditionScript(script.getAttribute('src'));
      hints.get(i)?.remove();
      hints.delete(i);
      if (!loaded) {
        failed = true;
        for (const hint of hints.values()) hint.remove();
        return;
      }
      if (script.hasAttribute('data-pack'))
        el('start-label').textContent = 'Подготовка мира · ' + (++loadedPacks) + ' / ' + packs;
      preload(i + ahead);
    }
  }

  function ready() {
    if (failed) return false;
    el('start-label').textContent = sargatTrial ? 'Выйти на перевал' : 'Начать игру';
    el('begin').disabled = false;
    for (const id of ['role-begin', 'north-entry', 'flood-entry', 'relay-entry', 'oath-begin', 'post-race', 'explore-entry', 'resume', 'audio', 'settings'])
      el(id).disabled = false;
    return true;
  }

  return { load, ready, get failed() { return failed; } };
})();
