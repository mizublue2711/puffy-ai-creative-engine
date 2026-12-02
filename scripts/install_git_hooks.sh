#!/usr/bin/env bash

set -e

HOOK_CONTENT='#!/usr/bin/env bash

set -e

python3 scripts/generate_repo_tree.py --pre-commit
'

mkdir -p .git/hooks .husky
printf "%s" "$HOOK_CONTENT" > .git/hooks/pre-commit
chmod +x .git/hooks/pre-commit

# This repository uses core.hooksPath=.husky/_, so keep the active Husky
# pre-commit hook and preserve the staged-secret audit.
if [ -f .husky/pre-commit ] && grep -q "secret-audit" .husky/pre-commit; then
    cat > .husky/pre-commit <<'EOF'
#!/usr/bin/env bash

set -e

./scripts/secret-audit.sh --staged
python3 scripts/generate_repo_tree.py --pre-commit
EOF
else
    printf "%s" "$HOOK_CONTENT" > .husky/pre-commit
fi
chmod +x .husky/pre-commit

echo "Đang cài đặt Git Pre-Commit Gatekeeper Hook..."
echo "✓ Đã cài đặt xong hook tại .git/hooks/pre-commit."
echo "✓ Đã cài đặt xong hook Husky tại .husky/pre-commit."
