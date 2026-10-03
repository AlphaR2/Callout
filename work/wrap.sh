#!/bin/sh
# wrap.sh in.html out.html — the artifact host's skeleton around a page
head -1 t_p5.html | sed 's/<!DOCTYPE.*//' > "$2.tmp"; head -c 0 /dev/null
python3 - "$1" "$2" <<'P'
import sys
sk=open('/Users/nzubechukwuezudo/Downloads/earnduel/work/t_p5.html').read()
pre=sk[:sk.index('<body>')+len('<body>')]+'\n'
open(sys.argv[2],'w').write(pre+open(sys.argv[1]).read())
P
rm -f "$2.tmp"
