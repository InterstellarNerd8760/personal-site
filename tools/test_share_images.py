#!/usr/bin/env python3
"""Check designated public pages: unique absolute OG/X title, description, image, canonical."""
from __future__ import annotations

import hashlib
import re
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

from sync_centauri_archive import SITE_ORIGIN, share_head

ROOT = Path(__file__).resolve().parents[1]

# Public HTML routes from sitemap.xml plus explicitly public legacy history and
# the chat subdomain. Redirects, 404, ownership verification, noindex utilities,
# private side channel, and the direct resume PDF do not get social cards.
# Existing article-specific Vault screenshots are retained at their native ratio.
# path: (canonical URL, image URL path, exact pixel width, exact pixel height)
PUBLIC_PAGES = {
    "about/index.html": ("https://westonrosch.com/about/", "/og/about.png", 1200, 630),
    "archive/brief.html": ("https://westonrosch.com/archive/brief", "/og/archive-brief.png", 1200, 630),
    "archive/discovery.html": ("https://westonrosch.com/archive/discovery", "/og/archive-discovery.png", 1200, 630),
    "archive/encyclopedia.html": ("https://westonrosch.com/archive/encyclopedia", "/og/archive-encyclopedia.png", 1200, 630),
    "archive/engineering.html": ("https://westonrosch.com/archive/engineering", "/og/archive-engineering.png", 1200, 630),
    "archive/guide.html": ("https://westonrosch.com/archive/guide", "/og/archive-guide.png", 1200, 630),
    "archive/images.html": ("https://westonrosch.com/archive/images", "/og/archive-images.png", 1200, 630),
    "archive/index.html": ("https://westonrosch.com/archive/", "/og/archive.png", 1200, 630),
    "archive/library.html": ("https://westonrosch.com/archive/library", "/og/archive-library.png", 1200, 630),
    "archive/proposal.html": ("https://westonrosch.com/archive/proposal", "/og/archive-proposal.png", 1200, 630),
    "archive/vocabulary.html": ("https://westonrosch.com/archive/vocabulary", "/og/archive-vocabulary.png", 1200, 630),
    "chat/index.html": ("https://chat.westonrosch.com/", "/og/chat.png", 1200, 630),
    "experiments/index.html": ("https://westonrosch.com/experiments/", "/og/experiments.png", 1200, 630),
    "hunger-games/index.html": ("https://westonrosch.com/hunger-games/", "/og/hunger-games.png", 1200, 630),
    "index.html": ("https://westonrosch.com/", "/og/home.png", 1200, 630),
    "projects/centauri-academy/index.html": ("https://westonrosch.com/projects/centauri-academy/", "/og/centauri-academy-home.png", 1200, 630),
    "projects/centauri-bloom/index.html": ("https://westonrosch.com/projects/centauri-bloom/", "/og/centauri-bloom-project.png", 1200, 630),
    "projects/centauri-bloom/legacy/index.html": ("https://westonrosch.com/projects/centauri-bloom/legacy/", "/og/centauri-bloom-history.png", 1200, 630),
    "projects/centauri-bloom/training/index.html": ("https://westonrosch.com/projects/centauri-bloom/training/", "/og/centauri-bloom-training.png", 1200, 630),
    "projects/index.html": ("https://westonrosch.com/projects/", "/og/projects.png", 1200, 630),
    "projects/lunar-atlas/index.html": ("https://westonrosch.com/projects/lunar-atlas/", "/og/lunar-atlas.png", 1200, 630),
    "projects/lunar-atlas/photos/index.html": ("https://westonrosch.com/projects/lunar-atlas/photos/", "/og/lunar-atlas-photos.png", 1200, 630),
    "projects/lunar-atlas/roadmap/index.html": ("https://westonrosch.com/projects/lunar-atlas/roadmap/", "/og/lunar-atlas-roadmap.png", 1200, 630),
    "projects/lunar-atlas/slides/index.html": ("https://westonrosch.com/projects/lunar-atlas/slides/", "/og/lunar-atlas-slides.png", 1200, 630),
    "projects/wall-e/index.html": ("https://westonrosch.com/projects/wall-e/", "/og/wall-e.png", 1200, 630),
    "projects/wall-e/wiring/index.html": ("https://westonrosch.com/projects/wall-e/wiring/", "/og/wall-e-wiring.png", 1200, 630),
    "vault/index.html": ("https://westonrosch.com/vault/", "/og/vault.png", 1200, 630),
    "vault/week-1/index.html": ("https://westonrosch.com/vault/week-1/", "/og/vault-week-1.png", 1200, 630),
    "vault/week-2/index.html": ("https://westonrosch.com/vault/week-2/", "/og/vault-week-2.png", 1200, 630),
    "vault/week-3/index.html": ("https://westonrosch.com/vault/week-3/", "/og/vault-week-3.png", 1200, 630),
    "vault/week-4/index.html": ("https://westonrosch.com/vault/week-4/", "/og/vault-week-4.png", 1200, 630),
    "vault/week-5/index.html": ("https://westonrosch.com/vault/week-5/", "/vault/img/vault-5-bloom-text.png", 1200, 630),
    "vault/week-6/index.html": ("https://westonrosch.com/vault/week-6/", "/vault/img/vault-6-cornucopia.jpg", 1536, 960),
    "vault/week-7/index.html": ("https://westonrosch.com/vault/week-7/", "/vault/img/vault-7-linux.png", 1440, 900),
    "writing/ai-and-the-future-of-humanity/index.html": ("https://westonrosch.com/writing/ai-and-the-future-of-humanity/", "/og/ai-and-the-future-of-humanity.png", 1200, 630),
    "writing/index.html": ("https://westonrosch.com/writing/", "/og/writing.png", 1200, 630),
    "writing/poetry/index.html": ("https://westonrosch.com/writing/poetry/", "/og/poetry.png", 1200, 630),
}
EXTRA_PUBLIC = {
    "https://westonrosch.com/projects/centauri-bloom/legacy/",
    "https://chat.westonrosch.com/",
}


