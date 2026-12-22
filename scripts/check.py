"""Build with the CI compiler and check local links, fragments and RSS."""
from html.parser import HTMLParser
from pathlib import Path
import json
import subprocess
import tempfile
from urllib.parse import unquote, urljoin, urlsplit
from xml.etree import ElementTree


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.links = []
        self.ids = set()
        self.meta = {}
        self.canonicals = []
        self.feeds = []
        self.title = ""
        self.schema = []
        self.capture = None
        self.feed(path.read_text(encoding="utf-8"))

    def handle_starttag(self, tag, attrs):
        fields = dict(attrs)
        if tag == "title":
            self.capture = "title"
        if tag == "script" and fields.get("type") == "application/ld+json":
            self.capture = "schema"
        if tag == "meta":
            key = fields.get("property") or fields.get("name")
            self.meta[key] = fields.get("content")
        if tag == "link" and fields.get("rel") == "canonical":
            self.canonicals.append(fields["href"])
        if tag == "link" and fields.get("type") == "application/rss+xml":
            self.feeds.append(fields["href"])
        for name, value in attrs:
            if name == "id":
                self.ids.add(value)
            if name in ("href", "src") and value:
                self.links.append(value)


    def handle_data(self, data):
        if self.capture == "title":
            self.title += data
        elif self.capture == "schema":
            self.schema.append(json.loads(data))

    def handle_endtag(self, tag):
        if tag in ("title", "script"):
            self.capture = None


def discovery(root, pages, origin, errors):
    expected = set()
    titles, descriptions = set(), set()
    for path, page in pages.items():
        source = path.relative_to(root).as_posix()
        # Static apps and the old section redirect are outside Hugo discovery.
        if source == "projects/index.html" or Path("static", source).is_file():
            continue
        meta = page.meta
        if source == "404.html":
            if meta.get("robots") != "noindex" or page.canonicals:
                errors.append("404 must be noindex without a canonical")
            continue
        url = origin + source[:-len("index.html")]
        expected.add(url)
        if page.canonicals != [url] or meta.get("og:url") != url:
            errors.append(f"{source}: canonical or Open Graph URL mismatch")
        description = meta.get("description")
        if not page.title or page.title in titles or not description or description in descriptions:
            errors.append(f"{source}: missing or duplicate title or description")
        titles.add(page.title)
        descriptions.add(description)
        image = meta.get("og:image", "")
        if not image.startswith(origin) or not (root / image[len(origin):]).is_file():
            errors.append(f"{source}: missing local sharing image")
        if not meta.get("og:title") or meta.get("og:description") != description:
            errors.append(f"{source}: incomplete Open Graph metadata")
        kind = None
        if source in ("index.html", "about/index.html"):
            kind = "Person"
        if kind and not any(item.get("@type") == kind for item in page.schema):
            errors.append(f"{source}: missing {kind} schema")
    sitemap = ElementTree.parse(root / "sitemap.xml")
    locations = {node.text for node in sitemap.findall(".//{*}loc")}
    if expected != locations:
        errors.append(f"Sitemap mismatch: {expected ^ locations}")
    if "Sitemap: " + origin + "sitemap.xml" not in (root / "robots.txt").read_text():
        errors.append("Missing sitemap directive")
    for feed in root.rglob("index.xml"):
        if ElementTree.parse(feed).find("channel") is None:
            errors.append(f"Invalid RSS: {feed}")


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
    for route in ("index.html", "projects/index.html", "apps/index.html", "apps/ledger/index.html", "apps/tempo/index.html", "apps/greek/index.html", "apps/habits/index.html", "apps/daybreak/index.html", "apps/reading/index.html", "about/index.html", "404.html"):
        if root / route not in pages:
            errors.append(f"Missing {route}")
    discovery(root, pages, origin, errors)
    if errors:
        raise SystemExit("\n".join(errors))
    print(f"Checked {len(pages)} pages, SEO metadata, sitemap and RSS")


if __name__ == "__main__":
    version = subprocess.check_output(["hugo", "version"], text=True)
    if not version.startswith("hugo v0.129.0") or "+extended" not in version:
        raise SystemExit("Install Hugo Extended 0.129.0")
    with tempfile.TemporaryDirectory() as output:
        subprocess.run(["hugo", "--minify", "--environment", "production",
                        "--destination", output], check=True)
        check(Path(output))
