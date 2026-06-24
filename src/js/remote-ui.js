import { RemoteSession } from './remote.js';

let _session = null;
let _hostPointerEl = null; // overlay shown on host's video preview

// ── Page render ───────────────────────────────────────────────────────────────

export function renderRemotePage() {
  document.getElementById('main-content').innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">🖥️ リモートコントロール</h1>
        <p class="page-desc">WebRTCによるリアルタイム画面共有。ローカルサーバー（server.py）が必要です。</p>
      </div>
    </div>

    <div class="remote-grid">

      <!-- ── Host Panel ── -->
      <div class="card">
        <div class="card-title">画面を共有する（ホスト）</div>
        <div class="remote-stack">
          <p class="text-sm rc-desc">あなたの画面を共有し、セッションコードを相手に伝えます。</p>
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
        <div class="card-title">画面を見る（ビューア）</div>
        <div class="remote-stack">
          <p class="text-sm rc-desc">ホストのセッションコードを入力して接続します。</p>
          <div id="rc-viewer-status" class="rc-status rc-idle">待機中</div>

          <div class="rc-code-input-row">
            <input id="rc-viewer-code" type="text" class="rc-code-input" placeholder="XXXXXX" maxlength="6"
              oninput="this.value=this.value.toUpperCase().replace(/[^A-Z0-9]/g,'')"
              onkeydown="if(event.key==='Enter')window.rcViewerConnect()">
            <button class="btn btn-primary" id="rc-btn-connect" onclick="window.rcViewerConnect()">接続</button>
          </div>

          <div id="rc-viewer-video-wrap" class="rc-viewer-video-wrap hidden">
            <video id="rc-viewer-video" autoplay playsinline class="rc-viewer-video"></video>
            <div id="rc-viewer-pointer" class="rc-pointer rc-viewer-pointer-dot hidden"></div>
          </div>

          <button class="btn btn-secondary hidden" id="rc-btn-disconnect" onclick="window.rcViewerDisconnect()">
            切断
          </button>
        </div>
      </div>

    </div>

    <div class="card rc-info-card">
      <div class="card-title">使い方</div>
      <ol class="rc-steps">
        <li>ホスト側で「画面共有を開始」をクリックし、共有したい画面またはウィンドウを選択します。</li>
        <li>表示された <strong>セッションコード</strong> をビューア側に伝えます（コピーボタンを使用）。</li>
        <li>ビューア側でコードを入力し「接続」をクリックすると画面が表示されます。</li>
        <li>ビューアがマウスを動かすと、ホスト画面上にポインターが表示されます。</li>
      </ol>
      <p class="rc-note">※ このセッションはローカルサーバー（<code>python3 server.py</code>）で動作します。</p>
    </div>
  `;

  _hostPointerEl = document.getElementById('rc-host-pointer');
  _attachViewerPointerEvents();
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
    if (msg.t === 'ptr') _moveHostPointer(msg.x, msg.y);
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
  navigator.clipboard.writeText(code)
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
      _setStatus('rc-viewer-status', '接続しました', 'connected');
      _show('rc-btn-disconnect');
    }
  };
  _session.onClose = () => {
    _setStatus('rc-viewer-status', '切断されました', 'idle');
    _hide('rc-viewer-video-wrap');
    _hide('rc-btn-disconnect');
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
  _hide('rc-btn-disconnect');
  const btn = document.getElementById('rc-btn-connect');
  if (btn) { btn.disabled = false; btn.textContent = '接続'; }
};

// ── Pointer tracking (viewer → host) ─────────────────────────────────────────

function _attachViewerPointerEvents() {
  const videoEl = document.getElementById('rc-viewer-video');
  const dotEl = document.getElementById('rc-viewer-pointer');
  if (!videoEl) return;

  videoEl.addEventListener('mousemove', e => {
    const rect = videoEl.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;

    // Show local cursor dot
    if (dotEl) {
      dotEl.style.left = `${x * 100}%`;
      dotEl.style.top = `${y * 100}%`;
      dotEl.classList.remove('hidden');
    }

    // Send to host
    _session?.sendPointer(x, y);
  });

  videoEl.addEventListener('mouseleave', () => {
    dotEl?.classList.add('hidden');
  });
}

function _moveHostPointer(rx, ry) {
  const videoEl = document.getElementById('rc-host-video');
  const dotEl = _hostPointerEl;
  if (!videoEl || !dotEl) return;

  dotEl.style.left = `${rx * 100}%`;
  dotEl.style.top = `${ry * 100}%`;
  dotEl.classList.remove('hidden');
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
