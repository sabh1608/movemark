import './style.css';
import { uid, put, get, all, byIndex, del, deleteProperty, deleteRoom } from './db.js';
import { ROOM_TEMPLATES, DEFAULT_ROOMS, PHASES } from './templates.js';
import { processFile, processCanvas } from './image.js';
import { openCamera, liveCameraSupported } from './camera.js';
import { buildConditionReport, buildComparisonReport, pairPhotos, analysePair, verdict, fmt } from './report.js';
import { exportBackup, importBackup } from './backup.js';
import { RIGHTS } from './rights.js';

const app = document.getElementById('app');
let objectUrls = [];

// ---------- helpers ----------
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function url(blob) {
  const u = URL.createObjectURL(blob);
  objectUrls.push(u);
  return u;
}

function toast(msg, ms = 2600) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), ms);
}

function go(hash) {
  location.hash = hash;
}

function download(blob, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

async function shareOrDownload(blob, filename, title) {
  const file = new File([blob], filename, { type: blob.type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  download(blob, filename);
}

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'rental';

async function loadProperty(id) {
  const [property, rooms, photos] = await Promise.all([get('properties', id), byIndex('rooms', 'propertyId', id), byIndex('photos', 'propertyId', id)]);
  rooms.sort((a, b) => a.order - b.order);
  return { property, rooms, photos };
}

function progress(rooms, photos, phase) {
  const total = rooms.reduce((n, r) => n + r.slots.length, 0);
  const done = rooms.reduce(
    (n, r) => n + r.slots.filter((s) => photos.some((p) => p.roomId === r.id && p.phase === phase && p.slot === s)).length,
    0
  );
  return { done, total };
}

// ---------- views ----------
async function viewHome() {
  const properties = (await all('properties')).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const cards = await Promise.all(
    properties.map(async (p) => {
      const { rooms, photos } = await loadProperty(p.id);
      const pin = progress(rooms, photos, 'move-in');
      const pout = progress(rooms, photos, 'move-out');
      return `
        <a class="card property-card" href="#/p/${p.id}">
          <div class="card-title">${esc(p.address)}${p.unit ? `, Unit ${esc(p.unit)}` : ''}</div>
          <div class="muted">${esc(p.tenants || '')}</div>
          <div class="pills">
            <span class="pill ${pin.done === pin.total && pin.total ? 'ok' : ''}">Move-in ${pin.done}/${pin.total}</span>
            <span class="pill ${pout.done === pout.total && pout.total ? 'ok' : ''}">Move-out ${pout.done}/${pout.total}</span>
          </div>
        </a>`;
    })
  );
  app.innerHTML = `
    ${
      properties.length
        ? `<h1>Your rentals</h1>`
        : `<section class="hero">
            <h1>Protect yourself before you unpack.</h1>
            <p>Photograph your rental room by room at move-in, again at move-out, and MoveMark lines them up, flags what changed, and builds a dated report you can send your landlord or bring to the Landlord and Tenant Board.</p>
            <ol class="steps">
              <li><b>Move-in:</b> follow the guided shot list for each room.</li>
              <li><b>Send:</b> email the move-in report to your landlord in week one.</li>
              <li><b>Move-out:</b> retake each shot using the see-through overlay.</li>
              <li><b>Compare:</b> get a side-by-side report with changes flagged.</li>
            </ol>
          </section>`
    }
    ${cards.join('')}
    <a class="btn primary block" href="#/new">+ Add a rental</a>
    <section class="card subtle">
      <div class="card-title">Your data stays on this phone</div>
      <p class="muted">No account, no upload. Back up regularly so a cleared browser doesn't erase your evidence.</p>
      <div class="row">
        <button class="btn small" id="backup" ${properties.length ? '' : 'disabled'}>Download backup</button>
        <button class="btn small" id="restore">Restore backup</button>
      </div>
    </section>`;
  document.getElementById('backup').onclick = async () => {
    download(await exportBackup(), `movemark-backup-${new Date().toISOString().slice(0, 10)}.json`);
  };
  document.getElementById('restore').onclick = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.onchange = async () => {
      try {
        const n = await importBackup(input.files[0]);
        toast(`Restored ${n} rental${n === 1 ? '' : 's'}`);
        render();
      } catch (e) {
        toast(e.message || 'Could not restore that file');
      }
    };
    input.click();
  };
}

async function viewPropertyForm(id) {
  const existing = id ? await get('properties', id) : null;
  const p = existing || { tenants: '', address: '', unit: '', landlordName: '', landlordEmail: '', leaseStart: '', notes: '' };
  const roomPicker = existing
    ? ''
    : `<fieldset>
        <legend>Rooms</legend>
        <p class="muted small">Pick how many of each. You can add more later.</p>
        ${Object.keys(ROOM_TEMPLATES)
          .map(
            (name) => `
          <label class="room-count">
            <span>${esc(name)}</span>
            <input type="number" min="0" max="8" inputmode="numeric" name="room:${esc(name)}" value="${DEFAULT_ROOMS.includes(name) ? 1 : 0}">
          </label>`
          )
          .join('')}
      </fieldset>`;
  app.innerHTML = `
    <a class="back" href="${existing ? `#/p/${existing.id}` : '#/'}">← Back</a>
    <h1>${existing ? 'Edit rental' : 'Add a rental'}</h1>
    <form id="pform" class="form">
      <label>Your name(s)<input name="tenants" required value="${esc(p.tenants)}" placeholder="e.g. Alex Chen, Sam Patel"></label>
      <label>Street address<input name="address" required value="${esc(p.address)}" placeholder="e.g. 123 King St N, Waterloo"></label>
      <label>Unit / room (optional)<input name="unit" value="${esc(p.unit)}" placeholder="e.g. 4B"></label>
      <label>Landlord or property manager<input name="landlordName" value="${esc(p.landlordName)}"></label>
      <label>Landlord email<input name="landlordEmail" type="email" value="${esc(p.landlordEmail)}"></label>
      <label>Lease start date<input name="leaseStart" type="date" value="${esc(p.leaseStart)}"></label>
      <label>Notes for the report (optional)<textarea name="notes" rows="3" placeholder="e.g. Landlord said the carpet stain in bedroom 2 was there already.">${esc(p.notes)}</textarea></label>
      ${roomPicker}
      <button class="btn primary block" type="submit">${existing ? 'Save' : 'Create and start move-in'}</button>
    </form>`;
  document.getElementById('pform').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = Object.fromEntries([...fd.entries()].filter(([k]) => !k.startsWith('room:')));
    if (existing) {
      await put('properties', { ...existing, ...data });
      go(`#/p/${existing.id}`);
      return;
    }
    const property = { id: uid(), createdAt: new Date().toISOString(), phase: 'move-in', ...data };
    await put('properties', property);
    let order = 0;
    for (const [k, v] of fd.entries()) {
      if (!k.startsWith('room:')) continue;
      const type = k.slice(5);
      const count = Math.max(0, Math.min(8, parseInt(v, 10) || 0));
      for (let i = 1; i <= count; i++) {
        await put('rooms', {
          id: uid(),
          propertyId: property.id,
          type,
          name: count > 1 ? `${type} ${i}` : type,
          slots: [...ROOM_TEMPLATES[type]],
          order: order++,
        });
      }
    }
    if ('storage' in navigator && navigator.storage.persist) navigator.storage.persist();
    go(`#/p/${property.id}`);
  };
}

