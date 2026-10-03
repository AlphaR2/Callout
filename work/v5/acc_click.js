    el.rows.addEventListener('click', e => { const a = e.target.closest('[data-acc]');
      if (a) { const k = a.dataset.acc, seat = ALL.find(x => x.id === a.dataset.seat);
        if (k === 'ledger') { lTab = 'open'; renderLedger(); open('shLedger'); paintDoors(); return; }
        if (k === 'board') { renderBoard(); open('shBoard'); paintDoors(); return; }
        if (k === 'follow') { const on = !ACC.follows.has(seat.id); on ? ACC.follows.add(seat.id) : ACC.follows.delete(seat.id); toast(on ? 'FOLLOWING ' + first(seat).toUpperCase() + ' · ALERTS ON · SIMULATED' : 'UNFOLLOWED ' + first(seat).toUpperCase()); }
        if (k === 'copy') toast(CONTEST.startedAt !== null && !((standingsLive(UI.t).find(x => x.seat === ME) || {}).out) ? 'CONTESTANTS CAN’T COPY · IT WOULD BREAK THE DUEL · SPECTATORS CAN' : 'COPYING OPENS TO SPECTATORS · TAPPED-OUT PLAYERS JOIN THEM');
        el.rows._h = null; paint(); return; }
      const r = e.target.closest('.srow2'); if (!r) return; if (r.classList.contains('open')) { DOORS.find(d => d.k === 'live').go(); return; }
      ACC.open = ACC.open === r.dataset.seat ? null : r.dataset.seat; el.rows._h = null; paint(); paintDoors(); });
