import os, re
D = os.path.dirname(os.path.abspath(__file__)); rd = lambda f: open(os.path.join(D, f)).read()
h = open(('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/home/producer-v7.html')).read()
m = re.search(r':root\s*\{[^}]*--ed-brand-volt[^}]*\}', h); tokens = m.group(0)
page = ('<title>EarnDuel · Watch</title>\n<meta name="description" content="Watch a live EarnDuel trading contest.">\n'
  '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n'
  '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Unbounded:wght@500;600;700&family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500;700&display=swap">\n'
  '<style>\n' + tokens + '\n:root{color-scheme:dark}\nhtml,body{margin:0;background:var(--ed-ink-950)}\n' + rd('ed-watch.css') + '\n' + rd('ed-modal7.css') + '\n' + rd('ed-rules7.css') + '\n</style>\n<body data-standalone="1">\n<script>\n' + rd('ed-lk7.js') + '\n' + rd('ed-rules7.js') + '\n' + rd('ed-watch.js') + '\n</script>\n') # R422/R425: the LiveKit client (the picture) and the rules
open(('' + __import__('pathlib').Path(__file__).resolve().parents[2].as_posix() + '/home/earnduel-watch.html'), 'w').write(page); print('wrote earnduel-watch.html', len(page))
