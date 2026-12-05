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
    doc = doc.split("\nEXAMPLES (verified")[0]   # the app shows examples in their own card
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
    ("qref", "Quick reference · imports & methods", HERE / "src/docs/quick_ref.md"),
    ("m1", "Module 1 · Core syntax", PREP / "python_basics/01_core_syntax/LESSON.md"),
    ("m2", "Module 2 · Interview toolkit", PREP / "python_basics/02_interview_toolkit/LESSON.md"),
    ("m3", "Module 3 · Classes, errors, tests, concurrency", PREP / "python_basics/03_classes_errors_tests_concurrency/LESSON.md"),
    ("intel", "Interview intel", PREP / "INTERVIEW_INTEL.md"),
    ("v2", "V2 · Product decomposition playbook", HERE / "src/docs/v2_framework.md"),
    ("dpx", "DP extras · LCS, edit distance, stutters", HERE / "src/docs/dp_extras.md"),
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

# ---------------------------------------------------------------- module drills
# Problem (signature + docstring + header comments) comes from the starter file;
# the code comes from the reference solution. Starter files may contain practice
# code, so function bodies are reduced to "..." unless identical to the solution
# (a provided helper).
_HDR_RE = re.compile(r"^#\s*(?:Exercise\s+)?(\d+)[.:]?\s*(?:\(([^)]+)\))?\s*:?\s*(.*)$")
_DASH_RE = re.compile(r"^#\s*-{5,}\s*$")


def _node_start(node):
    return min([node.lineno] + [d.lineno for d in getattr(node, "decorator_list", [])])


def _stub_func(lines, node):
    start = _node_start(node)
    body0 = node.body[0]
    has_doc = isinstance(body0, ast.Expr) and isinstance(getattr(body0, "value", None), ast.Constant) \
        and isinstance(body0.value.value, str)
    end = body0.end_lineno if has_doc else body0.lineno - 1
    head = lines[start - 1:end]
    indent = " " * (node.col_offset + 4)
    return "\n".join(head + [indent + "..."])


def _stub_class(lines, node):
    start = _node_start(node)
    body = node.body
    has_doc = body and isinstance(body[0], ast.Expr) and isinstance(getattr(body[0], "value", None), ast.Constant)
    end = body[0].end_lineno if has_doc else body[0].lineno - 1
    out = lines[start - 1:end]
    added = False
    for item in body[1 if has_doc else 0:]:
        if isinstance(item, (ast.FunctionDef, ast.AsyncFunctionDef)):
            out += [""] + _stub_func(lines, item).split("\n")
            added = True
        elif isinstance(item, (ast.Assign, ast.AnnAssign)):
            out += lines[item.lineno - 1:item.end_lineno]
            added = True
    if not added:
        out.append(" " * (node.col_offset + 4) + "...")
    return "\n".join(out)


def _with_comments(lines, node):
    """Solution source for a node, plus the comment lines right above it (complexity notes)."""
    start = _node_start(node)
    k = start - 1
    while k - 1 >= 0 and lines[k - 1].startswith("#"):
        k -= 1
    block = [l for l in lines[k:start - 1] if not _DASH_RE.match(l) and not re.match(r"^#\s*Exercise\s+\d+", l)]
    return "\n".join(block + lines[start - 1:node.end_lineno])


def _defs(tree):
    return [n for n in tree.body if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef))]


