Precono case-study fixture
==========================

This small multi-language fixture is used by case-study-benchmark.mjs.

Files:
- src/app.py          Python file with an unused import (ruff F401 safe fix)
- src/other.py        Python file with an undefined name (ruff F821, no fix)
- src/typed.py        Python file with a mypy return-value error
- src/widget.c        C file with an unused-variable warning (clang)
- rust/Cargo.toml     Minimal Rust crate (no dependencies)
- rust/src/main.rs    Rust file with an unused-variable warning (rustc)
- .precono/config.json  Named checks shared by precono run/fix --verify

The benchmark copies this fixture to a temporary directory before running
ruff, mypy, clang and cargo, so the source files in this directory are never
modified.