async function viewProperty(id) {
  const { property, rooms, photos } = await loadProperty(id);
  if (!property) return go('#/');
  const phase = property.phase || 'move-in';
  const prog = progress(rooms, photos, phase);
  const hasIn = photos.some((p) => p.phase === 'move-in');
  const hasOut = photos.some((p) => p.phase === 'move-out');
  const pct = prog.total ? Math.round((prog.done / prog.total) * 100) : 0;

  app.innerHTML = `
    <a class="back" href="#/">← All rentals</a>
    <div class="title-row">
      <div>
        <h1>${esc(property.address)}${property.unit ? `, Unit ${esc(property.unit)}` : ''}</h1>
        <div class="muted">${esc(property.tenants)}${property.landlordName ? ` · Landlord: ${esc(property.landlordName)}` : ''}</div>
      </div>
      <a class="btn small" href="#/p/${id}/edit">Edit</a>
    </div>

    <div class="segmented" role="tablist">
      ${Object.entries(PHASES)
        .map(([k, v]) => `<button role="tab" aria-selected="${k === phase}" data-phase="${k}">${v.label}</button>`)
        .join('')}
    </div>

    <div class="progress" aria-label="${prog.done} of ${prog.total} shots"><div style="width:${pct}%"></div></div>
    <div class="muted small">${prog.done} of ${prog.total} guided shots done for ${PHASES[phase].label.toLowerCase()}</div>

    ${
      phase === 'move-out' && !hasIn
        ? `<div class="notice warn">No move-in photos yet. Without them there's nothing to compare against — if you're moving out now, still take these photos as a record.</div>`
        : ''
    }

    <div class="room-list">
      ${rooms
        .map((r) => {
          const done = r.slots.filter((s) => photos.some((p) => p.roomId === r.id && p.phase === phase && p.slot === s)).length;
          const thumb = photos.filter((p) => p.roomId === r.id && p.phase === phase).sort((a, b) => a.capturedAt.localeCompare(b.capturedAt))[0];
          return `
          <a class="card room-card" href="#/p/${id}/r/${r.id}">
            <div class="room-thumb">${thumb ? `<img src="${url(thumb.blob)}" alt="">` : '<span>📷</span>'}</div>
            <div class="grow">
              <div class="card-title">${esc(r.name)}</div>
              <div class="muted small">${done}/${r.slots.length} shots</div>
            </div>
            <span class="pill ${done === r.slots.length ? 'ok' : ''}">${done === r.slots.length ? 'Done' : 'Open'}</span>
          </a>`;
        })
        .join('')}
    </div>
    <button class="btn block" id="addRoom">+ Add room</button>

    <section class="card actions">
      <div class="card-title">Reports</div>
      <button class="btn primary block" id="repIn" ${hasIn ? '' : 'disabled'}>Move-in report (PDF)</button>
      <button class="btn block" id="emailLandlord" ${hasIn ? '' : 'disabled'}>Email move-in report to landlord</button>
      <a class="btn block ${hasIn && hasOut ? '' : 'disabled'}" href="${hasIn && hasOut ? `#/p/${id}/compare` : '#'}" aria-disabled="${!(hasIn && hasOut)}">Compare move-in vs move-out</a>
      <button class="btn block" id="repOut" ${hasOut ? '' : 'disabled'}>Move-out report (PDF)</button>
      ${!hasIn ? '<p class="muted small">Take at least one move-in photo to unlock reports.</p>' : ''}
    </section>
    <button class="btn danger-link" id="delProp">Delete this rental</button>`;

  app.querySelectorAll('[data-phase]').forEach(
    (b) =>
      (b.onclick = async () => {
        await put('properties', { ...property, phase: b.dataset.phase });
        render();
      })
  );
  document.getElementById('addRoom').onclick = () => addRoomDialog(property, rooms);
  const makeReport = async (which, btn) => {
    btn.disabled = true;
    const label = btn.textContent;
    btn.textContent = 'Building PDF…';
    try {
      const blob = await buildConditionReport({ property, rooms, photos, phase: which });
      await shareOrDownload(blob, `${slug(property.address)}-${which}-report.pdf`, `${PHASES[which].label} condition report`);
    } catch (e) {
      console.error(e);
      toast('Could not build the report');
    } finally {
      btn.disabled = false;
      btn.textContent = label;
    }
  };
  document.getElementById('repIn').onclick = (e) => makeReport('move-in', e.currentTarget);
  document.getElementById('repOut').onclick = (e) => makeReport('move-out', e.currentTarget);
  document.getElementById('emailLandlord').onclick = async (e) => {
    await makeReport('move-in', e.currentTarget);
    const subject = `Move-in condition report — ${property.address}${property.unit ? `, Unit ${property.unit}` : ''}`;
    const body = [
      `Hi ${property.landlordName || ''},`.trim(),
      '',
      `Attached is the move-in condition report for ${property.address}${property.unit ? `, Unit ${property.unit}` : ''}, with dated photos of each room taken when I moved in.`,
      '',
      'Please reply to confirm you received it, and let me know if you see anything you disagree with.',
      '',
      'Thanks,',
      property.tenants,
    ].join('\n');
    toast('Attach the PDF you just saved to this email', 4000);
    setTimeout(() => {
      location.href = `mailto:${encodeURIComponent(property.landlordEmail || '')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    }, 600);
  };
  document.getElementById('delProp').onclick = async () => {
    if (!confirm('Delete this rental and all its photos from this phone? This cannot be undone.')) return;
    await deleteProperty(id);
    go('#/');
  };
}

