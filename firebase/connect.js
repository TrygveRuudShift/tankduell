/* The Firebase version of the game's connect().
   build.mjs puts this function into the page in place of the game's own connect(), so it runs
   inside the game's script and uses the game's variables (ref, net, myId, remoteDoc and so on).
   Each room is one Firestore document, rooms/{CODE}, and the room code is in the page link. */
async function connect() {
  const SDK = 'https://www.gstatic.com/firebasejs/13.4.0/';
  myId = localId(); canWrite = true;

  // The room code lives in the link, so sharing the link is the invitation.
  const params = new URLSearchParams(location.search);
  let room = (params.get('room') || '').toUpperCase();
  if (!/^[A-Z2-9]{5}$/.test(room)) {
    room = Array.from(crypto.getRandomValues(new Uint8Array(5)), n => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n % 32]).join('');
    params.set('room', room); history.replaceState(null, '', '?' + params.toString());
  }
  const bar = document.createElement('div'), copy = document.createElement('button');
  bar.style.cssText = 'padding:12px;background:#263552;text-align:center;font-size:16px';
  bar.textContent = 'Room: ' + room + ' · Share this page link with your friend. ';
  copy.textContent = 'Copy invite link';
  copy.onclick = () => navigator.clipboard.writeText(location.href).then(() => { copy.textContent = 'Copied!'; }).catch(() => prompt('Copy this link:', location.href));
  bar.append(copy); document.querySelector('main').prepend(bar);
  $('resetBtn').style.display = 'none';   // a new link is a new table

  const timer = setTimeout(() => { slow = true; refresh(); }, 10000);
  let fs, docRef;
  try {
    // Firebase Hosting serves this project's settings at /__/firebase/init.json, so none are kept in the code.
    const [app, store, config] = await Promise.all([
      import(SDK + 'firebase-app.js'), import(SDK + 'firebase-firestore.js'),
      fetch('/__/firebase/init.json').then(r => { if (!r.ok) throw Error('No Firebase settings'); return r.json(); }),
    ]);
    fs = store;
    const store0 = fs.getFirestore(app.initializeApp(config));
    if (['localhost', '127.0.0.1'].includes(location.hostname)) fs.connectFirestoreEmulator(store0, '127.0.0.1', 8080);   // firebase emulators:start
    docRef = fs.doc(store0, 'rooms', room);
  } catch (_) { clearTimeout(timer); net = 'off'; refresh(); return; }

  const wrap = s => ({ exists: s.exists(), data: () => s.data(), metadata: s.metadata });
  ref = {
    get: async () => wrap(await fs.getDoc(docRef)),
    set: doc => fs.setDoc(docRef, doc),
    update: patch => fs.setDoc(docRef, patch, { merge: true }),   // merges nested fields, so each player's shop picks land side by side
    acquire: async () => ({ acquired: true }),                     // the security rules stop two people taking one seat
    delete: async () => { throw Error('Use a new room link instead.'); },
  };
  fs.onSnapshot(docRef, s => {
    if (!s.metadata.fromCache) { clearTimeout(timer); slow = false; remoteFresh = true; }
    net = 'ready'; remoteDoc = norm(s.exists() ? s.data() : null);
    if (mode === 'online') applyRemote();
  }, () => { clearTimeout(timer); net = 'lost'; refresh(); });
}
