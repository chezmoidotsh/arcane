#!/bin/sh
# Checks every guard through both agents' wiring. Needs jq and gitleaks.
# shellcheck disable=SC2312,SC2249 # each result is compared to an expected string
cd "$(dirname "$0")/../.." || exit 1
export CLAUDE_PROJECT_DIR="${PWD}"
fail=0
check() { # label, expected substring ("" = no output), actual
  if { [ -z "${2}" ] && [ -z "${3}" ]; } || { [ -n "${2}" ] && printf '%s' "${3}" | grep -qF -- "${2}"; }; then return; fi
  echo "FAIL ${1}: got '${3}'"
  fail=1
}
payload() { jq -nc --arg c "${1}" '{tool_name: "bash", tool_input: {command: $c, timeout_seconds: 7}}'; }
claude() { printf '%s' "${2}" | sh ".agents/hooks/${1}"; }
vibe() { payload "${2}" | sh .agents/hooks/vibe-adapter "${1}"; }

for c in 'env' 'true && printenv' 'mise env' 'set' 'declare -x'; do
  check "claude env: ${c}" '"permissionDecision":"deny"' "$(claude deny-env-dump "${c}")"
  check "vibe env: ${c}" '"decision":"deny"' "$(vibe deny-env-dump "${c}")"
done
typed=$(printf '%s' '{"tool_input":{"processId":"1","text":"env\n"}}' | sh .agents/hooks/vibe-adapter deny-env-dump)
check 'vibe env: typed into a process' '"decision":"deny"' "${typed}"
check 'vibe env: harmless' '' "$(vibe deny-env-dump 'git status')"
for c in 'git push origin main' 'git push' 'git push origin HEAD' 'git -C x push --all'; do
  check "claude push: ${c}" '"permissionDecision":"deny"' "$(claude deny-main-push "${c}")"
  check "vibe push: ${c}" '"decision":"deny"' "$(vibe deny-main-push "${c}")"
done
check 'vibe push: branch' '' "$(vibe deny-main-push 'git push origin HEAD:refs/heads/feat/x')"

out=$(vibe pipe-redact 'echo hello')
check 'vibe redact: wraps' 'redact-secrets' "${out}"
check 'vibe redact: keeps other arguments' '"timeout_seconds":7' "${out}"
# A fake key, built at run time so that no scanner flags this file.
fake="ghp_$(printf '%s' 'x7Kq2mZ9pL4vT8nB3cW6yR1sD5fG0hJ2aE4u')"
wrapped=$(vibe pipe-redact "echo ${fake}" | jq -r '.hook_specific_output.tool_input.command')
shown=$(bash -c "${wrapped}")
check 'vibe redact: masks' '[REDACTED:' "${shown}"

# A guard wired to one agent only is a missing guardrail for the other.
for g in .agents/hooks/*; do
  g=${g##*/}
  case "${g}" in test.sh | vibe-adapter | redact-secrets) continue ;; esac
  grep -qF "/.agents/hooks/${g}\\\"" .claude/settings.json || { echo "FAIL ${g}: not in .claude/settings.json"; fail=1; }
  grep -qF "vibe-adapter\\\" ${g}\"" .vibe/hooks.toml || { echo "FAIL ${g}: not in .vibe/hooks.toml"; fail=1; }
done
# The adapter must fail, not pass, on input it cannot read.
if echo 'not json' | sh .agents/hooks/vibe-adapter deny-env-dump >/dev/null 2>&1; then echo 'FAIL adapter accepts bad input'; fail=1; fi

[ "${fail}" = 0 ] && echo 'all guardrail checks passed'
exit "${fail}"
