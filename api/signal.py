"""
WebRTC signaling endpoint for Vercel deployment.

Uses /tmp for ephemeral session storage. Works within a single Lambda warm
instance; for production-grade use replace with a proper KV store.
"""

from http.server import BaseHTTPRequestHandler
import json
import os
import random
import string
import time
from pathlib import Path
from urllib.parse import urlparse, parse_qs

SESSIONS_FILE = '/tmp/cowork_signal.json'
SESSION_TTL = 7200  # 2 hours


def _load() -> dict:
    try:
        with open(SESSIONS_FILE) as f:
            return json.load(f)
    except Exception:
        return {}


def _save(sessions: dict) -> None:
    try:
        with open(SESSIONS_FILE, 'w') as f:
            json.dump(sessions, f)
    except Exception:
        pass


def _cleanup(sessions: dict) -> dict:
    cutoff = time.time() - SESSION_TTL
    return {k: v for k, v in sessions.items() if v.get('created', 0) >= cutoff}


def _gen_code(length: int = 6) -> str:
    return ''.join(random.choices(string.ascii_uppercase + string.digits, k=length))


class handler(BaseHTTPRequestHandler):

    def do_OPTIONS(self):
        self._cors(204)

    def do_GET(self):
        parsed = urlparse(self.path)
        params = parse_qs(parsed.query)

        code = params.get('code', [''])[0].upper()
        role = params.get('role', [''])[0]
        hi = int(params.get('hi', ['0'])[0])
        vi = int(params.get('vi', ['0'])[0])

        sessions = _load()
        sess = sessions.get(code)

        if not sess:
            self._json(404, {'error': 'session not found'})
            return

        result: dict = {}
        if role == 'viewer':
            result['offer'] = sess.get('offer')
            result['hostIce'] = sess.get('hostIce', [])[hi:]
        elif role == 'host':
            result['answer'] = sess.get('answer')
            result['viewerIce'] = sess.get('viewerIce', [])[vi:]

        self._json(200, result)

    def do_POST(self):
        length = int(self.headers.get('Content-Length', 0))
        body = json.loads(self.rfile.read(length))
        action = body.get('action', '')

        sessions = _cleanup(_load())

        if action == 'create':
            code = _gen_code()
            sessions[code] = {
                'created': time.time(),
                'offer': body.get('offer', ''),
                'answer': None,
                'hostIce': [],
                'viewerIce': [],
            }
            _save(sessions)
            self._json(200, {'code': code})

        elif action == 'answer':
            code = body.get('code', '').upper()
            if code in sessions:
                sessions[code]['answer'] = body.get('answer', '')
                _save(sessions)
            self._json(200, {'ok': True})

        elif action == 'ice':
            code = body.get('code', '').upper()
            role = body.get('role', '')
            candidate = body.get('candidate')
            if code in sessions and candidate:
                key = 'hostIce' if role == 'host' else 'viewerIce'
                sessions[code][key].append(candidate)
                _save(sessions)
            self._json(200, {'ok': True})

        else:
            self._json(400, {'error': f'unknown action: {action}'})

    def _cors(self, status: int) -> None:
        self.send_response(status)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.end_headers()

    def _json(self, code: int, data: dict) -> None:
        body = json.dumps(data).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *_):
        pass
