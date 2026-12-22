#!/usr/bin/env bash
# Ejecuta las órdenes escritas en features/<nombre>.md, en orden, cada archivo en una sesión nueva.
# Uso: run-features.sh [nombre...]   Sin nombres, todos. Sale con 1 si algo falla.
cd "$(dirname "$0")/../../.." || exit 1
V=.claude/skills/verify-poe2-prices/drive.py
features=.claude/skills/verify-poe2-prices/features
[ $# -gt 0 ] || set -- $(cd $features && ls *.md | grep -v README | sed 's/\.md$//')
failed=0
for name in "$@"; do
  file=$features/$name.md
  start=$(grep '^Preconditions' "$file" | grep -oP '`\K\$V up[^`]*')
  [ -n "$start" ] || { echo "$name: sin receta"; failed=1; continue; }
  eval "$start" > /dev/null || { failed=1; $V down; continue; }
  total=0; bad=0
  while IFS= read -r line; do
    total=$((total + 1))
    if ! out=$(eval "$line" 2>&1 < /dev/null); then
      bad=$((bad + 1)); failed=1
      printf '  FALLA: %s\n         %s\n' "$line" "$out"
    fi
  done < <(sed -n '/^Preconditions/,/^## Gotchas/p' "$file" | grep '^- ' | grep -oP '`\K(\$V |test )[^`]*')
  echo "$name: $((total - bad)) de $total"
  $V down > /dev/null
done
exit $failed
