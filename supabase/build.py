"""Fill supabase/curriculum.json into the tutor function and the website's course data.
Run: python3 supabase/build.py"""
import json, pathlib
root = pathlib.Path(__file__).resolve().parent
cur = json.loads((root / "curriculum.json").read_text())
tmpl = (root / "functions/tutor/index.ts.tmpl").read_text()
(root / "functions/tutor/index.ts").write_text(
    "// GENERATED from index.ts.tmpl + curriculum.json by supabase/build.py — edit those, not this.\n"
    + tmpl.replace("__CURRICULUM__", json.dumps(cur, ensure_ascii=False, indent=1)))
(root.parent / "course-data.js").write_text(
    "/* GENERATED from supabase/curriculum.json by supabase/build.py */\nwindow.CURRICULUM=" + json.dumps(cur, ensure_ascii=False) + ";\n")
print("built", len(cur), "units")
