/*!
 * metadata.js: the engine and interface of sarathg.me/metadata.html
 * Reads and removes metadata from JPG, PNG, WebP, PDF, DOCX, XLSX and PPTX.
 * Everything happens in the browser. The page's Content-Security-Policy sets
 * connect-src 'none', so nothing here could send a file anywhere.
 */
(function () {
'use strict';
var latin = new TextDecoder('latin1'), utf8 = new TextDecoder('utf-8'), enc = new TextEncoder();
/* One character per byte. TextDecoder('latin1') is really windows-1252, which changes bytes 0x80 to 0x9F. */
function str(b, a, z) { var s = '', p = b.subarray(a, z); for (var i = 0; i < p.length; i++) s += String.fromCharCode(p[i]); return s; }
function join(parts) {
  var n = 0, o = 0; parts.forEach(function (p) { n += p.length; });
  var out = new Uint8Array(n); parts.forEach(function (p) { out.set(p, o); o += p.length; }); return out;
}
function tidy(s) { return String(s).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim(); }

/* A finding is {kind, label, value}. Kinds decide the explanation and the order shown. */
function List() { this.items = []; }
List.prototype.add = function (kind, label, value) {
  value = tidy(value === undefined || value === null ? '' : value);
  if (!value) return;
  if (this.items.some(function (i) { return i.label === label && i.value === value; })) return;
  this.items.push({ kind: kind, label: label, value: value.length > 300 ? value.slice(0, 300) + '…' : value });
};

/* ── EXIF ─────────────────────────────────────────────────────────────── */
var IFD0 = { 0x010E: ['text', 'Description'], 0x010F: ['device', 'Device make'], 0x0110: ['device', 'Device model'], 0x0131: ['software', 'Software'], 0x0132: ['time', 'Last changed'], 0x013B: ['name', 'Artist'], 0x013C: ['device', 'Computer or phone'], 0x8298: ['name', 'Copyright'], 0x9C9B: ['text', 'Title'], 0x9C9C: ['text', 'Comment'], 0x9C9D: ['name', 'Author'], 0x9C9E: ['text', 'Keywords'], 0x9C9F: ['text', 'Subject'] };
var EXIF = { 0x9003: ['time', 'Photo taken'], 0x9004: ['time', 'Digitised'], 0x9011: ['time', 'Time zone'], 0x9286: ['text', 'User comment'], 0xA420: ['id', 'Unique image ID'], 0xA430: ['name', 'Camera owner'], 0xA431: ['id', 'Camera serial number'], 0xA433: ['device', 'Lens make'], 0xA434: ['device', 'Lens'], 0xA435: ['id', 'Lens serial number'] };
var SIZE = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8];

function readTiff(b, out) {
  var info = { orientation: 1 };
  if (b.length < 8) return info;
  var le = b[0] === 0x49, v = new DataView(b.buffer, b.byteOffset, b.length);
  if (v.getUint16(2, le) !== 42) return info;
  function ifd(at) {
    var tags = {};
    if (!at || at + 2 > b.length) return tags;
    var n = v.getUint16(at, le);
    for (var i = 0; i < n; i++) {
      var e = at + 2 + i * 12; if (e + 12 > b.length) break;
      var type = v.getUint16(e + 2, le), count = v.getUint32(e + 4, le), len = (SIZE[type] || 0) * count;
      var pos = len <= 4 ? e + 8 : v.getUint32(e + 8, le);
      if (!len || pos + len > b.length) continue;
      tags[v.getUint16(e, le)] = { type: type, count: count, pos: pos, len: len };
    }
    return tags;
  }
  function num(t, i) {
    i = i || 0;
    if (t.type === 3) return v.getUint16(t.pos + i * 2, le);
    if (t.type === 4) return v.getUint32(t.pos + i * 4, le);
    if (t.type === 5) { var d = v.getUint32(t.pos + i * 8 + 4, le); return d ? v.getUint32(t.pos + i * 8, le) / d : NaN; }
    return b[t.pos + i];
  }
  function text(id, t) {
    var raw = b.subarray(t.pos, t.pos + t.len);
    if (id >= 0x9C9B && id <= 0x9C9F) return new TextDecoder('utf-16le').decode(raw);
    if (id === 0x9286) { var head = str(raw, 0, 8), rest = raw.subarray(8); return /^UNICODE/.test(head) ? new TextDecoder(le ? 'utf-16le' : 'utf-16be').decode(rest) : utf8.decode(rest); }
    return utf8.decode(raw);
  }
  function named(tags, map) { Object.keys(map).forEach(function (k) { if (tags[k]) out.add(map[k][0], map[k][1], text(+k, tags[k])); }); }
  var zero = ifd(v.getUint32(4, le));
  if (zero[0x0112]) { var o = num(zero[0x0112]); if (o >= 1 && o <= 8) info.orientation = o; }
  named(zero, IFD0);
  if (zero[0x8769]) {
    var ex = ifd(num(zero[0x8769])); named(ex, EXIF);
    if (ex[0x927C]) out.add('id', 'Maker notes', 'Private block written by the device maker (' + ex[0x927C].len + ' bytes)');
  }
  if (zero[0x8825]) {
    var g = ifd(num(zero[0x8825]));
    if (g[2] && g[4] && g[2].count >= 3 && g[4].count >= 3) {
      var deg = function (t, ref, neg) { var d = num(t, 0) + num(t, 1) / 60 + num(t, 2) / 3600; return g[ref] && String.fromCharCode(b[g[ref].pos]) === neg ? -d : d; };
      var la = deg(g[2], 1, 'S'), lo = deg(g[4], 3, 'W');
      if (isFinite(la) && isFinite(lo) && (la || lo)) { out.add('place', 'GPS location', la.toFixed(5) + ', ' + lo.toFixed(5)); info.gps = [la, lo]; }
    }
    if (g[29]) out.add('time', 'GPS date', text(29, g[29]));
    if (!info.gps && Object.keys(g).length > 1) out.add('place', 'GPS block', 'Present, without readable coordinates');
  }
  return info;
}
/* The only EXIF worth keeping: which way up the picture goes. */
function orientationTiff(o) { return new Uint8Array([0x4D, 0x4D, 0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, o, 0, 0, 0, 0, 0, 0]); }

/* ── XMP, IPTC ────────────────────────────────────────────────────────── */
var XMP = [['dc:creator', 'name', 'Creator'], ['dc:rights', 'name', 'Rights'], ['dc:title', 'text', 'Title'], ['dc:description', 'text', 'Description'], ['dc:subject', 'text', 'Keywords'], ['photoshop:AuthorsPosition', 'name', 'Job title'], ['photoshop:City', 'place', 'City'], ['photoshop:Country', 'place', 'Country'], ['Iptc4xmpCore:Location', 'place', 'Place name'], ['exif:GPSLatitude', 'place', 'Latitude'], ['exif:GPSLongitude', 'place', 'Longitude'], ['xmp:CreatorTool', 'software', 'Made with'], ['pdf:Producer', 'software', 'PDF producer'], ['xmp:CreateDate', 'time', 'Created'], ['xmp:ModifyDate', 'time', 'Changed'], ['xmpMM:DocumentID', 'id', 'Document ID'], ['xmpMM:OriginalDocumentID', 'id', 'Original document ID'], ['Iptc4xmpExt:DigitalSourceType', 'ai', 'Digital source type']];
function decodeXml(s) { return s.replace(/<[^>]*>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(x?)([0-9a-f]+);/gi, function (m, x, n) { try { return String.fromCodePoint(parseInt(n, x ? 16 : 10)); } catch (e) { return m; } }).replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim(); }
function readXmp(t, out) {
  var before = out.items.length;
  XMP.forEach(function (x) {
    var m = new RegExp('<' + x[0] + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + x[0] + '>').exec(t) || new RegExp('\\s' + x[0] + '\\s*=\\s*["\']([^"\']*)["\']').exec(t);
    if (m) out.add(x[1], x[2] + ' (XMP)', decodeXml(m[1]));
  });
  if (/<stEvt:|xmpMM:History/.test(t)) out.add('id', 'Edit history (XMP)', 'A log of saves and edits is present');
  if (out.items.length === before) out.add('id', 'XMP block', 'Present (' + t.length + ' characters)');
}
function readIptc(b, out) {
  var names = { 5: ['text', 'Title'], 25: ['text', 'Keywords'], 55: ['time', 'Created'], 80: ['name', 'Photographer'], 85: ['name', 'Job title'], 90: ['place', 'City'], 92: ['place', 'Place name'], 95: ['place', 'State'], 101: ['place', 'Country'], 105: ['text', 'Headline'], 110: ['name', 'Credit'], 116: ['name', 'Copyright'], 120: ['text', 'Caption'] };
  var before = out.items.length;
  for (var i = 0; i + 5 < b.length; i++) if (b[i] === 0x1C && b[i + 1] === 2 && names[b[i + 2]]) {
    var n = b[i + 3] << 8 | b[i + 4]; if (!n || i + 5 + n > b.length) continue;
    out.add(names[b[i + 2]][0], names[b[i + 2]][1] + ' (IPTC)', utf8.decode(b.subarray(i + 5, i + 5 + n))); i += 4 + n;
  }
  if (out.items.length === before) out.add('id', 'Photoshop block', 'Present (' + b.length + ' bytes)');
}

/* ── JPG ──────────────────────────────────────────────────────────────── */
function jpg(b) {
  if (b[0] !== 0xFF || b[1] !== 0xD8) throw Error('This doesn\'t look like a JPG inside.');
  var out = new List(), keep = [b.subarray(0, 2)], info = { orientation: 1 }, i = 2, ended = false, sos = false;
  while (i < b.length) {
    if (b[i] !== 0xFF) { i++; continue; }
    while (b[i + 1] === 0xFF) i++;
    var m = b[i + 1];
    if (m === 0xD9) { keep.push(b.subarray(i, i + 2)); i += 2; ended = true; break; }
    if (m === undefined) break;
    if (m === 1 || m >= 0xD0 && m <= 0xD8 || m === 0) { i += 2; continue; }
    var len = b[i + 2] << 8 | b[i + 3], end = i + 2 + len; if (len < 2 || end > b.length) break;
    var seg = b.subarray(i, end), d = b.subarray(i + 4, end), sig = str(d, 0, 40);
    if (m === 0xDA) {
      var j = end; while (j < b.length - 1 && !(b[j] === 0xFF && b[j + 1] !== 0 && !(b[j + 1] >= 0xD0 && b[j + 1] <= 0xD7) && b[j + 1] !== 0xFF)) j++;
      if (j >= b.length - 1) j = b.length;
      keep.push(b.subarray(i, j)); i = j; sos = true; continue;
    }
    if (m === 0xE0) { if (/^JFIF\0/.test(sig)) { var jf = seg.slice(0, 18); jf[2] = 0; jf[3] = 16; jf[16] = jf[17] = 0; keep.push(jf); } }
    else if (m === 0xE1) {
      if (/^Exif\0/.test(sig)) { var t = readTiff(d.subarray(6), out); if (t.orientation !== 1) info.orientation = t.orientation; if (t.gps) info.gps = t.gps; }
      else if (/^http:\/\/ns\.adobe\.com\/xap/.test(sig)) readXmp(utf8.decode(d.subarray(29)), out);
      else if (/^http:\/\/ns\.adobe\.com\/xmp\/extension/.test(sig)) out.add('id', 'Extended XMP', 'Present');
      else out.add('id', 'Unknown block (APP1)', 'Present (' + d.length + ' bytes)');
    }
    else if (m === 0xE2 && /^ICC_PROFILE\0/.test(sig)) keep.push(seg);
    else if (m === 0xEE && /^Adobe/.test(sig)) keep.push(seg);
    else if (m === 0xED) readIptc(d, out);
    else if (m === 0xFE) out.add('text', 'Hidden comment', utf8.decode(d));
    else if (m === 0xEB) out.add('ai', 'Content Credentials', 'A signed record of how the image was made or edited');
    else if (m >= 0xE2 && m <= 0xEF) out.add('id', 'Extra block (APP' + (m - 0xE0) + ')', 'Present (' + d.length + ' bytes)');
    else keep.push(seg);
    i = end;
  }
  if (!sos) throw Error('This JPG is damaged, so it can\'t be cleaned safely.');
  if (ended && b.length > i) out.add('extra', 'Data after the picture', kb(b.length - i) + ', such as a motion clip or a second image');
  if (!ended) keep.push(new Uint8Array([0xFF, 0xD9]));
  if (info.orientation !== 1) {
    var body = join([enc.encode('Exif\0\0'), orientationTiff(info.orientation)]), n = body.length + 2;
    keep.splice(1, 0, join([new Uint8Array([0xFF, 0xE1, n >> 8, n & 255]), body]));
  }
  return { list: out, clean: join(keep), info: info };
}

/* ── PNG ──────────────────────────────────────────────────────────────── */
var crcTable; function crc(b) {
  if (!crcTable) { crcTable = []; for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ c >>> 1 : c >>> 1; crcTable[n] = c >>> 0; } }
  var r = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) r = crcTable[(r ^ b[i]) & 255] ^ r >>> 8; return (r ^ 0xFFFFFFFF) >>> 0;
}
function u32(n) { return new Uint8Array([n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255]); }
var PNG_KEEP = /^(IHDR|PLTE|IDAT|IEND|tRNS|cHRM|gAMA|iCCP|sBIT|sRGB|cICP|mDCV|cLLI|bKGD|hIST|pHYs|sPLT|acTL|fcTL|fdAT)$/;
function png(b) {
  if (str(b, 0, 8) !== '\x89PNG\r\n\x1a\n') throw Error('This doesn\'t look like a PNG inside.');
  var out = new List(), keep = [b.subarray(0, 8)], info = { orientation: 1 }, i = 8, v = new DataView(b.buffer, b.byteOffset, b.length), idat = -1, ended = false;
  while (i + 12 <= b.length) {
    var len = v.getUint32(i), type = str(b, i + 4, i + 8), end = i + 12 + len; if (end > b.length) break;
    var d = b.subarray(i + 8, i + 8 + len);
    if (PNG_KEEP.test(type)) { if (type === 'IDAT' && idat < 0) idat = keep.length; keep.push(b.subarray(i, end)); }
    else if (type === 'eXIf') { var t = readTiff(d, out); info.orientation = t.orientation; info.gps = t.gps; }
    else if (type === 'tIME') out.add('time', 'Last changed', (d[0] << 8 | d[1]) + '-' + pad(d[2]) + '-' + pad(d[3]) + ' ' + pad(d[4]) + ':' + pad(d[5]));
    else if (type === 'caBX') out.add('ai', 'Content Credentials', 'A signed record of how the image was made or edited');
    else if (/^(tEXt|zTXt|iTXt)$/.test(type)) {
      var z = d.indexOf(0), key = str(d, 0, z), val = '';
      try {
        if (type === 'tEXt') val = str(d, z + 1);
        else if (type === 'zTXt') val = latin.decode(fflate.unzlibSync(d.subarray(z + 2)));
        else { var c = d[z + 1], p = d.indexOf(0, z + 3), q = d.indexOf(0, p + 1), raw = d.subarray(q + 1); val = utf8.decode(c ? fflate.unzlibSync(raw) : raw); }
      } catch (e) { val = 'Present, but not readable'; }
      if (/xmp/i.test(key)) readXmp(val, out);
      else out.add(/^(parameters|prompt|workflow|negative_prompt)$/i.test(key) ? 'ai' : /author|artist|copyright/i.test(key) ? 'name' : /software/i.test(key) ? 'software' : /time|date/i.test(key) ? 'time' : 'text', /^(parameters|prompt)$/i.test(key) ? 'AI image prompt' : key, val);
    } else out.add('id', 'Extra block (' + type + ')', 'Present (' + len + ' bytes)');
    i = end; if (type === 'IEND') { ended = true; break; }
  }
  if (idat < 0 || !ended) throw Error('This PNG is damaged, so it can\'t be cleaned safely.');
  if (b.length > i) out.add('extra', 'Data after the picture', kb(b.length - i));
  if (info.orientation !== 1) { var body = join([enc.encode('eXIf'), orientationTiff(info.orientation)]); keep.splice(idat, 0, join([u32(26), body, u32(crc(body))])); }
  return { list: out, clean: join(keep), info: info };
}

