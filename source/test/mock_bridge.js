// Stand-in for the Android layer so the real screens can be tested in a desktop browser.
(function () {
  const files = new Map();
  const shared = [];
  let pending = '';
  let photoCount = 0;
  function fakePhoto(n) {
    const portrait = n % 2 === 0;
    const c = document.createElement('canvas');
    c.width = portrait ? 900 : 1600;
    c.height = portrait ? 1600 : 900;
    const x = c.getContext('2d');
    x.fillStyle = ['#7c8ea3', '#a38d7c', '#7ca38a'][n % 3];
    x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = '#fff';
    x.font = '90px sans-serif';
    x.fillText('Test photo ' + n, 80, 200);
    return c.toDataURL('image/jpeg', 0.7).split(',')[1];
  }
  window.Android = {
    readText: (p) => (files.has(p) ? files.get(p) : null),
    writeText: (p, t) => { files.set(p, t); return true; },
    list: (d) => JSON.stringify([...files.keys()].filter((k) => k.startsWith(d + '/')).map((k) => k.slice(d.length + 1)).sort()),
    remove: (p) => { files.delete(p); },
    readBase64: (p) => (files.has(p) ? files.get(p) : null),
    writeBase64: (p, c, append) => { files.set(p, (append ? files.get(p) : '') + c); return true; },
    takePhoto: (tag) => {
      const file = 'photos/p_' + (++photoCount) + '.jpg';
      files.set(file, fakePhoto(photoCount));
      pending = JSON.stringify({ tag, file });
      setTimeout(() => window.onNative(), 10);
    },
    consumePhoto: () => { const r = pending; pending = ''; return r; },
    shareFile: (p, name, mime) => { shared.push({ path: p, name, mime }); },
    emailFile: (p, name, mime, to, cc, subject, body) => { shared.push({ path: p, name, mime, to, cc, subject, body }); },
    pdfPageCount: (p) => (files.has(p) ? 2 : 0),
    pdfPage: (p, n) => fakePhoto(n),
    exit: () => {},
    version: () => 'test'
  };
  window.__test = { files, shared };
})();
