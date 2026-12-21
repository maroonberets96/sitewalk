// Builds the PDF: replaces both the paper form and the pictorial report.
(function () {
  const W = 210, H = 297, M = 14, CW = W - M * 2;
  const NAVY = [23, 54, 93], BLUE = [31, 95, 168], ORANGE = [217, 98, 43], INK = [28, 37, 48],
    MUTED = [93, 107, 122], LINE = [216, 223, 230], OK = [31, 122, 77], BAD = [179, 38, 30], NA = [85, 96, 108],
    BAD_BG = [251, 233, 231], HEAD = [233, 239, 246];

  // The PDF's built-in fonts only cover Western characters; tidy phone-keyboard punctuation.
  function clean(s) {
    return String(s == null ? '' : s)
      .replace(/[‘’‚′]/g, "'").replace(/[“”„″]/g, '"')
      .replace(/[–—−]/g, '-').replace(/…/g, '...').replace(/ /g, ' ')
      .replace(/\r/g, '').replace(/[^\n\x20-\x7E¡-ÿ]/g, '?');
  }

  function jpegSize(b64) {
    return new Promise((res) => {
      const im = new Image();
      im.onload = () => res({ w: im.naturalWidth, h: im.naturalHeight });
      im.onerror = () => res(null);
      im.src = 'data:image/jpeg;base64,' + b64;
    });
  }

  window.buildReport = async function (insp, helpers) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    const counts = helpers.counts(insp);
    let y = M;

    const set = (size, style, color) => { doc.setFont('helvetica', style || 'normal'); doc.setFontSize(size); doc.setTextColor(...(color || INK)); };
    const need = (h) => { if (y + h > H - 16) { doc.addPage(); y = M; return true; } return false; };
    const lines = (t, w) => doc.splitTextToSize(clean(t), w);
    const lh = (size) => size * 0.42;

    // Heading and logo
    const logoW = 80, logoH = logoW * window.LOGO_H / window.LOGO_W;
    doc.addImage(window.LOGO_PNG, 'PNG', (W - logoW) / 2, y, logoW, logoH);
    y += logoH + 7;
    set(17, 'bold', NAVY);
    doc.text(helpers.formOf(insp).title, M, y);
    y += 3;
    doc.setDrawColor(...ORANGE); doc.setLineWidth(0.7); doc.line(M, y, W - M, y);
    y += 6;

    // Visit details
    const started = new Date(insp.startedAt), finished = new Date(insp.finishedAt);
    // The address gets its own full-width row because Pyramid addresses can be long
    set(8.5, 'normal', MUTED); doc.text('Property', M, y);
    set(10.5, 'bold');
    const addr = lines(insp.property + (insp.postcode ? ', ' + insp.postcode : ''), CW - 25);
    doc.text(addr, M + 25, y);
    y += addr.length * lh(10.5) + 3;
    const details = [
      ['Date', helpers.fmtDate(started)], ['Property key', insp.propertyKey || 'Not on list'],
      ['Inspected by', insp.officer], ['Also present', insp.others || 'None'],
      ['Check in', helpers.fmtTime(started)], ['Check out', helpers.fmtTime(finished)],
      ['Time on site', helpers.minutes(insp) + ' min'], ['Reference', insp.ref]
    ];
    for (let i = 0; i < details.length; i += 2) {
      const rowH = 7;
      [details[i], details[i + 1]].forEach((d, c) => {
        const x = M + c * (CW / 2);
        set(8.5, 'normal', MUTED); doc.text(d[0], x, y);
        set(10.5, 'bold'); doc.text(lines(d[1], CW / 2 - 28)[0] || '', x + 25, y);
      });
      y += rowH;
    }
    y += 1;

    // Summary tiles
    const tiles = [['OK', counts.ok, OK], ['Issues', counts.issue, counts.issue ? BAD : INK], ['N/A', counts.na, NA], ['Photos', helpers.photoCount(insp), INK]];
    const tw = (CW - 9) / 4;
    tiles.forEach((t, i) => {
      const x = M + i * (tw + 3);
      doc.setDrawColor(...LINE); doc.setLineWidth(0.3); doc.roundedRect(x, y, tw, 15, 1.5, 1.5);
      set(15, 'bold', t[2]); doc.text(String(t[1]), x + tw / 2, y + 7, { align: 'center' });
      set(8.5, 'normal', MUTED); doc.text(t[0], x + tw / 2, y + 12, { align: 'center' });
    });
    y += 21;

    // Issues needing action
    const issues = helpers.issues(insp);
    if (issues.length) {
      need(20);
      set(12, 'bold', BAD); doc.text('Issues needing action', M, y); y += 5;
      const order = { High: 0, Medium: 1, Low: 2 };
      issues.slice().sort((a, b) => order[a.a.severity] - order[b.a.severity]).forEach((it) => {
        const where = it.a.location ? it.a.location + ': ' : '';
        const body = lines(where + it.a.comment, CW - 26);
        const h = 6 + body.length * lh(9.5) + 2;
        need(h);
        doc.setFillColor(...BAD_BG); doc.rect(M, y - 3.5, CW, h, 'F');
        set(9, 'bold', it.a.severity === 'High' ? BAD : INK); doc.text(it.a.severity, M + 2, y);
        const prev = helpers.prevOf(insp, it.item.id);
        set(9.5, 'bold'); doc.text(lines(it.section + ': ' + it.item.text + (prev ? ' (' + (prev.streak + 1) + ' visits running)' : ''), CW - 26)[0], M + 22, y);
        set(9.5); doc.text(body, M + 22, y + 4.2);
        y += h + 1.5;
      });
      y += 3;
    }

    // What happened to the issues from the last visit
    const follow = helpers.followUps(insp);
    if (follow.length) {
      need(12 + follow.length * 6);
      set(12, 'bold', BLUE); doc.text('Follow-up from last visit (' + clean(insp.prev.ref) + ', ' + helpers.fmtDate(new Date(insp.prev.date)) + ')', M, y); y += 2.5;
      follow.forEach((x) => {
        const label = lines(x.item.text + (x.prev.location ? ' (' + x.prev.location + ')' : ''), CW - 46);
        const now = { fixed: ['Fixed', OK], still: ['Still there, ' + (x.prev.streak + 1) + ' visits', BAD], notchecked: ['Not checked', NA] }[x.now];
        const h = label.length * lh(9.5) + 3;
        need(h);
        set(9.5); doc.text(label, M + 2, y + 4);
        set(9.5, 'bold', now[1]); doc.text(now[0], W - M - 2, y + 4, { align: 'right' });
        y += h;
        doc.setDrawColor(...LINE); doc.setLineWidth(0.2); doc.line(M, y, W - M, y);
      });
      y += 6;
    }

    // Full checklist
    function table(section) {
      need(16);
      set(12, 'bold', BLUE); doc.text(section.title || section.name + ' checklist', M, y); y += 2.5;
      const col = [M, M + 72, M + 90];
      const header = () => {
        doc.setFillColor(...HEAD); doc.rect(M, y, CW, 6.5, 'F');
        set(9, 'bold', NAVY); doc.text('Check', col[0] + 2, y + 4.4); doc.text('Result', col[1] + 1, y + 4.4); doc.text('Comments', col[2] + 1, y + 4.4);
        y += 6.5;
      };
      header();
      section.items.forEach((item) => {
        const a = insp.answers[item.id] || {};
        const label = lines(item.text, 68);
        const parts = [];
        if (a.status === 'issue' && a.severity) parts.push(a.severity + ' severity.');
        if (a.location) parts.push(a.location + '.');
        (a.meterLog || []).forEach((m) => parts.push(m.type + ' ' + m.value + (m.prev != null ? ' (last ' + m.prev + ' on ' + helpers.fmtDate(new Date(m.prevDate)) + ')' : '') + (m.flag ? '. ' + m.flag : '') + '.'));
        if (a.comment) parts.push(a.comment);
        if (a.bulk) parts.push('Marked OK with others.');
        if (a.photos && a.photos.length) parts.push('(' + a.photos.length + ' photo' + (a.photos.length > 1 ? 's' : '') + ')');
        const com = parts.length ? lines(parts.join(' '), CW - 92) : [];
        const h = Math.max(label.length, com.length, 1) * lh(9.5) + 3;
        if (need(h)) header();
        const res = { ok: ['OK', OK], issue: ['Issue', BAD], na: ['N/A', NA] }[a.status] || ['-', MUTED];
        set(9.5); doc.text(label, col[0] + 2, y + 4);
        set(9.5, 'bold', res[1]); doc.text(res[0], col[1] + 1, y + 4);
        set(9.5); if (com.length) doc.text(com, col[2] + 1, y + 4);
        y += h;
        doc.setDrawColor(...LINE); doc.setLineWidth(0.2); doc.line(M, y, W - M, y);
      });
      y += 6;
    }
    helpers.sectionsOf(insp).forEach(table);

    // Extra notes
    if (insp.notes && insp.notes.trim()) {
      const body = lines(insp.notes, CW);
      need(10 + Math.min(body.length, 6) * lh(10));
      set(12, 'bold', BLUE); doc.text('Extra notes', M, y); y += 5;
      set(10);
      body.forEach((l) => { need(5); doc.text(l, M, y); y += lh(10) + 0.4; });
      y += 4;
    }

    // Signature
    need(32);
    set(12, 'bold', BLUE); doc.text('Signed', M, y); y += 3;
    if (insp.signature) doc.addImage(insp.signature, 'PNG', M, y, 60, 22);
    doc.setDrawColor(...MUTED); doc.setLineWidth(0.3); doc.line(M, y + 22, M + 60, y + 22);
    set(9.5); doc.text(clean(insp.officer) + ', ' + helpers.fmtDate(finished) + ' ' + helpers.fmtTime(finished), M, y + 26.5);

    // Photos: 2 x 3 grid, like the pictorial report
    const shots = helpers.photoList(insp);
    if (shots.length) {
      const cols = 2, rows = 3, gap = 4, capH = 11;
      const cellW = (CW - gap) / cols, top = M + 11, cellH = (H - top - 18 - gap * (rows - 1)) / rows;
      for (let i = 0; i < shots.length; i++) {
        const n = i % (cols * rows);
        if (n === 0) {
          doc.addPage();
          set(12, 'bold', NAVY);
          const fit = lines('Photos: ' + insp.property, CW);
          doc.text(fit[0] + (fit.length > 1 ? '...' : ''), M, M + 3);
          doc.setDrawColor(...ORANGE); doc.setLineWidth(0.7); doc.line(M, M + 6, W - M, M + 6);
        }
        const x = M + (n % cols) * (cellW + gap), cy = top + Math.floor(n / cols) * (cellH + gap);
        doc.setDrawColor(...LINE); doc.setLineWidth(0.3); doc.rect(x, cy, cellW, cellH);
        set(9, 'bold', shots[i].issue ? BAD : INK);
        // Captions are cut at two lines; the full wording is on the first pages of the report.
        const cap = lines(shots[i].title, cellW - 8);
        const capLines = cap.slice(0, 2);
        if (cap.length > 2) capLines[1] += '...';
        doc.text(capLines, x + 2, cy + 4.2);
        const b64 = helpers.readPhoto(shots[i].file);
        const size = b64 && await jpegSize(b64);
        const boxW = cellW - 4, boxH = cellH - capH - 2;
        if (size) {
          const k = Math.min(boxW / size.w, boxH / size.h), iw = size.w * k, ih = size.h * k;
          doc.addImage(b64, 'JPEG', x + 2 + (boxW - iw) / 2, cy + capH + (boxH - ih) / 2, iw, ih, undefined, 'NONE');
        } else {
          set(9, 'normal', BAD); doc.text('Photo could not be read', x + 4, cy + capH + 8);
        }
      }
    }

    // Footers
    const total = doc.getNumberOfPages();
    for (let p = 1; p <= total; p++) {
      doc.setPage(p);
      set(8.5, 'normal', MUTED);
      doc.text('Oakridge Housing  |  ' + clean(insp.ref), M, H - 8);
      doc.text('Page ' + p + ' of ' + total, W - M, H - 8, { align: 'right' });
    }
    return doc.output('datauristring').split(',')[1];
  };
})();
