#!/usr/bin/env python3
"""Cache-busting made automatic: sets every local  ?v=...  in the HTML pages to a short hash of that file's contents.

    python3 scripts/stamp-assets.py          # run before committing; prints what changed

Browsers keep old CSS/JS unless the URL changes. Instead of bumping ?v=NN by hand (and forgetting), this
rewrites each one to the first 8 characters of the file's md5, so it changes exactly when the file does.
"""
import hashlib, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGES = ["index.html", "case-studies/view.html"]
PATTERN = re.compile(r'((?:src|href)=")([^"?#]+)\?v=[^"]*(")')

changed = 0
for page in PAGES:
    path = os.path.join(ROOT, page)
    base = os.path.dirname(path)
    text = open(path).read()

    def stamp(m):
        ref = m.group(2)
        if ref.startswith(("http:", "https:", "//")):
            return m.group(0)
        target = os.path.normpath(os.path.join(base, ref))
        if not os.path.exists(target):
            print(f"  ! {page}: {ref} not found")
            return m.group(0)
        digest = hashlib.md5(open(target, "rb").read()).hexdigest()[:8]
        return f"{m.group(1)}{ref}?v={digest}{m.group(3)}"

    new = PATTERN.sub(stamp, text)
    if new != text:
        open(path, "w").write(new)
        n = sum(1 for a, b in zip(PATTERN.findall(text), PATTERN.findall(new)) if a != b)
        print(f"{page}: updated {len(PATTERN.findall(new))} references")
        changed += 1
print("done" if changed else "all versions already current")
