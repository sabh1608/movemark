// The illustrated bedroom used on the landing page. One drawing, two states: `out` adds the
// move-out differences (scuffed wall, broken blind slats, stained floor).
const slats = (broken) =>
  Array.from({ length: 13 }, (_, i) => {
    const y = 104 + i * 19;
    if (broken && i === 6) return `<path d="M238 ${y}h252l-6 7H244z" transform="rotate(7 238 ${y})"/>`;
    if (broken && i === 7) return `<path d="M238 ${y}h148l-5 7H244z" transform="rotate(13 238 ${y})"/>`;
    return `<path d="M238 ${y}h252v6H238z"/>`;
  }).join('');

const planks = Array.from({ length: 9 }, (_, i) => `<path d="M${600 + (i - 4) * 105} 508L${600 + (i - 4) * 210} 675"/>`).join('');

const scene = (out) => `
  <rect width="1200" height="510" fill="url(#wall)"/>
  <path d="M238 96 490 96 960 510 560 510z" fill="#fff" opacity=".34"/>
  <rect y="500" width="1200" height="175" fill="url(#floor)"/>
  <g stroke="#a97f55" stroke-opacity=".32" stroke-width="2" fill="none">${planks}<path d="M0 552h1200M0 608h1200"/></g>
  <path d="M560 510h400l130 165H640z" fill="#fff" opacity=".16"/>
  <rect y="486" width="1200" height="18" fill="#fff"/><rect y="503" width="1200" height="4" fill="#7d5c3b" opacity=".35"/>

  <rect x="220" y="78" width="288" height="290" rx="4" fill="#fff"/>
  <rect x="236" y="94" width="256" height="256" fill="url(#sky)"/>
  <path d="M236 292q40-46 84-22 34-52 86-18 44-22 86 18v80H236z" fill="#8db7a0"/>
  <path d="M236 318q70-34 130-8 60-26 126 0v40H236z" fill="#5f967e"/>
  <rect x="361" y="94" width="6" height="256" fill="#fff"/>
  <g fill="#f7faf9" stroke="#b9c9c4" stroke-width=".8">${slats(out)}</g>
  <path d="M280 98v252M448 98v252" stroke="#cfdad6" stroke-width="2"/>
  <rect x="208" y="364" width="312" height="14" rx="3" fill="#fff"/><path d="M212 378h304l-10 8H222z" fill="#0f1f1d" opacity=".09"/>

  <g transform="translate(262 404)"><rect width="206" height="82" rx="5" fill="#fff"/>${Array.from({ length: 12 }, (_, i) => `<rect x="${10 + i * 16}" y="7" width="9" height="68" rx="4" fill="#dfe8e5"/>`).join('')}</g>

  <path d="M602 600h520l24 26H590z" fill="#5b3c1f" opacity=".22"/>
  <rect x="1056" y="250" width="34" height="354" rx="9" fill="#a8744a"/><rect x="1056" y="250" width="12" height="354" rx="6" fill="#c18d61"/>
  <rect x="606" y="508" width="456" height="58" rx="6" fill="#b07c50"/><rect x="606" y="508" width="456" height="14" fill="#8a5c36" opacity=".45"/>
  <rect x="616" y="560" width="22" height="44" rx="4" fill="#8a5c36"/>
  <rect x="602" y="432" width="458" height="84" rx="20" fill="#f9fbfa"/>
  <path d="M900 440q4-62 62-62h62q32 0 32 40v28H900z" fill="#fff"/><path d="M900 440q4-62 62-62h12q-46 10-50 66z" fill="#dce7e3"/>
  <path d="M602 456q0-40 44-40h214q34 0 34 34v104q-70 18-140 6t-152 4z" fill="url(#duvet)"/>
  <path d="M812 416h48q34 0 34 34v104l-26 5V452q0-32-56-36z" fill="#86bfae"/>
  <path d="M650 424q-14 60 4 134M730 420q18 62-2 138" stroke="#063d35" stroke-opacity=".28" stroke-width="4" fill="none" stroke-linecap="round"/>

  <path d="M806 0v96" stroke="#22312f" stroke-width="3"/><path d="M752 156q0-60 54-60t54 60z" fill="#0f3a34"/><path d="M752 156q0-60 54-60-34 14-36 60z" fill="#2c6a5f"/><ellipse cx="806" cy="156" rx="54" ry="8" fill="#ffe9b0"/>

  <g transform="translate(96 0)"><path d="M-6 608h92l12 12H-14z" fill="#5b3c1f" opacity=".22"/><path d="M4 520h70l-9 90H13z" fill="#e9efec"/><path d="M4 520h24l3 90H13z" fill="#fff"/>
  <g fill="#1d6b57"><path d="M38 522Q-34 470-30 392q62 24 68 130z"/><path d="M40 522Q112 462 116 384 48 414 40 522z"/></g><g fill="#3b917a"><path d="M38 522Q4 430 34 340q34 88 4 182z"/><path d="M40 524q-70-8-84-60 62-6 84 60zM42 524q66-4 86-54-62-8-86 54z"/></g></g>
  ${
    out
      ? `<g><path d="M610 246l26-15 21 13-9 21 11 17-29 7-17-14 5-13z" fill="#6c7774"/><path d="M618 247l19-10 13 9-9 17 6 13-18 4-9-10z" fill="#333d3b"/><path d="M657 243l31-20M659 282l22 25M610 246l-23-17M613 277l-19 22M640 231l6-26" stroke="#7a8582" stroke-width="2.500" fill="none"/></g>
         <g transform="translate(432 612)"><path d="M-86 0q4-32 54-33 28-13 60 0 58-3 62 27 5 32-54 33-36 12-66 2-54 0-56-29z" fill="#5f351b" opacity=".5"/><path d="M-60 0q4-20 38-20 24-9 44 2 40-3 40 16 0 20-40 20-46 10-66-2-16-4-16-16z" fill="#43230f" opacity=".46"/><circle cx="112" cy="-14" r="7" fill="#5f351b" opacity=".5"/><circle cx="-108" cy="14" r="5" fill="#5f351b" opacity=".5"/></g>`
      : ''
  }`;

