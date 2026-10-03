# Venue Canvas: the third format. Patches the base FLOOR module (both apps) so 'canvas' behaves like Open Floor
# (verified fills only, 60 s room, no riders) with the venue's widget as the stage.
def apply(s, one):
    s = one(s, "on(){ return CONTEST.play === 'floor'; },", "on(){ return CONTEST.play === 'floor' || CONTEST.play === 'canvas'; },", 'canvas on')
    s = one(s, "setPlay(contest, v){ if (v !== 'reveal' && v !== 'floor') return false;", "setPlay(contest, v){ if (v !== 'reveal' && v !== 'floor' && v !== 'canvas') return false;", 'canvas setPlay')
    s = one(s, "SP.RULES.verifiedOnly = v === 'floor'; if (v === 'floor') SEAL.releaseAll();", "SP.RULES.verifiedOnly = v !== 'reveal'; if (v !== 'reveal') SEAL.releaseAll();", 'canvas verified')
    s = one(s, "SP.RULES.verifiedOnly = CONTEST.play === 'floor';", "SP.RULES.verifiedOnly = CONTEST.play !== 'reveal';", 'canvas init')
    s = one(s, "  ticket(){ if (!this.on()) {", "  ticket(){ if (CONTEST.play === 'canvas') { toast('TRADE ON THE ' + CANVAS.venue().name.toUpperCase() + ' CANVAS · ITS TICKET IS ON THE STAGE'); return; } if (!this.on()) {", 'canvas ticket')
    s = one(s, "  allowed(){ return FLOOR.on(); },", "  allowed(){ return CONTEST.play === 'floor'; },", 'canvas screen')
    return s