function addRoomDialog(property, rooms) {
  const dlg = document.createElement('dialog');
  dlg.innerHTML = `
    <form method="dialog" class="form">
      <h2>Add a room</h2>
      <label>Type<select name="type">${Object.keys(ROOM_TEMPLATES).map((t) => `<option>${esc(t)}</option>`).join('')}</select></label>
      <label>Name<input name="name" placeholder="e.g. Bedroom 3"></label>
      <div class="row"><button class="btn" value="cancel">Cancel</button><button class="btn primary" value="ok">Add</button></div>
    </form>`;
  document.body.appendChild(dlg);
  dlg.showModal();
  dlg.onclose = async () => {
    if (dlg.returnValue === 'ok') {
      const fd = new FormData(dlg.querySelector('form'));
      const type = fd.get('type');
      await put('rooms', {
        id: uid(),
        propertyId: property.id,
        type,
        name: fd.get('name')?.trim() || type,
        slots: [...ROOM_TEMPLATES[type]],
        order: rooms.length ? Math.max(...rooms.map((r) => r.order)) + 1 : 0,
      });
      render();
    }
    dlg.remove();
  };
}

async function capture({ property, room, slot, phase, ghostBlob }) {
  let result;
  if (liveCameraSupported()) {
    const ghostUrl = ghostBlob ? url(ghostBlob) : null;
    result = await openCamera({ title: `${room.name} — ${slot}`, ghostUrl });
  } else {
    const { pickFile } = await import('./camera.js');
    const file = await pickFile();
    result = file ? { file } : null;
  }
  if (!result) return false;
  const processed = result.canvas ? await processCanvas(result.canvas) : await processFile(result.file);
  await put('photos', {
    id: uid(),
    propertyId: property.id,
    roomId: room.id,
    phase,
    slot,
    capturedAt: new Date().toISOString(),
    note: '',
    ...processed,
  });
  return true;
}

