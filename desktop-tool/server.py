import http.server
import json
import mimetypes
import os
import urllib.error
import urllib.parse
import urllib.request

PORT = 4321
ROOT = os.path.dirname(os.path.abspath(__file__))
WEBSITE_ROOT = os.path.abspath(os.path.join(ROOT, "..", "website"))

ALLOWED_HOSTS = {
    "generativelanguage.googleapis.com",
    "api.groq.com",
    "openrouter.ai",
    "api.sambanovacloud.com",
    "api.cerebras.ai",
    "integrate.api.nvidia.com",
    "api.cohere.ai",
    "trends.google.com",
    "suggestqueries.google.com",
    "www.reddit.com",
    "dev.to",
    "api.github.com",
    "ipwho.is",
}

ALLOWED_SITE_FILES = {
    "data/posts.json": os.path.join(WEBSITE_ROOT, "data", "posts.json"),
    "data/site-config.json": os.path.join(WEBSITE_ROOT, "data", "site-config.json"),
    "data/analytics.json": os.path.join(WEBSITE_ROOT, "data", "analytics.json"),
    "data/inbox.json": os.path.join(WEBSITE_ROOT, "data", "inbox.json"),
    "sitemap.xml": os.path.join(WEBSITE_ROOT, "sitemap.xml"),
    "robots.txt": os.path.join(WEBSITE_ROOT, "robots.txt"),
    "ads.txt": os.path.join(WEBSITE_ROOT, "ads.txt"),
}


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_GET(self):
        parsed_req = urllib.parse.urlparse(self.path)
        clean_path = parsed_req.path

        if clean_path == "/api/site/files":
            qs = urllib.parse.parse_qs(parsed_req.query)
            name = (qs.get("name") or [""])[0]
            target = ALLOWED_SITE_FILES.get(name)
            if not target or not os.path.isfile(target):
                self.send_response(404)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(b'{"error":{"message":"Unknown or missing site file."}}')
                return
            ctype, _ = mimetypes.guess_type(target)
            self.send_response(200)
            self.send_header("Content-Type", ctype or "application/json; charset=utf-8")
            self.end_headers()
            with open(target, "rb") as f:
                self.wfile.write(f.read())
            return

        if clean_path == "/site":
            self.send_response(302)
            self.send_header("Location", "/site/")
            self.end_headers()
            return

        if clean_path.startswith("/site/"):
            rel = clean_path[len("/site/"):].lstrip("/") or "index.html"
            target = os.path.abspath(os.path.join(WEBSITE_ROOT, rel))
            if not target.startswith(WEBSITE_ROOT) or not os.path.isfile(target):
                self.send_error(404)
                return
            ctype, _ = mimetypes.guess_type(target)
            self.send_response(200)
            self.send_header("Content-Type", ctype or "application/octet-stream")
            self.end_headers()
            with open(target, "rb") as f:
                self.wfile.write(f.read())
            return

        super().do_GET()

    def do_POST(self):
        clean_path = self.path.split("?")[0]
        if clean_path == "/api/site/files":
            try:
                length = int(self.headers.get("Content-Length", "0"))
                payload = json.loads(self.rfile.read(length).decode("utf-8"))
                name = payload.get("file", "")
                target = ALLOWED_SITE_FILES.get(name)
                if not target:
                    self.send_response(403)
                    self.send_header("Content-Type", "application/json")
                    self.end_headers()
                    self.wfile.write(b'{"error":{"message":"Disallowed site file path."}}')
                    return
                os.makedirs(os.path.dirname(target), exist_ok=True)
                content = payload.get("content", "")
                text = content if isinstance(content, str) else json.dumps(content, indent=2)
                with open(target, "w", encoding="utf-8") as f:
                    f.write(text)
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(json.dumps({"ok": True, "file": name}).encode("utf-8"))
            except Exception as e:
                self.send_response(500)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(json.dumps({"error": {"message": str(e)}}).encode("utf-8"))
            return

        if clean_path != "/api/proxy":
            self.send_error(404)
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
            target_url = payload["url"]
            parsed = urllib.parse.urlparse(target_url)
            if parsed.scheme != "https" or parsed.hostname not in ALLOWED_HOSTS:
                self.send_response(403)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(b'{"error":{"message":"Blocked host in local proxy."}}')
                return

            method = payload.get("method", "POST")
            headers = {"User-Agent": "GigForgeStudio/2.0", **(payload.get("headers") or {})}
            body = payload.get("body")
            data = None
            if body is not None and method != "GET":
                data = (body if isinstance(body, str) else json.dumps(body)).encode("utf-8")

            req = urllib.request.Request(target_url, data=data, headers=headers, method=method)
            try:
                with urllib.request.urlopen(req, timeout=45) as resp:
                    status = resp.status
                    resp_body = resp.read()
                    ctype = resp.headers.get("Content-Type", "application/json; charset=utf-8")
            except urllib.error.HTTPError as e:
                status = e.code
                resp_body = e.read()
                ctype = e.headers.get("Content-Type", "application/json; charset=utf-8")

            self.send_response(status)
            self.send_header("Content-Type", ctype)
            self.end_headers()
            self.wfile.write(resp_body)
        except Exception as e:
            self.send_response(502)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"error": {"message": str(e)}}).encode("utf-8"))


if __name__ == "__main__":
    print(f"GigForge Desktop Tool running at http://127.0.0.1:{PORT}/")
    print(f"Live Website Preview at http://127.0.0.1:{PORT}/site/")
    http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