/* ── WebP ─────────────────────────────────────────────────────────────── */
function webp(b) {
  if (str(b, 0, 4) !== 'RIFF' || str(b, 8, 12) !== 'WEBP') throw Error('This doesn\'t look like a WebP inside.');
  var out = new List(), keep = [], info = { orientation: 1 }, v = new DataView(b.buffer, b.byteOffset, b.length), i = 12, stop = Math.min(b.length, v.getUint32(4, true) + 8), x = -1;
  while (i + 8 <= stop) {
    var type = str(b, i, i + 4), len = v.getUint32(i + 4, true), end = i + 8 + len + (len & 1), d = b.subarray(i + 8, i + 8 + len);
    if (i + 8 + len > b.length) throw Error('This WebP is damaged, so it can\'t be cleaned safely.');
    if (type === 'VP8X') { x = keep.length; keep.push(b.slice(i, end)); }
    else if (/^(VP8 |VP8L|ALPH|ANIM|ANMF|ICCP)$/.test(type)) keep.push(b.subarray(i, end));
    else if (type === 'EXIF') { var t = readTiff(/^Exif\0/.test(str(d, 0, 6)) ? d.subarray(6) : d, out); info.orientation = t.orientation; info.gps = t.gps; }
    else if (type === 'XMP ') readXmp(utf8.decode(d), out);
    else out.add(type === 'C2PA' ? 'ai' : 'id', type === 'C2PA' ? 'Content Credentials' : 'Extra block (' + type.trim() + ')', 'Present (' + len + ' bytes)');
    i = end;
  }
  if (b.length > stop) out.add('extra', 'Data after the picture', kb(b.length - stop));
  var turn = info.orientation !== 1;
  if (x >= 0) { keep[x][8] &= ~0x0C; if (turn) keep[x][8] |= 8; }
  if (turn && x >= 0) keep.push(join([enc.encode('EXIF'), new Uint8Array([26, 0, 0, 0]), orientationTiff(info.orientation)]));
  var body = join(keep), n = body.length + 4;
  return { list: out, clean: join([enc.encode('RIFF'), new Uint8Array([n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24]), enc.encode('WEBP'), body]), info: info };
}