async function viewRoom(pid, rid) {
  const [property, room, photos] = await Promise.all([get('properties', pid), get('rooms', rid), byIndex('photos', 'roomId', rid)]);
  if (!property || !room) return go(`#/p/${pid}`);
  const phase = property.phase || 'move-in';
  const latest = (slot, ph) =>
    photos.filter((p) => p.slot === slot && p.phase === ph).sort((a, b) => b.capturedAt.localeCompare(a.capturedAt))[0];
  const extras = [...new Set(photos.map((p) => p.slot).filter((s) => !room.slots.includes(s)))];
  const slots = [...room.slots, ...extras];

  app.innerHTML = `
    <a class="back" href="#/p/${pid}">← ${esc(property.address)}</a>
    <div class="title-row">
      <h1>${esc(room.name)}</h1>
      <span class="pill">${PHASES[phase].label}</span>
    </div>
    ${
      phase === 'move-out'
        ? `<p class="muted small">Stand where you stood at move-in. The camera shows your move-in photo as a see-through overlay — line it up before you shoot.</p>`
        : `<p class="muted small">Get close-ups of anything already damaged — marks, stains, chips, broken blinds. Add a note so it's clear in the report.</p>`
    }
    <div class="shots">
      ${slots
        .map((slot) => {
          const p = latest(slot, phase);
          const ref = phase === 'move-out' ? latest(slot, 'move-in') : null;
          return `
          <div class="card shot" data-slot="${esc(slot)}">
            <div class="shot-head">
              <div class="card-title">${esc(slot)}</div>
              ${p ? `<span class="pill ok">✓</span>` : ''}
            </div>
            ${
              p
                ? `<img class="shot-img" src="${url(p.blob)}" alt="${esc(slot)}" data-view="${p.id}">
                   <div class="muted small">${fmt(p.capturedAt)}</div>
                   <textarea class="note" data-photo="${p.id}" rows="2" placeholder="Add a note (e.g. scratch on door was already there)">${esc(p.note)}</textarea>
                   <div class="row">
                     <button class="btn small" data-act="retake">Retake</button>
                     <button class="btn small danger-link" data-act="delete" data-photo="${p.id}">Delete</button>
                   </div>`
                : `${ref ? `<img class="shot-img ref" src="${url(ref.blob)}" alt="Move-in reference">
                           <div class="muted small">Move-in reference</div>` : ''}
                   <button class="btn primary block" data-act="take">📷 Take photo</button>`
            }
          </div>`;
        })
        .join('')}
    </div>
    <button class="btn block" id="addExtra">+ Add extra close-up</button>
    <button class="btn danger-link" id="delRoom">Remove this room</button>`;

  app.querySelectorAll('.shot').forEach((card) => {
    const slot = card.dataset.slot;
    card.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      if (btn.dataset.act === 'take' || btn.dataset.act === 'retake') {
        const ghost = phase === 'move-out' ? latest(slot, 'move-in') : null;
        if (await capture({ property, room, slot, phase, ghostBlob: ghost?.blob })) {
          toast('Photo saved');
          render();
        }
      }
      if (btn.dataset.act === 'delete') {
        if (!confirm('Delete this photo?')) return;
        await del('photos', btn.dataset.photo);
        render();
      }
    });
  });
  app.querySelectorAll('.note').forEach((ta) => {
    ta.addEventListener('change', async () => {
      const photo = await get('photos', ta.dataset.photo);
      await put('photos', { ...photo, note: ta.value.trim() });
      toast('Note saved');
    });
  });
  app.querySelectorAll('[data-view]').forEach((img) => (img.onclick = () => lightbox(img.src)));
  document.getElementById('addExtra').onclick = async () => {
    const label = prompt('What is this close-up of?', 'Close-up: ');
    if (!label || !label.trim()) return;
    if (await capture({ property, room, slot: label.trim(), phase })) render();
  };
  document.getElementById('delRoom').onclick = async () => {
    if (!confirm(`Remove ${room.name} and all its photos?`)) return;
    await deleteRoom(room.id);
    go(`#/p/${pid}`);
  };
}

