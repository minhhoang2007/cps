"""End-to-end check of a running CPS server: compile, run, time limit, crashes, sanitizer, files.

    python tests/smoke.py                       # server at http://127.0.0.1:7777
    python tests/smoke.py http://127.0.0.1:7777
    python tests/smoke.py --all                 # run everything once per installed compiler

Exits with status 1 if anything fails. CI runs it on Windows, macOS and Linux.
"""
import json
import sys
import time
import urllib.request

ARGS = [a for a in sys.argv[1:] if not a.startswith("--")]
BASE = (ARGS[0] if ARGS else "http://127.0.0.1:7777").rstrip("/")
HEAD = "#include <bits/stdc++.h>\nusing namespace std;\n"
failures = []


def post(path, body):
    req = urllib.request.Request(BASE + path, data=json.dumps(body).encode(), method="POST")
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read().decode("utf-8")


def run(code, inputs=("",), sanitize=False, tl=2.0):
    tests = [{"id": f"t{i}", "input": x} for i, x in enumerate(inputs)]
    lines = post("/api/run", {"path": "smoke.cpp", "code": code, "tl": tl, "sanitize": sanitize, "tests": tests})
    events = [json.loads(x) for x in lines.splitlines() if x.strip()]
    comp = next(e for e in events if e["type"] == "compile")
    results = [e for e in events if e["type"] == "test"]
    if not results:  # didn't compile: give the checks something to look at
        results = [{"verdict": "CE", "stdout": "", "stderr": "", "mem": 0} for _ in tests]
    return comp, results


prefix = ""


def check(name, cond, detail=""):
    print(("ok    " if cond else "FAIL  ") + name + ("" if cond else f"\n      {detail}"), flush=True)
    if not cond:
        failures.append(prefix + name)


def wait_ready():
    for _ in range(120):
        try:
            with urllib.request.urlopen(BASE + "/api/info", timeout=2) as r:
                return json.loads(r.read())
        except Exception:
            time.sleep(1)
    sys.exit("server did not start")


info = wait_ready()
print("compiler:", info.get("compiler"), "| platform:", info.get("platform"))
check("compiler found", bool(info.get("compiler")), info)

