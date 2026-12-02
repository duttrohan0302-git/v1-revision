"""Build data/content.js from the prep kit.

Run:  python3 build.py /path/to/prep-kit   (or set PREP_DIR)
Then bump CACHE_VERSION in sw.js so phones pick up the new content.
"""
import ast
import json
import os
import pathlib
import re
import sys

HERE = pathlib.Path(__file__).parent
_prep = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("PREP_DIR")
if not _prep:
    sys.exit("usage: python3 build.py /path/to/prep-kit")
PREP = pathlib.Path(_prep).expanduser()

# Words that must never appear in the published app live in a LOCAL, git-ignored
# file (private/scrub.json), so the repo itself never contains them.
_RULES_PATH = HERE / "private/scrub.json"
RULES = json.loads(_RULES_PATH.read_text()) if _RULES_PATH.exists() else None
if RULES is None:
    print("warning: private/scrub.json missing, content is NOT scrubbed")


def scrub(text):
    if not RULES:
        return text
    name = RULES["name_regex"]
    text = re.sub(r"\[([^\]]*)\]\((?:[^)]*?)" + name + r"[^)]*\)", r"\1", text, flags=re.I)  # [txt](url) -> txt
    text = re.sub(r"<?https?://\S*?" + name + r"\S*", "(link removed)", text, flags=re.I)         # bare urls
    for pat, rep in RULES.get("pre_replace", []):
        text = re.sub(pat, rep, text, flags=re.I)
    return re.sub(name, RULES["name_replacement"], text, flags=re.I)


def fix_examples(md):
    for old, new in (RULES or {}).get("doc_replacements", []):
        md = md.replace(old, new)
    return md


def read(p):
    return pathlib.Path(p).read_text()


def split_module(src):
    """Return (docstring, code_without_docstring)."""
    tree = ast.parse(src)
    doc = ast.get_docstring(tree) or ""
    body = tree.body
    if body and isinstance(body[0], ast.Expr) and isinstance(getattr(body[0], "value", None), ast.Constant):
        lines = src.splitlines()
        code = "\n".join(lines[body[0].end_lineno:]).strip("\n")
    else:
        code = src
    return doc, code


def segment(src, name):
    tree = ast.parse(src)
    for node in tree.body:
        if getattr(node, "name", None) == name:
            return ast.get_source_segment(src, node)
    raise KeyError(name)


def strip_doc(src):
    return split_module(src)[1]


docs = [
    ("final", "Final revision", PREP / "FINAL_REVISION.md"),
    ("m1", "Module 1 · Core syntax", PREP / "python_basics/01_core_syntax/LESSON.md"),
    ("m2", "Module 2 · Interview toolkit", PREP / "python_basics/02_interview_toolkit/LESSON.md"),
    ("m3", "Module 3 · Classes, errors, tests, concurrency", PREP / "python_basics/03_classes_errors_tests_concurrency/LESSON.md"),
    ("intel", "Interview intel", PREP / "INTERVIEW_INTEL.md"),
]

exercises = {}

# ex1: the ORIGINAL junior PR (the prep-kit copy has been edited while practising)
ex1 = read(HERE / "src/ex1_junior.py")
doc, code = split_module(ex1)
exercises["ex1"] = {"prompt": doc, "junior": code,
                    "solution": strip_doc(read(PREP / "solutions/ex1_tts_cache.py")),
                    "notes": read(PREP / "solutions/ex1_REVIEW_NOTES.md")}

# ex2: docstring from the file, original stub from src/
doc, _ = split_module(read(PREP / "ex2_fair_scheduler/scheduler.py"))
sol_doc, sol = split_module(read(PREP / "solutions/ex2_scheduler.py"))
exercises["ex2"] = {"prompt": doc, "stub": read(HERE / "src/ex2_stub.py").strip(),
                    "solution": sol, "notes": sol_doc}

simple = {
    "ex3": ("ex3_tts_chunking/chunking.py", "solutions/ex3_chunking.py"),
    "ex4": ("ex4_async_batch/batch.py", "solutions/ex4_batch.py"),
    "ex7": ("ex7_magic_stones/stones.py", "solutions/ex7_stones.py"),
    "ex8": ("ex8_next_number/next_number.py", "solutions/ex8_next_number.py"),
    "ex9": ("ex9_shirt_colors/shirts.py", "solutions/ex9_shirts.py"),
}
for k, (starter, solution) in simple.items():
    doc, stub = split_module(read(PREP / starter))
    sdoc, scode = split_module(read(PREP / solution))
    exercises[k] = {"prompt": doc, "stub": stub, "solution": scode, "notes": sdoc}

# ex5: junior's LCS PR + reference v2
sp = read(PREP / "ex5_spoken_prefix/spoken.py")
doc, _ = split_module(sp)
sdoc, scode = split_module(read(PREP / "solutions/ex5_spoken.py"))
exercises["ex5"] = {"prompt": doc,
                    "junior": segment(sp, "spoken_prefix_junior_original"),
                    "solution": scode, "notes": sdoc}

# ex6: junior class + stub + reference
dub = read(PREP / "ex6_dubbing_review/dubbing.py")
doc, _ = split_module(dub)
sdoc, scode = split_module(read(PREP / "solutions/ex6_dubbing.py"))
exercises["ex6"] = {"prompt": doc,
                    "junior": segment(dub, "DubbingTrackerJunior"),
                    "stub": segment(dub, "DubbingTracker"),
                    "solution": scode, "notes": sdoc}

# module 3 "spot the bug" mini-PR
br = read(PREP / "python_basics/03_classes_errors_tests_concurrency/buggy_review.py")
bdoc, bcode = split_module(br)
extra = {"buggy_review": bcode}

content = {
    "docs": [{"id": i, "title": t, "md": fix_examples(read(p))} for i, t, p in docs],
    "exercises": exercises,
    "extra": extra,
}
payload = scrub(json.dumps(content, ensure_ascii=False))
leftover = re.findall(RULES["leftover_regex"], payload, flags=re.I) if RULES else []
if leftover:
    sys.exit(f"scrubbed word still present ({len(leftover)}x), extend private/scrub.json")
out = HERE / "data/content.js"
out.write_text("window.CONTENT = " + payload + ";\n")
print(f"wrote {out} ({out.stat().st_size // 1024} KB)")
