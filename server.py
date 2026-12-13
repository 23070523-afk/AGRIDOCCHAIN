"""Serve AgriDocChain and forward encrypted document operations to local Kubo."""
import argparse
import json
import os
import re
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

KUBO = os.environ.get('AGRIDOC_KUBO_URL', 'http://127.0.0.1:5001').rstrip('/')
CID = re.compile(r'(?:Qm[1-9A-HJ-NP-Za-km-z]{44}|b[a-z2-7]{20,100})')
MAX_UPLOAD = 25 * 1024 * 1024
ROOT = Path(__file__).resolve().parent


MASTER_DATA = {
    'ports': ['Cát Lái', 'Genoa', 'Naples', 'La Spezia'],
    'cargoTypes': ['Hạt điều'],
    'carrier': ['Hãng tàu C'],
    'exporter': ['Công ty xuất khẩu A'],
    'importer': ['Công ty nhập khẩu B'],
    'documentType': ['Negotiable Electronic Bill of Lading'],
    'paymentMethod': ['Documents against Payment (D/P)'],
    'network': ['Ethereum Sepolia'], 'storageProvider': ['IPFS'], 'hashAlgorithm': ['SHA-256']
}


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def catalog_response(self, status, data):
        body = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == '/api/catalog':
            self.catalog_response(200, [{'category': category, 'name': name}
                                        for category, values in MASTER_DATA.items() for name in values])
            return
        if self.path.startswith('/api/ipfs/'):
            cid = self.path.removeprefix('/api/ipfs/')
            if not CID.fullmatch(cid):
                self.send_error(400, 'Invalid CID')
                return
            self.proxy('cat', {'arg': cid})
            return
        # Serve only public application assets.
        if self.path.split('?', 1)[0] not in {
            '/', '/index.html', '/style.css', '/app.js', '/ui.mjs', '/workflow.mjs', '/storage.mjs',
            '/wallet.mjs', '/blockchain.mjs', '/deployment.json',
        }:
            self.send_error(404)
            return
        super().do_GET()

    def do_POST(self):
        if self.path == '/api/catalog':
            self.send_error(405)
            return
        if self.path != '/api/ipfs':
            self.send_error(404)
            return
        if self.headers.get('Origin') != 'http://' + self.headers['Host']:
            self.send_error(403)
            return
        try:
            size = int(self.headers.get('Content-Length', '0'))
        except ValueError:
            size = 0
        content_type = self.headers.get('Content-Type', '')
        if not 0 < size <= MAX_UPLOAD or not content_type.startswith('multipart/form-data;'):
            self.send_error(400, 'Expected encrypted multipart upload under 25 MiB')
            return
        self.proxy('add', {'pin': 'true', 'cid-version': '1'}, self.rfile.read(size), content_type)

    def proxy(self, operation, query, data=None, content_type=None):
        headers = {'Content-Type': content_type} if content_type else {}
        request = Request(f'{KUBO}/api/v0/{operation}?{urlencode(query)}',
                          data=data, headers=headers, method='POST')
        try:
            with urlopen(request, timeout=45) as response:
                result = response.read(MAX_UPLOAD + 1)
            if len(result) > MAX_UPLOAD:
                raise ValueError('File too large')
            if operation == 'add':
                result = json.dumps({'cid': json.loads(result.splitlines()[-1])['Hash']}).encode()
        except (URLError, TimeoutError, ValueError, KeyError, IndexError):
            self.send_error(502, 'Kubo IPFS unavailable')
            return
        self.send_response(200)
        self.send_header('Content-Type', 'application/json' if operation == 'add' else 'application/octet-stream')
        self.send_header('Content-Length', str(len(result)))
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.end_headers()
        self.wfile.write(result)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=int, default=8765)
    args = parser.parse_args()
    with ThreadingHTTPServer(('127.0.0.1', args.port), Handler) as server:
        print(f'AgriDocChain: http://127.0.0.1:{args.port}', flush=True)
        server.serve_forever()
