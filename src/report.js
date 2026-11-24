import { jsPDF } from 'jspdf';
import { blobToDataURL, blobToImage } from './image.js';
import { compareImages, renderOverlay } from './compare.js';
import { PHASES } from './templates.js';

const PAGE_W = 612;
const PAGE_H = 792;
const M = 40;
const CONTENT_W = PAGE_W - 2 * M;
const INK = [28, 33, 36];
const MUTED = [105, 112, 117];
const ACCENT = [15, 61, 62];
const RED = [200, 40, 30];

export const fmt = (iso) =>
  iso ? new Date(iso).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
const fmtDate = (iso) => (iso ? new Date(iso + (iso.length === 10 ? 'T12:00' : '')).toLocaleDateString('en-CA', { dateStyle: 'long' }) : '—');

class Writer {
  constructor(property, title) {
    this.doc = new jsPDF({ unit: 'pt', format: 'letter' });
    this.property = property;
    this.title = title;
    this.y = M;
  }
  ensure(h) {
    if (this.y + h > PAGE_H - M - 20) this.newPage();
  }
  newPage() {
    this.doc.addPage();
    this.y = M + 16;
  }
  text(str, { size = 10, color = INK, bold = false, gap = 4, x = M, width = CONTENT_W, font = 'helvetica' } = {}) {
    const d = this.doc;
    d.setFont(font, bold ? 'bold' : 'normal');
    d.setFontSize(size);
    d.setTextColor(...color);
    const lines = d.splitTextToSize(String(str), width);
    const lh = size * 1.25;
    this.ensure(lines.length * lh);
    d.text(lines, x, this.y + size);
    this.y += lines.length * lh + gap;
  }
  rule() {
    this.doc.setDrawColor(220);
    this.doc.line(M, this.y, PAGE_W - M, this.y);
    this.y += 10;
  }
  heading(str) {
    this.ensure(60);
    this.y += 6;
    this.text(str, { size: 15, bold: true, color: ACCENT, gap: 2 });
    this.rule();
  }
  finish() {
    const d = this.doc;
    const n = d.getNumberOfPages();
    const addr = [this.property.address, this.property.unit && `Unit ${this.property.unit}`].filter(Boolean).join(', ');
    for (let i = 1; i <= n; i++) {
      d.setPage(i);
      d.setFont('helvetica', 'normal');
      d.setFontSize(8);
      d.setTextColor(...MUTED);
      if (i > 1) d.text(`${this.title} — ${addr}`, M, M - 8);
      d.text(`Generated ${fmt(new Date().toISOString())} with MoveMark`, M, PAGE_H - M + 14);
      d.text(`Page ${i} of ${n}`, PAGE_W - M, PAGE_H - M + 14, { align: 'right' });
    }
    return d.output('blob');
  }
}

function coverBlock(w, property, subtitle, lines) {
  const d = w.doc;
  d.setFillColor(...ACCENT);
  d.rect(0, 0, PAGE_W, 8, 'F');
  w.y = M + 6;
  w.text(w.title, { size: 22, bold: true, color: ACCENT, gap: 2 });
  w.text(subtitle, { size: 11, color: MUTED, gap: 14 });
  const rows = [
    ['Tenant(s)', property.tenants],
    ['Address', [property.address, property.unit && `Unit ${property.unit}`].filter(Boolean).join(', ')],
    ['Landlord', [property.landlordName, property.landlordEmail].filter(Boolean).join(' · ')],
    ['Lease start', fmtDate(property.leaseStart)],
    ...lines,
  ];
  for (const [k, v] of rows) {
    if (!v) continue;
    const y0 = w.y;
    w.text(k, { size: 9, color: MUTED, bold: true, width: 100, gap: 0 });
    w.y = y0;
    w.text(v, { size: 10, x: M + 110, width: CONTENT_W - 110, gap: 6 });
  }
  w.y += 6;
}

function integrityNote(w) {
  w.text(
    'About these photos: each photo was captured in the MoveMark app, which records the capture time from the device and a SHA-256 fingerprint of the stored image. The fingerprints are listed in the appendix — if a photo file were altered after capture, its fingerprint would no longer match. Device clocks are set by the user, so ask the other party to confirm receipt of this report to fix its date independently.',
    { size: 8.5, color: MUTED, gap: 12 }
  );
}

function signatureBlock(w, party2 = 'Landlord / agent') {
  w.ensure(90);
  w.y += 8;
  const d = w.doc;
  const colW = (CONTENT_W - 30) / 2;
  const y = w.y + 40;
  d.setDrawColor(150);
  d.line(M, y, M + colW, y);
  d.line(M + colW + 30, y, PAGE_W - M, y);
  d.setFontSize(8.5);
  d.setTextColor(...MUTED);
  d.text('Tenant signature and date', M, y + 12);
  d.text(`${party2} signature and date (acknowledges receipt)`, M + colW + 30, y + 12);
  w.y = y + 30;
}

async function photoData(p) {
  return { url: await blobToDataURL(p.blob), w: p.width, h: p.height };
}

