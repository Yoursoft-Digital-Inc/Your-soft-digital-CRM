#!/bin/zsh
# Regenerate every tokenized stylesheet from the pre-sprint backups, then reapply hand edits.
SP=/private/tmp/claude-502/s/728967075971/scratchpad; T=/Users/abhishek/Downloads/Your-soft-digital-CRM-main/frontend/scripts/theme; W=$SP/regen; CUR=/Users/abhishek/Downloads/Your-soft-digital-CRM-main/frontend/src
gen(){ src=$W/$1/frontend/src/$2; tmp=$W/gen.css; cp "$src" $tmp; python3 -I $T/css-tokenize.py --write "${@:3}" $tmp >/dev/null; }
put(){ n=$(diff $W/gen.css $CUR/$1 | grep -c '^>'); echo "$1 changed=$n"; cp $W/gen.css $CUR/$1; }
# Only stylesheets that still exist are listed; deleted ones were dropped from every list below.
# Warning: regenerating from the backups restores rules pruned by hand since (e.g. old command bar, .cc-/.cg- blocks).
for f in pages/Leads/all-leads-reference.css pages/Leads/pipeline-reference.css pages/tasks-reference.css; do gen s3 $f; put $f; done
gen s4 styles/crm-reference-system.css
sed -i '' -E 's/\[class\*="(bg|text|border)-\\\[\\#6c5ce7\\\]"\]/:is([class~="\1-primary"], [class*="\1-primary\/"])/g' $W/gen.css
# solid-fill rules: exact bg-primary only
sed -i '' -E 's/^(\.(settings-reference-page|chat-reference-sidebar|help-reference-page) button):is\(\[class~="bg-primary"\], \[class\*="bg-primary\/"\]\) \{/\1[class~="bg-primary"] {/' $W/gen.css
put styles/crm-reference-system.css
gen s4 styles/zodo-reference-scoped.css; put styles/zodo-reference-scoped.css
gen s5 styles/zodo-mail-reference.css; put styles/zodo-mail-reference.css
for f in styles/zform-system.css pages/sales-permissions/sales-permissions.css styles/notifications.css App.css; do gen s6 $f; put $f; done
gen s5 features/guidance/guidance.css; put features/guidance/guidance.css
# Sprint 6 hand edits: remove/repoint selectors that targeted retired hex classes (idempotent)
python3 -I - "$CUR" <<'PY'
import sys, re
cur = sys.argv[1]
def edit(p, pairs):
    p = f"{cur}/{p}"; s = open(p).read()
    for a, b in pairs: s = s.replace(a, b)
    open(p, "w").write(s)
edit("styles/crm-reference-system.css", [
 ('.zodo-crm-reference-workspace [class*="bg-[#F8FAFC]"],\n.zodo-crm-reference-workspace [class*="bg-[#F7F7FB]"],\n.zodo-crm-reference-workspace [class*="bg-[#F9FAFB]"] {\n  background-color: var(--zcrm-canvas);\n}\n\n', ''),
 ('.profile-reference-main [class*="bg-[#F8FAFC]"],\n.profile-reference-rail [class*="bg-[#F8FAFC]"] {', '.profile-reference-main [class~="bg-soft"],\n.profile-reference-rail [class~="bg-soft"] {')])
edit("styles/zodo-reference-scoped.css", [
 ("/* AUTO-GENERATED — do not edit by hand.", "/* Reference CRM styles (hand-maintained)."),
 (" * Source: zodo-reference-design.css scoped under `.zodo-crm-v2` by scripts/scope-zodo-css.cjs", " * Originally scoped from zodo-reference-design.css (removed in theme sprint 6). Colours are Planora tokens; edit this file directly.")])
PY