/* ── Word, Excel, PowerPoint ──────────────────────────────────────────── */
var CORE = { creator: ['name', 'Author'], lastModifiedBy: ['name', 'Last changed by'], title: ['text', 'Title'], subject: ['text', 'Subject'], description: ['text', 'Comments field'], keywords: ['text', 'Keywords'], category: ['text', 'Category'], contentStatus: ['text', 'Status'], created: ['time', 'Created'], modified: ['time', 'Last changed'], lastPrinted: ['time', 'Last printed'], revision: ['time', 'Times saved'] };
var APP = { Company: ['name', 'Company'], Manager: ['name', 'Manager'], Application: ['software', 'Made with'], AppVersion: ['software', 'Version'], TotalTime: ['time', 'Minutes spent editing'], Template: ['text', 'Template'], HyperlinkBase: ['path', 'Link base'] };
var HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
var EMPTY = {
  'docProps/core.xml': HEAD + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"/>',
  'docProps/app.xml': HEAD + '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"/>',
  'docProps/custom.xml': HEAD + '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/custom-properties"/>'
};
function attrs(t, re) { var s = [], m; while ((m = re.exec(t))) { var v = decodeXml(m[1]); if (v && v !== 'Author' && s.indexOf(v) < 0) s.push(v); } return s; }
function office(b, ext) {
  var files; try { files = fflate.unzipSync(b); } catch (e) { throw Error('This file can\'t be opened. It may be damaged or protected with a password.'); }
  if (!files['[Content_Types].xml']) throw Error('This doesn\'t look like an Office file inside.');
  var out = new List(), zip = {}, notes = [], media = 0, place;
  var people = [], names = Object.keys(files);
  function collect(l) { l.forEach(function (x) { if (people.indexOf(x) < 0) people.push(x); }); }
  names.forEach(function (n) {
    var f = files[n], t, orig;
    if (/\/$/.test(n)) return;
    if (/^docProps\/thumbnail/i.test(n)) { out.add('extra', 'Preview picture', 'A small picture of the first page, which can be out of date'); return; }
    if (/\.(jpe?g|png|webp)$/i.test(n)) {
      try {
        var r = (f[0] === 0xFF ? jpg : f[0] === 0x89 ? png : webp)(f);
        if (r.list.items.length) { media++; r.list.items.forEach(function (i) { if (i.kind === 'place' || i.kind === 'device' || i.kind === 'name') out.add(i.kind, 'Picture inside: ' + i.label, i.value); }); if (r.info.gps) place = r.info.gps; }
        f = r.clean;
      } catch (e) { notes.push('A picture inside the file couldn\'t be read, so it was left as it is.'); }
      zip[n] = f; return;
    }
    if (!/\.(xml|rels|vml)$/i.test(n)) { zip[n] = f; if (/embeddings\//i.test(n)) notes.push('There is another document embedded inside this one. It was not cleaned.'); return; }
    if (EMPTY[n]) {
      t = utf8.decode(f);
      if (n === 'docProps/custom.xml') { var re = /<property\b[^>]*\bname="([^"]*)"[^>]*>([\s\S]*?)<\/property>/g, m; while ((m = re.exec(t))) out.add('text', 'Custom: ' + decodeXml(m[1]), decodeXml(m[2])); }
      else { var map = n === 'docProps/core.xml' ? CORE : APP; Object.keys(map).forEach(function (k) { var m = new RegExp('<(?:\\w+:)?' + k + '(?:\\s[^>]*)?>([^<]*)</').exec(t); if (m) out.add(map[k][0], map[k][1], decodeXml(m[1])); }); }
      zip[n] = enc.encode(EMPTY[n]); return;
    }
    t = orig = utf8.decode(f);
    if (n === '_rels/.rels') t = t.replace(/<Relationship\b[^>]*metadata\/thumbnail"[^>]*?(\/>|>\s*<\/Relationship>)/g, '');
    if (n === '[Content_Types].xml') t = t.replace(/<Override\b[^>]*docProps\/thumbnail[^>]*\/>/gi, '');
    if (/^word\//.test(n)) {
      collect(attrs(t, /\sw:author="([^"]*)"/g));
      t = t.replace(/(\sw:author=)"[^"]*"/g, '$1"Author"').replace(/(\sw:initials=)"[^"]*"/g, '$1"A"').replace(/\sw:rsid\w*="[^"]*"/g, '').replace(/<w:rsids>[\s\S]*?<\/w:rsids>/g, '');
      if (/<(w:ins|w:del|w:comment|w:moveFrom|w:moveTo|w:rPrChange|w:pPrChange)\s/.test(t)) t = t.replace(/\sw:date="[^"]*"/g, '').replace(/\sw16du:dateUtc="[^"]*"/g, '');
      if (/people\.xml$/.test(n)) { collect(attrs(t, /\sw15:author="([^"]*)"/g)); t = t.replace(/<w15:person\b[\s\S]*?<\/w15:person>|<w15:person\b[^>]*\/>/g, ''); }
      if (n === 'word/settings.xml') t = t.replace(/<w:attachedTemplate\b[^>]*\/>/g, '');
      if (n === 'word/_rels/settings.xml.rels') { attrs(t, /attachedTemplate"[^>]*Target="([^"]*)"/g).concat(attrs(t, /Target="([^"]*)"[^>]*attachedTemplate"/g)).forEach(function (p) { out.add('path', 'Template location', p); }); t = t.replace(/<Relationship\b[^>]*attachedTemplate"[^>]*\/>/g, ''); }
    }
    if (/^xl\//.test(n)) {
      if (n === 'xl/workbook.xml') { attrs(t, /absPath\b[^>]*\surl="([^"]*)"/g).forEach(function (p) { out.add('path', 'Folder it was saved in', p); }); t = t.replace(/<mc:AlternateContent\b(?:(?!<\/mc:AlternateContent>)[\s\S])*?absPath[\s\S]*?<\/mc:AlternateContent>/g, '').replace(/<x15ac:absPath\b[^>]*\/>/g, ''); collect(attrs(t, /<fileSharing\b[^>]*userName="([^"]*)"/g)); t = t.replace(/(<fileSharing\b[^>]*userName=)"[^"]*"/g, '$1"Author"'); }
      if (/comments?[^\/]*\.xml$/i.test(n) && !/threaded/i.test(n)) { collect(attrs(t, /<author>([^<]*)<\/author>/g).filter(function (a) { return !/^tc=/.test(a); })); t = t.replace(/<author>(?!tc=)[^<]*<\/author>/g, '<author>Author</author>'); }
      if (/^xl\/persons\//.test(n)) { collect(attrs(t, /displayName="([^"]*)"/g)); t = t.replace(/(displayName=)"[^"]*"/g, '$1"Author"').replace(/(userId=)"[^"]*"/g, '$1"Author"').replace(/(providerId=)"[^"]*"/g, '$1"None"'); }
      if (/threadedComments\//.test(n)) t = t.replace(/\sdT="[^"]*"/g, '');
      if (/externalLinks\/_rels\//.test(n)) attrs(t, /Target="([^"]*)"/g).forEach(function (p) { out.add('path', 'Link to another workbook', p); });
    }
    if (/^ppt\/(commentAuthors|authors)\.xml$/.test(n)) { collect(attrs(t, /\sname="([^"]*)"/g)); t = t.replace(/(\sname=)"[^"]*"/g, '$1"Author"').replace(/(\sinitials=)"[^"]*"/g, '$1"A"').replace(/(\suserId=)"[^"]*"/g, '$1"Author"').replace(/(\sproviderId=)"[^"]*"/g, '$1"None"'); }
    if (/^ppt\/comments\//.test(n)) t = t.replace(/\s(dt|created)="[^"]*"/g, function (m, k) { return ' ' + k + '="2000-01-01T00:00:00.000"'; });
    if (/_xmlsignatures/i.test(n)) return;
    zip[n] = t === orig ? f : enc.encode(t);
  });
  people.forEach(function (p) { out.add('name', 'Named in comments or edits', p); });
  if (names.some(function (n) { return /comment/i.test(n) && /\.xml$/.test(n) && !/author/i.test(n); })) notes.push('Comments are still in the document. Only the names on them were removed. Delete the comments in the original app if you don\'t want them read.');
  if (files['word/document.xml'] && /<w:(ins|del)\s/.test(utf8.decode(files['word/document.xml']))) notes.push('Tracked changes are still there, including deleted text that a reader can bring back. Accept or reject them in Word first.');
  if (names.some(function (n) { return /externalLinks\/externalLink/.test(n); })) notes.push('Links to other workbooks were kept, because removing them can break formulas.');
  if (names.some(function (n) { return /_xmlsignatures/i.test(n); })) notes.push('This file was digitally signed. Cleaning it ends the signature.');
  var made = {}; Object.keys(zip).sort(function (a, b) { return (b === '[Content_Types].xml') - (a === '[Content_Types].xml'); }).forEach(function (n) { made[n] = [zip[n], { mtime: new Date(1980, 0, 2), level: /\.(jpe?g|png|webp|gif|mp4)$/i.test(n) ? 0 : 6 }]; });
  if (names.some(function (n) { return /_xmlsignatures/i.test(n); })) { made['_rels/.rels'][0] = enc.encode(utf8.decode(made['_rels/.rels'][0]).replace(/<Relationship\b[^>]*digital-signature[^>]*\/>/g, '')); made['[Content_Types].xml'][0] = enc.encode(utf8.decode(made['[Content_Types].xml'][0]).replace(/<Override\b[^>]*_xmlsignatures[^>]*\/>/g, '')); }
  return { list: out, clean: fflate.zipSync(made), info: { gps: place }, notes: notes };
}

/* ── PDF ──────────────────────────────────────────────────────────────── */
function loadPdfLib() {
  if (window.PDFLib) return Promise.resolve();
  return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = (window.SG_VENDOR || '/assets/vendor/') + 'pdf-lib-1.17.1.min.js?v=20261230'; s.onload = ok; s.onerror = function () { no(Error('The PDF part of this page didn\'t load. Check your connection and try again.')); }; document.head.appendChild(s); });
}
var MARKUP = /^\/(Text|FreeText|Line|Square|Circle|Polygon|PolyLine|Highlight|Underline|Squiggly|StrikeOut|Caret|Stamp|Ink|FileAttachment|Sound|Redact|Popup)$/;
async function pdf(b) {
  await loadPdfLib();
  var L = PDFLib, N = L.PDFName.of, doc;
  try { doc = await L.PDFDocument.load(b, { updateMetadata: false, throwOnInvalidObject: false }); }
  catch (e) { throw Error(/encrypt/i.test(e.message) ? 'This PDF is protected with a password or restrictions, so it can\'t be cleaned here.' : 'This PDF can\'t be read. It may be damaged.'); }
  var pages = 0; try { pages = doc.getPageCount(); } catch (e) { /* handled below */ }
  if (!pages) throw Error('This PDF can\'t be read. It may be damaged.');
  var c = doc.context, out = new List(), notes = [], place, seen = new Set(), q = [], signed = false, comments = 0, attached = false;
  function text(o) { o = o instanceof L.PDFRef ? c.lookup(o) : o; return o instanceof L.PDFString || o instanceof L.PDFHexString ? o.decodeText() : o instanceof L.PDFName ? o.asString().slice(1) : ''; }
  function bytes(s) { return s instanceof L.PDFRawStream ? L.decodePDFRawStream(s).decode() : s.getContents(); }
  function when(s) { var m = /^D:(\d{4})(\d\d)?(\d\d)?(\d\d)?(\d\d)?/.exec(s); return m ? m[1] + (m[2] ? '-' + m[2] : '') + (m[3] ? '-' + m[3] : '') + (m[4] ? ' ' + m[4] + ':' + (m[5] || '00') : '') : s; }
  var info = c.trailerInfo.Info && c.lookup(c.trailerInfo.Info), known = { Author: ['name', 'Author'], Creator: ['software', 'Made with'], Producer: ['software', 'PDF producer'], CreationDate: ['time', 'Created'], ModDate: ['time', 'Last changed'], Title: ['text', 'Title'], Subject: ['text', 'Subject'], Keywords: ['text', 'Keywords'] };
  if (info instanceof L.PDFDict) info.entries().forEach(function (e) { var k = e[0].asString().slice(1), v = known[k] || ['text', k]; if (k !== 'Trapped') out.add(v[0], v[1], when(text(e[1]))); });
  c.trailerInfo.Info = undefined; c.trailerInfo.ID = undefined;
  function xmp(o) { try { var s = c.lookup(o); if (s && s.getContents) readXmp(utf8.decode(bytes(s)), out); } catch (e) { out.add('id', 'XMP block', 'Present'); } }
  /* Walk everything reachable from the catalogue. Whatever isn't reachable is leftover from older saves. */
  q.push(c.trailerInfo.Root);
  while (q.length) {
    var o = q.pop();
    if (o instanceof L.PDFRef) { if (seen.has(o)) continue; seen.add(o); var ref = o; o = c.lookup(o); if (o === undefined) continue; }
    else ref = null;
    if (o instanceof L.PDFArray) { o.asArray().forEach(function (x) { q.push(x); }); continue; }
    var d = o instanceof L.PDFDict ? o : o && o.dict; if (!d) continue;
    if (d.has(N('Metadata'))) { xmp(d.get(N('Metadata'))); d.delete(N('Metadata')); }
    if (d.has(N('PieceInfo'))) { out.add('id', 'Private data from the app that made it', 'Present'); d.delete(N('PieceInfo')); d.delete(N('LastModified')); }
    var sub = d.get(N('Subtype')); sub = sub instanceof L.PDFName ? sub.asString() : '';
    if (d.has(N('Rect')) && MARKUP.test(sub)) {
      if (sub !== '/Popup') comments++;
      if (d.has(N('T'))) { out.add('name', 'Named on a comment', text(d.get(N('T')))); d.delete(N('T')); }
      d.delete(N('M')); d.delete(N('CreationDate'));
    }
    if (d.has(N('ByteRange'))) signed = true;
    if (d.has(N('EmbeddedFiles')) || sub === '/FileAttachment') attached = true;
    if (ref && sub === '/Image' && o instanceof L.PDFRawStream) {
      var f = d.get(N('Filter')); if (f instanceof L.PDFArray && f.size() === 1) f = f.get(0);
      if (f instanceof L.PDFName && f.asString() === '/DCTDecode') try {
        var r = jpg(o.getContents()); r.list.items.forEach(function (i) { if (i.kind === 'place' || i.kind === 'device' || i.kind === 'name') out.add(i.kind, 'Picture inside: ' + i.label, i.value); });
        if (r.info.gps) place = r.info.gps;
        if (r.clean.length !== o.getContents().length) c.assign(ref, L.PDFRawStream.of(d, r.clean));
      } catch (e) { /* not a plain JPG: leave the picture as it is */ }
    }
    d.entries().forEach(function (e) { q.push(e[1]); });
  }
  c.enumerateIndirectObjects().forEach(function (e) { if (!seen.has(e[0])) c.delete(e[0]); });
  var raw = latin.decode(b), saves = (raw.match(/startxref/g) || []).length - (/\/Linearized/.test(raw.slice(0, 2048)) ? 1 : 0);
  if (saves > 1) out.add('extra', 'Earlier versions', 'Saved ' + saves + ' times, and each save added to the file. Older content can still be inside');
  if (comments) notes.push('Comments and highlights are still in the PDF. Only the names and dates on them were removed.');
  if (attached) notes.push('There are files attached inside this PDF. They were not cleaned.');
  if (signed) notes.push('This PDF was digitally signed. Cleaning it ends the signature.');
  return { list: out, clean: await doc.save({ useObjectStreams: true, addDefaultPage: false, updateFieldAppearances: false }), info: { gps: place }, notes: notes };
}

/* ── Choosing the right reader ────────────────────────────────────────── */
function pad(n) { return (n < 10 ? '0' : '') + n; }
function kb(n) { return n < 1024 ? n + ' bytes' : n < 1048576 ? Math.round(n / 1024) + ' KB' : (n / 1048576).toFixed(1) + ' MB'; }
var TYPES = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' };
function kindOf(b, name) {
  var ext = (/\.([a-z0-9]+)$/i.exec(name) || [])[1]; ext = (ext || '').toLowerCase();
  if (b[0] === 0xFF && b[1] === 0xD8) return 'jpg';
  if (str(b, 0, 4) === '\x89PNG') return 'png';
  if (str(b, 0, 4) === 'RIFF' && str(b, 8, 12) === 'WEBP') return 'webp';
  if (str(b, 0, 1024).indexOf('%PDF-') >= 0) return 'pdf';
  if (str(b, 0, 2) === 'PK' && /^(docx|xlsx|pptx)$/.test(ext)) return ext;
  if (/^ftyp(hei|hev|mif|msf|avi)/.test(str(b, 4, 12))) throw Error('HEIC and AVIF photos aren\'t supported yet. Export the photo as JPG first, then try again.');
  if (/^(doc|xls|ppt)$/.test(ext) || str(b, 0, 4) === '\xD0\xCF\x11\xE0') throw Error('This is an older Office file, or one protected with a password. Save it as DOCX, XLSX or PPTX without a password, then try again.');
  throw Error('This type of file isn\'t supported. Use JPG, PNG, WebP, PDF, DOCX, XLSX or PPTX.');
}
async function process(b, name) {
  if (!b.length) throw Error('This file is empty.');
  var k = kindOf(b, name), run = { jpg: jpg, png: png, webp: webp, pdf: pdf }[k] || office;
  var r = await run(b, k), again = await run(r.clean, k);
  return { kind: k, type: TYPES[k], found: r.list.items, left: again.list.items, clean: r.clean, gps: r.info && r.info.gps, turned: !!(r.info && r.info.orientation > 1), notes: (r.notes || []).filter(function (n, i, a) { return a.indexOf(n) === i; }) };
}
window.SGMeta = { process: process };

/* ── Interface ────────────────────────────────────────────────────────── */
var drop = document.getElementById('drop'); if (!drop) return;
var input = document.getElementById('file'), res = document.getElementById('result'), LIMIT = 60 * 1048576, url = null, turn = 0;
var WHY = {
  place: ['Where', 'Shows where the photo was taken, often to within a few metres. From a photo taken at home, that is your address.'],
  name: ['Who', 'Links the file to a person or a company, even if the file itself never names them.'],
  path: ['Where it was saved', 'Folder paths often contain a user name, a client\'s name or the name of a server.'],
  id: ['Tracking details', 'Serial numbers and IDs can tie separate files back to the same camera or document.'],
  device: ['Device', 'Shows which phone, camera or computer made the file.'],
  software: ['Software', 'Shows which program, and often which version, made the file. Attackers use this to choose an exploit.'],
  time: ['When', 'Shows when the file was made or changed, which can reveal a routine or contradict a story.'],
  ai: ['How it was made', 'Shows how the image was created or edited, sometimes with the full prompt.'],
  extra: ['Hidden extras', 'Content that isn\'t visible when you open the file, but is still inside it.'],
  text: ['Notes', 'Text stored beside the content, which people often forget is there.']
};
function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }
function say(node) { res.hidden = false; res.replaceChildren(node); }

function show(name, size, r) {
  var box = el('div'), n = r.found.length;
  box.append(el('p', 'fname', name + ', ' + kb(size)));
  var h = el('h2', '', n ? 'This file gives away ' + n + (n === 1 ? ' thing' : ' things') : 'No hidden details found'); h.tabIndex = -1; box.append(h);
  if (!n) box.append(el('p', '', 'This tool found no metadata in this file. Apps like WhatsApp often remove it from photos when you send them.'));
  if (n) {
    if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(new Blob([r.clean], { type: r.type }));
    var act = el('div', 'ctas'), dl = el('a', 'btn', 'Download the clean copy'); dl.href = url; dl.download = name.replace(/(\.[^.]+)?$/, function (e) { return '-clean' + (e || '.' + r.kind); }); act.append(dl); box.append(act);
    box.append(el('p', 'small', (/^(jpg|png|webp)$/.test(r.kind) ? 'The picture itself is untouched: no quality is lost' + (r.turned ? ', and it still opens the right way up' : '') + '. ' : 'Open the clean copy and check it before you send it. ') + 'Your original file hasn\'t been changed.'));
  }
  if (r.notes.length) { var nb = el('div', 'notes'); nb.append(el('h3', '', 'Check these yourself')); var ul = el('ul'); r.notes.forEach(function (x) { ul.append(el('li', '', x)); }); nb.append(ul); box.append(nb); }
  var stays = function (f) { return r.left.some(function (l) { return l.label === f.label && l.value === f.value; }); };
  Object.keys(WHY).forEach(function (k) {
    var rows = r.found.filter(function (f) { return f.kind === k; }); if (!rows.length) return;
    var g = el('section', 'group'); g.append(el('h3', '', WHY[k][0]), el('p', 'why', WHY[k][1]));
    var t = el('table'), th = el('thead', box.querySelector('table') ? 'sr' : ''), tr = el('tr'), tb = el('tbody'); ['Detail', 'In your file', 'After cleaning'].forEach(function (x) { tr.append(el('th', '', x)); }); th.append(tr);
    rows.forEach(function (f) { var s = stays(f), w = el('tr'); w.append(el('td', '', f.label), el('td', 'val', f.value), el('td', s ? 'stays' : 'gone', s ? 'Still there' : 'Removed')); tb.append(w); });
    var cg = el('colgroup'); cg.append(el('col', 'c-a'), el('col'), el('col', 'c-z')); t.append(cg, th, tb); g.append(t);
    if (k === 'place' && r.gps) { var a = el('a', '', 'See this spot on OpenStreetMap'); a.href = 'https://www.openstreetmap.org/?mlat=' + r.gps[0].toFixed(5) + '&mlon=' + r.gps[1].toFixed(5) + '#map=16/' + r.gps[0].toFixed(5) + '/' + r.gps[1].toFixed(5); a.target = '_blank'; a.rel = 'noopener noreferrer'; var p = el('p', 'map'); p.append(a, document.createTextNode(' (opens their site and sends them the location)')); g.append(p); }
    box.append(g);
  });
  say(box); h.focus({ preventScroll: true }); res.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
async function take(file) {
  if (!file) return; var id = ++turn;
  say(el('p', '', 'Reading ' + file.name + '…'));
  try {
    if (file.size > LIMIT) throw Error('This file is ' + kb(file.size) + '. The limit is 60 MB, because the work happens in your browser\'s memory.');
    var b = new Uint8Array(await file.arrayBuffer()), r = await process(b, file.name); if (id === turn) show(file.name, file.size, r);
  } catch (e) { if (id !== turn) return; var d = el('div', 'err'); d.append(el('h2', '', 'That file didn\'t work'), el('p', '', /^[A-Z].*\.$/.test(e.message) ? e.message : 'Something in this file couldn\'t be read, so no clean copy was made.')); say(d); }
}
input.addEventListener('change', function () { take(input.files[0]); input.value = ''; });
['dragenter', 'dragover'].forEach(function (t) { document.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
document.addEventListener('dragleave', function (e) { if (!e.relatedTarget) drop.classList.remove('over'); });
document.addEventListener('drop', function (e) { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files.length) take(e.dataTransfer.files[0]); });

/* A made-up holiday photo, so people can try the page without a file of their own. */
function sampleExif() {
  var str0 = function (s) { return Array.from(enc.encode(s + '\0')); }, data = [], base;
  function ifd(at, tags) { var n = tags.length, o = [n >> 8, n & 255], ext = at + 2 + n * 12 + 4, tail = []; tags.forEach(function (t) { var len = t[3].length, v = t[3].slice(); o.push(t[0] >> 8, t[0] & 255, 0, t[1], 0, 0, t[2] >> 8, t[2] & 255); if (len > 4) { var p = ext + tail.length; o.push(0, 0, p >> 8, p & 255); tail = tail.concat(v); if (tail.length % 2) tail.push(0); } else { while (v.length < 4) v.push(0); o = o.concat(v); } }); return o.concat([0, 0, 0, 0], tail); }
  var s = function (id, t) { var v = str0(t); return [id, 2, v.length, v]; }, rat = function (a) { var o = []; a.forEach(function (x) { o.push(0, 0, x >> 8, x & 255, 0, 0, 0, 100); }); return o; };
  function build(e, g) { return [s(0x10F, 'Examplephone'), s(0x110, 'Example Phone 12'), s(0x131, 'Camera 4.2'), s(0x13B, 'Asha Example'), [0x8769, 4, 1, [0, 0, e >> 8, e & 255]], [0x8825, 4, 1, [0, 0, g >> 8, g & 255]]]; }
  var ex = [s(0x9003, '2026:11:14 17:42:08'), s(0xA431, 'EX-000123456')], gp = [s(1, 'N'), [2, 5, 3, rat([2700, 1000, 3000])], s(3, 'E'), [4, 5, 3, rat([7800, 200, 3180])]];
  var e = 8 + ifd(8, build(0, 0)).length, g = e + ifd(e, ex).length;
  data = [0x4D, 0x4D, 0, 42, 0, 0, 0, 8].concat(ifd(8, build(e, g)), ifd(e, ex), ifd(g, gp));
  base = join([enc.encode('Exif\0\0'), new Uint8Array(data)]); var n = base.length + 2; return join([new Uint8Array([0xFF, 0xE1, n >> 8, n & 255]), base]);
}
document.getElementById('sample').addEventListener('click', function () {
  var c = document.createElement('canvas'); c.width = 640; c.height = 420; var x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 420);
  g.addColorStop(0, '#f7b267'); g.addColorStop(.6, '#f4845f'); g.addColorStop(1, '#5b3a5e'); x.fillStyle = g; x.fillRect(0, 0, 640, 420);
  x.fillStyle = '#fff3d6'; x.beginPath(); x.arc(450, 170, 42, 0, 7); x.fill(); x.fillStyle = '#2c2140'; x.beginPath(); x.moveTo(0, 330); x.lineTo(160, 210); x.lineTo(300, 320); x.lineTo(420, 250); x.lineTo(640, 350); x.lineTo(640, 420); x.lineTo(0, 420); x.fill();
  c.toBlob(async function (bl) { var b = new Uint8Array(await bl.arrayBuffer()); take(new File([b.subarray(0, 2), sampleExif(), b.subarray(2)], 'holiday-photo.jpg', { type: 'image/jpeg' })); }, 'image/jpeg', .9);
});
})();