function fitBox(w, h, maxW, maxH) {
  const s = Math.min(maxW / w, maxH / h);
  return [w * s, h * s];
}

function sortedRooms(rooms) {
  return [...rooms].sort((a, b) => a.order - b.order);
}

function slotOrder(room, slot) {
  const i = room.slots.indexOf(slot);
  return i === -1 ? 1000 : i;
}

function appendix(w, rooms, photos) {
  w.newPage();
  w.heading('Appendix — photo fingerprints (SHA-256)');
  w.text('Each fingerprint identifies the exact image stored by the app. Original-file fingerprints are shown for uploaded photos.', {
    size: 8.5, color: MUTED, gap: 8,
  });
  const roomName = Object.fromEntries(rooms.map((r) => [r.id, r.name]));
  const list = [...photos].sort((a, b) => a.capturedAt.localeCompare(b.capturedAt));
  for (const p of list) {
    w.ensure(34);
    w.text(`${roomName[p.roomId] || 'Room'} · ${p.slot} · ${PHASES[p.phase].label} · ${fmt(p.capturedAt)} · ${p.source === 'live-camera' ? 'in-app camera' : 'upload'}`, {
      size: 8, bold: true, gap: 1,
    });
    w.text(p.hash, { size: 7, font: 'courier', color: MUTED, gap: p.originalHash ? 1 : 6 });
    if (p.originalHash) w.text(`original: ${p.originalHash}`, { size: 7, font: 'courier', color: MUTED, gap: 6 });
  }
}

export async function buildConditionReport({ property, rooms, photos, phase }) {
  const phaseLabel = PHASES[phase].label;
  const w = new Writer(property, `${phaseLabel} Condition Report`);
  const phasePhotos = photos.filter((p) => p.phase === phase);
  const times = phasePhotos.map((p) => p.capturedAt).sort();
  coverBlock(w, property, 'Rental unit condition record — Ontario', [
    ['Inspection', times.length ? `${fmt(times[0])} to ${fmt(times[times.length - 1])}` : '—'],
    ['Photos', `${phasePhotos.length} photos across ${rooms.length} rooms`],
  ]);
  integrityNote(w);
  if (property.notes) w.text(`Tenant notes: ${property.notes}`, { size: 9.5, gap: 10 });
  signatureBlock(w);

  const colW = (CONTENT_W - 16) / 2;
  for (const room of sortedRooms(rooms)) {
    const list = phasePhotos
      .filter((p) => p.roomId === room.id)
      .sort((a, b) => slotOrder(room, a.slot) - slotOrder(room, b.slot));
    w.newPage();
    w.heading(room.name);
    if (!list.length) {
      w.text('No photos taken for this room.', { color: MUTED });
      continue;
    }
    for (let i = 0; i < list.length; i += 2) {
      const pair = list.slice(i, i + 2);
      const data = await Promise.all(pair.map(photoData));
      const boxes = data.map((d) => fitBox(d.w, d.h, colW, 190));
      const captions = pair.map((p) =>
        w.doc.splitTextToSize([p.slot, fmt(p.capturedAt), p.note && `Note: ${p.note}`].filter(Boolean).join('\n'), colW)
      );
      const capH = Math.max(...captions.map((c) => c.length)) * 10.5;
      const rowH = Math.max(...boxes.map((b) => b[1])) + capH + 18;
      w.ensure(rowH);
      const y0 = w.y;
      pair.forEach((p, k) => {
        const x = M + k * (colW + 16);
        w.doc.addImage(data[k].url, 'JPEG', x, y0, boxes[k][0], boxes[k][1]);
        w.doc.setFont('helvetica', 'normal');
        w.doc.setFontSize(8.5);
        w.doc.setTextColor(...INK);
        w.doc.text(captions[k], x, y0 + boxes[k][1] + 12);
      });
      w.y = y0 + rowH;
    }
  }
  appendix(w, rooms, phasePhotos);
  return w.finish();
}

/** Pairs move-in and move-out photos by room + shot name. */
export function pairPhotos(rooms, photos) {
  const pairs = [];
  for (const room of sortedRooms(rooms)) {
    const roomPhotos = photos.filter((p) => p.roomId === room.id);
    const slots = [...new Set(roomPhotos.map((p) => p.slot))].sort((a, b) => slotOrder(room, a) - slotOrder(room, b));
    for (const slot of slots) {
      const pick = (phase) =>
        roomPhotos.filter((p) => p.slot === slot && p.phase === phase).sort((a, b) => b.capturedAt.localeCompare(a.capturedAt))[0];
      pairs.push({ room, slot, moveIn: pick('move-in'), moveOut: pick('move-out') });
    }
  }
  return pairs;
}

export async function analysePair(pair) {
  if (!pair.moveIn || !pair.moveOut) return null;
  const [a, b] = await Promise.all([blobToImage(pair.moveIn.blob), blobToImage(pair.moveOut.blob)]);
  const result = compareImages(a, b);
  result.overlay = renderOverlay(b, result.regions);
  return result;
}