def drills_from(module, starter_path, solution_path):
    src, sol = read(starter_path), read(solution_path)
    lines, sol_lines = src.splitlines(), sol.splitlines()
    tree, sol_tree = ast.parse(src), ast.parse(sol)
    sol_nodes = {n.name: n for n in _defs(sol_tree)}

    # header blocks: "# ----" / "# N. (level) title" or "# Exercise N (level): title" / comments / "# ----"
    headers = []  # (line_index_of_title, num, level, title, prompt_text)
    i = 0
    while i < len(lines):
        if _DASH_RE.match(lines[i]) and i + 1 < len(lines) and _HDR_RE.match(lines[i + 1]):
            m = _HDR_RE.match(lines[i + 1])
            j, body = i + 2, []
            while j < len(lines) and not _DASH_RE.match(lines[j]) and lines[j].startswith("#"):
                body.append(re.sub(r"^# ?", "", lines[j]))
                j += 1
            headers.append((i + 1, int(m.group(1)), m.group(2) or "", m.group(3).strip(), "\n".join(body).strip("\n")))
            i = j
        i += 1

    groups = []
    if headers:
        bounds = [h[0] for h in headers] + [len(lines) + 1]
        for h, nxt in zip(headers, bounds[1:]):
            nodes = [n for n in _defs(tree) if h[0] < n.lineno < nxt]
            groups.append((h, nodes))
    else:
        for k, n in enumerate(_defs(tree), 1):
            groups.append(((n.lineno, k, "", n.name, ""), [n]))

    out = []
    for (line, num, level, title, prompt), nodes in groups:
        nodes = [n for n in nodes if n.name in sol_nodes]     # skip practice-only additions
        if not nodes:
            continue
        starter_parts, sol_parts = [], []
        for n in nodes:
            sol_src = ast.get_source_segment(sol, sol_nodes[n.name])
            if ast.dump(n) == ast.dump(sol_nodes[n.name]):                # identical code (comments aside)
                starter_parts.append(ast.get_source_segment(src, n))       # provided helper
            elif isinstance(n, ast.ClassDef):
                starter_parts.append(_stub_class(lines, n))
            else:
                starter_parts.append(_stub_func(lines, n))
            sol_parts.append(_with_comments(sol_lines, sol_nodes[n.name]))
        first_doc = ast.get_docstring(nodes[0]) or ""
        out.append({
            "id": f"{module}-{num}",
            "module": module,
            "num": num,
            "level": level,
            "title": title,
            "names": [n.name for n in nodes],
            "sub": first_doc.split("\n")[0].strip(),
            "prompt": prompt,
            "starter": "\n\n\n".join(starter_parts),
            "solution": "\n\n\n".join(sol_parts),
        })
    return out


PB = PREP / "python_basics"
drill_files = [
    ("m1", "01_core_syntax", ["ex01_strings.py", "ex01_collections.py", "ex01_functions.py"]),
    ("m2", "02_interview_toolkit", ["ex_collections.py", "ex_heaps_sorting.py", "ex_patterns.py", "ex_dp.py"]),
    ("m3", "03_classes_errors_tests_concurrency", ["classes_errors.py", "concurrency.py"]),
]
drills = []
for module, folder, files in drill_files:
    m1_counter = 0
    for f in files:
        got = drills_from(module, PB / folder / f, PB / "solutions" / folder / f)
        if module == "m1":                       # module 1 has no numbered headers: number across files
            for d in got:
                m1_counter += 1
                d["num"] = m1_counter
                d["id"] = f"m1-{m1_counter}"
                d["file"] = f
        drills += got

# module 3 exercise 12: write the tests yourself
_td_doc, _ = split_module(read(PB / "03_classes_errors_tests_concurrency/test_durations.py"))
drills.append({
    "id": "m3-12", "module": "m3", "num": 12, "level": "medium",
    "title": "Write the tests for format_duration", "names": ["test_durations"],
    "sub": "The function works. Write tests that would catch someone breaking it.",
    "prompt": _td_doc,
    "starter": strip_doc(read(PB / "03_classes_errors_tests_concurrency/durations.py")),
    "solution": strip_doc(read(PB / "solutions/03_classes_errors_tests_concurrency/test_durations.py")),
})
drills.sort(key=lambda d: (d["module"], d["num"]))

content = {
    "docs": [{"id": i, "title": t, "md": re.sub(r"[Cc]heat sheet", lambda m: "Quick reference" if m.group()[0] == "C" else "quick reference", fix_examples(read(p)))} for i, t, p in docs],
    "exercises": exercises,
    "extra": extra,
    "drills": drills,
}
payload = scrub(json.dumps(content, ensure_ascii=False))
leftover = re.findall(RULES["leftover_regex"], payload, flags=re.I) if RULES else []
if leftover:
    sys.exit(f"scrubbed word still present ({len(leftover)}x), extend private/scrub.json")
out = HERE / "data/content.js"
out.write_text("window.CONTENT = " + payload + ";\n")
print(f"wrote {out} ({out.stat().st_size // 1024} KB)")
