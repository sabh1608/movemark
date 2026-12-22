import '@fontsource-variable/schibsted-grotesk';
import './style.css';
import { uid, put, get, all, byIndex, del, deleteProperty, deleteRoom } from './db.js';
import { ROOM_TEMPLATES, DEFAULT_ROOMS, PHASES } from './templates.js';
import { processFile, processCanvas } from './image.js';
import { openCamera, liveCameraSupported } from './camera.js';
import { buildConditionReport, buildComparisonReport, pairPhotos, analysePair, verdict, fmt } from './report.js';
import { exportBackup, importBackup } from './backup.js';
import { RIGHTS } from './rights.js';
import { icon } from './ui/icons.js';
import { landingHTML, footerHTML } from './ui/landing.js';
import { sliderHTML, bindSliders } from './ui/slider.js';
import { confirmDialog, formDialog } from './ui/dialog.js';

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

const page = (html, cls = '') => {
  app.innerHTML = `<div class="page ${cls}">${html}</div>`;
};
const back = (href, label) => `<a class="back" href="${href}">${icon('back')} ${esc(label)}</a>`;
const bar = ({ done, total }) => `<div class="bar"><i style="width:${total ? (done / total) * 100 : 0}%"></i></div>`;
const addressOf = (p) => `${esc(p.address)}${p.unit ? `, Unit ${esc(p.unit)}` : ''}`;

// ---------- views ----------
async function viewAbout() {
  app.innerHTML = landingHTML((await all('properties')).length > 0);
  bindSliders(app);
}

