"""Seed Redpen's notes for the screenshots (run through lib.sh's `notes`).

  notes.py files-review          write the files review of the demo repo (before Redpen first opens)
  notes.py reply <set>           replace the notes of the open reply's draft; <set> is
                                 all (the hero) or none (an empty draft)

A reply draft is keyed by the agent's session file and reply id, so Redpen must have written
it once: the capture script marks a block first, then this replaces the draft's notes.
Press `r` in Redpen afterwards to read the draft again.
"""
import glob
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
DEMO = os.environ.get("DEMO", "/tmp/redpen-demo")
HOME = os.environ["HERDR_APP_HOME"]
DATA = os.path.join(HOME, "data", "redpen")


def fnv(key):
    h = 0xCBF29CE484222325
    for b in key.encode():
        h ^= b
        h = (h * 0x100000001B3) & 0xFFFFFFFFFFFFFFFF
    return f"{h:016x}.json"


def files_review():
    root = os.path.realpath(os.path.join(DEMO, "lumen"))
    review = json.load(open(os.path.join(HERE, "fixtures", "files-review.json")))
    review["root"] = root
    path = os.path.join(DATA, "reviews", fnv(root))
    os.makedirs(os.path.dirname(path), exist_ok=True)
    json.dump(review, open(path, "w"))
    print("  review", path)


def reply(which):
    drafts = sorted(glob.glob(os.path.join(DATA, "drafts", "*.json")), key=os.path.getmtime)
    if not drafts:
        sys.exit("no reply draft yet: mark something in the reply first")
    path = drafts[-1]
    draft = json.load(open(path))
    full = json.load(open(os.path.join(HERE, "fixtures", "reply-notes.json")))
    if which == "all":
        draft["value"] = full
    elif which == "none":
        draft["value"] = {"notes": [], "overall": ""}
    else:
        sys.exit(f"unknown set {which}")
    json.dump(draft, open(path, "w"))
    print("  draft", which)


if __name__ == "__main__":
    if sys.argv[1:2] == ["files-review"]:
        files_review()
    elif sys.argv[1:2] == ["reply"]:
        reply(sys.argv[2])
    else:
        sys.exit(__doc__)
