// Fastest Top-10 Word Frequency Sprint in Node (make.fun entry).
//
// Reads the single /input/<id>.in file (lowercase a-z words separated by
// spaces/tabs/CR/LF) and writes the 10 most frequent words to
// /output/<id>.out as "<word> <count>", count descending, then word
// ascending in byte order; fewer than 10 distinct words => all of them.
//
// Approach: one pass over the raw Buffer, no per-word string allocation.
// A word of up to 12 letters is packed into two integers, k1 (first 6
// letters) and k2 (next 6), 5 bits per letter with values 1..26, so the
// packed pair identifies the word exactly (different lengths give
// different values because the leading group is never zero). Words are
// counted in a custom open-addressing hash table (Int32Arrays for k1, k2
// and the count) keyed by that pair with linear probing; a list of the
// occupied slots is kept so the final top-10 scan touches only distinct
// words. Words longer than 12 letters (rare, but up to 3000 in the tests)
// fall back to a Map keyed by the actual string, so hash collisions can
// never merge different words. Tie-breaking compares the packed keys
// left-aligned, which is exactly byte order for these encodings (padding
// with zero puts a word before any word it prefixes).
//
// The table starts sized to the file and grows if the distinct-word rate
// observed early (or the load factor later) says it must, so inputs with
// far more distinct words than expected still work.

const fs = require('fs');

function decode(k1, k2) {
  let s = '', g = [], tmp = k1;
  while (tmp > 0) { g.push(tmp & 31); tmp >>= 5; }
  for (let i = g.length - 1; i >= 0; i--) s += String.fromCharCode(96 + g[i]);
  if (k2) {
    g = []; tmp = k2;
    while (tmp > 0) { g.push(tmp & 31); tmp >>= 5; }
    for (let i = g.length - 1; i >= 0; i--) s += String.fromCharCode(96 + g[i]);
  }
  return s;
}

// Double the table and reinsert every occupied slot.
function growTable(k1s, k2s, cnts, occ, cap) {
  cap <<= 1;
  const mask = cap - 1, shift = 32 - Math.log2(cap);
  const nk1 = new Int32Array(cap), nk2 = new Int32Array(cap), nc = new Int32Array(cap);
  for (let t = 0; t < occ.length; t++) {
    const j = occ[t], k1 = k1s[j], k2 = k2s[j];
    let idx = Math.imul(k1 + k2, 0x9e3779b1) >>> shift;
    while (nk1[idx]) idx = (idx + 1) & mask;
    nk1[idx] = k1; nk2[idx] = k2; nc[idx] = cnts[j]; occ[t] = idx;
  }
  return [nk1, nk2, nc, cap, mask, shift, cap - (cap >> 2)];
}

// Called only when the distinct count reaches a quarter of the capacity
// (project the final distinct count from the rate so far and grow ahead
// of need) or three quarters of it (grow unconditionally).
function maybeGrow(k1s, k2s, cnts, occ, cap, distinct, n, i, trigger, growAt) {
  let r = null;
  if (distinct === growAt) {
    r = growTable(k1s, k2s, cnts, occ, cap);
  } else {
    const proj = distinct * n / i;
    while (cap * 0.75 < proj) {
      r = growTable(k1s, k2s, cnts, occ, cap);
      k1s = r[0]; k2s = r[1]; cnts = r[2]; cap = r[3];
    }
  }
  return r;
}

// Left-align a packed key group (1-6 letters, 5 bits each) in its 30-bit
// field so plain integer comparison is byte order; zero stays zero.
function leftAlign(k) {
  if (!k) return 0;
  const len = k < 32 ? 1 : k < 1024 ? 2 : k < 32768 ? 3
    : k < 1048576 ? 4 : k < 33554432 ? 5 : 6;
  return k << (5 * (6 - len));
}