function lightbox(src) {
  const d = document.createElement('div');
  d.className = 'lightbox';
  d.innerHTML = `<img src="${src}" alt="">`;
  d.onclick = () => d.remove();
  document.body.appendChild(d);
}

async function viewCompare(id) {
  const { property, rooms, photos } = await loadProperty(id);
  if (!property) return go('#/');
  const pairs = pairPhotos(rooms, photos);
  app.innerHTML = `
    <a class="back" href="#/p/${id}">← ${esc(property.address)}</a>
    <h1>Move-in vs move-out</h1>
    <p class="muted small">Red numbered boxes mark visible differences the app found. They're prompts to look closer, not proof of damage — lighting, moved furniture and normal wear and tear also show up.</p>
    <div id="summary" class="notice">Comparing ${pairs.filter((p) => p.moveIn && p.moveOut).length} matched views…</div>
    <button class="btn primary block" id="pdf" disabled>Download comparison report (PDF)</button>
    <div id="pairs"></div>`;
  const list = document.getElementById('pairs');
  let flagged = 0, ok = 0, skipped = 0;
  let currentRoom = null;
  for (const pair of pairs) {
    if (pair.room !== currentRoom) {
      currentRoom = pair.room;
      list.insertAdjacentHTML('beforeend', `<h2>${esc(currentRoom.name)}</h2>`);
    }
    const res = await analysePair(pair);
    const v = verdict(res);
    if (res && !res.misaligned) res.regions.length ? flagged++ : ok++;
    else if (res) skipped++;
    const outSrc = res ? res.overlay.toDataURL('image/jpeg', 0.8) : pair.moveOut ? url(pair.moveOut.blob) : null;
    list.insertAdjacentHTML(
      'beforeend',
      `<div class="card pair">
        <div class="card-title">${esc(pair.slot)}</div>
        <div class="pair-grid">
          <figure>${pair.moveIn ? `<img src="${url(pair.moveIn.blob)}" alt="Move-in">` : '<div class="empty">No move-in photo</div>'}<figcaption>Move-in · ${pair.moveIn ? fmt(pair.moveIn.capturedAt) : '—'}</figcaption></figure>
          <figure>${outSrc ? `<img src="${outSrc}" alt="Move-out">` : '<div class="empty">No move-out photo</div>'}<figcaption>Move-out · ${pair.moveOut ? fmt(pair.moveOut.capturedAt) : '—'}</figcaption></figure>
        </div>
        <div class="verdict ${v.tone}">${esc(v.text)}</div>
        ${res && !res.misaligned ? `<div class="muted small">Match ${Math.round(res.similarity * 100)}%</div>` : ''}
      </div>`
    );
  }
  list.querySelectorAll('img').forEach((img) => (img.onclick = () => lightbox(img.src)));
  document.getElementById('summary').innerHTML = `<b>${ok}</b> unchanged · <b>${flagged}</b> flagged · <b>${skipped}</b> need a retake`;
  const btn = document.getElementById('pdf');
  btn.disabled = false;
  btn.onclick = async () => {
    btn.disabled = true;
    btn.textContent = 'Building PDF…';
    try {
      const blob = await buildComparisonReport({ property, rooms, photos });
      await shareOrDownload(blob, `${slug(property.address)}-comparison-report.pdf`, 'Move-in vs move-out comparison');
    } catch (e) {
      console.error(e);
      toast('Could not build the report');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Download comparison report (PDF)';
    }
  };
}

