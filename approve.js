// Admin-only LP approval. The security rules (firestore.rules) are what really
// stop other people: hiding this page alone would not.
document.addEventListener('DOMContentLoaded', function () {
    firebase.initializeApp({
        apiKey: "AIzaSyC6O2VX4GPnPAC9U12faOh2WGq7S536OWc",
        authDomain: "legend-tech-07.firebaseapp.com",
        projectId: "legend-tech-07",
        storageBucket: "legend-tech-07.appspot.com",
        messagingSenderId: "478316698486",
        appId: "1:478316698486:web:f197ea6f7860eb462cb857"
    });
    const db = firebase.firestore();
    const auth = firebase.auth();
    const $ = id => document.getElementById(id);
    const PRICES = { 100: 500, 500: 2500, 1000: 4500, 5000: 20000, 15000: 50000 };
    let buyer = null;

    function escapeHtml(text) {
        return String(text == null ? '' : text).replace(/[&<>"']/g,
            c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    // ---- Login ----
    auth.onAuthStateChanged(async user => {
        $('login-form').hidden = !!user;
        $('panel').hidden = true;
        $('status').textContent = user ? 'Checking access…' : '';
        if (!user) return;
        try {
            const me = await db.collection('users').doc(user.uid).get();
            if (!me.exists || me.data().isAdmin !== true) {
                $('status').innerHTML = 'This page is for admins only. <a href="index.html">Go back</a>';
                return;
            }
            $('status').textContent = '';
            $('panel').hidden = false;
            loadHistory();
        } catch (error) {
            $('status').textContent = 'Could not check access: ' + error.message;
        }
    });

    $('login-form').addEventListener('submit', async e => {
        e.preventDefault();
        try {
            await auth.signInWithEmailAndPassword($('email').value.trim(), $('password').value);
        } catch (error) {
            alert('Login failed: ' + error.message);
        }
    });

    // ---- Find the buyer ----
    $('user-code').addEventListener('input', () => { $('approve-form').hidden = true; buyer = null; });

    $('find-form').addEventListener('submit', async e => {
        e.preventDefault();
        const code = $('user-code').value.trim().toUpperCase();
        buyer = null;
        $('approve-form').hidden = true;
        try {
            const idDoc = code.includes('/') ? null : await db.collection('userIds').doc(code).get();
            if (!idDoc || !idDoc.exists) { alert('No user has that ID. Check it and try again.'); return; }
            const uid = idDoc.data().uid;
            const userDoc = await db.collection('users').doc(uid).get();
            if (!userDoc.exists) { alert('That account no longer exists.'); return; }
            buyer = { uid, code, ...userDoc.data() };
            showBuyer();
            $('approve-form').hidden = false;
        } catch (error) {
            alert('Search failed: ' + error.message);
        }
    });

    function showBuyer() {
        $('buyer').innerHTML = `<strong>${escapeHtml(buyer.username)}</strong> (${escapeHtml(buyer.email)})<br>
            Current balance: ${Number(buyer.lp) || 0} LP`;
    }

    $('package').addEventListener('change', () => { $('custom-box').hidden = $('package').value !== 'custom'; });

    // ---- Approve or reject ----
    $('approve-form').addEventListener('submit', async e => {
        e.preventDefault();
        if (!buyer) return;
        const choice = $('package').value;
        const amount = Number(choice === 'custom' ? $('custom').value : choice);
        const status = $('decision').value;
        if (!Number.isInteger(amount) || amount <= 0) { alert('Enter a whole number of LP.'); return; }
        if (!status) { alert('Choose Approved or Not approved.'); return; }

        const button = e.target.querySelector('button');
        button.disabled = true;
        try {
            // Warn about a likely double approval
            let question = `${status === 'approved' ? 'ADD' : 'REJECT'} ${amount} LP for ${buyer.username} (${buyer.code})?`;
            const past = await db.collection('purchases').where('uid', '==', buyer.uid).get();
            const recent = past.docs.some(d => {
                const p = d.data();
                return p.status === 'approved' && p.amount === amount && p.createdAt
                    && Date.now() - p.createdAt.toMillis() < 24 * 3600000;
            });
            if (status === 'approved' && recent) question = 'WARNING: this user was already approved for the same amount in the last 24 hours.\n\n' + question;
            if (!confirm(question)) return;

            // The record and the LP are saved together, or not at all
            const batch = db.batch();
            batch.set(db.collection('purchases').doc(), {
                uid: buyer.uid,
                userCode: buyer.code,
                username: buyer.username || '',
                amount,
                price: PRICES[amount] || null,
                status,
                note: $('note').value.trim(),
                approvedBy: auth.currentUser.uid,
                createdAt: firebase.firestore.FieldValue.serverTimestamp()
            });
            if (status === 'approved') {
                batch.update(db.collection('users').doc(buyer.uid), { lp: firebase.firestore.FieldValue.increment(amount) });
            }
            await batch.commit();
            alert(status === 'approved' ? `Done. ${amount} LP added to ${buyer.username}.` : 'Saved as not approved.');
            e.target.reset();
            $('custom-box').hidden = true;
            $('approve-form').hidden = true;
            $('user-code').value = '';
            buyer = null;
            loadHistory();
        } catch (error) {
            alert('Nothing was saved: ' + error.message);
        } finally {
            button.disabled = false;
        }
    });

    async function loadHistory() {
        try {
            const snap = await db.collection('purchases').orderBy('createdAt', 'desc').limit(20).get();
            $('history').innerHTML = snap.docs.map(d => {
                const p = d.data();
                const when = p.createdAt ? p.createdAt.toDate().toLocaleString() : '';
                return `<div class="row">${p.status === 'approved' ? '✅' : '❌'} <strong>${Number(p.amount) || 0} LP</strong>,
                    ${escapeHtml(p.username)} (${escapeHtml(p.userCode)})<br><span class="muted">${escapeHtml(when)}</span></div>`;
            }).join('') || 'Nothing yet.';
        } catch (error) {
            $('history').textContent = 'Could not load: ' + error.message;
        }
    }

    // ---- One-time setup (each button is safe to use again) ----
    async function run(button, task) {
        button.disabled = true;
        try { alert(await task()); }
        catch (error) { alert('Stopped: ' + error.message); }
        finally { button.disabled = false; }
    }

    function newUserCode() {
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        return 'LT-' + Array.from(crypto.getRandomValues(new Uint8Array(6)), n => chars[n % 32]).join('');
    }

    $('setup-ids').addEventListener('click', e => run(e.target, async () => {
        const users = (await db.collection('users').get()).docs.filter(d => !d.data().userCode);
        for (const user of users) {
            // A clash with an existing ID is refused by the rules, so just retry
            for (let attempt = 1; ; attempt++) {
                const code = newUserCode();
                const batch = db.batch();
                batch.set(db.collection('userIds').doc(code), { uid: user.id });
                batch.update(db.collection('users').doc(user.id), { userCode: code });
                try { await batch.commit(); break; }
                catch (error) { if (attempt === 3) throw error; }
            }
        }
        return `${users.length} user(s) received an ID.`;
    }));

    $('setup-links').addEventListener('click', e => run(e.target, async () => {
        const courses = (await db.collection('courses').get()).docs.filter(d => d.data().url);
        for (const course of courses) {
            const batch = db.batch();
            batch.set(db.collection('courseLinks').doc(course.id), { url: course.data().url });
            batch.update(course.ref, { url: firebase.firestore.FieldValue.delete() });
            await batch.commit();
        }
        return `${courses.length} course link(s) hidden.`;
    }));

    $('import-file').addEventListener('change', e => {
        const input = e.target;
        const file = input.files[0];
        if (!file) return;
        run(input, async () => {
            const list = JSON.parse(await file.text());
            const have = new Set((await db.collection('courses').get()).docs.map(d => String(d.data().courseId)));
            const tags = await db.collection('courseTags').get();
            if (!tags.docs.some(d => d.data().name === 'Uncategorized')) {
                await db.collection('courseTags').add({ name: 'Uncategorized' });
            }
            let added = 0;
            for (const course of list) {
                if (have.has(String(course.courseId))) continue;
                const { url, ...details } = course;
                const ref = db.collection('courses').doc();
                const batch = db.batch();
                batch.set(ref, { ...details, createdAt: firebase.firestore.FieldValue.serverTimestamp(), source: 'legacy-import' });
                batch.set(db.collection('courseLinks').doc(ref.id), { url });
                await batch.commit();
                added++;
            }
            input.value = '';
            return `${added} course(s) imported.`;
        });
    });
});