function countWords(buf) {
  const n = buf.length;
  let cap = 1024;
  while (cap * 11 < n) cap <<= 1;
  let mask = cap - 1, shift = 32 - Math.log2(cap);
  let k1s = new Int32Array(cap), k2s = new Int32Array(cap), cnts = new Int32Array(cap);
  const occ = [];
  let distinct = 0, longMap = null, str = null, longSeen = 0;
  let growAt = cap - (cap >> 2);
  const trigger = cap >> 2;
  let i = 0;
  while (i < n) {
    // Skip separators (anything that is not a-z).
    let c = buf[i] - 97;
    while (c < 0 || c > 25) { i++; if (i >= n) break; c = buf[i] - 97; }
    if (i >= n) break;
    const st = i;
    let k1 = 0, k2 = 0;
    // Pack up to 12 letters, unrolled: k1 gets letters 1-6, k2 letters 7-12.
    // Reading past the end gives undefined, c becomes NaN and every range
    // check below fails, which ends the word cleanly at EOF.
    k1 = c + 1; i++; c = buf[i] - 97;
    if (c >= 0 && c <= 25) { k1 = (k1 << 5) | (c + 1); i++; c = buf[i] - 97;
    if (c >= 0 && c <= 25) { k1 = (k1 << 5) | (c + 1); i++; c = buf[i] - 97;
    if (c >= 0 && c <= 25) { k1 = (k1 << 5) | (c + 1); i++; c = buf[i] - 97;
    if (c >= 0 && c <= 25) { k1 = (k1 << 5) | (c + 1); i++; c = buf[i] - 97;
    if (c >= 0 && c <= 25) { k1 = (k1 << 5) | (c + 1); i++; c = buf[i] - 97;
    if (c >= 0 && c <= 25) { k2 = c + 1; i++; c = buf[i] - 97;
    if (c >= 0 && c <= 25) { k2 = (k2 << 5) | (c + 1); i++; c = buf[i] - 97;
    if (c >= 0 && c <= 25) { k2 = (k2 << 5) | (c + 1); i++; c = buf[i] - 97;
    if (c >= 0 && c <= 25) { k2 = (k2 << 5) | (c + 1); i++; c = buf[i] - 97;
    if (c >= 0 && c <= 25) { k2 = (k2 << 5) | (c + 1); i++; c = buf[i] - 97;
    if (c >= 0 && c <= 25) { k2 = (k2 << 5) | (c + 1); i++; c = buf[i] - 97;
    if (c >= 0 && c <= 25) {
      // Longer than 12 letters: count the actual string in a Map.
      do { i++; c = buf[i] - 97; } while (c >= 0 && c <= 25);
      if (longMap === null) longMap = new Map();
      // After enough long words, slicing a latin1 copy of the whole file
      // beats converting each word; before that, convert just the word.
      let w;
      if (str !== null) w = str.slice(st, i);
      else if (++longSeen >= 128) { str = buf.toString('latin1'); w = str.slice(st, i); }
      else w = buf.toString('latin1', st, i);
      longMap.set(w, (longMap.get(w) || 0) + 1);
      continue;
    }}}}}}}}}}}}
    let idx = Math.imul(k1 + k2, 0x9e3779b1) >>> shift;
    while (true) {
      const ek = k1s[idx];
      if (ek === 0) {
        k1s[idx] = k1; k2s[idx] = k2; cnts[idx] = 1;
        occ.push(idx); distinct++;
        if (distinct === trigger || distinct === growAt) {
          const r = maybeGrow(k1s, k2s, cnts, occ, cap, distinct, n, i, trigger, growAt);
          if (r !== null) {
            k1s = r[0]; k2s = r[1]; cnts = r[2]; cap = r[3];
            mask = r[4]; shift = r[5]; growAt = r[6];
          }
        }
        break;
      }
      if (ek === k1 && k2s[idx] === k2) { cnts[idx]++; break; }
      idx = (idx + 1) & mask;
    }
  }

  // Top 10 over the distinct words. Entries: [count, la1, la2, k1, k2, word]
  // where la1/la2 are the packed keys left-aligned for byte-order compares
  // and word is set only for long (>12 letter) words or once decoded.
  const top = [];
  for (let t = 0; t < occ.length; t++) {
    const idx = occ[t], cnt = cnts[idx];
    if (top.length === 10 && cnt < top[9][0]) continue;
    const k1 = k1s[idx], k2 = k2s[idx];
    const la1 = leftAlign(k1), la2 = leftAlign(k2);
    if (top.length === 10 && cnt === top[9][0]) {
      const last = top[9];
      if (last[5] === null) {
        if (la1 > last[1] || (la1 === last[1] && la2 >= last[2])) continue;
      } else if (decode(k1, k2) > last[5]) continue;
    }
    let j = top.length;
    while (j > 0) {
      const e = top[j - 1];
      if (e[0] < cnt) { j--; continue; }
      if (e[0] > cnt) break;
      if (e[5] !== null) { if (e[5] > decode(k1, k2)) { j--; continue; } break; }
      if (e[1] > la1 || (e[1] === la1 && e[2] > la2)) { j--; continue; }
      break;
    }
    if (j === 10) continue;
    top.splice(j, 0, [cnt, la1, la2, k1, k2, null]);
    if (top.length > 10) top.pop();
  }
  if (longMap !== null) {
    for (const [w, cnt] of longMap) {
      if (top.length === 10 && cnt < top[9][0]) continue;
      let j = top.length;
      while (j > 0) {
        const e = top[j - 1];
        if (e[0] < cnt) { j--; continue; }
        if (e[0] > cnt) break;
        const ew = e[5] ?? (e[5] = decode(e[3], e[4]));
        if (ew > w) { j--; continue; }
        break;
      }
      if (j === 10) continue;
      top.splice(j, 0, [cnt, 0, 0, 0, 0, w]);
      if (top.length > 10) top.pop();
    }
  }

  let out = '';
  for (let t = 0; t < top.length; t++) {
    const e = top[t];
    out += (e[5] ?? decode(e[3], e[4])) + ' ' + e[0] + '\n';
  }
  return out;
}

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = fs.readdirSync(inDir)[0];
const buf = fs.readFileSync(inDir + '/' + name);
fs.writeFileSync(outDir + '/' + name.replace(/\.in$/, '.out'), countWords(buf));
