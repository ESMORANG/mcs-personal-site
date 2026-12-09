#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"

configure_repo() {
  local dir="$1"
  if [ ! -d "$dir/.git" ]; then
    echo "跳过（非 Git 仓库）：$dir"
    return 0
  fi
  if [ ! -f "$dir/.githooks/pre-commit" ]; then
    echo "跳过（缺少 .githooks/pre-commit）：$dir"
    return 0
  fi
  chmod +x "$dir/.githooks/pre-commit"
  [ -f "$dir/scripts/check-staged-secrets.sh" ] && chmod +x "$dir/scripts/check-staged-secrets.sh"
  [ -f "$dir/system/scripts/check-staged-secrets.sh" ] && chmod +x "$dir/system/scripts/check-staged-secrets.sh"
  git -C "$dir" config --local core.hooksPath .githooks
  echo "✅ 已启用提交前密钥扫描 hook ($dir): core.hooksPath=$(git -C "$dir" config --local --get core.hooksPath)"
}

configure_repo "$REPO_ROOT"

if [ "${1:-}" = "--all-repos" ]; then
  PARENT_DIR="$(dirname "$REPO_ROOT")"
  for sibling in My-Knowledge-Library esmorang-agent-hub mcs-personal-site mcs-card-orders; do
    TARGET="$PARENT_DIR/$sibling"
    if [ "$TARGET" != "$REPO_ROOT" ] && [ -d "$TARGET" ]; then
      configure_repo "$TARGET"
    fi
  done
fi

if command -v gitleaks >/dev/null 2>&1; then
  echo "✅ gitleaks 已就绪：$(gitleaks version)"
else
  echo "⚠️ 未检测到 gitleaks，建议运行：brew install gitleaks" >&2
fi
