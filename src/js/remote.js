// WebRTC screen-sharing + remote control session
// Signaling uses HTTP polling against /api/signal (requires local server.py)

const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];
const SIGNAL_API = '/api/signal';
const POLL_MS = 1200;

export class RemoteSession {
  constructor() {
    this.role = null;      // 'host' | 'viewer'
    this.code = null;
    this.pc = null;
    this.dc = null;
    this.localStream = null;
    this.screenWidth = 0;  // host screen resolution (sent to viewer)
    this.screenHeight = 0;

    this._pollTimer = null;
    this._hostIceOffset = 0;
    this._viewerIceOffset = 0;

    // Callbacks
    this.onStatus = () => {};
    this.onCode = () => {};
    this.onRemoteStream = () => {};
    this.onDataMessage = () => {};
    this.onClose = () => {};
    this.onError = () => {};
  }

  // ── Host ──────────────────────────────────────────────────────────────────

  async startHost() {
    this.role = 'host';
    this.onStatus('画面を選択してください...', 'waiting');

    try {
      this.localStream = await navigator.mediaDevices.getDisplayMedia({
        video: { cursor: 'always', frameRate: 15, width: { ideal: 1920 } },
        audio: true,
      });
    } catch (e) {
      const msg = e.name === 'NotAllowedError'
        ? '画面共有がキャンセルされました'
        : `画面取得エラー: ${e.message}`;
      throw new Error(msg);
    }

    this.localStream.getVideoTracks()[0].addEventListener('ended', () => {
      this.onStatus('画面共有が終了しました', 'idle');
      this.stop();
      this.onClose();
    });

    this.onStatus('接続を準備中...', 'waiting');
    this._createPeerConnection();
    this.localStream.getTracks().forEach(t => this.pc.addTrack(t, this.localStream));

    this.dc = this.pc.createDataChannel('ctrl', { ordered: true });
    this._setupDataChannel(this.dc);

    const offer = await this.pc.createOffer();
    await this.pc.setLocalDescription(offer);

    // Capture screen resolution from the video track
    const trackSettings = this.localStream.getVideoTracks()[0].getSettings();
    this.screenWidth = trackSettings.width || window.screen.width;
    this.screenHeight = trackSettings.height || window.screen.height;

    const res = await this._post({
      action: 'create',
      offer: offer.sdp,
      screenWidth: this.screenWidth,
      screenHeight: this.screenHeight,
    });
    if (res.error) throw new Error(res.error);

    this.code = res.code;
    this.onCode(this.code);
    this.onStatus(`セッション待機中...`, 'waiting');
    this._startPolling();
    return this.code;
  }

  // ── Viewer ────────────────────────────────────────────────────────────────

  async joinViewer(code) {
    this.role = 'viewer';
    this.code = code.trim().toUpperCase();
    this.onStatus('ホストに接続中...', 'waiting');

    const data = await this._get({ code: this.code, role: 'viewer', hi: 0, vi: 0 });
    if (!data.offer) {
      throw new Error('セッションが見つかりません。コードを確認してください。');
    }

    this.screenWidth = data.screenWidth || 1920;
    this.screenHeight = data.screenHeight || 1080;

    this._createPeerConnection();

    this.pc.ontrack = e => {
      if (e.streams?.[0]) this.onRemoteStream(e.streams[0]);
    };

    this.pc.ondatachannel = e => {
      this.dc = e.channel;
      this._setupDataChannel(this.dc);
    };

    await this.pc.setRemoteDescription({ type: 'offer', sdp: data.offer });

    // Immediately add any ICE candidates that arrived with the offer
    for (const c of data.hostIce || []) {
      await this.pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
      this._hostIceOffset++;
    }

    const answer = await this.pc.createAnswer();
    await this.pc.setLocalDescription(answer);

    await this._post({ action: 'answer', code: this.code, answer: answer.sdp });
    this.onStatus('接続を確立中...', 'waiting');
    this._startPolling();
  }

  // ── Control events (viewer → host) ────────────────────────────────────────

  sendPointer(nx, ny) {
    this.send({ t: 'ptr', x: nx, y: ny });
  }

  async sendControl(action, params = {}) {
    try {
      await fetch('/api/control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...params }),
      });
    } catch {}
  }

  send(msg) {
    if (this.dc?.readyState === 'open') {
      this.dc.send(JSON.stringify(msg));
    }
  }

  stop() {
    clearInterval(this._pollTimer);
    this._pollTimer = null;
    this.localStream?.getTracks().forEach(t => t.stop());
    this.dc?.close();
    this.pc?.close();
    this.pc = null;
    this.dc = null;
    this.localStream = null;
  }

  // ── Internal ──────────────────────────────────────────────────────────────

  _createPeerConnection() {
    this.pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

    this.pc.onicecandidate = ({ candidate }) => {
      if (!candidate) return;
      this._post({
        action: 'ice',
        code: this.code,
        role: this.role,
        candidate: candidate.toJSON(),
      }).catch(() => {});
    };

    this.pc.onconnectionstatechange = () => {
      const s = this.pc?.connectionState;
      if (s === 'connected') {
        this.onStatus('接続しました', 'connected');
      } else if (s === 'disconnected' || s === 'failed' || s === 'closed') {
        this.onStatus('接続が切れました', 'idle');
        this.onClose();
      }
    };
  }

  _setupDataChannel(dc) {
    dc.onopen = () => this.onStatus('接続しました', 'connected');
    dc.onmessage = e => {
      try { this.onDataMessage(JSON.parse(e.data)); } catch {}
    };
    dc.onclose = () => {
      this.onStatus('接続が切れました', 'idle');
      this.onClose();
    };
  }

  _startPolling() {
    this._pollTimer = setInterval(() => this._poll(), POLL_MS);
  }

  async _poll() {
    try {
      const data = await this._get({
        code: this.code,
        role: this.role,
        hi: this._hostIceOffset,
        vi: this._viewerIceOffset,
      });

      if (this.role === 'host' && data.answer && this.pc?.signalingState === 'have-local-offer') {
        await this.pc.setRemoteDescription({ type: 'answer', sdp: data.answer });
      }

      for (const c of data.hostIce || []) {
        await this.pc?.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
        this._hostIceOffset++;
      }

      for (const c of data.viewerIce || []) {
        await this.pc?.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
        this._viewerIceOffset++;
      }
    } catch {}
  }

  async _post(body) {
    const r = await fetch(SIGNAL_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return r.json();
  }

  async _get(params) {
    const q = new URLSearchParams(
      Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)]))
    );
    const r = await fetch(`${SIGNAL_API}?${q}`);
    return r.json();
  }
}