def meta(html: str, key: str) -> list[str]:
    head = html.split("</head>", 1)[0]
    return re.findall(rf'(?:property|name)="{re.escape(key)}"\s+content="([^"]*)"', head)


def image_info(data: bytes) -> tuple[str, int, int]:
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        assert data[12:16] == b"IHDR"
        return "image/png", int.from_bytes(data[16:20], "big"), int.from_bytes(data[20:24], "big")
    if data[:2] == b"\xff\xd8":
        # JPEG image dimensions are carried in the SOF segment, not file metadata.
        i = 2
        while i + 3 < len(data):
            assert data[i] == 0xFF
            while i < len(data) and data[i] == 0xFF:
                i += 1
            marker = data[i]
            i += 1
            if marker in (0xD8, 0xD9, 0x01) or 0xD0 <= marker <= 0xD7:
                continue
            size = int.from_bytes(data[i:i+2], "big")
            assert size >= 2 and i + size <= len(data)
            if marker in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
                return "image/jpeg", int.from_bytes(data[i+5:i+7], "big"), int.from_bytes(data[i+3:i+5], "big")
            i += size
    raise AssertionError("Unsupported or invalid share image")


class ShareImageTests(unittest.TestCase):
    def test_all_sitemap_html_and_intentional_public_extras_are_covered(self):
        sitemap = ET.parse(ROOT / "sitemap.xml")
        urls = {v.text for v in sitemap.findall(".//{http://www.sitemaps.org/schemas/sitemap/0.9}loc")
                if v.text and not v.text.endswith(".pdf")}
        self.assertEqual({row[0] for row in PUBLIC_PAGES.values()}, urls | EXTRA_PUBLIC)

    def test_each_public_page_has_unique_absolute_share_metadata(self):
        seen = {"images": set(), "bytes": set(), "og:title": set(), "og:description": set(),
                "twitter:title": set(), "twitter:description": set()}
        for rel, (canonical, image, width, height) in PUBLIC_PAGES.items():
            html = (ROOT / rel).read_text(encoding="utf-8")
            head = html.split("</head>", 1)[0]
            self.assertEqual(re.findall(r'<link\s+rel="canonical"\s+href="([^"]+)"', head), [canonical], rel)
            self.assertEqual(meta(html, "og:url"), [canonical], rel)
            self.assertEqual(meta(html, "og:image"), [SITE_ORIGIN + image], rel)
            self.assertEqual(meta(html, "twitter:image"), [SITE_ORIGIN + image], rel)
            self.assertEqual(meta(html, "og:image:width"), [str(width)], rel)
            self.assertEqual(meta(html, "og:image:height"), [str(height)], rel)
            self.assertEqual(meta(html, "twitter:card"), ["summary_large_image"], rel)
            self.assertGreater(len(meta(html, "og:image:alt")[0].strip()), 8, rel)
            self.assertEqual(meta(html, "og:image:alt"), meta(html, "twitter:image:alt"), rel)
            for key in ("og:title", "og:description", "twitter:title", "twitter:description"):
                values = meta(html, key)
                self.assertEqual(len(values), 1, (rel, key))
                self.assertGreater(len(values[0].strip()), 8, (rel, key))
                self.assertNotIn(values[0], seen[key], (rel, key))
                seen[key].add(values[0])
            self.assertNotIn(image, seen["images"], rel)
            seen["images"].add(image)
            data = (ROOT / image.lstrip("/")).read_bytes()
            digest = hashlib.sha256(data).hexdigest()
            self.assertNotIn(digest, seen["bytes"], (rel, "identical social image contents"))
            seen["bytes"].add(digest)
            mime, w, h = image_info(data)
            self.assertEqual((w, h), (width, height), rel)
            self.assertEqual(meta(html, "og:image:type"), [mime], rel)
            self.assertGreaterEqual(w, 600, rel)
            self.assertGreaterEqual(h, 315, rel)
            self.assertTrue(1.55 <= w / h <= 2.05, rel)

    def test_chat_canonical_stays_on_the_chat_subdomain(self):
        html = (ROOT / "chat/index.html").read_text(encoding="utf-8")
        self.assertIn('<link rel="canonical" href="https://chat.westonrosch.com/">', html)
        self.assertEqual(meta(html, "og:url"), ["https://chat.westonrosch.com/"])
        self.assertEqual(meta(html, "og:image"), [SITE_ORIGIN + "/og/chat.png"])

    def test_archive_sync_emits_per_page_share_tags(self):
        brief = share_head("brief.html")
        landing = share_head("index.html")
        unknown = share_head("future-exhibit.html")
        self.assertIn("https://westonrosch.com/og/archive-brief.png", brief)
        self.assertIn("https://westonrosch.com/og/archive.png", landing)
        self.assertIn('twitter:image:alt', brief)
        self.assertNotEqual(brief, landing)
        self.assertIn("https://westonrosch.com/og/archive.png", unknown)
        self.assertIn("image/png", brief)
        self.assertIn("1200", brief)
        self.assertIn("630", brief)


if __name__ == "__main__":
    unittest.main()
