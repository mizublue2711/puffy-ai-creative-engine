#!/usr/bin/env python3

"""
Generate the canonical repository tree and enforce the staged-file whitelist.
"""

import json
import subprocess
import sys
from pathlib import Path


ROOT_DIR = Path(__file__).resolve().parent.parent

ALLOWED_ROOT_DIRS = {
    ".agent",
    ".git",
    ".github",
    ".husky",
    ".gemini",
    "assets",
    "assets_raw",
    "config",
    "docs",
    "engine",
    "node_modules",
    "pipelines",
    "public",
    "scripts",
    "shared_assets",
    "tasks",
    "test_artifacts",
    "webapp",
    "out",
}

ALLOWED_ROOT_FILES = {
    ".DS_Store",
    ".env",
    ".gitattributes",
    ".gitignore",
    "AGENT.md",
    "AGENT.md",
    "README.md",
    "STATE.json",
    "TREE.txt",
    "auth_cookies.json",
    "package.json",
    "package-lock.json",
    "tsconfig.json",
    "ui-rules.md",
    "banner_task.schema.json",
    "wrangler.toml",
    "wrangler.jsonc",
}

IGNORED_TREE_ITEMS = {
    ".git",
    ".secrets",
    ".env",
    "node_modules",
    "dist",
    "out",
    ".cache",
    ".DS_Store",
    "__pycache__",
    ".vite",
    ".shadow_cache",
}


def check_staged_whitelist() -> bool:
    """Reject staged paths outside the canonical root whitelist."""
    try:
        result = subprocess.run(
            ["git", "diff", "--cached", "--name-only", "--diff-filter=ACMR"],
            cwd=ROOT_DIR,
            capture_output=True,
            text=True,
            check=True,
        )
        staged_files = [
            line.strip() for line in result.stdout.splitlines() if line.strip()
        ]
    except (subprocess.SubprocessError, OSError) as error:
        print(f"WARNING: Unable to inspect staged files: {error}")
        return False

    violations = []
    for file_path in staged_files:
        parts = Path(file_path).parts
        if not parts:
            continue

        top_level = parts[0]
        if len(parts) == 1:
            if top_level not in ALLOWED_ROOT_FILES:
                violations.append(f"Unapproved root file: '{top_level}'")
        elif top_level not in ALLOWED_ROOT_DIRS:
            violations.append(
                f"Unapproved root directory: '{top_level}/' (file: {file_path})"
            )

    if violations:
        print("\n" + "=" * 70)
        print(
            "🚨 [COMMIT BỊ CHẶN ĐỨNG]: "
            "AI Worker đã vi phạm quy định cấu trúc!"
        )
        print("=" * 70)
        for violation in violations:
            print(f"  ❌ {violation}")
        print(
            "\nQuy định: Tuyệt đối không tạo thư mục tạm "
            "(temp/, test_run/, my_script.py...) bừa bãi."
        )
        print(
            "Hãy dọn dẹp các file rác hoặc di chuyển vào "
            "đúng thư mục hợp lệ trước khi commit."
        )
        print("=" * 70 + "\n")
        return False

    return True


def validate_state_json() -> bool:
    """Require STATE.json to exist and contain valid JSON."""
    state_file = ROOT_DIR / "STATE.json"
    if not state_file.exists():
        print("🚨 [COMMIT BỊ CHẶN ĐỨNG]: Thiếu file bắt buộc 'STATE.json'!")
        return False

    try:
        with state_file.open("r", encoding="utf-8") as file:
            json.load(file)
    except (json.JSONDecodeError, OSError) as error:
        print(
            "🚨 [COMMIT BỊ CHẶN ĐỨNG]: "
            f"File 'STATE.json' bị lỗi cú pháp JSON: {error}"
        )
        return False

    return True


def generate_tree_text() -> None:
    """Generate the canonical project household registry."""
    lines = [
        "# ==============================================================================",
        "# SỔ HỘ KHẨU DỰ ÁN (CANONICAL PROJECT REPO TREE)",
        "# File này được sinh tự động bởi scripts/generate_repo_tree.py",
        "# Mọi file/folder được phép tồn tại đều phải có tên trong sổ hộ khẩu này.",
        "# ==============================================================================",
        "",
    ]

    def walk_dir(current_dir: Path, prefix: str = "") -> None:
        try:
            entries = sorted(
                [
                    entry
                    for entry in current_dir.iterdir()
                    if entry.name not in IGNORED_TREE_ITEMS
                ],
                key=lambda entry: (not entry.is_dir(), entry.name.lower()),
            )
        except PermissionError:
            return

        for index, entry in enumerate(entries):
            is_last = index == len(entries) - 1
            connector = "└── " if is_last else "├── "
            child_prefix = prefix + ("    " if is_last else "│   ")

            if entry.is_dir():
                lines.append(f"{prefix}{connector}{entry.name}/")
                walk_dir(entry, child_prefix)
            else:
                lines.append(f"{prefix}{connector}{entry.name}")

    walk_dir(ROOT_DIR)

    tree_file = ROOT_DIR / "TREE.txt"
    tree_file.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(
        "✓ Đã cập nhật thành công sổ hộ khẩu: "
        f"{tree_file.relative_to(ROOT_DIR)}"
    )


def main() -> None:
    is_pre_commit = "--pre-commit" in sys.argv

    if is_pre_commit:
        if not check_staged_whitelist():
            sys.exit(1)
        if not validate_state_json():
            sys.exit(1)

        generate_tree_text()
        subprocess.run(
            ["git", "add", "--", "TREE.txt"],
            cwd=ROOT_DIR,
            check=False,
        )
        sys.exit(0)

    generate_tree_text()


if __name__ == "__main__":
    main()
