/* Golf Stats moved to https://apexfoundryworks.com/golf/. This is what is left at the old address:
   a page that saves the rounds on this device to a backup file the new app can import.

   It only READS the old app's storage. Never write to it, clear it or rename the keys, and never
   redirect past this page: for some people it is the only way to get their rounds out.
     clsGolf.v1        { courses, rounds, ... }
     clsGolf.settings  { name, bag, goals, ... }   (never part of a backup)
     clsGolf.sync      present when GitHub sync was set up */
(function () {
  'use strict';
  // Installed copies of the old app (1.x) look for this exact line, see a new number, and offer
  // "Update now", which brings them to this page. Keep it.
  const VERSION = '2.0';
  const $ = id => document.getElementById(id);

  // A saved copy of the old page can load this file once, before it has the new page. Get the new page.
  if (!$('moved')) {
    const again = () => { try { if (sessionStorage.getItem('clsGolf.moved')) return; sessionStorage.setItem('clsGolf.moved', '1'); } catch (e) { return; } location.reload(); };
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(r => r.update()).catch(() => {}).then(() => setTimeout(again, 1500));
    else again();
    return;
  }

  const read = key => { try { return localStorage.getItem(key); } catch (e) { return null; } };
  const parse = text => { try { return JSON.parse(text); } catch (e) { return null; } };
  const raw = read('clsGolf.v1'), db = parse(raw);
  const readable = !!db && Array.isArray(db.rounds);
  // The built-in sample rounds aren't worth moving.
  const mine = list => (Array.isArray(list) ? list : []).filter(x => x && !x.sample);
  const rounds = mine(db && db.rounds), courses = mine(db && db.courses);
  const n = (k, word) => k + ' ' + word + (k === 1 ? '' : 's');

  if (raw && !readable) $('broken').hidden = false;
  else if (!rounds.length && !courses.length) $('none').hidden = false;
  else {
    $('save').hidden = $('steps').hidden = false;
    $('openH').textContent = '2. Bring them into the new app';
    const open = rounds.filter(r => !r.finished).length;
    $('count').textContent = `You have ${n(rounds.length, 'round')} and ${n(courses.length, 'course')} saved here${open ? `, including ${n(open, 'unfinished round')}` : ''}.`;
    $('go').classList.add('ghost'); $('go').style.color = 'var(--green)';
    $('export').addEventListener('click', save);
  }

  // Same format as the old app's Export backup, which is what the new app's Import backup reads.
  function save() {
    const d = new Date(), day = new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
    const data = { app: 'centerline-golf', version: VERSION, exported: d.toISOString(), courses, rounds };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
    a.download = `golf-stats-${day}.json`;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 60000);
    $('done').textContent = `The file is called ${a.download}. Check that it saved before you go on.`;
  }

  // Settings aren't in the file, so show them for typing in again.
  const s = parse(read('clsGolf.settings')) || {};
  const GOALS = { score: [90, t => `Score under ${t}`], putts: [32, t => `Under ${t} putts`], fw: [50, t => `Fairways ${t}%+`], gir: [50, t => `GIR ${t}%+`],
    updn: [40, t => `Up & down ${t}%+`], three: [1, t => `${t} or fewer 3-putts`], pen: [1, t => `${t} or fewer penalties`] };
  const goals = Object.entries(s.goals || {}).filter(([k, g]) => GOALS[k] && g && (g.on != null ? g.on : k === 'putts'))
    .map(([k, g]) => GOALS[k][1](g.t != null ? g.t : GOALS[k][0]));
  const rows = [['Your name', typeof s.name === 'string' ? s.name.trim() : ''], ['My bag', Array.isArray(s.bag) ? s.bag.join(', ') : ''], ['Goals', goals.join(', ')],
    ['Sync', read('clsGolf.sync') ? 'It was set up on this device. Set it up again in the new app if you want it.' : '']].filter(r => r[1]);
  rows.forEach(([name, value]) => {
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = name; dd.textContent = value; $('setList').append(dt, dd);
  });
  $('settings').hidden = !rows.length || $('save').hidden;

  const icon = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  $('inIcon').hidden = !icon; $('inBrowser').hidden = icon;

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
