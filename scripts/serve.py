"""
Serve the site locally the way Firebase Hosting does: real files as they are,
/2021-S2-Q8 from pages/2021-S2-Q8.html when scripts/build_pages.py has made it
(Firebase's "cleanUrls"; the deploy puts the pages next to index.html instead),
and index.html for every other path.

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
        if self.path.split("?")[0] in ("/", "/index.html") and os.path.isfile(os.path.join(ROOT, "pages", "index.html")):
            self.path = "/pages/index.html"   # the home page with its list, as deployed
        elif not os.path.exists(path):
            name = self.path.split("?")[0].strip("/")
            if name and ".." not in name and os.path.isfile(os.path.join(ROOT, "pages", name + ".html")):
                self.path = f"/pages/{name}.html"   # a page made by build_pages.py
            else:
                self.path = "/index.html"  # a page of the site, not a file
        return super().send_head()


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    print(f"Serving on http://localhost:{port}")
    http.server.ThreadingHTTPServer(("", port), Handler).serve_forever()
