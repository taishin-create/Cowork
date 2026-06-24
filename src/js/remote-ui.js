import { RemoteSession } from './remote.js';

let _session = null;

// ── Page render ───────────────────────────────────────────────────────────────

export function renderRemotePage() {
  document.getElementById('main-content').innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">🖥️ リモートコントロール</h1>
        <p class="page-desc">WebRTCによるリアルタイム画面共有 + デスクトップ操作（pyautogui使用）。ローカルサーバー必須。</p>
      </div>
    </div>

    <div class="remote-grid">

      <!-- ── Host Panel ── -->
      <div class="card">
        <div class="card-title">画面を共有する（ホスト）</div>
        <div class="remote-stack">
          <p class="rc-desc">あなたの画面を共有し、セッションコードを相手に伝えます。</p>
          <div id="rc-host-status" class="rc-status rc-idle">待機中</div>

          <div id="rc-host-code-area" class="hidden">
            <div class="rc-code-label">セッションコード</div>
            <div class="rc-code" id="rc-host-code">——</div>
            <button class="btn btn-ghost btn-sm" onclick="window.rcCopyCode()">コードをコピー</button>
          </div>

          <div id="rc-host-video-wrap" class="rc-host-video-wrap hidden">
            <video id="rc-host-video" autoplay muted playsinline class="rc-video-preview"></video>
            <div id="rc-host-pointer" class="rc-pointer hidden"></div>
          </div>

          <div class="rc-actions">
            <button class="btn btn-primary" id="rc-btn-host-start" onclick="window.rcHostStart()">
              画面共有を開始
            </button>
            <button class="btn btn-danger hidden" id="rc-btn-host-stop" onclick="window.rcHostStop()">
              共有を停止
            </button>
          </div>
        </div>
      </div>

      <!-- ── Viewer Panel ── -->
      <div class="card">
        <div class="card-title">画面を操作する（ビューア / スマホ）</div>
        <div class="remote-stack">
          <p class="rc-desc">セッションコードを入力して接続。タップ・ドラッグでデスクトップを操作できます。</p>
          <div id="rc-viewer-status" class="rc-status rc-idle">待機中</div>

          <div class="rc-code-input-row">
            <input id="rc-viewer-code" type="text" class="rc-code-input" placeholder="XXXXXX" maxlength="6"
              inputmode="text" autocomplete="off" autocapitalize="characters"
              oninput="this.value=this.value.toUpperCase().replace(/[^A-Z0-9]/g,'')"
              onkeydown="if(event.key==='Enter')window.rcViewerConnect()">
            <button class="btn btn-primary" id="rc-btn-connect" onclick="window.rcViewerConnect()">接続</button>
          </div>

          <div id="rc-viewer-video-wrap" class="rc-viewer-video-wrap hidden">
            <video id="rc-viewer-video" autoplay playsinline class="rc-viewer-video"></video>
            <div id="rc-viewer-pointer" class="rc-pointer rc-viewer-pointer-dot hidden"></div>
            <div id="rc-ripple" class="rc-ripple hidden"></div>
          </div>

          <div id="rc-viewer-controls" class="rc-viewer-controls hidden">
            <button class="btn btn-ghost btn-sm" onclick="window.rcToggleFullscreen()">⛶ 全画面</button>
            <button class="btn btn-ghost btn-sm" onclick="window.rcSendKey(['ctrl','c'])">コピー</button>
            <button class="btn btn-ghost btn-sm" onclick="window.rcSendKey(['ctrl','v'])">貼付け</button>
            <button class="btn btn-ghost btn-sm" onclick="window.rcSendKey(['ctrl','z'])">元に戻す</button>
            <button class="btn btn-secondary btn-sm" onclick="window.rcViewerDisconnect()">切断</button>
          </div>
        </div>
      </div>

    </div>

    <div class="card rc-info-card">
      <div class="card-title">使い方（スマホ対応）</div>
      <ol class="rc-steps">
        <li>ホスト（PC）側で「画面共有を開始」し、共有するウィンドウを選択します。</li>
        <li>表示された <strong>セッションコード</strong> をスマホに伝えます。</li>
        <li>スマホブラウザで同じ URL（<code>http://ホストIP:8787</code>）を開き、コードを入力して接続。</li>
        <li><strong>タップ</strong> → クリック ／ <strong>ダブルタップ</strong> → ダブルクリック ／ <strong>長押し</strong> → 右クリック ／ <strong>ドラッグ</strong> → マウス移動</li>
        <li>デスクトップ制御には <code>pip install pyautogui</code> が必要です。</li>
      </ol>
    </div>
  `;

  _attachViewerEvents();
}

// ── Host controls ─────────────────────────────────────────────────────────────

window.rcHostStart = async () => {
  _destroySession();

  _session = new RemoteSession();
  _session.onStatus = (msg, type) => _setStatus('rc-host-status', msg, type);
  _session.onCode = code => {
    const el = document.getElementById('rc-host-code');
    if (el) el.textContent = code;
    _show('rc-host-code-area');
  };
  _session.onDataMessage = msg => {
    if (msg.t === 'ptr') _movePointer('rc-host-pointer', msg.x, msg.y, 'rc-host-video');
  };
  _session.onClose = () => {
    _setStatus('rc-host-status', '切断されました', 'idle');
    _hide('rc-host-code-area');
    _hide('rc-host-video-wrap');
    _hide('rc-btn-host-stop');
    _show('rc-btn-host-start');
    _session = null;
  };

  _hide('rc-btn-host-start');
  _show('rc-btn-host-stop');

  try {
    await _session.startHost();
    const video = document.getElementById('rc-host-video');
    if (video) {
      video.srcObject = _session.localStream;
      _show('rc-host-video-wrap');
    }
  } catch (e) {
    _setStatus('rc-host-status', e.message, 'error');
    _hide('rc-btn-host-stop');
    _show('rc-btn-host-start');
    _session = null;
  }
};

window.rcHostStop = () => {
  _destroySession();
  _setStatus('rc-host-status', '停止しました', 'idle');
  _hide('rc-btn-host-stop');
  _show('rc-btn-host-start');
  _hide('rc-host-code-area');
  _hide('rc-host-video-wrap');
};

window.rcCopyCode = () => {
  const code = document.getElementById('rc-host-code')?.textContent;
  if (!code || code === '——') return;
  navigator.clipboard?.writeText(code)
    .then(() => alert(`コード「${code}」をコピーしました`))
    .catch(() => prompt('コードをコピーしてください:', code));
};

// ── Viewer controls ───────────────────────────────────────────────────────────

window.rcViewerConnect = async () => {
  const code = document.getElementById('rc-viewer-code')?.value?.trim();
  if (!code || code.length < 6) {
    _setStatus('rc-viewer-status', '6文字のコードを入力してください', 'error');
    return;
  }

  _destroySession();

  _session = new RemoteSession();
  _session.onStatus = (msg, type) => _setStatus('rc-viewer-status', msg, type);
  _session.onRemoteStream = stream => {
    const video = document.getElementById('rc-viewer-video');
    if (video) {
      video.srcObject = stream;
      _show('rc-viewer-video-wrap');
      _show('rc-viewer-controls');
      _setStatus('rc-viewer-status', '接続しました', 'connected');
    }
  };
  _session.onClose = () => {
    _setStatus('rc-viewer-status', '切断されました', 'idle');
    _hide('rc-viewer-video-wrap');
    _hide('rc-viewer-controls');
    const btn = document.getElementById('rc-btn-connect');
    if (btn) { btn.disabled = false; btn.textContent = '接続'; }
    _session = null;
  };

  const btn = document.getElementById('rc-btn-connect');
  if (btn) { btn.disabled = true; btn.textContent = '接続中...'; }

  try {
    await _session.joinViewer(code);
  } catch (e) {
    _setStatus('rc-viewer-status', e.message, 'error');
    if (btn) { btn.disabled = false; btn.textContent = '接続'; }
    _session = null;
  }
};

window.rcViewerDisconnect = () => {
  _destroySession();
  _setStatus('rc-viewer-status', '切断しました', 'idle');
  _hide('rc-viewer-video-wrap');
  _hide('rc-viewer-controls');
  const btn = document.getElementById('rc-btn-connect');
  if (btn) { btn.disabled = false; btn.textContent = '接続'; }
};

window.rcToggleFullscreen = () => {
  const el = document.getElementById('rc-viewer-video-wrap');
  if (!el) return;
  if (!document.fullscreenElement) {
    el.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.();
  }
};

window.rcSendKey = (keys) => {
  _session?.sendControl('key', { keys });
};

// ── Pointer/touch event handling ──────────────────────────────────────────────

function _attachViewerEvents() {
  const video = document.getElementById('rc-viewer-video');
  if (!video) return;

  // ── Mouse (desktop) ────────────────────────────────────────
  video.addEventListener('mousemove', e => {
    const pos = _calcPos(e.clientX, e.clientY, video);
    if (!pos) return;
    _movePointer('rc-viewer-pointer', pos.nx, pos.ny, 'rc-viewer-video');
    _session?.sendPointer(pos.nx, pos.ny);
    _session?.sendControl('move', { x: pos.sx, y: pos.sy });
  });

  video.addEventListener('click', e => {
    const pos = _calcPos(e.clientX, e.clientY, video);
    if (pos) _session?.sendControl('click', { x: pos.sx, y: pos.sy });
  });

  video.addEventListener('dblclick', e => {
    e.preventDefault();
    const pos = _calcPos(e.clientX, e.clientY, video);
    if (pos) _session?.sendControl('dblclick', { x: pos.sx, y: pos.sy });
  });

  video.addEventListener('contextmenu', e => {
    e.preventDefault();
    const pos = _calcPos(e.clientX, e.clientY, video);
    if (pos) _session?.sendControl('rightclick', { x: pos.sx, y: pos.sy });
  });

  video.addEventListener('wheel', e => {
    e.preventDefault();
    const pos = _calcPos(e.clientX, e.clientY, video);
    if (!pos) return;
    const clicks = e.deltaY > 0 ? -3 : 3;
    _session?.sendControl('scroll', { x: pos.sx, y: pos.sy, clicks });
  }, { passive: false });

  video.addEventListener('mouseleave', () => {
    document.getElementById('rc-viewer-pointer')?.classList.add('hidden');
  });

  // ── Touch (smartphone) ─────────────────────────────────────
  let _longPress = null;
  let _lastTap = 0;
  let _lastTouchPos = null;

  video.addEventListener('touchstart', e => {
    e.preventDefault();
    const t = e.touches[0];
    const pos = _calcPos(t.clientX, t.clientY, video);
    if (!pos) return;
    _lastTouchPos = pos;

    const now = Date.now();
    if (now - _lastTap < 280) {
      clearTimeout(_longPress);
      _lastTap = 0;
      _session?.sendControl('dblclick', { x: pos.sx, y: pos.sy });
      _showRipple(t.clientX, t.clientY, '#6366f1');
      return;
    }
    _lastTap = now;

    _longPress = setTimeout(() => {
      _session?.sendControl('rightclick', { x: pos.sx, y: pos.sy });
      _showRipple(t.clientX, t.clientY, '#ef4444');
    }, 600);
  }, { passive: false });

  video.addEventListener('touchend', e => {
    e.preventDefault();
    clearTimeout(_longPress);
    const t = e.changedTouches[0];
    const pos = _calcPos(t.clientX, t.clientY, video);
    if (pos) {
      _session?.sendControl('click', { x: pos.sx, y: pos.sy });
      _showRipple(t.clientX, t.clientY, '#10b981');
    }
  }, { passive: false });

  video.addEventListener('touchmove', e => {
    e.preventDefault();
    clearTimeout(_longPress);
    const t = e.touches[0];
    const pos = _calcPos(t.clientX, t.clientY, video);
    if (!pos) return;
    _lastTouchPos = pos;
    _movePointer('rc-viewer-pointer', pos.nx, pos.ny, 'rc-viewer-video');
    _session?.sendPointer(pos.nx, pos.ny);
    _session?.sendControl('move', { x: pos.sx, y: pos.sy });
  }, { passive: false });

  // Two-finger scroll
  let _pinchLastY = null;
  video.addEventListener('touchmove', e => {
    if (e.touches.length !== 2) return;
    const avgY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
    if (_pinchLastY !== null) {
      const delta = avgY - _pinchLastY;
      const pos = _lastTouchPos;
      if (pos) _session?.sendControl('scroll', { x: pos.sx, y: pos.sy, clicks: delta > 0 ? 3 : -3 });
    }
    _pinchLastY = avgY;
  }, { passive: false });

  video.addEventListener('touchend', () => { _pinchLastY = null; }, { passive: false });
}

// ── Coordinate helpers ────────────────────────────────────────────────────────

function _calcPos(clientX, clientY, videoEl) {
  const rect = videoEl.getBoundingClientRect();
  const relX = clientX - rect.left;
  const relY = clientY - rect.top;

  // Account for object-fit: contain letterbox
  const vw = videoEl.videoWidth || videoEl.clientWidth;
  const vh = videoEl.videoHeight || videoEl.clientHeight;
  const ew = videoEl.clientWidth;
  const eh = videoEl.clientHeight;

  const scale = Math.min(ew / vw, eh / vh);
  const scaledW = vw * scale;
  const scaledH = vh * scale;
  const ox = (ew - scaledW) / 2;
  const oy = (eh - scaledH) / 2;

  const nx = (relX - ox) / scaledW;
  const ny = (relY - oy) / scaledH;

  if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return null;

  const sw = _session?.screenWidth || 1920;
  const sh = _session?.screenHeight || 1080;

  return { nx, ny, sx: Math.round(nx * sw), sy: Math.round(ny * sh) };
}

function _movePointer(dotId, nx, ny, videoId) {
  const dot = document.getElementById(dotId);
  const video = document.getElementById(videoId);
  if (!dot || !video) return;

  // Map normalized coords back to video element position
  const vw = video.videoWidth || video.clientWidth;
  const vh = video.videoHeight || video.clientHeight;
  const ew = video.clientWidth;
  const eh = video.clientHeight;
  const scale = Math.min(ew / vw, eh / vh);
  const ox = (ew - vw * scale) / 2;
  const oy = (eh - vh * scale) / 2;

  const px = ox + nx * vw * scale;
  const py = oy + ny * vh * scale;

  dot.style.left = `${px}px`;
  dot.style.top = `${py}px`;
  dot.classList.remove('hidden');
}

function _showRipple(clientX, clientY, color) {
  const wrap = document.getElementById('rc-viewer-video-wrap');
  const ripple = document.getElementById('rc-ripple');
  if (!wrap || !ripple) return;

  const rect = wrap.getBoundingClientRect();
  ripple.style.left = `${clientX - rect.left}px`;
  ripple.style.top = `${clientY - rect.top}px`;
  ripple.style.background = color;
  ripple.classList.remove('hidden');
  ripple.classList.remove('rc-ripple-animate');
  void ripple.offsetWidth; // reflow
  ripple.classList.add('rc-ripple-animate');
  setTimeout(() => ripple.classList.add('hidden'), 400);
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function _destroySession() {
  _session?.stop();
  _session = null;
}

function _setStatus(id, msg, type = 'idle') {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = msg;
  el.className = `rc-status rc-${type}`;
}

function _show(id) { document.getElementById(id)?.classList.remove('hidden'); }
function _hide(id) { document.getElementById(id)?.classList.add('hidden'); }
