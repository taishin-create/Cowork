#!/usr/bin/env python3
import http.server
import json
import os
import random
import string
import threading
import time
import urllib.request
import urllib.error
from pathlib import Path
from urllib.parse import urlparse, parse_qs

PORT = 8787
STATIC_DIR = Path(__file__).parent / 'src'

# ── Optional pyautogui for desktop control ────────────────────────────────────
try:
    import pyautogui
    pyautogui.FAILSAFE = False
    _ctrl_available = True
except ImportError:
    _ctrl_available = False

# ── In-memory WebRTC signaling store ─────────────────────────────────────────
_sessions: dict = {}
_sessions_lock = threading.Lock()


def _gen_code(length: int = 6) -> str:
    return ''.join(random.choices(string.ascii_uppercase + string.digits, k=length))


def _cleanup_sessions() -> None:
    cutoff = time.time() - 7200  # discard sessions older than 2 hours
    with _sessions_lock:
        stale = [k for k, v in _sessions.items() if v['created'] < cutoff]
        for k in stale:
            del _sessions[k]


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(STATIC_DIR), **kwargs)

    # ── Routing ───────────────────────────────────────────────────────────────

    def do_GET(self):
        if self.path.startswith('/api/signal'):
            self._handle_signal_get()
        else:
            super().do_GET()

    def do_POST(self):
        if self.path == '/api/summarize':
            self._handle_summarize()
        elif self.path == '/api/signal':
            self._handle_signal_post()
        elif self.path == '/api/control':
            self._handle_control()
        else:
            self.send_error(404)

    # ── Summarize (Claude API proxy) ──────────────────────────────────────────

    def _handle_summarize(self):
        length = int(self.headers.get('Content-Length', 0))
        body = json.loads(self.rfile.read(length))

        api_key = body.get('apiKey', '')
        if not api_key:
            self._json(400, {'error': 'APIキーが指定されていません'})
            return

        payload = json.dumps({
            'model': 'claude-sonnet-4-6',
            'max_tokens': 1024,
            'system': body.get('system', ''),
            'messages': [{'role': 'user', 'content': body.get('user', '')}],
        }).encode()

        req = urllib.request.Request(
            'https://api.anthropic.com/v1/messages',
            data=payload,
            headers={
                'Content-Type': 'application/json',
                'x-api-key': api_key,
                'anthropic-version': '2023-06-01',
            },
            method='POST',
        )

        try:
            with urllib.request.urlopen(req) as res:
                data = res.read()
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(data)
        except urllib.error.HTTPError as e:
            err_body = e.read().decode()
            try:
                err = json.loads(err_body)
                msg = err.get('error', {}).get('message', str(e))
            except Exception:
                msg = err_body
            self._json(e.code, {'error': msg})
        except Exception as e:
            self._json(500, {'error': str(e)})

    # ── Signal GET: poll for offer / answer / ICE ─────────────────────────────

    def _handle_signal_get(self):
        parsed = urlparse(self.path)
        params = parse_qs(parsed.query)

        code = params.get('code', [''])[0].upper()
        role = params.get('role', [''])[0]
        hi = int(params.get('hi', ['0'])[0])   # hostIce offset already consumed
        vi = int(params.get('vi', ['0'])[0])   # viewerIce offset already consumed

        with _sessions_lock:
            sess = _sessions.get(code)

        if not sess:
            self._json(404, {'error': 'session not found'})
            return

        result: dict = {}
        if role == 'viewer':
            result['offer'] = sess.get('offer')
            result['hostIce'] = sess.get('hostIce', [])[hi:]
            result['screenWidth'] = sess.get('screenWidth', 0)
            result['screenHeight'] = sess.get('screenHeight', 0)
        elif role == 'host':
            result['answer'] = sess.get('answer')
            result['viewerIce'] = sess.get('viewerIce', [])[vi:]

        self._json(200, result)

    # ── Signal POST: create / answer / ice ────────────────────────────────────

    def _handle_signal_post(self):
        length = int(self.headers.get('Content-Length', 0))
        body = json.loads(self.rfile.read(length))
        action = body.get('action', '')

        if action == 'create':
            offer = body.get('offer', '')
            code = _gen_code()
            _cleanup_sessions()
            with _sessions_lock:
                _sessions[code] = {
                    'created': time.time(),
                    'offer': offer,
                    'answer': None,
                    'hostIce': [],
                    'viewerIce': [],
                    'screenWidth': body.get('screenWidth', 0),
                    'screenHeight': body.get('screenHeight', 0),
                }
            self._json(200, {'code': code})

        elif action == 'answer':
            code = body.get('code', '').upper()
            answer = body.get('answer', '')
            with _sessions_lock:
                if code in _sessions:
                    _sessions[code]['answer'] = answer
            self._json(200, {'ok': True})

        elif action == 'ice':
            code = body.get('code', '').upper()
            role = body.get('role', '')
            candidate = body.get('candidate')
            with _sessions_lock:
                if code in _sessions and candidate:
                    key = 'hostIce' if role == 'host' else 'viewerIce'
                    _sessions[code][key].append(candidate)
            self._json(200, {'ok': True})

        else:
            self._json(400, {'error': f'unknown action: {action}'})

    # ── Desktop control (pyautogui) ───────────────────────────────────────────

    def _handle_control(self):
        if not _ctrl_available:
            self._json(503, {'error': 'pyautogui が見つかりません。pip install pyautogui を実行してください。'})
            return

        length = int(self.headers.get('Content-Length', 0))
        body = json.loads(self.rfile.read(length))
        action = body.get('action', '')
        x = int(body.get('x', 0))
        y = int(body.get('y', 0))

        try:
            if action == 'move':
                pyautogui.moveTo(x, y, duration=0)
            elif action == 'click':
                pyautogui.click(x, y)
            elif action == 'rightclick':
                pyautogui.rightClick(x, y)
            elif action == 'dblclick':
                pyautogui.doubleClick(x, y)
            elif action == 'scroll':
                pyautogui.scroll(int(body.get('clicks', 0)), x=x, y=y)
            elif action == 'key':
                keys = body.get('keys', [])
                if keys:
                    pyautogui.hotkey(*keys)
            elif action == 'type':
                pyautogui.typewrite(str(body.get('text', '')), interval=0.02)
            self._json(200, {'ok': True})
        except Exception as e:
            self._json(500, {'error': str(e)})

    # ── Helpers ───────────────────────────────────────────────────────────────

    def _json(self, code: int, data: dict) -> None:
        body = json.dumps(data).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.end_headers()
        self.wfile.write(body)

    # Keep old name for any callers
    def _json_error(self, code: int, message: str) -> None:
        self._json(code, {'error': message})

    def log_message(self, fmt, *args):
        print(f'[{self.address_string()}] {fmt % args}')


if __name__ == '__main__':
    with http.server.ThreadingHTTPServer(('', PORT), Handler) as httpd:
        print(f'Talent Hub prototype running at http://localhost:{PORT}')
        httpd.serve_forever()
