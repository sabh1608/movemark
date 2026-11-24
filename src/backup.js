// Backup / restore so a cleared browser or lost phone doesn't wipe the evidence.
import { all, put } from './db.js';
import { blobToDataURL } from './image.js';

export async function exportBackup() {
  const [properties, rooms, photos] = await Promise.all([all('properties'), all('rooms'), all('photos')]);
  const photoRows = await Promise.all(
    photos.map(async ({ blob, ...rest }) => ({ ...rest, dataURL: await blobToDataURL(blob) }))
  );
  const payload = { app: 'movemark', version: 1, exportedAt: new Date().toISOString(), properties, rooms, photos: photoRows };
  return new Blob([JSON.stringify(payload)], { type: 'application/json' });
}

export async function importBackup(file) {
  const data = JSON.parse(await file.text());
  if (data.app !== 'movemark') throw new Error('That file is not a MoveMark backup.');
  for (const p of data.properties) await put('properties', p);
  for (const r of data.rooms) await put('rooms', r);
  for (const { dataURL, ...rest } of data.photos) {
    const blob = await (await fetch(dataURL)).blob();
    await put('photos', { ...rest, blob });
  }
  return data.properties.length;
}
