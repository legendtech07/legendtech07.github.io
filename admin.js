// Wait for DOM to be fully loaded
document.addEventListener('DOMContentLoaded', function() {
    // Initialize Firebase
    const firebaseConfig = {
        apiKey: "AIzaSyC6O2VX4GPnPAC9U12faOh2WGq7S536OWc",
        authDomain: "legend-tech-07.firebaseapp.com",
        projectId: "legend-tech-07",
        storageBucket: "legend-tech-07.appspot.com",
        messagingSenderId: "478316698486",
        appId: "1:478316698486:web:f197ea6f7860eb462cb857"
    };

    // Initialize Firebase
    const app = firebase.initializeApp(firebaseConfig);
    const db = firebase.firestore();
    const auth = firebase.auth();
    const storage = firebase.storage();

    // Hide the loader as soon as we know whether an admin is already logged
    // in, instead of an artificial fixed delay on every load.
    let loaderHidden = false;
    function hideLoaderOnce() {
        if (loaderHidden) return;
        loaderHidden = true;
        const loader = document.getElementById('loader');
        if (loader) loader.style.display = 'none';
    }
    setTimeout(() => {
        hideLoaderOnce();
        if (!auth.currentUser) {
            authContainer.style.display = 'flex';
        }
    }, 4000);

    // DOM Elements
    const adminLoginForm = document.getElementById('admin-login-form');
    const authContainer = document.getElementById('auth-container');
    const adminContainer = document.getElementById('admin-container');
    const navBtns = document.querySelectorAll('.nav-btn');
    const sections = document.querySelectorAll('.admin-section');
    const courseForm = document.getElementById('course-form');
    const logoutBtn = document.getElementById('logout-btn');
    const usersTableBody = document.getElementById('users-table-body');
    const existingCourses = document.getElementById('existing-courses');
    const courseTagSelect = document.getElementById('course-tag-select');
    const courseImageFile = document.getElementById('course-image-file');
    const courseImageUrl = document.getElementById('course-image-url');
    const courseImagePreview = document.getElementById('course-image-preview');
    const courseSubmitBtn = document.getElementById('course-submit-btn');
    const tagForm = document.getElementById('tag-form');
    const tagsList = document.getElementById('tags-list');
    const promoCodeForm = document.getElementById('promo-code-form');
    const promoCodesList = document.getElementById('promo-codes-list');
    const airdropForm = document.getElementById('airdrop-form');
    const airdropsList = document.getElementById('airdrops-list');

    // Escape any value before it is placed into innerHTML (including inside
    // "quotes"), so stored data can never inject markup into the admin panel.
    function escapeHtml(text) {
        return String(text == null ? '' : text).replace(/[&<>"']/g,
            c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    function attr(value) {
        return escapeHtml(value);
    }

    function generateRandomCode(length = 6) {
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no O/0/I/1 to avoid confusion
        let out = '';
        for (let i = 0; i < length; i++) {
            out += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        return out;
    }

    // An account is an admin only if its own Firestore user document has
    // isAdmin: true. This must be enforced server-side too — set Firestore
    // Security Rules so a normal user can never write isAdmin on their own
    // document; only set it by hand (Firebase console) or from trusted
    // backend code. There is intentionally no client-side password list here:
    // anything shipped in this file is visible to anyone who opens dev tools.
    async function checkIsAdmin(uid) {
        const doc = await db.collection('users').doc(uid).get();
        return doc.exists && doc.data().isAdmin === true;
    }

    function loadEverything() {
        loadDashboardData();
        loadUsers();
        loadTags().then(loadCourses); // courses need the tag list for the select dropdowns
        loadPromoCodes();
        loadAirdrops();
    }

    // Admin Login
    adminLoginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const email = document.getElementById('admin-email').value;
        const password = document.getElementById('admin-password').value;
        
        try {
            const userCredential = await auth.signInWithEmailAndPassword(email, password);
            const user = userCredential.user;
            
            const isAdmin = await checkIsAdmin(user.uid);
            
            if (isAdmin) {
                authContainer.style.display = 'none';
                adminContainer.style.display = 'block';
                loadEverything();
            } else {
                await auth.signOut();
                alert('Access denied. This account does not have admin privileges.');
            }
        } catch (error) {
            alert('Login failed: ' + error.message);
        }
    });

    // Navigation
    navBtns.forEach(btn => {
        if (btn.id !== 'logout-btn') {
            btn.addEventListener('click', () => {
                const section = btn.dataset.section;
                
                navBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                
                sections.forEach(sec => sec.style.display = 'none');
                document.getElementById(`${section}-section`).style.display = 'block';
                
                // Refresh data when switching sections
                if (section === 'dashboard') loadDashboardData();
                else if (section === 'users') loadUsers();
                else if (section === 'courses') loadTags().then(loadCourses);
                else if (section === 'tags') loadTags();
                else if (section === 'codes') loadPromoCodes();
                else if (section === 'airdrops') loadAirdrops();
                else if (section === 'feedback') loadFeedback();
                else if (section === 'socials') loadSocials();
            });
        }
    });

    // Logout
    logoutBtn.addEventListener('click', async () => {
        try {
            await auth.signOut();
            adminContainer.style.display = 'none';
            authContainer.style.display = 'flex';
            adminLoginForm.reset();
        } catch (error) {
            alert('Logout failed: ' + error.message);
        }
    });

    // ---------------- Tags ----------------
    async function loadTags() {
        try {
            const snapshot = await db.collection('courseTags').orderBy('name').get();
            const tags = snapshot.docs.map(doc => ({ id: doc.id, name: doc.data().name }));
            
            // Tag chips (with delete)
            if (tagsList) {
                tagsList.innerHTML = tags.length
                    ? tags.map(t => `
                        <div class="tag-chip">
                            <span>${escapeHtml(t.name)}</span>
                            <button type="button" class="delete-tag" data-id="${attr(t.id)}" title="Delete tag">&times;</button>
                        </div>
                    `).join('')
                    : '<p style="color: rgba(255,255,255,0.6);">No tags yet. Add your first one above.</p>';
                
                tagsList.querySelectorAll('.delete-tag').forEach(btn => {
                    btn.addEventListener('click', async () => {
                        if (!confirm('Delete this tag? Courses already using it will keep showing it until you edit them.')) return;
                        try {
                            await db.collection('courseTags').doc(btn.dataset.id).delete();
                            loadTags();
                        } catch (error) {
                            alert('Error deleting tag: ' + error.message);
                        }
                    });
                });
            }
            
            // Populate the course form's tag dropdown
            if (courseTagSelect) {
                const currentValue = courseTagSelect.value;
                courseTagSelect.innerHTML = '<option value="">Select a tag&hellip;</option>' +
                    tags.map(t => `<option value="${attr(t.name)}">${escapeHtml(t.name)}</option>`).join('');
                if (tags.some(t => t.name === currentValue)) {
                    courseTagSelect.value = currentValue;
                }
            }
            
            return tags;
        } catch (error) {
            console.error('Error loading tags:', error);
            return [];
        }
    }

    if (tagForm) {
        tagForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const input = document.getElementById('new-tag-name');
            const name = input.value.trim();
            if (!name) return;
            
            try {
                // Avoid duplicate tag names (case-insensitive)
                const existing = await db.collection('courseTags').get();
                const dupe = existing.docs.some(d => (d.data().name || '').toLowerCase() === name.toLowerCase());
                if (dupe) {
                    alert('A tag with that name already exists.');
                    return;
                }
                await db.collection('courseTags').add({ name, createdAt: firebase.firestore.FieldValue.serverTimestamp() });
                input.value = '';
                loadTags();
            } catch (error) {
                alert('Error adding tag: ' + error.message);
            }
        });
    }

    // ---------------- Course image upload ----------------
    if (courseImageFile) {
        courseImageFile.addEventListener('change', () => {
            const file = courseImageFile.files[0];
            if (!file) { courseImagePreview.innerHTML = ''; return; }
            const reader = new FileReader();
            reader.onload = (e) => {
                courseImagePreview.innerHTML = `<img src="${e.target.result}" style="max-height:120px;border-radius:8px;">`;
            };
            reader.readAsDataURL(file);
        });
    }

    async function uploadCourseImageIfNeeded() {
        const file = courseImageFile && courseImageFile.files[0];
        if (!file) {
            return courseImageUrl.value.trim(); // fall back to pasted URL
        }
        const path = `course-images/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
        const ref = storage.ref().child(path);
        const snapshot = await ref.put(file);
        return await snapshot.ref.getDownloadURL();
    }

    // ---------------- Add Course ----------------
    courseForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const title = document.getElementById('course-title').value.trim();
        const description = document.getElementById('course-description').value.trim();
        const courseId = document.getElementById('course-id').value.trim().toUpperCase();
        const tag = courseTagSelect.value;
        const price = parseInt(document.getElementById('course-price').value, 10) || 0;
        const hasCertificate = document.getElementById('course-has-certificate').checked;
        const url = document.getElementById('course-url').value.trim();
        
        if (!courseId) { alert('Please enter a Course ID.'); return; }
        if (!tag) { alert('Please select a classification tag (add one in the Tags section if none exist yet).'); return; }
        if (!courseImageFile.files[0] && !courseImageUrl.value.trim()) {
            alert('Please upload a course picture or paste an image URL.');
            return;
        }
        
        courseSubmitBtn.disabled = true;
        courseSubmitBtn.textContent = 'Saving...';
        
        try {
            // Enforce unique Course ID
            const dupeCheck = await db.collection('courses').where('courseId', '==', courseId).limit(1).get();
            if (!dupeCheck.empty) {
                alert(`Course ID "${courseId}" is already in use. Please choose a different one.`);
                return;
            }
            
            const image = await uploadCourseImageIfNeeded();
            
            const courseRef = db.collection('courses').doc();
            const batch = db.batch();
            batch.set(db.collection('courseLinks').doc(courseRef.id), { url });
            batch.set(courseRef, {
                courseId,
                title,
                description,
                image,
                price,
                tag,
                hasCertificate,
                createdAt: firebase.firestore.FieldValue.serverTimestamp(),
                source: 'admin-panel'
            });
            await batch.commit();
            
            courseForm.reset();
            courseImagePreview.innerHTML = '';
            document.getElementById('course-price').value = 50;
            
            loadCourses();
            loadDashboardData();
            
            alert('Course added successfully!');
        } catch (error) {
            alert('Error adding course: ' + error.message);
        } finally {
            courseSubmitBtn.disabled = false;
            courseSubmitBtn.textContent = 'Add Course';
        }
    });

    // ---------------- Existing courses (list, inline edit, delete) ----------------
    let cachedTags = [];
    async function loadCourses() {
        try {
            cachedTags = await db.collection('courseTags').orderBy('name').get()
                .then(snap => snap.docs.map(d => d.data().name));
            
            const coursesSnapshot = await db.collection('courses').orderBy('createdAt', 'desc').get();
            existingCourses.innerHTML = '';
            
            if (coursesSnapshot.empty) {
                existingCourses.innerHTML = '<div style="grid-column: 1 / -1; text-align: center; padding: 2rem; color: rgba(255, 255, 255, 0.7);">No courses in the database yet — add one above.</div>';
                return;
            }
            
            const tagOptions = (selected) => cachedTags.map(t =>
                `<option value="${attr(t)}" ${t === selected ? 'selected' : ''}>${escapeHtml(t)}</option>`
            ).join('') + (cachedTags.includes(selected) ? '' : `<option value="${attr(selected)}" selected>${escapeHtml(selected)}</option>`);
            
            coursesSnapshot.forEach(doc => {
                const course = doc.data();
                const courseElement = document.createElement('div');
                courseElement.className = 'course-card';
                
                courseElement.innerHTML = `
                    ${course.image ? `<img src="${attr(course.image)}" class="course-thumb" onerror="this.style.display='none'">` : ''}
                    <h4>${escapeHtml(course.title)}</h4>
                    <p>${escapeHtml(course.description)}</p>
                    <p><small>Course ID: <strong>${escapeHtml(course.courseId)}</strong> &middot; ${course.createdAt ? new Date(course.createdAt.toDate()).toLocaleDateString() : 'N/A'}</small></p>
                    
                    <div class="course-edit-row">
                        <select class="edit-tag" style="flex:1;">${tagOptions(course.tag)}</select>
                        <input type="number" class="edit-price" value="${course.price || 0}" min="0" style="width:90px;">
                        <label style="display:flex;align-items:center;gap:0.3rem;font-size:0.85rem;">
                            <input type="checkbox" class="edit-cert" ${course.hasCertificate ? 'checked' : ''} style="width:auto;"> Cert
                        </label>
                    </div>
                    
                    <div class="course-actions">
                        <button class="btn save-course" data-id="${doc.id}">Save Changes</button>
                        <button class="btn btn-danger delete-course" data-id="${doc.id}">Delete</button>
                    </div>
                `;
                
                existingCourses.appendChild(courseElement);
            });
            
            document.querySelectorAll('.save-course').forEach(btn => {
                btn.addEventListener('click', async () => {
                    const card = btn.closest('.course-card');
                    const tag = card.querySelector('.edit-tag').value;
                    const price = parseInt(card.querySelector('.edit-price').value, 10) || 0;
                    const hasCertificate = card.querySelector('.edit-cert').checked;
                    
                    btn.disabled = true;
                    btn.textContent = 'Saving...';
                    try {
                        await db.collection('courses').doc(btn.dataset.id).update({ tag, price, hasCertificate });
                        btn.textContent = 'Saved!';
                        setTimeout(() => { btn.textContent = 'Save Changes'; btn.disabled = false; }, 1200);
                    } catch (error) {
                        alert('Error saving course: ' + error.message);
                        btn.textContent = 'Save Changes';
                        btn.disabled = false;
                    }
                });
            });
            
            document.querySelectorAll('.delete-course').forEach(btn => {
                btn.addEventListener('click', async () => {
                    if (confirm('Are you sure you want to delete this course?')) {
                        try {
                            const batch = db.batch();
                            batch.delete(db.collection('courses').doc(btn.dataset.id));
                            batch.delete(db.collection('courseLinks').doc(btn.dataset.id));
                            await batch.commit();
                            loadCourses();
                            loadDashboardData();
                        } catch (error) {
                            alert('Error deleting course: ' + error.message);
                        }
                    }
                });
            });
        } catch (error) {
            console.error('Error loading courses:', error);
        }
    }

    // ---------------- Promo codes (one-time per user) ----------------
    async function loadPromoCodes() {
        if (!promoCodesList) return;
        try {
            const snapshot = await db.collection('promoCodes').get();
            
            if (snapshot.empty) {
                promoCodesList.innerHTML = '<p style="color: rgba(255,255,255,0.6);">No promo codes yet.</p>';
                return;
            }
            
            promoCodesList.innerHTML = snapshot.docs.map(doc => {
                const data = doc.data();
                return `
                    <div class="code-row">
                        <span class="code-label mono">${escapeHtml(doc.id)}</span>
                        <span style="color: rgba(255,255,255,0.8);">${Number(data.amount) || 0} LP</span>
                        <button type="button" class="btn btn-danger delete-promo-btn" data-code="${attr(doc.id)}">Delete</button>
                    </div>
                `;
            }).join('');
            
            promoCodesList.querySelectorAll('.delete-promo-btn').forEach(btn => {
                btn.addEventListener('click', async () => {
                    if (!confirm(`Delete promo code "${btn.dataset.code}"?`)) return;
                    try {
                        await db.collection('promoCodes').doc(btn.dataset.code).delete();
                        loadPromoCodes();
                    } catch (error) {
                        alert('Error deleting promo code: ' + error.message);
                    }
                });
            });
        } catch (error) {
            console.error('Error loading promo codes:', error);
        }
    }

    if (promoCodeForm) {
        promoCodeForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const code = document.getElementById('new-promo-code').value.trim().toUpperCase();
            const amount = parseInt(document.getElementById('new-promo-amount').value, 10);
            if (!code || !amount) return;
            
            try {
                const existing = await db.collection('promoCodes').doc(code).get();
                if (existing.exists) {
                    if (!confirm(`"${code}" already exists. Overwrite its amount?`)) return;
                }
                await db.collection('promoCodes').doc(code).set({
                    amount,
                    active: true,
                    createdAt: firebase.firestore.FieldValue.serverTimestamp()
                });
                document.getElementById('new-promo-code').value = '';
                document.getElementById('new-promo-amount').value = '';
                loadPromoCodes();
            } catch (error) {
                alert('Error adding promo code: ' + error.message);
            }
        });
    }

    // ---------------- Airdrops ----------------
    if (airdropForm) {
        airdropForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const amount = parseInt(document.getElementById('airdrop-amount').value, 10);
            const message = document.getElementById('airdrop-message').value.trim();
            const duration = parseInt(document.getElementById('airdrop-duration').value, 10);
            const unit = document.getElementById('airdrop-duration-unit').value;
            
            if (!amount || !duration) return;
            
            const msPerUnit = { minutes: 60000, hours: 3600000, days: 86400000 }[unit] || 3600000;
            const expiresAtDate = new Date(Date.now() + duration * msPerUnit);
            
            try {
                await db.collection('airdrops').add({
                    amount,
                    message,
                    active: true,
                    createdAt: firebase.firestore.FieldValue.serverTimestamp(),
                    expiresAt: firebase.firestore.Timestamp.fromDate(expiresAtDate),
                    createdBy: auth.currentUser ? auth.currentUser.uid : null
                });
                airdropForm.reset();
                document.getElementById('airdrop-duration').value = 4;
                loadAirdrops();
                alert("Airdrop launched! It will appear on every member's dashboard until claimed or expired.");
            } catch (error) {
                alert('Error creating airdrop: ' + error.message);
            }
        });
    }

    async function loadAirdrops() {
        if (!airdropsList) return;
        try {
            const snapshot = await db.collection('airdrops').get();
            
            if (snapshot.empty) {
                airdropsList.innerHTML = '<p style="color: rgba(255,255,255,0.6);">No airdrops yet.</p>';
                return;
            }
            
            const now = new Date();
            const airdrops = snapshot.docs.map(doc => {
                const data = doc.data();
                const expiresAt = data.expiresAt && data.expiresAt.toDate ? data.expiresAt.toDate() : null;
                const createdAt = data.createdAt && data.createdAt.toDate ? data.createdAt.toDate() : new Date(0);
                return { id: doc.id, ...data, expiresAt, createdAt };
            }).sort((a, b) => b.createdAt - a.createdAt).slice(0, 15);
            
            const rows = await Promise.all(airdrops.map(async (a) => {
                const claimsSnap = await db.collection('airdrops').doc(a.id).collection('claims').get();
                const isExpired = !a.expiresAt || a.expiresAt <= now;
                const status = !a.active ? 'Deactivated' : (isExpired ? 'Expired' : `Active until ${a.expiresAt.toLocaleString()}`);
                
                return `
                    <div class="airdrop-row ${isExpired || !a.active ? 'expired' : ''}">
                        <div class="airdrop-info">
                            <strong>${Number(a.amount) || 0} LP</strong> &mdash; ${escapeHtml(a.message || 'No message')}<br>
                            <small>${status} &middot; ${claimsSnap.size} claim(s)</small>
                        </div>
                        ${a.active && !isExpired ? `<button type="button" class="btn btn-danger deactivate-airdrop-btn" data-id="${attr(a.id)}">Deactivate</button>` : ''}
                    </div>
                `;
            }));
            
            airdropsList.innerHTML = rows.join('');
            
            airdropsList.querySelectorAll('.deactivate-airdrop-btn').forEach(btn => {
                btn.addEventListener('click', async () => {
                    try {
                        await db.collection('airdrops').doc(btn.dataset.id).update({ active: false });
                        loadAirdrops();
                    } catch (error) {
                        alert('Error deactivating airdrop: ' + error.message);
                    }
                });
            });
        } catch (error) {
            console.error('Error loading airdrops:', error);
        }
    }

    // ---------------- Feedback ----------------
    async function loadFeedback() {
        const list = document.getElementById('feedback-list');
        try {
            const snapshot = await db.collection('feedback').orderBy('createdAt', 'desc').limit(50).get();
            if (snapshot.empty) {
                list.innerHTML = '<p style="color: rgba(255,255,255,0.6);">No feedback yet.</p>';
                return;
            }
            list.innerHTML = snapshot.docs.map(doc => {
                const f = doc.data();
                const handled = f.status === 'handled';
                const when = f.createdAt && f.createdAt.toDate ? f.createdAt.toDate().toLocaleString() : '';
                return `
                    <div class="feedback-row ${handled ? 'handled' : ''}">
                        <strong>${escapeHtml(f.username)}</strong> &middot; ${escapeHtml(f.email)}<br>
                        <small>${escapeHtml(when)}${handled ? ' &middot; Handled' : ''}</small>
                        <p>${escapeHtml(f.message)}</p>
                        <a class="btn" href="mailto:${encodeURIComponent(f.email || '')}">Reply by email</a>
                        ${handled ? '' : `<button type="button" class="btn handle-feedback" data-id="${attr(doc.id)}">Mark handled</button>`}
                        <button type="button" class="btn btn-danger delete-feedback" data-id="${attr(doc.id)}">Delete</button>
                    </div>`;
            }).join('');
            
            const act = async (task) => {
                try { await task(); loadFeedback(); }
                catch (error) { alert('Could not update feedback: ' + error.message); }
            };
            list.querySelectorAll('.handle-feedback').forEach(btn => btn.addEventListener('click',
                () => act(() => db.collection('feedback').doc(btn.dataset.id).update({ status: 'handled' }))));
            list.querySelectorAll('.delete-feedback').forEach(btn => btn.addEventListener('click', () => {
                if (confirm('Delete this feedback?')) act(() => db.collection('feedback').doc(btn.dataset.id).delete());
            }));
        } catch (error) {
            console.error('Error loading feedback:', error);
            list.textContent = 'Could not load feedback: ' + error.message;
        }
    }

    // ---------------- Dashboard ----------------
    async function loadDashboardData() {
        try {
            const usersSnapshot = await db.collection('users').get();
            const totalUsers = usersSnapshot.size;
            document.getElementById('total-users').textContent = totalUsers;
            
            const coursesSnapshot = await db.collection('courses').get();
            const totalCourses = coursesSnapshot.size;
            document.getElementById('total-courses').textContent = totalCourses;
            
            let totalLP = 0;
            let activeUsers = 0;
            usersSnapshot.forEach(doc => {
                const userData = doc.data();
                totalLP += Number(userData.lp) || 0;
                if (userData.lastLogin || userData.lastClaimDate) {
                    activeUsers++;
                }
            });
            
            document.getElementById('total-lp').textContent = totalLP;
            document.getElementById('active-users').textContent = activeUsers;
            
        } catch (error) {
            console.error('Error loading dashboard data:', error);
        }
    }

    // ---------------- Users ----------------
    let allUsers = [];
    const userSearch = document.getElementById('user-search');
    userSearch.addEventListener('input', showUsers);

    async function loadUsers() {
        try {
            const snapshot = await db.collection('users').get();
            allUsers = snapshot.docs.map(doc => ({ ...doc.data(), uid: doc.id }));
            showUsers();
        } catch (error) {
            console.error('Error loading users:', error);
        }
        loadBanned();
    }

    function showUsers() {
        const term = userSearch.value.trim().toLowerCase();
        const users = allUsers.filter(u => !term ||
            [u.username, u.email, u.userCode].some(v => String(v || '').toLowerCase().includes(term)));
        usersTableBody.innerHTML = users.length ? '' : '<tr><td colspan="7" style="text-align: center;">No users found</td></tr>';

        users.forEach(user => {
            const row = document.createElement('tr');
            row.innerHTML = `
                <td>${escapeHtml(user.username) || 'N/A'}${user.restricted ? ' <small>(restricted)</small>' : ''}</td>
                <td>${escapeHtml(user.email) || 'N/A'}</td>
                <td>${escapeHtml(user.country) || 'N/A'}</td>
                <td>${Number(user.lp) || 0} LP</td>
                <td>${user.createdAt ? new Date(user.createdAt.toDate()).toLocaleDateString() : 'N/A'}</td>
                <td>${escapeHtml(user.userCode) || 'N/A'}</td>
                <td>${user.isAdmin ? 'Admin' : `
                    <button type="button" class="btn restrict-user">${user.restricted ? 'Unrestrict' : 'Restrict'}</button>
                    <button type="button" class="btn btn-danger delete-user">Delete</button>`}</td>
            `;
            if (!user.isAdmin) {
                row.querySelector('.restrict-user').addEventListener('click', () => toggleRestriction(user));
                row.querySelector('.delete-user').addEventListener('click', () => deleteUser(user));
            }
            usersTableBody.appendChild(row);
        });
    }

    async function toggleRestriction(user) {
        const restrict = !user.restricted;
        if (!confirm(`${restrict ? 'Restrict' : 'Unrestrict'} ${user.username || user.email}?`)) return;
        try {
            await db.collection('users').doc(user.uid).update({ restricted: restrict });
            loadUsers();
        } catch (error) {
            alert('Could not update this user: ' + error.message);
        }
    }

    async function deleteUser(user) {
        const name = user.username || user.email;
        if (!confirm(`DELETE ${name}?\n\nTheir LP, unlocked courses and chat messages will be erased for good.`)) return;
        try {
            const batch = db.batch();
            batch.set(db.collection('banned').doc(user.uid), {
                username: user.username || '',
                email: user.email || '',
                removedBy: auth.currentUser.uid,
                removedAt: firebase.firestore.FieldValue.serverTimestamp()
            });
            batch.delete(db.collection('users').doc(user.uid));
            if (user.userCode) batch.delete(db.collection('userIds').doc(user.userCode));
            await batch.commit();
        } catch (error) {
            alert('Could not delete this user: ' + error.message);
            return;
        }
        try {
            const messages = (await db.collection('globalChat').where('userId', '==', user.uid).get()).docs;
            for (let i = 0; i < messages.length; i += 400) {
                const batch = db.batch();
                messages.slice(i, i + 400).forEach(m => batch.delete(m.ref));
                await batch.commit();
            }
            alert(`${name} was deleted.`);
        } catch (error) {
            alert(`${name} was deleted, but some chat messages remain: ${error.message}`);
        }
        loadUsers();
    }

    async function loadBanned() {
        const list = document.getElementById('banned-list');
        try {
            const snapshot = await db.collection('banned').get();
            list.innerHTML = snapshot.empty ? '<p style="color: rgba(255,255,255,0.6);">None.</p>' : '';
            snapshot.docs.forEach(doc => {
                const b = doc.data();
                const row = document.createElement('div');
                row.className = 'feedback-row';
                row.innerHTML = `<strong>${escapeHtml(b.username)}</strong> &middot; ${escapeHtml(b.email)}
                    <br><button type="button" class="btn">Allow back</button>`;
                row.querySelector('button').addEventListener('click', async () => {
                    if (!confirm('Allow this login again? They start with a fresh account.')) return;
                    try {
                        await db.collection('banned').doc(doc.id).delete();
                        loadUsers();
                    } catch (error) {
                        alert('Could not allow them back: ' + error.message);
                    }
                });
                list.appendChild(row);
            });
        } catch (error) {
            list.textContent = 'Could not load this list. Have you published the new rules?';
        }
    }

    // ---------------- Social links ----------------
    async function loadSocials() {
        const list = document.getElementById('socials-admin-list');
        try {
            const snapshot = await db.collection('socials').get();
            list.innerHTML = snapshot.empty ? '<p style="color: rgba(255,255,255,0.6);">No links yet.</p>' : '';
            snapshot.docs.forEach(doc => {
                const s = doc.data();
                const row = document.createElement('div');
                row.className = 'feedback-row';
                row.innerHTML = `<strong>${escapeHtml(s.name)}</strong><br><small>${escapeHtml(s.url)}</small><br>
                    <button type="button" class="btn btn-danger">Remove</button>`;
                row.querySelector('button').addEventListener('click', async () => {
                    if (!confirm('Remove this link?')) return;
                    try {
                        await db.collection('socials').doc(doc.id).delete();
                        loadSocials();
                    } catch (error) {
                        alert('Could not remove it: ' + error.message);
                    }
                });
                list.appendChild(row);
            });
        } catch (error) {
            list.textContent = 'Could not load the links: ' + error.message;
        }
    }

    document.getElementById('social-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = document.getElementById('social-name').value.trim();
        const url = document.getElementById('social-url').value.trim();
        if (!name || !/^https?:\/\//i.test(url)) {
            alert('Enter a name and a link that starts with https://');
            return;
        }
        try {
            await db.collection('socials').add({ name, url });
            e.target.reset();
            loadSocials();
        } catch (error) {
            alert('Could not add the link: ' + error.message);
        }
    });

    // Check if user is already logged in
    auth.onAuthStateChanged(async (user) => {
        hideLoaderOnce();
        if (user) {
            // Check if logged in user is an admin
            const isAdmin = await checkIsAdmin(user.uid);
            
            if (isAdmin) {
                authContainer.style.display = 'none';
                adminContainer.style.display = 'block';
                loadEverything();
            } else {
                // Not an admin, sign them out
                await auth.signOut();
                authContainer.style.display = 'flex';
                alert('Access denied. Admin privileges required.');
            }
        } else {
            authContainer.style.display = 'flex';
        }
    });
});
