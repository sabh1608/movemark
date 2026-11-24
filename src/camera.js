// Live camera with an optional "ghost" of the move-in photo, so the move-out shot lines
// up with the original. Falls back to the phone's native camera/file picker.

export function pickFile() {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.capture = 'environment';
    input.onchange = () => resolve(input.files[0] || null);
    input.click();
  });
}

export function liveCameraSupported() {
  return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
}

/**
 * Opens a full-screen camera. Resolves with { canvas } on capture, { file } if the user
 * chose the native camera / upload, or null if cancelled.
 */
export function openCamera({ title = 'Take photo', ghostUrl = null } = {}) {
  return new Promise(async (resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'camera';
    overlay.innerHTML = `
      <div class="camera-top">
        <button class="btn ghost-btn" data-act="cancel" aria-label="Cancel">✕</button>
        <div class="camera-title"></div>
        <span></span>
      </div>
      <div class="camera-stage">
        <video playsinline muted autoplay></video>
        ${ghostUrl ? `<img class="camera-ghost" alt="Move-in photo for alignment" />` : ''}
        <div class="camera-msg" hidden></div>
      </div>
      <div class="camera-bottom">
        <button class="btn small" data-act="upload">Use phone camera / upload</button>
        <button class="shutter" data-act="snap" aria-label="Capture"></button>
        ${ghostUrl ? `<label class="ghost-toggle"><input type="range" min="0" max="80" value="40" aria-label="Move-in overlay opacity"> overlay</label>` : '<span></span>'}
      </div>`;
    overlay.querySelector('.camera-title').textContent = title;
    document.body.appendChild(overlay);
    document.body.classList.add('no-scroll');

    const video = overlay.querySelector('video');
    const ghost = overlay.querySelector('.camera-ghost');
    const msg = overlay.querySelector('.camera-msg');
    if (ghost) {
      ghost.src = ghostUrl;
      ghost.style.opacity = 0.4;
      overlay.querySelector('.ghost-toggle input').oninput = (e) => (ghost.style.opacity = e.target.value / 100);
    }

    let stream = null;
    const close = (value) => {
      stream?.getTracks().forEach((t) => t.stop());
      overlay.remove();
      document.body.classList.remove('no-scroll');
      resolve(value);
    };

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } },
        audio: false,
      });
      video.srcObject = stream;
    } catch {
      msg.hidden = false;
      msg.textContent = 'Live camera unavailable. Use your phone camera or upload instead.';
      overlay.querySelector('[data-act="snap"]').disabled = true;
    }

    overlay.addEventListener('click', async (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'cancel') close(null);
      if (act === 'upload') {
        const file = await pickFile();
        if (file) close({ file });
      }
      if (act === 'snap' && video.videoWidth) {
        const c = document.createElement('canvas');
        c.width = video.videoWidth;
        c.height = video.videoHeight;
        c.getContext('2d').drawImage(video, 0, 0);
        close({ canvas: c });
      }
    });
  });
}