const FLAGS = [
  [222, 196, 284, 102],
  [574, 192, 126, 130],
  [306, 566, 252, 92],
];

const flags = FLAGS.map(
  ([x, y, w, h], i) => `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="none" stroke="#e4402b" stroke-width="4"/>
    <circle cx="${x}" cy="${y}" r="17" fill="#e4402b"/><text x="${x}" y="${y + 6}" text-anchor="middle" font-size="18" font-weight="700" fill="#fff">${i + 1}</text></g>`
).join('');

// Shared definitions; insert once per page.
export const sceneDefs = `
  <svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    <linearGradient id="wall" x2="1" y2=".4"><stop stop-color="#d3dfdb"/><stop offset="1" stop-color="#e9f0ed"/></linearGradient>
    <linearGradient id="floor" y2="1" x2="0"><stop stop-color="#dcb98f"/><stop offset="1" stop-color="#c99f70"/></linearGradient>
    <linearGradient id="sky" y2="1" x2="0"><stop stop-color="#a9d6e8"/><stop offset="1" stop-color="#eaf6f6"/></linearGradient>
    <linearGradient id="duvet" x2="1" y2="1"><stop stop-color="#17705f"/><stop offset="1" stop-color="#0b4f45"/></linearGradient>
    <g id="scene-in">${scene(false)}</g><g id="scene-out">${scene(true)}</g><g id="scene-flags">${flags}</g>
  </defs></svg>`;

export const sceneSVG = (state, { view = '0 0 1200 675', withFlags = false, label = '' } = {}) => `
  <svg class="scene" viewBox="${view}" preserveAspectRatio="xMidYMid slice" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>
    <use href="#scene-${state}"/>${withFlags ? '<use href="#scene-flags"/>' : ''}
  </svg>`;
