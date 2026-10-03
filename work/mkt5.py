import sys
S='/Users/nzubechukwuezudo/Downloads/earnduel/work/'
src=sys.argv[1] if len(sys.argv)>1 else '/Users/nzubechukwuezudo/Downloads/earnduel/home/arena-v5.html'; out=sys.argv[2] if len(sys.argv)>2 else S+'t_v5.html'
h=open(src).read(); hook="window.__T = { SEAL, RIDERS, FEATURE, FLOOR, SCREEN, DECK, UI, get ME(){ return ME; }, ALL, SEATS, LIVEST, CONTEST, FIELD, setLive, reveal, openPay, consent, PAY, FEED, INTENT, myEntryFor, SP, get ED(){ return typeof ED !== 'undefined' ? ED : null; }, get GL(){ return typeof GL !== 'undefined' ? GL : null; }, get PED(){ return typeof PED !== 'undefined' ? PED : null; }, standingsLive, TABLE, get OVF(){ return typeof ovLower !== 'undefined' ? { ovLower, ovMoment, ovAlert, OV } : null; }, get BX(){ return typeof BX !== 'undefined' ? BX : null; }, get AUTO(){ return typeof AUTO !== 'undefined' ? AUTO : null; }, EV: s => eval(s) };\n"
k=h.index('window.__evals = () => runEvals();'); h=h[:k]+hook+h[k:]
open(out,'w').write(open(S+'shell.txt').read()[:590]+h)
