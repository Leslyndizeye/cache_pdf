import re, pathlib

patterns = {
    "UPI": r"\b[1-5] ?/ ?\d{1,2} ?/ ?\d{1,2} ?/ ?\d{1,2} ?/ ?\d{1,6}\b",
    "ORG": r"\b\d{5,6}[A-Z]? ?/ ?\d{4} ?/ ?ORG\b",
}

for f in pathlib.Path("out").glob("*.txt"):
    text = f.read_text(encoding="utf-8")
    for name, rx in patterns.items():
        print(f.name, name, re.findall(rx, text))