async function viewHome() {
  const properties = (await all('properties')).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const cards = await Promise.all(
    properties.map(async (p) => {
      const { rooms, photos } = await loadProperty(p.id);
      const pin = progress(rooms, photos, 'move-in');
      const pout = progress(rooms, photos, 'move-out');
      const cover = photos.filter((x) => x.phase === 'move-in').sort((a, b) => a.capturedAt.localeCompare(b.capturedAt))[0];
      return `
        <a class="card rental" href="#/p/${p.id}">
          <div class="rental-cover">${cover ? `<img src="${url(cover.blob)}" alt="">` : icon('Entry / hallway')}</div>
          <div class="rental-body">
            <div>
              <div class="card-title">${addressOf(p)}</div>
              <div class="muted small">${esc(p.tenants || '')}</div>
            </div>
            <div>
              <div class="meter"><span>Move-in</span>${bar(pin)}<span>${pin.done}/${pin.total}</span></div>
              <div class="meter"><span>Move-out</span>${bar(pout)}<span>${pout.done}/${pout.total}</span></div>
            </div>
          </div>
        </a>`;
    })
  );
  const storage = `
    <section class="storage">
      <div>
        <div class="card-title">Your data stays on this device</div>
        <p class="muted small">Back up regularly, so clearing your browser doesn't erase your evidence.</p>
      </div>
      <div class="row">
        <button class="btn small" id="backup" ${properties.length ? '' : 'disabled'}>${icon('down')} Download backup</button>
        <button class="btn small" id="restore">${icon('up')} Restore backup</button>
      </div>
    </section>`;
  if (properties.length) {
    page(`
      <h1>Your rentals</h1>
      <div class="rentals">${cards.join('')}<a class="card add-tile" href="#/new">${icon('plus')} Add a rental</a></div>
      ${storage}`);
  } else {
    app.innerHTML = landingHTML(false);
    app.querySelector('.closing').insertAdjacentHTML('beforebegin', `<div class="wrap" style="padding-bottom:56px">${storage}</div>`);
    bindSliders(app);
  }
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
        <div class="counts">
        ${Object.keys(ROOM_TEMPLATES)
          .map(
            (name) => `
          <div class="count">
            ${icon(name)}<span>${esc(name)}</span>
            <div class="stepper">
              <button type="button" data-step="-1" aria-label="Fewer: ${esc(name)}">${icon('minus')}</button>
              <input type="number" min="0" max="8" inputmode="numeric" aria-label="Number of rooms: ${esc(name)}" name="room:${esc(name)}" value="${DEFAULT_ROOMS.includes(name) ? 1 : 0}">
              <button type="button" data-step="1" aria-label="More: ${esc(name)}">${icon('plus')}</button>
            </div>
          </div>`
          )
          .join('')}
        </div>
      </fieldset>`;
  page(
    `
    ${back(existing ? `#/p/${existing.id}` : '#/', 'Back')}
    <h1>${existing ? 'Edit rental' : 'Add a rental'}</h1>
    <form id="pform" class="form">
      <label>Your name(s)<input name="tenants" required value="${esc(p.tenants)}" placeholder="e.g. Alex Chen, Sam Patel"></label>
      <label>Street address<input name="address" required value="${esc(p.address)}" placeholder="e.g. 123 King St N, Waterloo"></label>
      <div class="two">
        <label><span>Unit <em>(optional)</em></span><input name="unit" value="${esc(p.unit)}" placeholder="e.g. 4B"></label>
        <label>Lease start<input name="leaseStart" type="date" value="${esc(p.leaseStart)}"></label>
      </div>
      <label>Landlord or property manager<input name="landlordName" value="${esc(p.landlordName)}"></label>
      <label>Landlord email<input name="landlordEmail" type="email" value="${esc(p.landlordEmail)}"></label>
      <label><span>Notes for the report <em>(optional)</em></span><textarea name="notes" rows="3" placeholder="e.g. Landlord said the carpet stain in bedroom 2 was there already.">${esc(p.notes)}</textarea></label>
      ${roomPicker}
      <button class="btn primary large block" type="submit">${existing ? 'Save changes' : `Create and start move-in ${icon('arrow')}`}</button>
    </form>`,
    'narrow'
  );
  app.querySelectorAll('.stepper').forEach((el) => {
    const input = el.querySelector('input');
    const set = (v) => {
      input.value = Math.max(0, Math.min(8, v || 0));
      input.setAttribute('value', input.value);
    };
    input.onchange = () => set(parseInt(input.value, 10));
    el.querySelectorAll('[data-step]').forEach((b) => (b.onclick = () => set(parseInt(input.value, 10) + Number(b.dataset.step))));
  });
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

  page(`
    ${back('#/', 'All rentals')}
    <div class="title-row">
      <div>
        <h1>${addressOf(property)}</h1>
        <p class="lede">${esc(property.tenants)}${property.landlordName ? ` · Landlord: ${esc(property.landlordName)}` : ''}</p>
      </div>
      <a class="btn small" href="#/p/${id}/edit">${icon('edit')} Edit</a>
    </div>

    <div class="property">
      <div>
        <div class="segmented" role="tablist">
          ${Object.entries(PHASES)
            .map(([k, v]) => `<button role="tab" aria-selected="${k === phase}" data-phase="${k}">${v.label}</button>`)
            .join('')}
        </div>
        <div class="status">
          <b>${pct}%</b>
          ${bar(prog)}
          <span class="muted small">${prog.done} of ${prog.total} guided shots taken</span>
        </div>
        ${
          phase === 'move-out' && !hasIn
            ? `<div class="notice warn">There are no move-in photos to compare against. If you're moving out now, still take these photos as a record.</div>`
            : ''
        }
        <div class="rooms">
          ${rooms
            .map((r) => {
              const done = r.slots.filter((s) => photos.some((p) => p.roomId === r.id && p.phase === phase && p.slot === s)).length;
              const thumb = photos.filter((p) => p.roomId === r.id && p.phase === phase).sort((a, b) => a.capturedAt.localeCompare(b.capturedAt))[0];
              return `
              <a class="card room" href="#/p/${id}/r/${r.id}">
                <div class="room-pic">${thumb ? `<img src="${url(thumb.blob)}" alt="">` : icon(r.type)}</div>
                <div class="room-info">
                  <div><span class="card-title">${esc(r.name)}</span>${done === r.slots.length ? icon('check') : ''}</div>
                  <span class="muted small">${done === r.slots.length ? 'All shots taken' : `${done} of ${r.slots.length} shots`}</span>
                  ${bar({ done, total: r.slots.length })}
                </div>
              </a>`;
            })
            .join('')}
          <button class="card room" id="addRoom">${icon('plus')} Add room</button>
        </div>
      </div>

      <aside class="side">
        <section class="card">
          <h2>Reports</h2>
          <button class="btn primary block" id="repIn" ${hasIn ? '' : 'disabled'}>${icon('file')} <span>Move-in report</span></button>
          <button class="btn block" id="emailLandlord" ${hasIn ? '' : 'disabled'}>${icon('mail')} <span>Email it to landlord</span></button>
          <button class="btn block" id="repOut" ${hasOut ? '' : 'disabled'}>${icon('file')} <span>Move-out report</span></button>
          <a class="btn block ${hasIn && hasOut ? '' : 'disabled'}" ${hasIn && hasOut ? `href="#/p/${id}/compare"` : 'aria-disabled="true"'}>${icon('compare')} Compare photos</a>
          ${!hasIn ? '<p class="muted small">Take at least one move-in photo to unlock reports.</p>' : ''}
        </section>
        <button class="btn small danger-link" id="delProp">${icon('trash')} Delete this rental</button>
      </aside>
    </div>`);

  app.querySelectorAll('[data-phase]').forEach(
    (b) =>
      (b.onclick = async () => {
        await put('properties', { ...property, phase: b.dataset.phase });
        render();
      })
  );
  document.getElementById('addRoom').onclick = () => addRoomDialog(property, rooms);
  const makeReport = async (which, btn) => {
    const text = btn.querySelector('span');
    const label = text.textContent;
    btn.disabled = true;
    text.textContent = 'Building PDF…';
    try {
      const blob = await buildConditionReport({ property, rooms, photos, phase: which });
      await shareOrDownload(blob, `${slug(property.address)}-${which}-report.pdf`, `${PHASES[which].label} condition report`);
    } catch (e) {
      console.error(e);
      toast('Could not build the report');
    } finally {
      btn.disabled = false;
      text.textContent = label;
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
    const ok = await confirmDialog({ title: 'Delete this rental?', body: 'This removes the rental and all its photos from this device. It cannot be undone.', action: 'Delete rental' });
    if (!ok) return;
    await deleteProperty(id);
    go('#/');
  };
}

async function addRoomDialog(property, rooms) {
  const data = await formDialog({
    title: 'Add a room',
    action: 'Add room',
    fields: `
      <label>Type<select name="type">${Object.keys(ROOM_TEMPLATES).map((t) => `<option>${esc(t)}</option>`).join('')}</select></label>
      <label><span>Name <em>(optional)</em></span><input name="name" placeholder="e.g. Bedroom 3"></label>`,
  });
  if (!data) return;
  await put('rooms', {
    id: uid(),
    propertyId: property.id,
    type: data.type,
    name: data.name?.trim() || data.type,
    slots: [...ROOM_TEMPLATES[data.type]],
    order: rooms.length ? Math.max(...rooms.map((r) => r.order)) + 1 : 0,
  });
  render();
}

async function capture({ property, room, slot, phase, ghostBlob }) {
  let result;
  if (liveCameraSupported()) {
    const ghostUrl = ghostBlob ? url(ghostBlob) : null;
    result = await openCamera({ title: `${room.name}: ${slot}`, ghostUrl });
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

  page(`
    ${back(`#/p/${pid}`, property.address)}
    <div class="title-row">
      <h1>${esc(room.name)}</h1>
      <span class="pill">${PHASES[phase].label}</span>
    </div>
    <p class="lede">${
      phase === 'move-out'
        ? 'Stand where you stood at move-in. The camera shows your move-in photo as a see-through overlay, so line it up before you shoot.'
        : "Get close-ups of anything already damaged, like marks, stains, chips or broken blinds. Add a note so it's clear in the report."
    }</p>
    <div class="shots">
      ${slots
        .map((slot) => {
          const p = latest(slot, phase);
          const ref = phase === 'move-out' ? latest(slot, 'move-in') : null;
          return `
          <div class="card shot" data-slot="${esc(slot)}">
            ${
              p
                ? `<button class="shot-pic" data-view aria-label="View full size: ${esc(slot)}"><img src="${url(p.blob)}" alt="${esc(slot)}"></button>`
                : `<button class="shot-pic empty" data-act="take" aria-label="Take photo: ${esc(slot)}">${ref ? `<img src="${url(ref.blob)}" alt="">` : ''}<span>${icon('camera')} Take photo</span></button>`
            }
            <div class="shot-body">
              <div class="card-title">${esc(slot)}</div>
              ${
                p
                  ? `<div class="muted small">${fmt(p.capturedAt)}</div>
                     <textarea class="note" data-photo="${p.id}" rows="2" aria-label="Note for ${esc(slot)}" placeholder="Add a note, e.g. scratch was already there">${esc(p.note)}</textarea>
                     <div class="row">
                       <button class="btn small" data-act="retake">${icon('camera')} Retake</button>
                       <button class="btn small danger-link" data-act="delete" data-photo="${p.id}">Delete</button>
                     </div>`
                  : ref
                    ? '<div class="muted small">Your move-in photo is shown for reference</div>'
                    : ''
              }
            </div>
          </div>`;
        })
        .join('')}
    </div>
    <div class="row">
      <button class="btn" id="addExtra">${icon('plus')} Add a close-up</button>
      <button class="btn danger-link" id="delRoom">Remove this room</button>
    </div>`);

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
        if (!(await confirmDialog({ title: 'Delete this photo?', body: 'It cannot be recovered.', action: 'Delete photo' }))) return;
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
  app.querySelectorAll('[data-view]').forEach((img) => (img.onclick = () => lightbox(img.querySelector('img').src)));
  document.getElementById('addExtra').onclick = async () => {
    const data = await formDialog({
      title: 'Add a close-up',
      action: 'Take photo',
      fields: '<label>What is it of?<input name="label" required placeholder="e.g. crack beside the light switch"></label>',
    });
    const label = data?.label.trim();
    if (!label) return;
    if (await capture({ property, room, slot: `Close-up: ${label}`, phase })) render();
  };
  document.getElementById('delRoom').onclick = async () => {
    if (!(await confirmDialog({ title: `Remove ${esc(room.name)}?`, body: 'This also deletes all its photos.', action: 'Remove room' }))) return;
    await deleteRoom(room.id);
    go(`#/p/${pid}`);
  };
}

