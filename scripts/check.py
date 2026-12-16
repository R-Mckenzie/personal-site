"""Build with the CI compiler and check local links, fragments and RSS."""
from html.parser import HTMLParser
from pathlib import Path
import subprocess
import tempfile
from urllib.parse import unquote, urljoin, urlsplit
from xml.etree import ElementTree


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.links = []
        self.ids = set()
        self.feed(path.read_text(encoding="utf-8"))

    def handle_starttag(self, tag, attrs):
        for name, value in attrs:
            if name == "id":
                self.ids.add(value)
            if name in ("href", "src") and value:
                self.links.append(value)


def check(root):
    origin = "https://rossmckenzie.dev/"
    pages = {path: Page(path) for path in root.rglob("*.html")}
    errors = []
    for path, page in pages.items():
        source = str(path.relative_to(root))
        for link in page.links:
            url = urlsplit(urljoin(origin + source, link))
            if url.hostname != urlsplit(origin).hostname:
                continue
            target = root / unquote(url.path).lstrip("/")
            if target.is_dir():
                target /= "index.html"
            if not target.is_file() or (url.fragment and target in pages
                                        and unquote(url.fragment) not in pages[target].ids):
                errors.append(f"{source} -> {link}")
    for route in ("index.html", "posts/index.html", "projects/index.html", "lab/index.html",
                  "about/index.html", "now/index.html", "uses/index.html", "404.html"):
        if root / route not in pages:
            errors.append(f"Missing {route}")
    ElementTree.parse(root / "posts/index.xml")
    if errors:
        raise SystemExit("\n".join(errors))
    print(f"Checked {len(pages)} pages and Field Notes RSS")


if __name__ == "__main__":
    version = subprocess.check_output(["hugo", "version"], text=True)
    if not version.startswith("hugo v0.129.0") or "+extended" not in version:
        raise SystemExit("Install Hugo Extended 0.129.0")
    with tempfile.TemporaryDirectory() as output:
        subprocess.run(["hugo", "--minify", "--environment", "production",
                        "--destination", output], check=True)
        check(Path(output))