export function verdict(result) {
  if (!result) return { text: 'Not compared', tone: 'muted' };
  if (result.reason === 'blank') return { text: 'One photo is too dark or blank to compare — retake it', tone: 'warn' };
  if (result.misaligned) return { text: 'Views don’t line up — retake from the same spot to compare', tone: 'warn' };
  if (!result.regions.length) return { text: 'No change detected', tone: 'ok' };
  const n = result.regions.length;
  return { text: `${n} possible change${n > 1 ? 's' : ''} flagged — review the numbered boxes`, tone: 'flag' };
}

export async function buildComparisonReport({ property, rooms, photos }) {
  const w = new Writer(property, 'Move-in vs Move-out Comparison');
  const pairs = pairPhotos(rooms, photos);
  const results = [];
  for (const p of pairs) results.push(await analysePair(p));
  const compared = results.filter(Boolean);
  const flagged = compared.filter((r) => !r.misaligned && r.regions.length).length;
  const unchanged = compared.filter((r) => !r.misaligned && !r.regions.length).length;
  const time = (phase) => photos.filter((p) => p.phase === phase).map((p) => p.capturedAt).sort()[0];

  coverBlock(w, property, 'Side-by-side record of the unit at move-in and move-out — Ontario', [
    ['Move-in photos', fmt(time('move-in'))],
    ['Move-out photos', fmt(time('move-out'))],
    ['Summary', `${compared.length} matched views compared: ${unchanged} with no change detected, ${flagged} with possible changes flagged, ${compared.length - unchanged - flagged} could not be compared.`],
  ]);
  w.text(
    'How to read this report: each row shows the same view at move-in (left) and move-out (right). The app compares the two photos and draws numbered red boxes on the move-out photo where it detected a visible difference. A box is not a finding of damage — it marks something to look at. Many differences (lighting, moved furniture, normal wear and tear) are not damage a tenant is responsible for.',
    { size: 8.5, color: MUTED, gap: 8 }
  );
  integrityNote(w);
  signatureBlock(w);

  const colW = (CONTENT_W - 16) / 2;
  let currentRoom = null;
  for (let i = 0; i < pairs.length; i++) {
    const pair = pairs[i];
    const res = results[i];
    if (pair.room !== currentRoom) {
      currentRoom = pair.room;
      w.newPage();
      w.heading(currentRoom.name);
    }
    const left = pair.moveIn ? await photoData(pair.moveIn) : null;
    const right = res ? { url: res.overlay.toDataURL('image/jpeg', 0.85), w: res.overlay.width, h: res.overlay.height } : pair.moveOut ? await photoData(pair.moveOut) : null;
    const bl = left ? fitBox(left.w, left.h, colW, 170) : [colW, 60];
    const br = right ? fitBox(right.w, right.h, colW, 170) : [colW, 60];
    const v = verdict(res);
    const notes = [pair.moveIn?.note && `Move-in note: ${pair.moveIn.note}`, pair.moveOut?.note && `Move-out note: ${pair.moveOut.note}`]
      .filter(Boolean)
      .join('\n');
    const noteLines = notes ? w.doc.splitTextToSize(notes, CONTENT_W) : [];
    const rowH = 16 + Math.max(bl[1], br[1]) + 26 + noteLines.length * 10.5 + 16;
    w.ensure(rowH);
    const y0 = w.y;
    w.doc.setFont('helvetica', 'bold');
    w.doc.setFontSize(10);
    w.doc.setTextColor(...INK);
    w.doc.text(pair.slot, M, y0 + 10);
    const yi = y0 + 16;
    const drawSide = (data, box, x, label, photo) => {
      if (data) w.doc.addImage(data.url, 'JPEG', x, yi, box[0], box[1]);
      else {
        w.doc.setDrawColor(200);
        w.doc.rect(x, yi, colW, 60);
        w.doc.setFontSize(8.5);
        w.doc.setTextColor(...MUTED);
        w.doc.text(`No ${label.toLowerCase()} photo`, x + 8, yi + 32);
      }
      w.doc.setFont('helvetica', 'normal');
      w.doc.setFontSize(8);
      w.doc.setTextColor(...MUTED);
      w.doc.text(`${label}: ${photo ? fmt(photo.capturedAt) : '—'}`, x, yi + Math.max(bl[1], br[1]) + 11);
    };
    drawSide(left, bl, M, 'Move-in', pair.moveIn);
    drawSide(right, br, M + colW + 16, 'Move-out', pair.moveOut);
    let y = yi + Math.max(bl[1], br[1]) + 24;
    w.doc.setFont('helvetica', 'bold');
    w.doc.setFontSize(9);
    w.doc.setTextColor(...(v.tone === 'flag' ? RED : v.tone === 'ok' ? ACCENT : MUTED));
    w.doc.text(v.text, M, y);
    if (noteLines.length) {
      w.doc.setFont('helvetica', 'normal');
      w.doc.setFontSize(8.5);
      w.doc.setTextColor(...INK);
      w.doc.text(noteLines, M, y + 12);
    }
    w.y = y0 + rowH;
  }
  appendix(w, rooms, photos);
  return w.finish();
}
