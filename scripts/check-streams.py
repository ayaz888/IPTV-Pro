#!/usr/bin/env python3
"""Best-effort HLS manifest/first-segment reachability check; not a playback certification."""
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from urllib.parse import urljoin
from urllib.request import Request, urlopen
from urllib.error import URLError, HTTPError

PLAYLIST = Path("src/lib/azerbaijan.m3u")
REPORT = Path("stream-check-report.txt")
TIMEOUT = 8
UA = "AuraPlay-IPTV-stream-check/1.0"

def fetch(url, byte_range=False):
    headers = {"User-Agent": UA}
    if byte_range:
        headers["Range"] = "bytes=0-1023"
    req = Request(url, headers=headers)
    with urlopen(req, timeout=TIMEOUT) as response:
        body = response.read(65536)
        return response.status, response.headers.get("Content-Type", ""), body

def entries():
    lines = PLAYLIST.read_text(encoding="utf-8-sig").splitlines()
    name, url = None, None
    for line in lines:
        line = line.strip()
        if line.startswith("#EXTINF"):
            name = line.rsplit(",", 1)[-1].strip() or "Unnamed channel"
        elif line and not line.startswith("#") and name:
            yield name, line
            name, url = None, None

def check(item):
    name, url = item
    try:
        status, ctype, body = fetch(url)
        text = body.decode("utf-8", errors="replace")
        if status != 200 or "#EXTM3U" not in text[:4096]:
            return f"FAIL | {name} | manifest HTTP {status}; not an HLS playlist"
        first_uri = next((line.strip() for line in text.splitlines()
                          if line.strip() and not line.lstrip().startswith("#")), None)
        if not first_uri:
            return f"WARN | {name} | manifest reachable; no media/variant URI found"
        media_url = urljoin(url, first_uri)
        try:
            media_status, media_type, _ = fetch(media_url, byte_range=True)
            return f"PASS | {name} | manifest HTTP {status}; first media/variant HTTP {media_status}"
        except Exception as exc:
            return f"WARN | {name} | manifest HTTP {status}; first media/variant failed: {type(exc).__name__}"
    except HTTPError as exc:
        return f"FAIL | {name} | manifest HTTP {exc.code}"
    except Exception as exc:
        return f"FAIL | {name} | {type(exc).__name__}: {exc}"

items = list(entries())
results = []
with ThreadPoolExecutor(max_workers=8) as pool:
    futures = [pool.submit(check, item) for item in items]
    for future in as_completed(futures):
        results.append(future.result())
results.sort(key=lambda line: line.split("|", 2)[1].strip().lower())
summary = [
    "AuraPlay IPTV — Azerbaijan playlist endpoint smoke test",
    "This checks public reachability of a manifest and one referenced media/variant URL from GitHub Actions.",
    "It does NOT prove video decoding, audio, regional availability on the user's ISP, or playback on Taube Android TV.",
    f"Channels checked: {len(items)}",
    "",
    *results,
]
REPORT.write_text("\n".join(summary) + "\n", encoding="utf-8")
print("\n".join(summary))
