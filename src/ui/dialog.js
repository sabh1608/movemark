// Promise-based dialogs that match the app, in place of window.confirm / window.prompt.
function open(html, read) {
  return new Promise((resolve) => {
    const dlg = document.createElement('dialog');
    dlg.innerHTML = `<form method="dialog" class="form">${html}</form>`;
    dlg.addEventListener('click', (e) => e.target === dlg && dlg.close('cancel'));
    dlg.onclose = () => {
      const ok = dlg.returnValue === 'ok';
      resolve(ok ? read(new FormData(dlg.querySelector('form'))) : null);
      dlg.remove();
    };
    document.body.appendChild(dlg);
    dlg.showModal();
  });
}

const buttons = (label, tone = 'primary') =>
  `<div class="dialog-actions"><button class="btn" value="cancel" formnovalidate>Cancel</button><button class="btn ${tone}" value="ok">${label}</button></div>`;

export const confirmDialog = ({ title, body, action }) =>
  open(`<h2>${title}</h2><p class="muted">${body}</p>${buttons(action, 'danger')}`, () => true);

export const formDialog = ({ title, fields, action }) =>
  open(`<h2>${title}</h2>${fields}${buttons(action)}`, (fd) => Object.fromEntries(fd));
