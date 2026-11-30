#!/bin/bash
# Status line: model | context tokens used (percent of window) | session cost
input=$(cat)

if command -v jq >/dev/null 2>&1; then
  model=$(echo "$input" | jq -r '.model.display_name // .model.id // empty')
  used=$(echo "$input" | jq -r '.context_window.total_input_tokens // empty')
  size=$(echo "$input" | jq -r '.context_window.context_window_size // empty')
  pct=$(echo "$input" | jq -r '.context_window.used_percentage // empty')
  cost=$(echo "$input" | jq -r '.cost.total_cost_usd // empty')
else
  eval "$(echo "$input" | python3 -c '
import json,sys,shlex
try: d=json.load(sys.stdin)
except Exception: d={}
m=d.get("model") or {}
c=d.get("context_window") or {}
k=d.get("cost") or {}
def g(v): return "" if v is None else str(v)
for n,v in (("model",m.get("display_name") or m.get("id")),("used",c.get("total_input_tokens")),("size",c.get("context_window_size")),("pct",c.get("used_percentage")),("cost",k.get("total_cost_usd"))):
    print("%s=%s"%(n,shlex.quote(g(v))))
' 2>/dev/null)"
fi

out=""
[ -n "$model" ] && out="$model"

if [ -n "$used" ]; then
  seg="ctx: $used tok"
  [ -n "$size" ] && seg="$seg / $size"
  [ -n "$pct" ] && seg="$seg ($(printf '%.0f' "$pct")%)"
  out="${out:+$out | }$seg"
elif [ -n "$pct" ]; then
  out="${out:+$out | }ctx: $(printf '%.0f' "$pct")%"
fi

[ -n "$cost" ] && out="${out:+$out | }cost: \$$(printf '%.2f' "$cost")"

echo "${out:-no session data yet}"
