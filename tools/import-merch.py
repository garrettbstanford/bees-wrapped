"""Snapshot up to three public store products for the static football recap."""

import argparse
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re
import tempfile
from urllib.parse import unquote, urljoin, urlsplit
from urllib.request import urlopen


PRODUCT_PATH = re.compile(r"/(?:products?|product-details|item|p)/[^/]+", re.I)
POPULAR = re.compile(r"best[\s_-]*sell|top[\s_-]*sell|most[\s_-]*popular", re.I)


def https_url(value, base=""):
    if not isinstance(value, str) or not value.strip():
        return None
    result = urljoin(base, value.strip())
    parts = urlsplit(result)
    if parts.scheme == "https" and parts.hostname and not parts.username and not parts.password:
        return result
    return None


class StorePage(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []
        self.metadata = {}
        self.structured = []
        self.link = self.json_parts = None

    def handle_starttag(self, tag, attrs):
        attr = dict(attrs)
        if tag == "script" and attr.get("type") == "application/ld+json":
            self.json_parts = []
        elif tag == "meta" and attr.get("property") and attr.get("content"):
            self.metadata[attr["property"]] = attr["content"]
        elif tag == "a" and attr.get("href"):
            self.link = {"url": attr["href"], "text": [], "name": "", "image": None}
            self.links.append(self.link)
        elif self.link and tag == "img" and not self.link["image"]:
            self.link["image"] = attr.get("data-src") or attr.get("src")
            self.link["name"] = (attr.get("alt") or "").split("; ", 1)[0]

    def handle_endtag(self, tag):
        if tag == "a":
            self.link = None
        elif tag == "script" and self.json_parts is not None:
            try:
                self.structured.append(json.loads("".join(self.json_parts)))
            except ValueError:
                pass
            self.json_parts = None

    def handle_data(self, data):
        if self.json_parts is not None:
            self.json_parts.append(data)
        elif self.link:
            self.link["text"].append(data)


def fetch_page(url):
    with urlopen(url, timeout=15) as response:
        final = https_url(response.geturl())
        if not final:
            raise ValueError("The store redirected outside HTTPS.")
        source = response.read(2_000_001)
        if len(source) > 2_000_000:
            raise ValueError("Store page exceeds the import size limit.")
        page = StorePage()
        page.feed(source.decode(response.headers.get_content_charset() or "utf-8", errors="replace"))
    return final, page


def schema_nodes(value):
    if isinstance(value, dict):
        yield value
        for field in ("@graph", "itemListElement", "item", "mainEntity"):
            yield from schema_nodes(value.get(field))
    elif isinstance(value, list):
        for item in value:
            yield from schema_nodes(item)


def has_type(node, kind):
    types = node.get("@type")
    return kind == types or (isinstance(types, list) and kind in types)


def product_image(value, base):
    if isinstance(value, list):
        return next((image for item in value if (image := product_image(item, base))), None)
    if isinstance(value, dict):
        value = value.get("contentUrl") or value.get("url")
    return https_url(value, base)


def product_key(url):
    parts = urlsplit(url)
    return parts.netloc, unquote(unquote(parts.path)).rstrip("/")


def listing_products(url, page):
    cards = {}
    for link in page.links:
        href = https_url(link["url"], url)
        image = https_url(link["image"], url)
        if not href or not PRODUCT_PATH.search(urlsplit(href).path):
            continue
        name = link["name"] or " ".join(" ".join(link["text"]).split())
        key = product_key(href)
        if key not in cards or (image and not cards[key]["image"]):
            cards[key] = {"name": name, "image": image, "url": href}
    ordered = {}
    for node in schema_nodes(page.structured):
        is_product = has_type(node, "Product")
        if not is_product and not has_type(node, "ListItem"):
            continue
        details = node.get("item") if isinstance(node.get("item"), dict) else node
        href = https_url(details.get("url") or node.get("url"), url)
        if not href or (not is_product and not PRODUCT_PATH.search(urlsplit(href).path)
                        and product_key(href) not in cards and details is node):
            continue
        key = product_key(href)
        card = cards.get(key, {})
        item = {
            "name": details.get("name") or card.get("name"),
            "url": href,
            "image": product_image(details.get("image"), url) or card.get("image"),
        }
        if key not in ordered or item["image"]:
            ordered[key] = item
    return ordered | {key: card for key, card in cards.items() if key not in ordered}


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("url", help="Public HTTPS store homepage or bestseller collection")
    cli.add_argument("output", type=Path, help="Destination catalog JSON")
    cli.add_argument("--match", help="Optional case-insensitive product-name regular expression")
    args = cli.parse_args()
    source = https_url(args.url)
    if not source:
        cli.error("Provide a public HTTPS store URL.")
    try:
        keep = re.compile(args.match, re.I) if args.match else None
        url, page = fetch_page(source)
        popular_page = next((href for link in page.links
                             if (href := https_url(link["url"], url))
                             and urlsplit(href).netloc == urlsplit(url).netloc
                             and product_key(href) != product_key(url)
                             and POPULAR.search(href + " " + " ".join(link["text"]))), None)
        if popular_page and not POPULAR.search(url):
            try:
                url, page = fetch_page(popular_page)
            except (OSError, ValueError):
                pass
        products = []
        pages_read = 0
        for item in listing_products(url, page).values():
            if not item["image"] or not item["name"]:
                if pages_read >= 8:
                    continue
                pages_read += 1
                try:
                    product_url, product_page = fetch_page(item["url"])
                    details = next((node for node in schema_nodes(product_page.structured)
                                    if has_type(node, "Product")), {})
                    item["name"] = details.get("name") or product_page.metadata.get("og:title") or item["name"]
                    item["image"] = (product_image(details.get("image"), product_url)
                                     or https_url(product_page.metadata.get("og:image"), product_url)
                                     or item["image"])
                except (OSError, ValueError):
                    continue
            if (isinstance(item["name"], str) and item["name"].strip() and item["image"]
                    and (not keep or keep.search(item["name"]))):
                item["name"] = " ".join(item["name"].split())
                products.append(item)
            if len(products) == 3:
                break
        if not products:
            cli.error("No usable products found. Try a public collection URL or supply approved items manually.")
        args.output.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=args.output.parent, delete=False) as output:
            json.dump({"source": url, "items": products}, output, ensure_ascii=False, indent=2)
            output.write("\n")
        os.replace(output.name, args.output)
        print(f"Imported {len(products)} products from {url}")
    except (OSError, ValueError) as error:
        cli.error(str(error))


if __name__ == "__main__":
    main()