def suite():
    c, t = run(HEAD + "int main(){ long long a,b; cin>>a>>b; cout<<a+b<<'\\n'; }", ["2 3\n", "1000000000000 1\n"])
    check("compiles", c["ok"], c.get("log"))
    check("runs every test", [x["stdout"].strip() for x in t] == ["5", "1000000000001"], t)
    check("verdict OK", all(x["verdict"] == "OK" for x in t), t)
    check("memory is reported", all(x["mem"] > 0 for x in t), t)

    c, t = run(HEAD + '#ifdef LOCAL\n#include "debug.h"\n#endif\n'
               "int main(){ vector<int> v={1,2,3}; map<int,string> m={{1,\"a\"}}; dbg(v, m); cout<<\"done\"; }")
    check("dbg prints to stderr", c["ok"] and "v = {1, 2, 3}" in t[0]["stderr"] and t[0]["stdout"] == "done",
          (c.get("log"), t))

    c, t = run(HEAD + "int small = 1; int main(){ int near = 2, far = 3; cout << min(small, max(near, far)); }")
    check("min/max/small/near/far are not macros", c["ok"] and t[0]["stdout"] == "1", (c.get("log"), t))

    c, t = run(HEAD + '// tiếng Việt in a comment\nint main(){ cout << "xin chào ✓"; }')
    check("UTF-8 source and output", c["ok"] and t[0]["stdout"] == "xin chào ✓", (c.get("log"), t))

    c, _ = run(HEAD + "int main(){ int x = ; }")
    check("compile error is reported", not c["ok"] and "smoke.cpp:" in c["log"], c)

    c, t = run(HEAD + "int f(int n){ return n ? f(n-1)+1 : 0; } int main(){ cout << f(1000000); }")
    check("deep recursion (256 MB stack)", c["ok"] and t[0]["verdict"] == "OK" and t[0]["stdout"] == "1000000",
          (c.get("log"), t))

    start = time.time()
    c, t = run(HEAD + "int main(){ ios::sync_with_stdio(false); cout << \"before\\n\"; volatile long long x = 0; "
               "while (true) x++; }", tl=1.0)
    took = time.time() - start
    check("infinite loop gives TLE", c["ok"] and t[0]["verdict"] == "TLE", t)
    check("TLE run is stopped quickly", took < 8, f"{took:.1f}s")
    check("output before the time limit is kept", "before" in t[0]["stdout"], t)

    c, t = run(HEAD + "int* p; int main(){ ios::sync_with_stdio(false); cout << \"before\\n\"; *p = 1; "
               "cout << \"after\"; }")
    check("null pointer is a runtime error", c["ok"] and t[0]["verdict"] == "RE", t)
    check("output before the crash is kept", "before" in t[0]["stdout"], t)
    print("      crash detail:", t[0].get("detail"))

    c, t = run(HEAD + "int main(){ int a, b; cin >> a >> b; cout << \"x\"; cout << a / b; }", ["5 0\n"])
    if info.get("platform") == "mac" and t[0]["verdict"] == "OK":
        print("skip  division by zero (ARM processors don't trap on it; Sanitize catches it)")
    else:
        check("division by zero is a runtime error", c["ok"] and t[0]["verdict"] == "RE", t)
    print("      crash detail:", t[0].get("detail"))

    c, t = run(HEAD + "int main(){ vector<int> v(10); cout << \"start\" << endl; throw runtime_error(\"boom\"); }")
    check("uncaught exception is a runtime error", c["ok"] and t[0]["verdict"] == "RE" and "start" in t[0]["stdout"], t)

    # Sanitize: the line number of the bug must show up in stderr.
    code = HEAD + "int main(){\n  int n; cin >> n;\n  int x = INT_MAX;\n  x += n;\n  cout << x;\n}\n"
    c, t = run(code, ["5\n"], sanitize=True)
    check("sanitize: int overflow stops", c["ok"] and t[0]["verdict"] == "RE", (c.get("log"), t))
    check("sanitize: int overflow points at line 6", "smoke.cpp:6" in t[0]["stderr"], t[0]["stderr"])

    code = HEAD + "int main(){\n  int n; cin >> n;\n  vector<int> v(n);\n  for (int i = 0; i <= n; i++) v[i] = i;\n  cout << v[0];\n}\n"
    c, t = run(code, ["5\n"], sanitize=True)
    check("sanitize: vector out of range stops", c["ok"] and t[0]["verdict"] == "RE", (c.get("log"), t))
    check("sanitize: vector out of range points at line 6", "smoke.cpp:6" in t[0]["stderr"], t[0]["stderr"])

    c, t = run(HEAD + "int main(){ int a, b; cin >> a >> b; cout << a + b; }", ["1 2\n"], sanitize=True)
    check("sanitize: correct code still runs", c["ok"] and t[0]["verdict"] == "OK" and t[0]["stdout"] == "3",
          (c.get("log"), t))

    # Files: nested paths, rename, trash.
    name = f"smoke-{time.time_ns()}"
    post("/api/new", {"path": f"{name}/a.cpp"})
    post("/api/save", {"path": f"{name}/a.cpp", "content": "// x\n", "meta": {"tests": [{"input": "1"}], "tl": 3}})
    post("/api/rename", {"from": f"{name}/a.cpp", "to": f"{name}/b/c.cpp"})
    with urllib.request.urlopen(BASE + f"/api/file?path={name}/b/c.cpp") as r:
        f = json.loads(r.read())
    check("files: save, rename into a new folder, keep tests", f["content"] == "// x\n" and f["meta"].get("tl") == 3, f)
    post("/api/delete", {"path": name})
    with urllib.request.urlopen(BASE + "/api/tree") as r:
        tree = json.loads(r.read())["tree"]
    check("files: delete moves to trash", all(n["name"] != name for n in tree), tree)



compilers = info.get("compilers") or []
if "--all" in sys.argv and len(compilers) > 1:
    for comp in compilers:
        post("/api/settings", {"compiler": comp["id"]})
        print(f"\n== {comp['label']}", flush=True)
        prefix = comp["id"] + ": "
        suite()
else:
    prefix = ""
    suite()
print()
if failures:
    print(f"{len(failures)} failed: " + ", ".join(failures))
    sys.exit(1)
print("all passed")