function lightbox(src) {
  const d = document.createElement('button');
  d.className = 'lightbox';
  d.setAttribute('aria-label', 'Close full-size photo');
  d.onkeydown = (e) => e.key === 'Escape' && d.remove();
  d.innerHTML = `<img src="${src}" alt="">`;
  d.onclick = () => d.remove();
  document.body.appendChild(d);
  d.focus({ preventScroll: true });
}

async function viewCompare(id) {
  const { property, rooms, photos } = await loadProperty(id);
  if (!property) return go('#/');
  const pairs = pairPhotos(rooms, photos);
  page(`
    ${back(`#/p/${id}`, property.address)}
    <div class="title-row">
      <h1>Move-in vs move-out</h1>
      <button class="btn primary" id="pdf" disabled>${icon('down')} <span>Save PDF</span></button>
    </div>
    <p class="lede">Red numbered boxes mark visible differences. They're prompts to look closer, not proof of damage: lighting, moved furniture and normal wear and tear also show up.</p>
    <div id="summary" role="status"><div class="notice" style="margin-top:26px">Comparing ${pairs.filter((p) => p.moveIn && p.moveOut).length} matched views…</div></div>
    <div id="pairs" class="pairs"></div>`);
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
    const inSrc = pair.moveIn ? url(pair.moveIn.blob) : null;
    const visual =
      res && !res.misaligned
        ? sliderHTML({
            before: `<img src="${inSrc}" alt="Move-in: ${esc(pair.slot)}">`,
            after: `<img src="${outSrc}" alt="Move-out: ${esc(pair.slot)}">`,
            ratio: `${res.overlay.width} / ${res.overlay.height}`,
            name: `Compare ${esc(pair.slot)}`,
          })
        : `<div class="pair-grid">
            ${inSrc ? `<img src="${inSrc}" alt="Move-in">` : '<div class="empty">No move-in photo</div>'}
            ${outSrc ? `<img src="${outSrc}" alt="Move-out">` : '<div class="empty">No move-out photo</div>'}
          </div>`;
    const date = (label, src, photo) =>
      src ? `<button data-full="${src}"><b>${label}</b>${fmt(photo.capturedAt)}</button>` : '<span></span>';
    list.insertAdjacentHTML(
      'beforeend',
      `<div class="card pair">
        ${visual}
        <div class="pair-body">
          <div><span class="card-title">${esc(pair.slot)}</span>${res && !res.misaligned ? `<span class="pill">${Math.round(res.similarity * 100)}% match</span>` : ''}</div>
          <div class="verdict ${v.tone}">${esc(v.text)}</div>
          <div class="pair-dates">${date('View move-in', inSrc, pair.moveIn)}${date('View move-out', outSrc, pair.moveOut)}</div>
        </div>
      </div>`
    );
    bindSliders(list);
  }
  list.querySelectorAll('[data-full]').forEach((b) => (b.onclick = () => lightbox(b.dataset.full)));
  document.getElementById('summary').innerHTML = `
    <div class="tally"><div><b>${ok}</b>unchanged</div><div class="${flagged ? 'hot' : ''}"><b>${flagged}</b>flagged</div><div><b>${skipped}</b>to retake</div></div>`;
  const btn = document.getElementById('pdf');
  const btnText = btn.querySelector('span');
  btn.disabled = false;
  btn.onclick = async () => {
    btn.disabled = true;
    btnText.textContent = 'Building PDF…';
    try {
      const blob = await buildComparisonReport({ property, rooms, photos });
      await shareOrDownload(blob, `${slug(property.address)}-comparison-report.pdf`, 'Move-in vs move-out comparison');
    } catch (e) {
      console.error(e);
      toast('Could not build the report');
    } finally {
      btn.disabled = false;
      btnText.textContent = 'Save PDF';
    }
  };
}

function viewRights() {
  page(`
    ${back('#/', 'Home')}
    <h1>${esc(RIGHTS.title)}</h1>
    <p class="lede">${esc(RIGHTS.disclaimer)}</p>
    <div class="rights">
      ${RIGHTS.sections.map((s) => `<section><h2>${esc(s.h)}</h2><ul>${s.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></section>`).join('')}
      <section><div><h2>Sources</h2><p class="muted small" style="margin-top:8px">Last reviewed ${esc(RIGHTS.updated)}</p></div><ul>${RIGHTS.sources
        .map(([t, u]) => `<li><a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a></li>`)
        .join('')}</ul></section>
    </div>`);
  app.insertAdjacentHTML('beforeend', footerHTML);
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
    else if (parts[0] === 'about') await viewAbout();
    else if (parts[0] === 'p' && parts[2] === 'edit') await viewPropertyForm(parts[1]);
    else if (parts[0] === 'p' && parts[2] === 'r') await viewRoom(parts[1], parts[3]);
    else if (parts[0] === 'p' && parts[2] === 'compare') await viewCompare(parts[1]);
    else if (parts[0] === 'p') await viewProperty(parts[1]);
    else await viewHome();
  } catch (e) {
    console.error(e);
    page(`<div class="notice warn">Something went wrong: ${esc(e.message)}</div><a class="btn" href="#/">Home</a>`);
  }
  if (sameView) app.querySelector('.page')?.classList.add('still');
  markCurrentLinks();
  if (sameView) window.scrollTo(0, scrollY);
  else scrollToStart();
}

const currentHref = () => (location.hash.length > 2 ? location.hash : '#/');

// "How it works" opens the landing page at that section; every other view opens at the top.
function scrollToStart(behavior = 'instant') {
  const how = currentHref() === '#/about' && document.getElementById('how');
  if (how) how.scrollIntoView({ behavior });
  else window.scrollTo({ top: 0, behavior });
}

function markCurrentLinks() {
  document.querySelectorAll('.topbar nav a, .footer nav a').forEach((a) => {
    if (a.getAttribute('href') === currentHref()) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

// A link to the view you're already on doesn't change the hash, so scroll back to its start instead.
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#/"]');
  if (!a || a.getAttribute('href') !== currentHref()) return;
  e.preventDefault();
  scrollToStart(matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth');
});

window.addEventListener('hashchange', render);
render();
