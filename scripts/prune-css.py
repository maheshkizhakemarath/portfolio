#!/usr/bin/env python3
"""List (or remove) CSS rules whose class names appear nowhere in the site's HTML, JS or data.

  python3 scripts/prune-css.py assets/css/styles.css            # report only
  python3 scripts/prune-css.py assets/css/styles.css --write    # rewrite the file without the dead rules

A rule is dead when ANY class in its selector is never mentioned in index.html, case-studies/*.html,
assets/js/*.js or data/site.json. Check the report by eye and run `node tests/visual.js` around --write:
class names that JS builds by joining strings can look unused when they are not.
"""
import re, sys, glob, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
corpus = ""
for pat in ["index.html", "case-studies/*.html", "assets/js/*.js", "assets/js/vendor/nuance-sdk.js", "data/site.json"]:
    for f in glob.glob(os.path.join(ROOT, pat)):
        corpus += open(f, errors="ignore").read() + "\n"
# classes that CSS files set on things via :is()/:not() etc. don't count; only markup and script do

def used(name):
    if name in corpus:
        return True
    # BEM modifiers are usually built in JS ("chat-msg--" + role): alive if the base and the modifier word both appear
    if "--" in name:
        base, mod = name.split("--", 1)
        return base in corpus and ("'" + mod + "'" in corpus or '"' + mod + '"' in corpus or "--" + mod[:3] in corpus or mod in corpus)
    return False

def split_blocks(css):
    """Yield (prelude, body, start, end) for each top-level block, plus raw text between them."""
    i, n, out = 0, len(css), []
    while i < n:
        j = css.find("{", i)
        if j == -1:
            out.append(("raw", css[i:])); break
        # skip comments in the prelude when finding the opening brace
        pre = css[i:j]
        depth, k = 1, j + 1
        while k < n and depth:
            c = css[k]
            if css.startswith("/*", k):
                k = css.find("*/", k) + 2; continue
            if c == "{": depth += 1
            elif c == "}": depth -= 1
            k += 1
        out.append(("block", pre, css[j + 1:k - 1]))
        i = k
    return out

removed = []
def prune(css, depth=0):
    parts, res = split_blocks(css), []
    for part in parts:
        if part[0] == "raw":
            res.append(part[1]); continue
        _, pre, body = part
        head = pre.strip().split("*/")[-1].strip()
        if head.startswith("@media") or head.startswith("@supports") or head.startswith("@layer"):
            inner = prune(body, depth + 1)
            if inner.strip():
                res.append(pre + "{" + inner + "}")
            else:
                removed.append(head + " { (empty) }")
            continue
        if head.startswith("@"):
            res.append(pre + "{" + body + "}"); continue            # @font-face, @keyframes, ...
        sels = [s.strip() for s in head.split(",") if s.strip()]
        keep = []
        for s in sels:
            classes = re.findall(r"\.([A-Za-z_][\w-]*)", re.sub(r"\[[^\]]*\]", "", s))
            if all(used(c) for c in classes):
                keep.append(s)
        if keep and len(keep) == len(sels):
            res.append(pre + "{" + body + "}")                       # untouched: keep the original formatting
        elif keep:
            comment = re.match(r"\s*(/\*.*?\*/\s*)*", pre, re.S).group(0)
            res.append(comment + ",\n".join(keep) + " {" + body + "}")
            removed.append("  (part) " + ", ".join(s for s in sels if s not in keep))
        else:
            removed.append(head.replace("\n", " "))
    return "".join(res)

path = sys.argv[1]
src = open(path).read()
new = prune(src)
print(f"{path}: {len(src.splitlines())} -> {len(new.splitlines())} lines; {len(removed)} rules removed")
for r in removed:
    print("  -", r[:150])
if "--write" in sys.argv:
    open(path, "w").write(re.sub(r"\n{3,}", "\n\n", new))
    print("written")
