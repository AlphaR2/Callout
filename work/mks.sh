set -e
cd /Users/nzubechukwuezudo/Downloads/earnduel/work/v5 && python3 build_spectator1.py
cd .. && python3 mkt5.py /Users/nzubechukwuezudo/Downloads/earnduel/home/spectator-v1.html t_s1.html && sed -i 's/get AUTO(){ return typeof AUTO/get SPEC(){ return typeof SPEC !== "undefined" ? SPEC : null; }, get AUTO(){ return typeof AUTO/' t_s1.html
