"""
Serve the site locally the way Firebase Hosting does: real files as they are,
/2021-S2-Q8 from 2021-S2-Q8.html when scripts/build_pages.py has made it
("cleanUrls"), and index.html for every other path.

    python3 scripts/serve.py          # http://localhost:8000
    python3 scripts/serve.py 8765     # another port
"""

import http.server
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def send_head(self):
        path = self.translate_path(self.path)
        if not os.path.exists(path):
            if os.path.isfile(path + ".html"):
                self.path = self.path.split("?")[0] + ".html"   # a page made by build_pages.py
            else:
                self.path = "/index.html"  # a page of the site, not a file
        return super().send_head()


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    print(f"Serving on http://localhost:{port}")
    http.server.ThreadingHTTPServer(("", port), Handler).serve_forever()
