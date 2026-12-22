import { icon } from './icons.js';
import { sceneDefs, sceneSVG } from './room-scene.js';
import { sliderHTML } from './slider.js';

const crop = {
  wall: '540 170 190 142',
  blind: '222 176 284 213',
  floor: '282 510 300 165',
};

const reportRow = (n, name, view) => `
  <div class="sheet-row">
    <b>${name}</b>
    <div><span>${sceneSVG('in', { view })}</span><span class="hit">${sceneSVG('out', { view })}<i>${n}</i></span></div>
  </div>`;

export function landingHTML(hasRentals) {
  const cta = (cls = '') =>
    `<a class="btn primary large ${cls}" href="${hasRentals ? '#/' : '#/new'}">${hasRentals ? 'Open your rentals' : 'Start your move-in report'} ${icon('arrow')}</a>`;
  return `
  ${sceneDefs}
  <section class="hero">
    <div class="wrap hero-head">
      <h1>Protect yourself before you unpack.</h1>
      <div>
        <p>Photograph your rental at move-in, retake the same shots at move-out, and get a dated report that shows exactly what changed.</p>
        ${cta()}
        <small>Made for Ontario students. No account needed.</small>
      </div>
    </div>
    <div class="hero-stage">
      ${sliderHTML({
        before: sceneSVG('in', { label: 'Illustrated bedroom at move-in, undamaged' }),
        after: sceneSVG('out', { withFlags: true, label: 'The same bedroom at move-out with three changes marked' }),
        ratio: 'auto',
        pos: 41,
        className: 'hero-slider intro',
        name: 'Compare the example room at move-in and move-out',
      })}
    </div>
  </section>

  <section class="wrap feature" id="how">
    <div class="feature-copy">
      <h2>Line up the same shot, months apart</h2>
      <p>At move-out, your move-in photo appears as a see-through layer over the camera. Match the edges, press the shutter, and both photos show the same view.</p>
      <p>A shot list for each room tells you what to photograph, so you don't forget the oven, the closet or the ceiling.</p>
    </div>
    <div class="feature-art art-camera" aria-hidden="true">
      <div class="phone"><div class="phone-screen">
        <div class="phone-title">Bedroom: whole room</div>
        <div class="phone-view">${sceneSVG('out', { view: '430 40 480 592' })}<div class="phone-ghost">${sceneSVG('in', { view: '444 30 480 592' })}</div><em></em></div>
        <div class="phone-controls"><span></span><b></b><span class="fader"><i></i></span></div>
      </div></div>
    </div>
  </section>

  <section class="wrap feature flip">
    <div class="feature-copy">
      <h2>A report you can actually send</h2>
      <p>MoveMark lays the photos out side by side, numbers each visible change and builds a PDF with dates, your notes and signature lines.</p>
      <p>Email the move-in report to your landlord in week one, so there's a dated record that you sent it.</p>
    </div>
    <div class="feature-art art-report" aria-hidden="true">
      <div class="sheet back"></div>
      <div class="sheet">
        <header><strong>Move-in vs move-out</strong><span>Example report</span></header>
        <div class="sheet-cols"><span>Move-in</span><span>Move-out</span></div>
        ${reportRow(1, 'Window and blinds', crop.blind)}
        ${reportRow(2, 'Walls', crop.wall)}
        ${reportRow(3, 'Floor', crop.floor)}
      </div>
    </div>
  </section>

  <section class="band">
    <div class="wrap">
      <h2>From first day to last day</h2>
      <ol class="steps">
        <li><h3>Move in</h3><p>Follow the shot list room by room, before your boxes are in the way.</p></li>
        <li><h3>Send it</h3><p>Email the report to your landlord within the first week.</p></li>
        <li><h3>Move out</h3><p>Retake each shot from the same spot using the overlay.</p></li>
        <li><h3>Compare</h3><p>Review the flagged changes and save the side-by-side PDF.</p></li>
      </ol>
    </div>
  </section>

  <section class="wrap duo">
    <div>
      ${icon('lock')}
      <h2>Your photos stay on your phone</h2>
      <p>There's no account and nothing is uploaded. Photos are saved in your browser, and you can download a backup whenever you like.</p>
    </div>
    <div>
      ${icon('file')}
      <h2>Know the Ontario rules</h2>
      <p>What a landlord can ask for as a deposit, what counts as normal wear and tear, and where to get free help.</p>
      <a class="text-link" href="#/rights">Read your rights ${icon('arrow')}</a>
    </div>
  </section>

  <section class="closing">
    <div class="wrap"><h2>Take the photos before the boxes come in.</h2>${cta('light')}</div>
  </section>
  ${footerHTML}`;
}

export const footerHTML = `
  <footer class="footer"><div class="wrap">
    <strong>MoveMark</strong>
    <span>General information, not legal advice.</span>
    <nav><a href="#/">Home</a><a href="#/about">How it works</a><a href="#/rights">Your rights</a></nav>
  </div></footer>`;
