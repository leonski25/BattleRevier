// Revier – Datenspeicher: Firebase (mit Freunden) oder Demo (nur dieses Gerät)
(function () {
  const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

  // ---------- Demo-Modus ----------
  function LocalStore() {
    const KEY = 'revier-demo-v1';
    let db; try { db = JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { db = null; }
    db = db || { me: null, players: {}, zones: {}, feed: [] };
    let cb = () => {};
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} };
    const emit = () => cb({ players: db.players, zones: db.zones, feed: db.feed.slice(0, 40), feedReady: true });
    return {
      demo: true,
      onAuth(fn) { setTimeout(() => fn(db.me ? db.players[db.me] : null), 0); },
      async signUp({ name, color }) { const id = uid(); db.me = id; db.players[id] = { id, name, color, fortPoints: 0, km: 0 }; save(); return db.players[id]; },
      async signIn() { throw new Error('Im Demo-Modus gibt es kein Anmelden. Wähle „Neu hier“.'); },
      async signOut() { db.me = null; save(); location.reload(); },
      listen(fn) { cb = fn; emit(); },
      async myActivities() { return db.feed.filter(f => f.owner === db.me); },
      async patchZone(id, fields) { if (db.zones[id]) { Object.assign(db.zones[id], fields); save(); emit(); } },
      async commit({ zones = [], deleteZones = [], player = null, feed = null }) {
        for (const z of zones) db.zones[z.id] = z;
        for (const id of deleteZones) delete db.zones[id];
        if (player) Object.assign(db.players[db.me], player);
        for (const f of [].concat(feed || [])) db.feed.unshift(Object.assign({ id: uid(), at: Date.now(), owner: db.me }, f));
        save(); emit();
      },
      newId: uid
    };
  }

  // ---------- Firebase ----------
  function FireStore(cfg) {
    firebase.initializeApp(cfg);
    const auth = firebase.auth(), fs = firebase.firestore();
    let me = null;
    const errText = e => ({
      'auth/email-already-in-use': 'Diese E-Mail hat schon ein Konto. Wähle „Anmelden“.',
      'auth/invalid-email': 'Die E-Mail-Adresse ist ungültig.',
      'auth/weak-password': 'Das Passwort braucht mindestens 6 Zeichen.',
      'auth/invalid-credential': 'E-Mail oder Passwort stimmt nicht.',
      'auth/wrong-password': 'E-Mail oder Passwort stimmt nicht.',
      'auth/user-not-found': 'Kein Konto mit dieser E-Mail.',
      'auth/network-request-failed': 'Keine Internetverbindung.'
    }[e.code] || e.message);
    return {
      demo: false,
      onAuth(fn) {
        auth.onAuthStateChanged(async u => {
          if (!u) { me = null; return fn(null); }
          const snap = await fs.collection('players').doc(u.uid).get();
          if (snap.exists) me = Object.assign({ id: u.uid }, snap.data());
          else if (Date.now() - new Date(u.metadata.creationTime).getTime() < 15000) return; // Konto wird gerade erstellt
          else { // Profil fehlt (z. B. Abbruch bei der Registrierung) → Standardprofil anlegen
            me = { id: u.uid, name: (u.email || 'Spieler').split('@')[0].slice(0, 20), color: '#e4572e', fortPoints: 0, km: 0 };
            await fs.collection('players').doc(u.uid).set({ name: me.name, color: me.color, fortPoints: 0, km: 0 });
          }
          fn(me);
        });
      },
      async signUp({ name, color, email, pass }) {
        try {
          const c = await auth.createUserWithEmailAndPassword(email, pass);
          me = { id: c.user.uid, name, color, fortPoints: 0, km: 0 };
          await fs.collection('players').doc(me.id).set({ name, color, fortPoints: 0, km: 0 });
          return me;
        } catch (e) { throw new Error(errText(e)); }
      },
      async signIn({ email, pass }) {
        try { await auth.signInWithEmailAndPassword(email, pass); } catch (e) { throw new Error(errText(e)); }
      },
      async signOut() { await auth.signOut(); location.reload(); },
      listen(fn) {
        const state = { players: {}, zones: {}, feed: [], feedReady: false };
        const emit = () => fn(state);
        fs.collection('players').onSnapshot(s => { state.players = {}; s.forEach(d => state.players[d.id] = Object.assign({ id: d.id }, d.data())); emit(); });
        fs.collection('zones').onSnapshot(s => { state.zones = {}; s.forEach(d => state.zones[d.id] = Object.assign({ id: d.id }, d.data())); emit(); });
        fs.collection('feed').orderBy('at', 'desc').limit(40).onSnapshot(s => { state.feed = s.docs.map(d => Object.assign({ id: d.id }, d.data())); state.feedReady = true; emit(); });
      },
      async patchZone(id, fields) { await fs.collection('zones').doc(id).update(fields); },
      async myActivities() {
        const s = await fs.collection('feed').where('owner', '==', me.id).get();
        return s.docs.map(d => Object.assign({ id: d.id }, d.data()));
      },
      async commit({ zones = [], deleteZones = [], player = null, feed = null }) {
        const b = fs.batch();
        for (const z of zones) { const { id, ...rest } = z; b.set(fs.collection('zones').doc(id), rest); }
        for (const id of deleteZones) b.delete(fs.collection('zones').doc(id));
        if (player) b.update(fs.collection('players').doc(me.id), player);
        for (const f of [].concat(feed || [])) b.set(fs.collection('feed').doc(), Object.assign({ at: Date.now(), owner: me.id }, f));
        await b.commit();
      },
      newId: () => fs.collection('zones').doc().id
    };
  }

  window.RevierStore = window.REVIER_FIREBASE ? FireStore(window.REVIER_FIREBASE) : LocalStore();
})();