function viewRights() {
  app.innerHTML = `
    <a class="back" href="#/">← Home</a>
    <h1>${esc(RIGHTS.title)}</h1>
    <div class="notice">${esc(RIGHTS.disclaimer)}</div>
    ${RIGHTS.sections
      .map((s) => `<section class="card"><div class="card-title">${esc(s.h)}</div><ul>${s.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></section>`)
      .join('')}
    <section class="card subtle"><div class="card-title">Sources</div><ul>${RIGHTS.sources
      .map(([t, u]) => `<li><a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a></li>`)
      .join('')}</ul><p class="muted small">Last reviewed ${esc(RIGHTS.updated)}.</p></section>`;
}

// ---------- router ----------
let lastHash = null;
async function render() {
  const sameView = lastHash === location.hash;
  const scrollY = window.scrollY;
  lastHash = location.hash;
  objectUrls.forEach((u) => URL.revokeObjectURL(u));
  objectUrls = [];
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  try {
    if (!parts.length) await viewHome();
    else if (parts[0] === 'new') await viewPropertyForm();
    else if (parts[0] === 'rights') viewRights();
    else if (parts[0] === 'p' && parts[2] === 'edit') await viewPropertyForm(parts[1]);
    else if (parts[0] === 'p' && parts[2] === 'r') await viewRoom(parts[1], parts[3]);
    else if (parts[0] === 'p' && parts[2] === 'compare') await viewCompare(parts[1]);
    else if (parts[0] === 'p') await viewProperty(parts[1]);
    else await viewHome();
  } catch (e) {
    console.error(e);
    app.innerHTML = `<div class="notice warn">Something went wrong: ${esc(e.message)}</div><a class="btn" href="#/">Home</a>`;
  }
  window.scrollTo(0, sameView ? scrollY : 0);
}

window.addEventListener('hashchange', render);
render();
