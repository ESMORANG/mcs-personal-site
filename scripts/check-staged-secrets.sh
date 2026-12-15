#!/bin/sh
# 提交前密钥与敏感文件防泄漏扫描（Mac / Windows Git Bash 通用）
# 仅限确认误报时的单次紧急跳过：SKIP_SECRET_SCAN=1 git commit ...
set -eu

if [ "${SKIP_SECRET_SCAN:-0}" = "1" ]; then
  echo "⚠️ 已通过 SKIP_SECRET_SCAN=1 跳过本次本地密钥扫描（仅限已核实误报；CI 推送后仍会复检）。" >&2
  exit 0
fi

REPO_ROOT=$(git rev-parse --show-toplevel)
cd "$REPO_ROOT"

# 1. 敏感文件名闸门（无论是否安装 gitleaks 均生效）
SENSITIVE_FILES_TMP=$(mktemp "${TMPDIR:-/tmp}/secret-scan-files.XXXXXX")
trap 'rm -f "$SENSITIVE_FILES_TMP"' EXIT HUP INT TERM

git diff --cached --name-only --diff-filter=ACMR --no-renames |
while IFS= read -r FILE_PATH; do
  [ -n "$FILE_PATH" ] || continue
  BASE_NAME=${FILE_PATH##*/}
  case "$FILE_PATH" in
    .wrangler/*|*/.wrangler/*)
      printf '%s\t%s\n' "$FILE_PATH" "Wrangler 本地缓存目录（可能含 Account ID / 个人邮箱）"
      continue
      ;;
    site/cards/orders/*.html)
      printf '%s\t%s\n' "$FILE_PATH" "客户个人订单 HTML（禁止提交到公开站点）"
      continue
      ;;
  esac
  case "$BASE_NAME" in
    .env.example|.env.sample|.env.template|.env.dist)
      ;;
    .env|.env.*)
      printf '%s\t%s\n' "$FILE_PATH" "环境配置文件（禁止提交真实 .env）"
      ;;
    config.local.json|vault.json|wrangler-account.json)
      printf '%s\t%s\n' "$FILE_PATH" "本机私有凭据或账号配置文件"
      ;;
    *invites_registry*.json|*orders_registry*.json)
      printf '%s\t%s\n' "$FILE_PATH" "私密邀请码或订单台账文件（禁止入公开仓库）"
      ;;
    *.pem|*.key|*.p12|*.pfx|*.keystore)
      printf '%s\t%s\n' "$FILE_PATH" "私钥或证书文件"
      ;;
  esac
done > "$SENSITIVE_FILES_TMP"

if [ -s "$SENSITIVE_FILES_TMP" ]; then
  echo "" >&2
  echo "🚫 提交已阻止：暂存区包含敏感文件：" >&2
  cat "$SENSITIVE_FILES_TMP" >&2
  echo "" >&2
  echo "处理方式：" >&2
  echo "  1. 从暂存区移出：git reset HEAD -- <文件路径>" >&2
  echo "  2. 确认误报且确需提交时：SKIP_SECRET_SCAN=1 git commit ...（不要使用 --no-verify）" >&2
  exit 1
fi

# 2. 查找 gitleaks（兼容 macOS Homebrew 与 Windows WinGet / Scoop / 本地目录）
find_gitleaks() {
  if command -v gitleaks >/dev/null 2>&1; then
    command -v gitleaks
    return 0
  fi
  for CANDIDATE in \
    /opt/homebrew/bin/gitleaks \
    /usr/local/bin/gitleaks \
    "${HOME:-}/.local/bin/gitleaks" \
    "${HOME:-}/scoop/shims/gitleaks.exe" \
    "${LOCALAPPDATA:-}/Microsoft/WinGet/Links/gitleaks.exe" \
    "${LOCALAPPDATA:-}/gitleaks/gitleaks.exe"; do
    if [ -n "$CANDIDATE" ] && [ -x "$CANDIDATE" ]; then
      printf '%s\n' "$CANDIDATE"
      return 0
    fi
  done
  return 1
}

GITLEAKS_BIN=$(find_gitleaks || true)

if [ -n "$GITLEAKS_BIN" ]; then
  if [ -f "$REPO_ROOT/.gitleaks.toml" ]; then
    if "$GITLEAKS_BIN" git --pre-commit --staged --redact=100 --no-banner -v --config "$REPO_ROOT/.gitleaks.toml"; then
      exit 0
    fi
  else
    if "$GITLEAKS_BIN" git --pre-commit --staged --redact=100 --no-banner -v; then
      exit 0
    fi
  fi

  echo "" >&2
  echo "🚫 提交已阻止：gitleaks 在暂存区检测到疑似密钥或凭据（已脱敏）。" >&2
  echo "处理方式：" >&2
  echo "  - 真实凭据：请立即移除改用环境变量/本地忽略配置，若已对外暴露请轮换凭据。" >&2
  echo "  - 确认误报（行级）：在该行末尾添加注释 \`gitleaks:allow\`。" >&2
  echo "  - 确认误报（路径/指纹）：更新仓库根目录 \`.gitleaks.toml\` [allowlist] 或 \`.gitleaksignore\`。" >&2
  echo "  - 单次紧急跳过：SKIP_SECRET_SCAN=1 git commit ...（禁止 --no-verify）。" >&2
  exit 1
fi

# 3. 未安装 gitleaks 时的跨平台正则兜底扫描（不输出匹配明文）
echo "⚠️ 未检测到 gitleaks，正在使用内置正则兜底扫描暂存区。" >&2
echo "   建议尽快安装完整 gitleaks：" >&2
echo "   - macOS:   brew install gitleaks" >&2
echo "   - Windows: winget install Gitleaks.Gitleaks （或运行 scripts/setup-git-hooks.ps1）" >&2

PY_BIN=""
if command -v python3 >/dev/null 2>&1; then
  PY_BIN="python3"
elif command -v python >/dev/null 2>&1; then
  PY_BIN="python"
fi

if [ -n "$PY_BIN" ]; then
  exec "$PY_BIN" - << 'PY'
import re
import subprocess
import sys

PATTERNS = [
    ("private-key-header", re.compile(r"-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----")),
    ("aws-access-key-id", re.compile(r"\bAKIA[0-9A-Z]{16}\b")),
    ("github-token", re.compile(r"\bgh[pousr]_[A-Za-z0-9]{20,}\b")),
    ("github-fine-grained-pat", re.compile(r"\bgithub_pat_[A-Za-z0-9_]{20,}\b")),
    ("openai-or-anthropic-key", re.compile(r"\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}\b")),
    ("google-api-key", re.compile(r"\bAIza[0-9A-Za-z_-]{35}\b")),
    ("slack-token", re.compile(r"\bxox[baprs]-[0-9A-Za-z-]{10,}\b")),
    ("bearer-token", re.compile(r"\bBearer\s+[A-Za-z0-9._-]{24,}\b")),
]

diff = subprocess.run(
    ["git", "diff", "--cached", "--unified=0", "--no-renames"],
    stdout=subprocess.PIPE,
    stderr=subprocess.PIPE,
    check=False,
)
if diff.returncode != 0:
    sys.exit(0)

current_file = "(unknown)"
line_no = 0
hits = []
for raw_line in diff.stdout.decode("utf-8", "replace").splitlines():
    if raw_line.startswith("+++ b/"):
        current_file = raw_line[6:]
    elif raw_line.startswith("@@ "):
        m = re.search(r"\+(\d+)", raw_line)
        if m:
            line_no = int(m.group(1))
    elif raw_line.startswith("+") and not raw_line.startswith("+++"):
        body = raw_line[1:]
        if "gitleaks:allow" not in body:
            for rule_id, pat in PATTERNS:
                if pat.search(body):
                    hits.append((current_file, line_no, rule_id))
        line_no += 1

if hits:
    print("", file=sys.stderr)
    print("🚫 提交已阻止：内置兜底扫描在暂存区发现疑似凭据（已脱敏）：", file=sys.stderr)
    for f, ln, rule in hits:
        print(f"  - {f}:{ln} [{rule}] (REDACTED)", file=sys.stderr)
    print("若确认误报，请在对应行末尾添加 `gitleaks:allow` 或使用 SKIP_SECRET_SCAN=1。", file=sys.stderr)
    sys.exit(1)
PY
fi

if command -v node >/dev/null 2>&1; then
  exec node -e '
const { execFileSync } = require("node:child_process");
const patterns = [
  ["private-key-header", /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/],
  ["aws-access-key-id", /\bAKIA[0-9A-Z]{16}\b/],
  ["github-token", /\bgh[pousr]_[A-Za-z0-9]{20,}\b/],
  ["github-fine-grained-pat", /\bgithub_pat_[A-Za-z0-9_]{20,}\b/],
  ["openai-or-anthropic-key", /\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}\b/],
  ["google-api-key", /\bAIza[0-9A-Za-z_-]{35}\b/],
  ["slack-token", /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/],
  ["bearer-token", /\bBearer\s+[A-Za-z0-9._-]{24,}\b/],
];
const diff = execFileSync("git", ["diff", "--cached", "--unified=0", "--no-renames"], { encoding: "utf8" });
let file = "(unknown)";
let lineNo = 0;
const hits = [];
for (const line of diff.split(/\r?\n/)) {
  if (line.startsWith("+++ b/")) file = line.slice(6);
  else if (line.startsWith("@@ ")) {
    const m = /\+(\d+)/.exec(line);
    if (m) lineNo = Number(m.group ? m.group : m[1]);
  } else if (line.startsWith("+") && !line.startsWith("+++")) {
    const body = line.slice(1);
    if (!body.includes("gitleaks:allow")) {
      for (const [id, re] of patterns) {
        if (re.test(body)) hits.push(`${file}:${lineNo} [${id}] (REDACTED)`);
      }
    }
    lineNo += 1;
  }
}
if (hits.length > 0) {
  console.error("\n🚫 提交已阻止：内置兜底扫描在暂存区发现疑似凭据（已脱敏）：");
  for (const h of hits) console.error("  - " + h);
  process.exit(1);
}
'
fi

echo "⚠️ 未找到 gitleaks、python3 或 node，跳过内容正则扫描；请安装 gitleaks！" >&2
exit 0
