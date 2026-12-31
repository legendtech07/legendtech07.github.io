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

    // Hide the loader as soon as we actually know the auth state, instead of
    // waiting a fixed, artificial delay on every single load. A short max-wait
    // fallback still hides it even if Firebase is slow to respond (e.g. flaky
    // network), so the loader can never hang forever.
    let loaderHidden = false;
    function hideLoaderOnce() {
        if (loaderHidden) return;
        loaderHidden = true;
        const loader = document.getElementById('loader');
        if (loader) loader.style.display = 'none';
    }
    setTimeout(hideLoaderOnce, 4000); // safety net for slow/broken connections
    checkAuthState(hideLoaderOnce);
    
    // Currency conversion rates
    const currencyRates = {
        'NG': { code: 'NGN', symbol: '₦', rate: 1 },
        'US': { code: 'USD', symbol: '$', rate: 0.0022 },
        'GB': { code: 'GBP', symbol: '£', rate: 0.0017 },
        'ES': { code: 'EUR', symbol: '€', rate: 0.0020 },
        'FR': { code: 'EUR', symbol: '€', rate: 0.0020 },
        'DE': { code: 'EUR', symbol: '€', rate: 0.0020 },
        'IN': { code: 'INR', symbol: '₹', rate: 0.18 },
        'BR': { code: 'BRL', symbol: 'R$', rate: 0.011 },
        'CA': { code: 'CAD', symbol: 'CA$', rate: 0.0029 },
        'AU': { code: 'AUD', symbol: 'A$', rate: 0.0033 }
    };
    
    // LP Packages in Naira
    const lpPackages = [
        { amount: 100, price: 500 },
        { amount: 500, price: 2500 },
        { amount: 1000, price: 4500 },
        { amount: 5000, price: 20000 },
        { amount: 15000, price: 50000 }
    ];

    // Courses live in the database. Their private links are stored separately
    // (courseLinks) so only people who unlocked a course can read them.
    
    // LP is bought through WhatsApp: the admin approves the payment on
    // approve.html and the LP lands in the user's account.
    const WHATSAPP_NUMBER = '2347048929112';
    
    // Global chat messages (all users can see these)
    const globalChatMessages = [
        { username: "Admin", message: "Welcome to Legend Tech community chat!", time: "10:00 AM" },
        { username: "User123", message: "Hello everyone! How's the learning going?", time: "10:05 AM" },
        { username: "TechGuru", message: "Just completed the React course. It was amazing!", time: "10:15 AM" },
        { username: "Admin", message: "Hello guys, legend tech library is out. Get ebooks for free!!! https://legendtechlibray.netlify.app/", time: "10:20 AM" }
    ];
    
    // User data
    let currentUser = null;
    let currentStreak = 0;
    
    // NEW: Chat reply system
    let replyingToMessage = null;
    
    // Managers
    let notificationManager = null;
    let announcementManager = null;
    let broadcastManager = null;
    
    // DOM Elements
    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');
    const showRegister = document.getElementById('show-register');
    const showLogin = document.getElementById('show-login');
    const authTabs = document.querySelectorAll('.auth-tab');
    const appContainer = document.getElementById('app-container');
    const navItems = document.querySelectorAll('.nav-item');
    const pages = document.querySelectorAll('.page');
    const claimBtn = document.getElementById('claim-btn');
    const streakContainer = document.getElementById('streak-container');
    const lpBalanceDisplay = document.getElementById('lp-balance');
    const userLpDisplay = document.getElementById('user-lp-display');
    const userAvatar = document.getElementById('user-avatar');
    const redeemBtn = document.getElementById('redeem-btn');
    const promoCodeInput = document.getElementById('promo-code-input');
    const lpPackagesContainer = document.getElementById('lp-packages');
    const coursesContainer = document.getElementById('courses-container');
    const chatMessagesContainer = document.getElementById('chat-messages');
    const chatInput = document.getElementById('chat-input');
    const sendBtn = document.getElementById('send-btn');
    const feedbackMessage = document.getElementById('feedback-message');
    const sendFeedbackBtn = document.getElementById('send-feedback');
    const courseModal = document.getElementById('course-modal');
    const closeCourseModal = document.getElementById('close-course-modal');
    const cancelPurchase = document.getElementById('cancel-purchase');
    const confirmPurchase = document.getElementById('confirm-purchase');
    const courseCostDisplay = document.getElementById('course-cost');
    const userLpModal = document.getElementById('user-lp-modal');
    const purchaseError = document.getElementById('purchase-error');
    const successModal = document.getElementById('success-modal');
    const closeSuccessModal = document.getElementById('close-success-modal');
    const closeSuccessBtn = document.getElementById('close-success-btn');
    const successMessage = document.getElementById('success-message');
    
    // Notification System Class
    class NotificationManager {
        constructor(db) {
            this.db = db;
            this.notifications = [];
            this.unreadCount = 0;
        }
        
        async init() {
            await this.loadNotifications();
            this.setupRealTimeListener();
            this.renderNotifications();
            this.updateBadge();
            this.setupEventListeners();
        }
        
        async loadNotifications() {
            try {
                const snapshot = await this.db.collection('notifications')
                    .orderBy('createdAt', 'desc')
                    .limit(20)
                    .get();
                
                this.notifications = [];
                snapshot.forEach(doc => {
                    const data = doc.data();
                    this.notifications.push({
                        id: doc.id,
                        title: data.title || 'Notification',
                        message: data.message || '',
                        icon: data.icon || '🔔',
                        type: data.type || 'info',
                        createdAt: data.createdAt,
                        read: false
                    });
                });
                
                this.loadReadStatus();
                
            } catch (error) {
                console.error('Error loading notifications:', error);
            }
        }
        
        loadReadStatus() {
            const readNotifications = readList('readNotifications');
            this.notifications.forEach(notification => {
                notification.read = readNotifications.includes(notification.id);
            });
            this.calculateUnreadCount();
        }
        
        // Extra items that do not come from the notifications collection
        // (this user's purchases, and broadcasts)
        setExtra(source, items) {
            items.forEach(item => { item.source = source; });
            const fresh = items.filter(i => !this.notifications.some(n => n.id === i.id));
            const time = n => (n.createdAt && n.createdAt.toMillis) ? n.createdAt.toMillis() : Date.now();
            this.notifications = this.notifications.filter(n => n.source !== source)
                .concat(items).sort((a, b) => time(b) - time(a));
            this.loadReadStatus();
            this.renderNotifications();
            this.updateBadge();
            fresh.filter(p => !p.read).slice(0, 3).forEach(p => this.showNewNotificationPopup(p));
        }
        
        calculateUnreadCount() {
            this.unreadCount = this.notifications.filter(n => !n.read).length;
        }
        
        setupRealTimeListener() {
            this.db.collection('notifications')
                .orderBy('createdAt', 'desc')
                .limit(20)
                .onSnapshot((snapshot) => {
                    snapshot.docChanges().forEach((change) => {
                        if (change.type === 'added') {
                            const data = change.doc.data();
                            const newNotification = {
                                id: change.doc.id,
                                title: data.title || 'Notification',
                                message: data.message || '',
                                icon: data.icon || '🔔',
                                type: data.type || 'info',
                                createdAt: data.createdAt,
                                read: false
                            };
                            
                            // Check if it's already in the array
                            if (!this.notifications.find(n => n.id === newNotification.id)) {
                                this.notifications.unshift(newNotification);
                                this.loadReadStatus();
                                this.renderNotifications();
                                this.updateBadge();
                                
                                // Show popup for new notifications
                                this.showNewNotificationPopup(newNotification);
                            }
                        }
                    });
                });
        }
        
        showNewNotificationPopup(notification) {
            // Create popup element
            const popup = document.createElement('div');
            popup.className = 'notification-popup';
            popup.innerHTML = `
                <div style="display: flex; align-items: flex-start; gap: 10px;">
                    <div style="font-size: 20px;">${escapeHtml(notification.icon)}</div>
                    <div style="flex: 1;">
                        <div style="font-weight: bold; margin-bottom: 5px; font-size: 14px; color: var(--accent);">${escapeHtml(notification.title)}</div>
                        <div style="font-size: 12px; opacity: 0.9; color: white;">${escapeHtml(notification.message)}</div>
                    </div>
                    <button onclick="this.parentElement.parentElement.remove()" 
                            style="background: none; border: none; color: white; cursor: pointer; font-size: 16px; padding: 0;">
                        ✕
                    </button>
                </div>
            `;
            
            let stack = document.getElementById('popup-stack');
            if (!stack) {
                stack = document.createElement('div');
                stack.id = 'popup-stack';
                document.body.appendChild(stack);
            }
            stack.appendChild(popup);
            
            // Auto remove after 5 seconds
            setTimeout(() => {
                if (popup.parentElement) {
                    popup.remove();
                }
            }, 5000);
        }
        
        renderNotifications() {
            const notificationList = document.querySelector('.notification-list');
            if (!notificationList) return;
            
            notificationList.innerHTML = '';
            
            if (this.notifications.length === 0) {
                notificationList.innerHTML = `
                    <div class="empty-notifications">
                        <div style="font-size: 2rem; margin-bottom: 1rem;">🔔</div>
                        <p>No notifications yet</p>
                    </div>
                `;
                return;
            }
            
            this.notifications.forEach(notification => {
                const notificationItem = document.createElement('div');
                notificationItem.className = `notification-item ${notification.read ? 'read' : 'unread'}`;
                
                const timeAgo = notification.createdAt ? 
                    this.getTimeAgo(notification.createdAt.toDate()) : 'Recently';
                
                notificationItem.innerHTML = `
                    <div class="notification-icon">${escapeHtml(notification.icon)}</div>
                    <div class="notification-content">
                        <p style="margin: 0 0 5px 0; font-weight: bold; font-size: 13px;">${escapeHtml(notification.title)}</p>
                        <p style="margin: 0 0 5px 0; font-size: 12px;">${escapeHtml(notification.message)}</p>
                        <small>${timeAgo}</small>
                    </div>
                `;
                
                notificationItem.addEventListener('click', () => {
                    this.markAsRead(notification.id);
                });
                
                notificationList.appendChild(notificationItem);
            });
        }
        
        getTimeAgo(date) {
            const now = new Date();
            const diffInSeconds = Math.floor((now - date) / 1000);
            
            if (diffInSeconds < 60) return 'Just now';
            if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m ago`;
            if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h ago`;
            return `${Math.floor(diffInSeconds / 86400)}d ago`;
        }
        
        markAsRead(notificationId) {
            const readNotifications = JSON.parse(localStorage.getItem('readNotifications')) || [];
            if (!readNotifications.includes(notificationId)) {
                readNotifications.push(notificationId);
                localStorage.setItem('readNotifications', JSON.stringify(readNotifications));
                
                // Update UI
                const notification = this.notifications.find(n => n.id === notificationId);
                if (notification) {
                    notification.read = true;
                }
                
                this.calculateUnreadCount();
                this.updateBadge();
                this.renderNotifications();
            }
        }
        
        markAllAsRead() {
            const ids = new Set(readList('readNotifications'));
            this.notifications.forEach(n => ids.add(n.id));
            writeList('readNotifications', [...ids]);
            
            this.notifications.forEach(notification => {
                notification.read = true;
            });
            
            this.calculateUnreadCount();
            this.updateBadge();
            this.renderNotifications();
        }
        
        updateBadge() {
            const badge = document.querySelector('.notification-badge');
            const countElement = document.querySelector('.notification-count');
            
            if (badge) {
                if (this.unreadCount > 0) {
                    badge.textContent = this.unreadCount > 9 ? '9+' : this.unreadCount;
                    badge.style.display = 'flex';
                } else {
                    badge.style.display = 'none';
                }
            }
            
            if (countElement) {
                countElement.textContent = `${this.unreadCount} unread`;
            }
            
            // Show/hide footer based on unread count
            const footer = document.querySelector('.notification-footer');
            if (footer) {
                footer.style.display = this.unreadCount > 0 ? 'block' : 'none';
            }
        }
        
        setupEventListeners() {
            const notificationButton = document.querySelector('.notification-button');
            const dropdown = document.querySelector('.notification-dropdown');
            const markAllReadBtn = document.querySelector('.mark-all-read');
            
            if (notificationButton && dropdown) {
                notificationButton.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const isVisible = dropdown.style.display === 'block';
                    dropdown.style.display = isVisible ? 'none' : 'block';
                });
            }
            
            if (markAllReadBtn) {
                markAllReadBtn.addEventListener('click', () => {
                    this.markAllAsRead();
                });
            }
            
            // Close dropdown when clicking outside
            document.addEventListener('click', (e) => {
                if (!e.target.closest('.notification-container')) {
                    if (dropdown) {
                        dropdown.style.display = 'none';
                    }
                }
            });
        }
        
        getUnreadCount() {
            return this.unreadCount;
        }
    }
    
    // Saved "already seen" lists. Never let bad or blocked storage break the app.
    function readList(key) {
        try { return JSON.parse(localStorage.getItem(key)) || []; } catch (error) { return []; }
    }
    function writeList(key, list) {
        try { localStorage.setItem(key, JSON.stringify(list)); } catch (error) { /* private mode */ }
    }
    
    // ---- Announcements: ONE window at a time ----
    class AnnouncementManager {
        constructor(db) {
            this.db = db;
            this.announcements = [];
            this.seen = new Set(readList('seenAnnouncements'));
            this.modal = null;
        }
        
        init() {
            // A single listener does both the first load and later updates.
            // Sorting here means Firestore needs no special index.
            this.db.collection('announcements').where('active', '==', true).onSnapshot(snapshot => {
                const time = a => (a.createdAt && a.createdAt.toMillis) ? a.createdAt.toMillis() : Date.now();
                this.announcements = snapshot.docs.map(doc => {
                    const data = doc.data();
                    return {
                        id: doc.id,
                        title: data.title || 'Announcement',
                        message: data.message || '',
                        type: data.type || 'general',
                        priority: ['high', 'medium', 'low'].includes(data.priority) ? data.priority : 'medium',
                        createdAt: data.createdAt
                    };
                }).sort((a, b) => time(b) - time(a));
                this.loadDashboardAnnouncements();
                // Wait for the disclaimer, so the two windows never stack
                Promise.resolve(window.disclaimerClosed).then(() => this.showNew());
            }, error => console.error('Error loading announcements:', error));
        }
        
        showNew() {
            if (this.modal) return;
            const order = { high: 3, medium: 2, low: 1 };
            const unseen = this.announcements
                .filter(a => !this.seen.has(a.id))
                .sort((a, b) => order[b.priority] - order[a.priority]);
            if (unseen.length) this.showAnnouncementModal(unseen);
        }
        
        markSeen(items) {
            items.forEach(a => this.seen.add(a.id));
            writeList('seenAnnouncements', [...this.seen]);
        }
        
        showAnnouncementModal(list) {
            if (this.modal) return;
            const modal = document.createElement('div');
            modal.className = 'announcement-modal';
            this.modal = modal;
            let index = 0;
            
            const close = () => {
                this.markSeen(list); // closing means "don't show these again"
                modal.remove();
                this.modal = null;
                this.showNew(); // anything that arrived while it was open
            };
            const draw = () => {
                const a = list[index];
                modal.innerHTML = `
                    <div class="announcement-content">
                        <button type="button" class="announcement-x" aria-label="Close">&times;</button>
                        <span class="badge priority-${a.priority}">${a.priority.toUpperCase()} PRIORITY</span>
                        <h2>${this.getTypeIcon(a.type)} ${escapeHtml(a.title)}</h2>
                        <div class="announcement-message">${escapeHtml(a.message)}</div>
                        <div class="announcement-buttons">
                            <button type="button" class="btn btn-prev" ${index === 0 ? 'style="visibility:hidden"' : ''}>← Previous</button>
                            <span>${index + 1} of ${list.length}</span>
                            <button type="button" class="btn btn-next">${index === list.length - 1 ? 'Got it!' : 'Next →'}</button>
                        </div>
                    </div>`;
                modal.querySelector('.announcement-x').addEventListener('click', close);
                modal.querySelector('.btn-prev').addEventListener('click', () => { index--; draw(); });
                modal.querySelector('.btn-next').addEventListener('click', () => {
                    this.markSeen([a]);
                    if (index === list.length - 1) close();
                    else { index++; draw(); }
                });
            };
            modal.addEventListener('click', e => { if (e.target === modal) close(); });
            draw();
            document.body.appendChild(modal);
        }
        
        getTypeIcon(type) {
            const icons = { general: '📢', important: '🚨', update: '🔄', maintenance: '🔧', event: '🎉' };
            return icons[type] || '📢';
        }
        
        loadDashboardAnnouncements() {
            const list = document.getElementById('announcements-list');
            const section = document.getElementById('announcements-section');
            if (!list || !section) return;
            const latest = this.announcements.slice(0, 3);
            section.style.display = latest.length ? 'block' : 'none';
            list.innerHTML = latest.map(a => `
                <div class="announcement-item">
                    <div style="font-weight: bold; color: var(--accent); margin-bottom: 0.3rem;">
                        ${this.getTypeIcon(a.type)} ${escapeHtml(a.title)}
                    </div>
                    <div style="font-size: 0.8rem; opacity: 0.7; margin-bottom: 0.4rem;">
                        <span class="badge priority-${a.priority}">${a.priority}</span>
                        • ${a.createdAt && a.createdAt.toDate ? a.createdAt.toDate().toLocaleDateString() : 'Recently'}
                    </div>
                    <div style="font-size: 0.9rem;">${escapeHtml(a.message)}</div>
                </div>
            `).join('');
        }
    }
    
    // ---- Broadcasts from the last 7 days ----
    // "Push Notification" goes to the bell, "Site Announcement" is a banner
    // at the top, "Both" does both.
    class BroadcastManager {
        constructor(db) {
            this.db = db;
            this.seen = new Set(readList('seenBroadcasts'));
            this.shown = new Set();
        }
        
        init() {
            const weekAgo = new Date(Date.now() - 7 * 86400000);
            this.db.collection('broadcasts')
                .where('sentAt', '>', weekAgo)
                .orderBy('sentAt', 'desc')
                .limit(10)
                .onSnapshot(snapshot => {
                    const mine = snapshot.docs
                        .map(doc => ({ id: doc.id, ...doc.data() }))
                        .filter(b => this.isForMe(b));
                    notificationManager.setExtra('broadcast', mine
                        .filter(b => b.method !== 'announcement')
                        .map(b => ({
                            id: 'broadcast-' + b.id,
                            title: b.title || 'Broadcast',
                            message: b.message || '',
                            icon: '📢',
                            createdAt: b.sentAt,
                            read: false
                        })));
                    mine.filter(b => b.method === 'announcement' || b.method === 'both')
                        .forEach(b => this.showBanner(b));
                }, error => console.error('Error loading broadcasts:', error));
        }
        
        // "New" = joined in the last 7 days. "Active" = claimed a daily reward
        // in the last 7 days.
        isForMe(broadcast) {
            if (broadcast.broadcastType === 'new') {
                const joined = currentUser.createdAt;
                return !!(joined && joined.toMillis && Date.now() - joined.toMillis() < 7 * 86400000);
            }
            if (broadcast.broadcastType === 'active') {
                const last = lastClaimDayOf(currentUser);
                return !!last && dayNumber(Date.now()) - last <= 7;
            }
            return true;
        }
        
        showBanner(broadcast) {
            if (this.seen.has(broadcast.id) || this.shown.has(broadcast.id)) return;
            this.shown.add(broadcast.id);
            
            let stack = document.getElementById('banner-stack');
            if (!stack) {
                stack = document.createElement('div');
                stack.id = 'banner-stack';
                document.body.appendChild(stack);
            }
            const banner = document.createElement('div');
            banner.className = 'broadcast-banner';
            banner.innerHTML = `
                <div><strong>📢 ${escapeHtml(broadcast.title)}:</strong> ${escapeHtml(broadcast.message)}</div>
                <button type="button">Got it!</button>`;
            const dismiss = () => {
                banner.remove();
                this.seen.add(broadcast.id);
                writeList('seenBroadcasts', [...this.seen]);
            };
            banner.querySelector('button').addEventListener('click', dismiss);
            stack.appendChild(banner);
            // Start the 15 seconds only once the disclaimer is out of the way
            Promise.resolve(window.disclaimerClosed).then(() => setTimeout(dismiss, 15000));
        }
    }

    // Reply preview bar (element already exists in index.html)
    const replyContainer = document.getElementById('reply-preview');
    
    function renderReplyPreview() {
        if (!replyingToMessage) {
            replyContainer.style.display = 'none';
            replyContainer.innerHTML = '';
            return;
        }
        replyContainer.style.display = 'flex';
        replyContainer.innerHTML = `
            <span>↪ Replying to <strong>${escapeHtml(replyingToMessage.username)}</strong>: ${escapeHtml(truncateText(replyingToMessage.message, 60))}</span>
            <button type="button" id="cancel-reply-btn" title="Cancel reply">✕</button>
        `;
        document.getElementById('cancel-reply-btn').addEventListener('click', () => {
            replyingToMessage = null;
            renderReplyPreview();
        });
    }
    
    // Makes user text safe to place in HTML, including inside "quotes"
    function escapeHtml(text) {
        return String(text == null ? '' : text).replace(/[&<>"']/g,
            c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }
    
    function truncateText(text, maxLength) {
        if (!text) return '';
        return text.length > maxLength ? text.slice(0, maxLength) + '…' : text;
    }
    
    // Turns a RAW message into safe HTML with clickable links and @mentions.
    // Every piece is escaped separately, so a message can never add markup.
    function formatMessage(raw) {
        const text = String(raw == null ? '' : raw);
        const pattern = /((?:https?:\/\/|www\.)[^\s<>"']+)|@(\w+)/g;
        let html = '';
        let last = 0;
        text.replace(pattern, (match, url, name, offset) => {
            html += escapeHtml(text.slice(last, offset));
            if (url) {
                const href = url.startsWith('http') ? url : `https://${url}`;
                html += `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(url)}</a>`;
            } else {
                html += `<span class="mention" style="color: var(--accent); font-weight: bold;">@${escapeHtml(name)}</span>`;
            }
            last = offset + match.length;
            return match;
        });
        return html + escapeHtml(text.slice(last));
    }
    
    // Add the logout button to the header (only ever one)
    function addLogoutButton() {
        const userInfo = document.querySelector('.user-info');
        if (userInfo.querySelector('.logout-btn')) return;
        const logoutBtn = document.createElement('button');
        logoutBtn.innerHTML = '<i class="fas fa-sign-out-alt"></i>';
        logoutBtn.className = 'logout-btn';
        logoutBtn.style.background = 'rgba(220, 53, 69, 0.2)';
        logoutBtn.style.border = '1px solid rgba(220, 53, 69, 0.3)';
        logoutBtn.style.color = '#dc3545';
        logoutBtn.style.padding = '0.5rem';
        logoutBtn.style.borderRadius = '8px';
        logoutBtn.style.marginLeft = '0.5rem';
        logoutBtn.style.cursor = 'pointer';
        logoutBtn.title = 'Logout';
        
        logoutBtn.addEventListener('click', handleLogout);
        userInfo.appendChild(logoutBtn);
    }
        
    // ---- Login state ----
    // This listener is the ONLY place that starts the app. The login and
    // register forms just talk to Firebase Authentication, and this reacts.
    let sessionUid = null;          // who the app is currently running for
    let pendingRegistration = null; // set while a new account is being saved

    function checkAuthState(onSettled) {
        auth.onAuthStateChanged(async (user) => {
            // Logged out, or switched account (even in another tab): reload, so
            // nothing from the previous account is left behind.
            if (sessionUid && (!user || user.uid !== sessionUid)) {
                window.location.reload();
                return;
            }
            if (!user) {
                document.getElementById('auth-container').style.display = 'flex';
                onSettled();
                return;
            }
            if (sessionUid === user.uid) return; // already running
            sessionUid = user.uid;

            try {
                // A brand-new account: wait until its profile has been saved
                const registration = pendingRegistration ? await pendingRegistration : null;
                if (await isRemoved(user.uid)) {
                    onSettled();
                    alert('This account has been removed by an administrator.');
                    await auth.signOut(); // the listener then reloads the page
                    return;
                }
                currentUser = await loadOrRepairUser(user, registration);

                document.getElementById('auth-container').style.display = 'none';
                appContainer.style.display = 'grid';
                onSettled();
                await initializeApp();
            } catch (error) {
                console.error('Error starting the app:', error);
                onSettled();
                alert('We could not load your account. Check your internet connection and refresh the page.');
            }
        });
    }

    async function isRemoved(uid) {
        try {
            return (await db.collection('banned').doc(uid).get()).exists;
        } catch (error) {
            console.error('Could not check the account:', error);
            return false;
        }
    }

    // Reads the user's profile and fills in anything missing. Older accounts
    // lack some fields, and an interrupted registration can leave an account
    // with no profile at all. Existing valid values are never overwritten.
    async function loadOrRepairUser(user, registration) {
        const ref = db.collection('users').doc(user.uid);
        const snap = await ref.get();
        const data = snap.exists ? snap.data() : {};

        const defaults = {
            username: (registration && registration.username) || (user.email || 'Student').split('@')[0].slice(0, 40),
            email: user.email || '',
            country: (registration && registration.country) || 'NG',
            lp: snap.exists ? 0 : 100,
            streak: 0,
            lastClaimDate: null,
            unlockedCourses: [],
            usedBonusCodes: [],
            usedPromoCodes: []
        };

        const fixes = {};
        Object.keys(defaults).forEach(key => {
            if (data[key] === undefined) fixes[key] = defaults[key];
        });
        if (!data.username) fixes.username = defaults.username;
        if (!data.country) fixes.country = defaults.country;
        ['lp', 'streak'].forEach(key => {
            if (data[key] !== undefined && !Number.isFinite(data[key])) fixes[key] = Number(data[key]) || 0;
        });
        ['unlockedCourses', 'usedBonusCodes', 'usedPromoCodes'].forEach(key => {
            if (data[key] !== undefined && !Array.isArray(data[key])) fixes[key] = [];
        });
        if (!snap.exists) fixes.createdAt = firebase.firestore.FieldValue.serverTimestamp();

        if (Object.keys(fixes).length) {
            try {
                await ref.set(fixes, { merge: true });
            } catch (error) {
                console.error('Could not repair the profile:', error);
                if (!snap.exists) throw error;
            }
        }
        return { uid: user.uid, ...data, ...fixes };
    }

    // Logout (the login listener above reloads the page)
    async function handleLogout() {
        try {
            await auth.signOut();
        } catch (error) {
            console.error('Logout error:', error);
            alert('Logout failed: ' + error.message);
        }
    }
    
    // Plain-language versions of the common Firebase errors
    function authErrorMessage(error) {
        const messages = {
            'auth/email-already-in-use': 'That email already has an account. Please use the Login tab.',
            'auth/invalid-email': 'That email address is not valid.',
            'auth/weak-password': 'Your password needs at least 6 characters.',
            'auth/user-not-found': 'Wrong email or password.',
            'auth/wrong-password': 'Wrong email or password.',
            'auth/invalid-login-credentials': 'Wrong email or password.',
            'auth/internal-error': 'Login failed. Check your email and password, then try again.',
            'auth/too-many-requests': 'Too many attempts. Please wait a few minutes.',
            'auth/network-request-failed': 'No internet connection. Please try again.'
        };
        return messages[error.code] || error.message;
    }
    
    // Auth Tab Switching
    authTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            authTabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            
            document.querySelectorAll('.auth-form').forEach(form => {
                form.classList.remove('active');
            });
            
            document.getElementById(`${tab.dataset.tab}-form`).classList.add('active');
        });
    });
    
    showRegister.addEventListener('click', (e) => {
        e.preventDefault();
        document.querySelector('.auth-tab[data-tab="register"]').click();
    });
    
    showLogin.addEventListener('click', (e) => {
        e.preventDefault();
        document.querySelector('.auth-tab[data-tab="login"]').click();
    });
    
    // Register Form Submission
    registerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const username = document.getElementById('register-username').value.trim();
        const email = document.getElementById('register-email').value.trim();
        const password = document.getElementById('register-password').value;
        const country = document.getElementById('register-country').value;
        const button = registerForm.querySelector('button[type="submit"]');
        if (!username) { alert('Please choose a username.'); return; }
        
        button.disabled = true;
        button.textContent = 'Creating account...';
        let finishRegistration;
        pendingRegistration = new Promise(resolve => { finishRegistration = resolve; });
        
        try {
            const { user } = await auth.createUserWithEmailAndPassword(email, password);
            await db.collection('users').doc(user.uid).set({
                username,
                email,
                country,
                lp: 100, // Starting LP
                streak: 0,
                lastClaimDate: null,
                unlockedCourses: [],
                usedBonusCodes: [],
                usedPromoCodes: [],
                createdAt: firebase.firestore.FieldValue.serverTimestamp()
            });
            showSuccess('Registration successful! Welcome to Legend Tech Education.');
        } catch (error) {
            console.error('Registration error:', error);
            // If the account exists but saving the profile failed, the login
            // listener finishes the job with these details.
            if (!auth.currentUser) alert(authErrorMessage(error));
        } finally {
            finishRegistration({ username, country });
            button.disabled = false;
            button.textContent = 'Register';
        }
    });
    
    // Login Form Submission
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const email = document.getElementById('login-email').value.trim();
        const password = document.getElementById('login-password').value;
        const button = loginForm.querySelector('button[type="submit"]');
        
        button.disabled = true;
        button.textContent = 'Logging in...';
        try {
            await auth.signInWithEmailAndPassword(email, password);
        } catch (error) {
            alert(authErrorMessage(error));
        } finally {
            button.disabled = false;
            button.textContent = 'Login';
        }
    });
    
    // Initialize App - MAKE THIS ASYNC
    async function initializeApp() {
        // Update user info
        userAvatar.textContent = currentUser.username.charAt(0).toUpperCase();
        updateLpDisplay();
        
        // Add logout button
        addLogoutButton();
        
        // Initialize notification system - FIXED: Use await
        notificationManager = new NotificationManager(db);
        await notificationManager.init();
        
        announcementManager = new AnnouncementManager(db);
        announcementManager.init();
        
        broadcastManager = new BroadcastManager(db);
        broadcastManager.init();
        
        await ensureUserCode();
        applyRestriction();
        watchSocials();
        watchProfile();
        watchPurchases();
        
        // Initialize streak
        initializeStreak();
        
        // Initialize LP packages based on country
        initializeLpPackages();
        
        // Initialize courses (now loads from Firestore too)
        initializeCourses();
        
        // Check for an active admin-created airdrop the user hasn't claimed
        initializeAirdrop();
        
        // Initialize chat (FIXED: now uses global chat)
        initializeChat();
        
        // Set up page navigation
        setupNavigation();
    }
    
    function updateLpDisplay() {
        const lp = currentUser.lp || 0;
        lpBalanceDisplay.textContent = `${lp} LP`;
        userLpDisplay.textContent = `${lp} LP`;
        userLpModal.textContent = lp;
    }
    
    // Day number in Nigerian time (UTC+1); matches the security rules
    function dayNumber(time) { return Math.floor((time + 3600000) / 86400000); }
    
    function lastClaimDayOf(user) {
        if (user.lastClaimDay) return user.lastClaimDay;
        return user.lastClaimDate ? dayNumber(Date.parse(user.lastClaimDate)) : null;
    }
    
    function initializeStreak() {
        streakContainer.innerHTML = '';
        
        const today = dayNumber(Date.now());
        const last = lastClaimDayOf(currentUser);
        const claimedToday = last === today;
        currentStreak = (claimedToday || last === today - 1) ? currentUser.streak : 0;
        claimBtn.disabled = claimedToday;
        claimBtn.textContent = claimedToday ? 'Already Claimed Today' : 'Claim 10 LP';
        if (currentUser.restricted) claimBtn.disabled = true;
        
        // Seven circles per week
        let filled = currentStreak ? ((currentStreak - 1) % 7) + 1 : 0;
        if (!claimedToday && filled === 7) filled = 0;
        
        for (let i = 1; i <= 7; i++) {
            const day = document.createElement('div');
            day.className = 'streak-day';
            if (i <= filled) day.classList.add('completed');
            else if (i === filled + 1) day.classList.add('active');
            day.textContent = i;
            streakContainer.appendChild(day);
        }
    }
    
    // ---- Changing LP ----
    // Every change reads the latest balance from the database first, so it can
    // never overwrite LP an admin has just added.
    class UserMessage extends Error {}
    
    async function changeProfile(build) {
        const ref = db.collection('users').doc(currentUser.uid);
        await db.runTransaction(async (transaction) => {
            const snap = await transaction.get(ref);
            if (snap.data().restricted) throw new UserMessage(RESTRICTED_MESSAGE);
            const updates = await build(snap.data(), transaction);
            transaction.update(ref, updates);
        });
    }
    
    const RESTRICTED_MESSAGE = 'Your account is restricted. Contact Legend Tech on WhatsApp.';

    // Greys out what a restricted account may not do (the database refuses it too)
    function applyRestriction() {
        const restricted = currentUser.restricted === true;
        let notice = document.getElementById('restricted-notice');
        if (restricted && !notice) {
            notice = document.createElement('div');
            notice.id = 'restricted-notice';
            notice.innerHTML = `Your account is restricted: chat, rewards, unlocking, buying and feedback are turned off.
                <a href="https://wa.me/${WHATSAPP_NUMBER}" target="_blank" rel="noopener">Contact us</a>`;
            document.querySelector('.main-content').prepend(notice);
        }
        if (notice) notice.hidden = !restricted;
        [redeemBtn, sendBtn, chatInput, sendFeedbackBtn].forEach(el => { el.disabled = restricted; });
        chatInput.placeholder = restricted ? 'Chat is turned off for your account' : 'Type your message...';
    }

    function showFailure(error, fallback) {
        console.error(error);
        showSuccess(error instanceof UserMessage ? error.message : fallback, false);
    }
    
    // Claim Daily LP
    claimBtn.addEventListener('click', async () => {
        claimBtn.disabled = true;
        let earned = 10;
        try {
            await changeProfile(data => {
                const today = dayNumber(Date.now());
                const last = lastClaimDayOf(data);
                if (last >= today) throw new UserMessage('You have already claimed today.');
                const streak = last === today - 1 ? data.streak + 1 : 1;
                earned = streak % 7 === 0 ? 40 : 10;
                return { lp: data.lp + earned, streak, lastClaimDay: today, lastClaimDate: new Date().toISOString() };
            });
            showSuccess(earned === 40
                ? 'Congratulations! You completed a 7-day streak and earned 40 LP!'
                : 'You claimed 10 LP! Come back tomorrow for more.');
        } catch (error) {
            claimBtn.disabled = false;
            showFailure(error, 'Could not claim. Check that your phone\'s date and time are correct, then try again.');
        }
    });
    
    // Redeem Promo Code (one use per person)
    redeemBtn.addEventListener('click', async () => {
        const code = promoCodeInput.value.trim().toUpperCase();
        if (!code || code.includes('/')) {
            showSuccess('Please enter a promo code.', false);
            return;
        }
        
        redeemBtn.disabled = true;
        let amount = 0;
        try {
            await changeProfile(async (data, transaction) => {
                const promo = await transaction.get(db.collection('promoCodes').doc(code));
                if (!promo.exists || promo.data().active === false) throw new UserMessage('Invalid promo code. Please try again.');
                if (data.usedPromoCodes.includes(code)) throw new UserMessage('You have already used this promo code.');
                amount = promo.data().amount;
                return { lp: data.lp + amount, usedPromoCodes: data.usedPromoCodes.concat([code]) };
            });
            promoCodeInput.value = '';
            showSuccess(`Promo code redeemed! You received ${amount} LP.`);
        } catch (error) {
            showFailure(error, 'Something went wrong. Please try again.');
        } finally {
            redeemBtn.disabled = currentUser.restricted === true;
        }
    });
    
    // ---- Buying LP on WhatsApp ----
    function initializeLpPackages() {
        lpPackagesContainer.innerHTML = '';
        const currency = currencyRates[currentUser.country] || currencyRates['NG'];
        
        lpPackages.forEach(pkg => {
            const naira = `₦${pkg.price.toLocaleString('en-US')}`;
            const estimate = currency.code === 'NGN' ? ''
                : ` <small>(about ${currency.symbol}${(pkg.price * currency.rate).toFixed(2)})</small>`;
            const element = document.createElement('div');
            element.className = 'lp-package';
            element.innerHTML = `
                <h4>${pkg.amount} LP</h4>
                <div class="price">${naira}${estimate}</div>
                <button class="btn purchase-btn"><i class="fab fa-whatsapp"></i> Buy on WhatsApp</button>
            `;
            element.querySelector('button').addEventListener('click', () => buyOnWhatsApp(pkg, naira));
            lpPackagesContainer.appendChild(element);
        });
    }
    
    function buyOnWhatsApp(pkg, naira) {
        if (currentUser.restricted) {
            showSuccess(RESTRICTED_MESSAGE, false);
            return;
        }
        if (!currentUser.userCode) {
            showSuccess('Your User ID is still being created. Refresh the page and try again.', false);
            return;
        }
        const message = `Hello Legend Tech, I want to buy ${pkg.amount} LP for ${naira}.\n` +
            `My User ID: ${currentUser.userCode}\nUsername: ${currentUser.username}`;
        window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`, '_blank');
    }
    
    // ---- Social links (added by admins) ----
    const SOCIAL_ICONS = {
        'wa.me': 'fab fa-whatsapp', 'whatsapp.com': 'fab fa-whatsapp', 'youtube.com': 'fab fa-youtube',
        'youtu.be': 'fab fa-youtube', 'tiktok.com': 'fab fa-tiktok', 'instagram.com': 'fab fa-instagram',
        'facebook.com': 'fab fa-facebook', 't.me': 'fab fa-telegram', 'twitter.com': 'fab fa-x-twitter',
        'x.com': 'fab fa-x-twitter', 'github.com': 'fab fa-github', 'discord.gg': 'fab fa-discord'
    };

    function watchSocials() {
        const list = document.getElementById('socials-list');
        db.collection('socials').onSnapshot(snapshot => {
            list.innerHTML = '';
            snapshot.docs.map(doc => doc.data())
                .filter(s => /^https?:\/\//i.test(s.url))
                .sort((a, b) => String(a.name).localeCompare(String(b.name)))
                .forEach(social => {
                    const host = new URL(social.url).hostname.replace(/^(www|m|chat)\./, '');
                    const link = document.createElement('a');
                    link.className = 'btn social-link';
                    link.href = social.url;
                    link.target = '_blank';
                    link.rel = 'noopener noreferrer';
                    link.innerHTML = `<i class="${SOCIAL_ICONS[host] || 'fas fa-link'}"></i> <span></span>`;
                    link.querySelector('span').textContent = social.name;
                    list.appendChild(link);
                });
            if (!list.children.length) list.innerHTML = '<p>Our social links are coming soon.</p>';
        }, error => {
            console.error('Could not load social links:', error);
            list.innerHTML = '<p>Could not load the links. Please try again later.</p>';
        });
    }

    // ---- User ID ----
    async function ensureUserCode() {
        for (let attempt = 0; !currentUser.userCode && attempt < 4; attempt++) {
            const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
            const code = 'LT-' + Array.from(crypto.getRandomValues(new Uint8Array(6)), n => chars[n % 32]).join('');
            try {
                const batch = db.batch();
                batch.set(db.collection('userIds').doc(code), { uid: currentUser.uid });
                batch.update(db.collection('users').doc(currentUser.uid), { userCode: code });
                await batch.commit();
                currentUser.userCode = code;
            } catch (error) {
                console.error('Could not create a User ID:', error);
            }
        }
        showUserCode();
    }
    
    function showUserCode() {
        document.getElementById('user-code').textContent = currentUser.userCode || 'Not ready yet';
    }
    
    document.getElementById('copy-user-code').addEventListener('click', async (e) => {
        try {
            await navigator.clipboard.writeText(currentUser.userCode || '');
            e.target.textContent = 'Copied';
            setTimeout(() => { e.target.textContent = 'Copy'; }, 1500);
        } catch (error) {
            alert('Your User ID is ' + currentUser.userCode);
        }
    });
    
    // ---- Live updates ----
    // New balance shows up as soon as an admin approves a purchase
    function watchProfile() {
        db.collection('users').doc(currentUser.uid).onSnapshot(snap => {
            if (!snap.exists) {
                // Removed while the page was open: reload, which signs them out
                isRemoved(currentUser.uid).then(removed => { if (removed) window.location.reload(); });
                return;
            }
            const unlockedBefore = JSON.stringify(currentUser.unlockedCourses);
            currentUser = { uid: currentUser.uid, ...snap.data() };
            updateLpDisplay();
            initializeStreak();
            showUserCode();
            applyRestriction();
            if (JSON.stringify(currentUser.unlockedCourses) !== unlockedBefore && document.getElementById('courses-grid')) {
                applyCoursesFilterAndSearch();
            }
        }, error => console.error('Profile updates stopped:', error));
    }
    
    function watchPurchases() {
        db.collection('purchases').where('uid', '==', currentUser.uid).onSnapshot(snapshot => {
            notificationManager.setExtra('purchase', snapshot.docs.map(doc => {
                const p = doc.data();
                const approved = p.status === 'approved';
                return {
                    id: 'purchase-' + doc.id,
                    title: approved ? 'LP added to your account' : 'Purchase not approved',
                    message: approved ? `${p.amount} LP has been added. Thank you!`
                        : `Your request for ${p.amount} LP was not approved.${p.note ? ' ' + p.note : ''}`,
                    icon: approved ? '💰' : '⚠️',
                    createdAt: p.createdAt,
                    read: false
                };
            }));
        }, error => console.error('Purchase updates stopped:', error));
    }
    
    // Full course list currently loaded (Firestore, or the legacy fallback
    // array if Firestore has no courses yet), and the classification tags
    // pulled from Firestore. Search and the tag tabs both filter this list,
    // so they stay in outer scope instead of being re-fetched every time.
    let allLoadedCourses = [];
    let allCourseTags = [];
    let activeTag = 'All';
    
    function attr(value) { return escapeHtml(value); }
    
    // Fetches the private link for an unlocked course and puts it on the button
    const courseLinkCache = new Map();
    async function fillCourseLink(course, link) {
        try {
            if (!courseLinkCache.has(course.docId)) {
                const doc = await db.collection('courseLinks').doc(course.docId).get();
                const url = (doc.exists && doc.data().url) || course.url;
                if (!url) throw new Error('No link saved for this course');
                courseLinkCache.set(course.docId, url);
            }
            const url = courseLinkCache.get(course.docId);
            if (!/^https?:\/\//i.test(url)) throw new Error('Not a web address');
            link.href = url;
            link.textContent = 'Start Learning';
        } catch (error) {
            console.error('Error loading course link:', error);
            link.textContent = 'Link unavailable';
        }
    }
    
    // A course is "unlocked" if its courseId (string, current format) or its
    // old numeric id (legacy format, from before courses had string IDs) is
    // in the user's unlockedCourses array — keeps courses unlocked before
    // this update from appearing locked again.
    function isCourseUnlocked(course) {
        const unlocked = currentUser.unlockedCourses || [];
        return unlocked.includes(course.courseId) || unlocked.includes(Number(course.courseId));
    }
    
    // Initialize courses - loads tags + courses from Firestore
    async function initializeCourses() {
        coursesContainer.innerHTML = '';
        
        // Tag/classification tabs (All, Web Dev, Video Edit, ...)
        const tagTabs = document.createElement('div');
        tagTabs.className = 'course-tag-tabs';
        tagTabs.id = 'course-tag-tabs';
        coursesContainer.appendChild(tagTabs);
        
        // Create search container
        const searchContainer = document.createElement('div');
        searchContainer.className = 'search-container';
        searchContainer.innerHTML = `
            <input type="text" id="course-search" placeholder="Search courses...">
            <i class="fas fa-search"></i>
        `;
        coursesContainer.appendChild(searchContainer);
        
        // Create courses grid
        const coursesGrid = document.createElement('div');
        coursesGrid.className = 'courses-grid';
        coursesGrid.id = 'courses-grid';
        coursesContainer.appendChild(coursesGrid);
        
        // Create no results message
        const noResults = document.createElement('div');
        noResults.id = 'no-results-message';
        noResults.className = 'no-results';
        noResults.textContent = 'No courses found matching your search.';
        noResults.style.display = 'none';
        coursesContainer.appendChild(noResults);
        
        activeTag = 'All';
        await Promise.all([loadCourseTagsFromFirestore(), loadCoursesFromFirestore()]);
        renderTagTabs();
        applyCoursesFilterAndSearch();
        
        // Setup search functionality
        const searchInput = document.getElementById('course-search');
        searchInput.addEventListener('input', applyCoursesFilterAndSearch);
    }
    
    // Load the admin-managed classification tags (e.g. "Web Dev", "Video Edit")
    async function loadCourseTagsFromFirestore() {
        try {
            const snapshot = await db.collection('courseTags').orderBy('name').get();
            allCourseTags = snapshot.docs.map(doc => doc.data().name).filter(Boolean);
        } catch (error) {
            console.error('Error loading course tags:', error);
            allCourseTags = [];
        }
    }
    
    // Load courses from Firestore (the single source of truth once the admin
    // has added/imported courses there). If Firestore has no courses yet —
    // e.g. right after this update, before anyone has used the admin panel —
    // fall back to the legacy hard-coded list so the Learn page isn't empty.
    async function loadCoursesFromFirestore() {
        try {
            const coursesSnapshot = await db.collection('courses').get();
            
            allLoadedCourses = coursesSnapshot.docs.map(doc => {
                const c = doc.data();
                return {
                    docId: doc.id,
                    courseId: String(c.courseId != null ? c.courseId : doc.id),
                    title: c.title || 'Untitled course',
                    description: c.description || '',
                    image: c.image || '',
                    url: c.url || '', // only courses not yet moved to courseLinks
                    price: typeof c.price === 'number' ? c.price : 50,
                    tag: c.tag || 'Uncategorized',
                    hasCertificate: !!c.hasCertificate,
                    source: 'firestore'
                };
            });
        } catch (error) {
            console.error('Error loading courses from Firestore:', error);
            allLoadedCourses = [];
        }
    }
    
    function renderTagTabs() {
        const tagTabs = document.getElementById('course-tag-tabs');
        if (!tagTabs) return;
        
        const tabs = ['All', ...allCourseTags];
        tagTabs.innerHTML = tabs.map(tag => `
            <button type="button" class="course-tag-tab ${tag === activeTag ? 'active' : ''}" data-tag="${attr(tag)}">
                ${escapeHtml(tag)}
            </button>
        `).join('');
        
        tagTabs.querySelectorAll('.course-tag-tab').forEach(btn => {
            btn.addEventListener('click', () => {
                activeTag = btn.dataset.tag;
                tagTabs.querySelectorAll('.course-tag-tab').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                applyCoursesFilterAndSearch();
            });
        });
    }
    
    // ---- Search ranking ----
    // Priority 1: the course's title/description contains the search phrase
    //             itself (or that phrase with a leading "how to"/"what is"
    //             etc. stripped off), e.g. "how to edit on capcut".
    // Priority 2: the individual meaningful words from the search appear in
    //             the title (weighted highest) or description, e.g. a course
    //             with "CapCut" in its name/description.
    // Priority 3: a meaningful word only shows up in the course's
    //             classification tag, e.g. a query about "editing" matching
    //             a course tagged "Video Edit" but not mentioning the exact
    //             product searched for.
    const SEARCH_STOPWORDS = new Set(['how','to','do','does','can','i','a','an','the','on','in','for','of','is','are','what','which','guide','learn','learning','tutorial','me','you','your','and','with']);
    const SEARCH_LEADING_FILLERS = ['how do i ', 'how can i ', 'how to ', 'what is ', 'guide to ', 'tutorial on ', 'learn how to ', 'learn to ', 'teach me '];
    
    function stripLeadingFiller(q) {
        for (const filler of SEARCH_LEADING_FILLERS) {
            if (q.startsWith(filler)) return q.slice(filler.length).trim();
        }
        return q;
    }
    
    function significantWords(q) {
        return q.split(/\s+/).filter(w => w.length >= 3 && !SEARCH_STOPWORDS.has(w));
    }
    
    function scoreCourseMatch(course, rawQueryLower) {
        const title = (course.title || '').toLowerCase();
        const desc = (course.description || '').toLowerCase();
        const tag = (course.tag || '').toLowerCase();
        const haystack = title + ' ' + desc;
        const coreQuery = stripLeadingFiller(rawQueryLower);
        
        let score = 0;
        
        // Priority 1: exact phrase match
        if (rawQueryLower.length > 2 && haystack.includes(rawQueryLower)) {
            score += 1000;
        } else if (coreQuery.length > 2 && coreQuery !== rawQueryLower && haystack.includes(coreQuery)) {
            score += 900;
        }
        
        // Priority 2 & 3: individual keyword matches, title > description > tag
        const words = significantWords(coreQuery || rawQueryLower);
        words.forEach(word => {
            if (title.includes(word)) score += 60;
            if (desc.includes(word)) score += 30;
            if (tag.includes(word)) score += 20;
        });
        
        return score;
    }
    
    function getTagFilteredCourses() {
        if (activeTag === 'All') return allLoadedCourses;
        return allLoadedCourses.filter(c => (c.tag || 'Uncategorized') === activeTag);
    }
    
    function applyCoursesFilterAndSearch() {
        const noResults = document.getElementById('no-results-message');
        const searchInput = document.getElementById('course-search');
        const rawTerm = searchInput ? searchInput.value.toLowerCase().trim() : '';
        
        let list = getTagFilteredCourses();
        
        if (rawTerm) {
            list = list
                .map(course => ({ course, score: scoreCourseMatch(course, rawTerm) }))
                .filter(entry => entry.score > 0)
                .sort((a, b) => b.score - a.score)
                .map(entry => entry.course);
        }
        
        renderCourses(list);
        if (noResults) noResults.style.display = list.length === 0 ? 'block' : 'none';
    }
    
    function renderCourses(coursesToRender) {
        const coursesGrid = document.getElementById('courses-grid');
        coursesGrid.innerHTML = '';
        
        coursesToRender.forEach(course => {
            const isUnlocked = isCourseUnlocked(course);
            const price = typeof course.price === 'number' ? course.price : 50;
            const courseElement = document.createElement('div');
            courseElement.className = `course-card ${isUnlocked ? '' : 'locked'}`;
            
            const badges = `
                <div class="course-badges">
                    <span class="course-id-tag">ID: ${escapeHtml(course.courseId)}</span>
                    ${course.tag ? `<span class="course-tag-pill">${escapeHtml(course.tag)}</span>` : ''}
                    ${course.hasCertificate ? `<span class="course-cert-badge"><i class="fas fa-certificate"></i> Certificate</span>` : ''}
                </div>
            `;
            
            if (isUnlocked) {
                courseElement.innerHTML = `
                    <img src="${attr(course.image)}" alt="${attr(course.title)}" onerror="this.style.display='none'" />
                    <h3>${escapeHtml(course.title)}</h3>
                    <p>${escapeHtml(course.description)}</p>
                    ${badges}
                    <div class="course-meta">
                        <div class="course-price">Unlocked</div>
                        <a target="_blank" rel="noopener" class="btn course-link">Loading link…</a>
                    </div>
                    ${course.hasCertificate ? `<button class="btn btn-completed" data-course-id="${attr(course.courseId)}"><i class="fas fa-award"></i> I've Completed This Course</button>` : ''}
                `;
                
                fillCourseLink(course, courseElement.querySelector('.course-link'));
                
                const completedBtn = courseElement.querySelector('.btn-completed');
                if (completedBtn) {
                    completedBtn.addEventListener('click', () => {
                        window.location.href = `certificate.html?course=${encodeURIComponent(course.courseId)}&auto=1`;
                    });
                }
            } else {
                courseElement.innerHTML = `
                    <img src="${attr(course.image)}" alt="${attr(course.title)}" onerror="this.style.display='none'" />
                    <h3>${escapeHtml(course.title)}</h3>
                    <p>${escapeHtml(course.description)}</p>
                    ${badges}
                    <div class="course-meta">
                        <div class="course-price">${price} LP</div>
                        <button class="btn unlock-btn">Unlock</button>
                    </div>
                `;
                
                const courseBtn = courseElement.querySelector('.unlock-btn');
                courseBtn.addEventListener('click', () => {
                    openCourseModal(course);
                });
            }
            
            const description = courseElement.querySelector('p');
            coursesGrid.appendChild(courseElement);
            if (description.scrollHeight > description.clientHeight + 2) {
                const more = document.createElement('button');
                more.type = 'button';
                more.className = 'read-more';
                more.textContent = 'Read more';
                more.addEventListener('click', () => {
                    more.textContent = description.classList.toggle('expanded') ? 'Show less' : 'Read more';
                });
                description.after(more);
            }
        });
    }
    
    function openCourseModal(course) {
        const price = typeof course.price === 'number' ? course.price : 50;
        courseCostDisplay.textContent = String(price);
        userLpModal.textContent = currentUser.lp || 0;
        
        if ((currentUser.lp || 0) >= price) {
            purchaseError.style.display = 'none';
            confirmPurchase.disabled = false;
        } else {
            purchaseError.style.display = 'block';
            confirmPurchase.disabled = true;
        }
        
        confirmPurchase.dataset.courseId = course.courseId;
        courseModal.classList.add('active');
    }
    
    function closeModals() {
        courseModal.classList.remove('active');
        successModal.classList.remove('active');
    }
    
    closeCourseModal.addEventListener('click', closeModals);
    cancelPurchase.addEventListener('click', closeModals);
    closeSuccessModal.addEventListener('click', closeModals);
    closeSuccessBtn.addEventListener('click', closeModals);
    
    // Confirm course unlock
    confirmPurchase.addEventListener('click', async function() {
        const course = allLoadedCourses.find(c => c.courseId === this.dataset.courseId);
        if (!course) return;
        
        confirmPurchase.disabled = true;
        try {
            await changeProfile(async (data, transaction) => {
                const doc = await transaction.get(db.collection('courses').doc(course.docId));
                if (!doc.exists) throw new UserMessage('This course is no longer available.');
                const price = typeof doc.data().price === 'number' ? doc.data().price : 50;
                const id = doc.data().courseId != null ? doc.data().courseId : course.docId;
                if (data.unlockedCourses.includes(id)) throw new UserMessage('You already have this course.');
                if (data.lp < price) throw new UserMessage("You don't have enough LP to unlock this course.");
                return { lp: data.lp - price, unlockedCourses: data.unlockedCourses.concat([id]), lastUnlock: course.docId };
            });
            closeModals();
            showSuccess(`Course unlocked: ${course.title}`);
        } catch (error) {
            closeModals();
            showFailure(error, 'Could not unlock the course. Please try again.');
        }
    });
    
    function showSuccess(message, isSuccess = true) {
        successModal.querySelector('.modal-title').textContent = isSuccess ? 'Success!' : 'Oops';
        successMessage.textContent = message;
        successMessage.style.color = isSuccess ? 'var(--success)' : 'var(--danger)';
        successModal.classList.add('active');
    }
    
    // ---- Airdrops ----
    // Admin creates a time-limited LP gift for everyone from the admin panel
    // (Firestore "airdrops" collection). Each user can claim it once, before
    // it expires. A subcollection doc per claim (airdrops/{id}/claims/{uid})
    // — written inside a transaction — is what makes "one claim per user"
    // safe even if the user has the page open in two tabs.
    async function initializeAirdrop() {
        const banner = document.getElementById('airdrop-banner');
        if (!banner) return;
        banner.style.display = 'none';
        banner.innerHTML = '';
        
        try {
            // No orderBy here on purpose — an equality filter + orderBy on a
            // different field needs a Firestore composite index. Sorting the
            // (small) result set client-side avoids that requirement.
            const snapshot = await db.collection('airdrops').where('active', '==', true).limit(20).get();
            
            const now = new Date();
            const candidates = snapshot.docs
                .map(doc => {
                    const data = doc.data();
                    const expiresAt = data.expiresAt && data.expiresAt.toDate ? data.expiresAt.toDate() : null;
                    const createdAt = data.createdAt && data.createdAt.toDate ? data.createdAt.toDate() : new Date(0);
                    return { id: doc.id, ...data, expiresAt, createdAt };
                })
                .filter(a => a.expiresAt && a.expiresAt > now)
                .sort((a, b) => b.createdAt - a.createdAt);
            
            if (candidates.length === 0) return;
            const activeAirdrop = candidates[0];
            
            // Has this user already claimed it?
            const claimDoc = await db.collection('airdrops').doc(activeAirdrop.id)
                .collection('claims').doc(currentUser.uid).get();
            
            if (claimDoc.exists) return;
            
            renderAirdropBanner(activeAirdrop);
        } catch (error) {
            console.error('Error loading airdrop:', error);
        }
    }
    
    function renderAirdropBanner(airdrop) {
        const banner = document.getElementById('airdrop-banner');
        if (!banner) return;
        
        banner.style.display = 'block';
        banner.innerHTML = `
            <h3><i class="fas fa-parachute-box"></i> Airdrop! ${escapeHtml(String(airdrop.amount))} LP For Everyone</h3>
            <p>${airdrop.message ? escapeHtml(airdrop.message) : 'A free gift from Legend Tech — claim it before time runs out!'}</p>
            <div class="airdrop-timer" id="airdrop-timer">--:--:--</div>
            <button class="btn" id="airdrop-claim-btn">Claim ${escapeHtml(String(airdrop.amount))} LP</button>
        `;
        
        const timerEl = document.getElementById('airdrop-timer');
        let intervalId = null;
        const tick = () => {
            const msLeft = airdrop.expiresAt - new Date();
            if (msLeft <= 0) {
                if (timerEl) timerEl.textContent = 'Expired';
                if (intervalId) clearInterval(intervalId);
                banner.style.display = 'none';
                return;
            }
            const h = Math.floor(msLeft / 3600000);
            const m = Math.floor((msLeft % 3600000) / 60000);
            const s = Math.floor((msLeft % 60000) / 1000);
            if (timerEl) timerEl.textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')} left`;
        };
        tick();
        intervalId = setInterval(tick, 1000);
        
        const claimBtn = document.getElementById('airdrop-claim-btn');
        claimBtn.addEventListener('click', async () => {
            claimBtn.disabled = true;
            const claimRef = db.collection('airdrops').doc(airdrop.id).collection('claims').doc(currentUser.uid);
            
            try {
                await changeProfile(async (data, transaction) => {
                    const claimSnap = await transaction.get(claimRef);
                    if (claimSnap.exists) {
                        throw new Error('ALREADY_CLAIMED');
                    }
                    transaction.set(claimRef, {
                        uid: currentUser.uid,
                        username: currentUser.username,
                        claimedAt: firebase.firestore.FieldValue.serverTimestamp()
                    });
                    return { lp: data.lp + airdrop.amount, lastAirdropId: airdrop.id };
                });
                
                if (intervalId) clearInterval(intervalId);
                banner.style.display = 'none';
                showSuccess(`Airdrop claimed! You received ${airdrop.amount} LP.`);
            } catch (error) {
                if (error.message === 'ALREADY_CLAIMED') {
                    showSuccess('You already claimed this airdrop.', false);
                    if (intervalId) clearInterval(intervalId);
                    banner.style.display = 'none';
                } else {
                    console.error('Error claiming airdrop:', error);
                    showSuccess('Something went wrong claiming the airdrop. Please try again.', false);
                    claimBtn.disabled = false;
                }
            }
        });
    }
    
    // Initialize chat - seed messages, live Firestore history, then real-time updates
    async function initializeChat() {
        chatMessagesContainer.innerHTML = '';
        
        // Seed messages (local welcome banner, not stored in Firestore)
        globalChatMessages.forEach(msg => {
            addChatMessage(msg.username, msg.message, msg.time, null, null, null);
        });
        
        // Load chat history from Firestore
        await loadGlobalChat();
        
        const loadingEl = document.getElementById('chat-loading');
        if (loadingEl) loadingEl.remove();
        
        // Real-time updates for new messages
        setupChatListener();
    }
    
    // Load global chat history from Firestore
    async function loadGlobalChat() {
        try {
            const chatRef = db.collection('globalChat').orderBy('timestamp', 'asc');
            const snapshot = await chatRef.get();
            
            snapshot.forEach(doc => {
                const msg = doc.data();
                addChatMessage(msg.username, msg.message, msg.time, msg.userId, doc.id, msg.replyTo);
            });
        } catch (error) {
            console.error('Error loading global chat:', error);
        }
    }
    
    // Real-time chat listener (new messages + deletions)
    function setupChatListener() {
        db.collection('globalChat')
            .orderBy('timestamp', 'asc')
            .onSnapshot((snapshot) => {
                snapshot.docChanges().forEach((change) => {
                    if (change.type === 'added') {
                        const msg = change.doc.data();
                        // Avoid duplicating messages that were already loaded
                        if (!document.querySelector(`[data-message-id="${change.doc.id}"]`)) {
                            addChatMessage(msg.username, msg.message, msg.time, msg.userId, change.doc.id, msg.replyTo);
                        }
                    } else if (change.type === 'removed') {
                        const el = document.querySelector(`[data-message-id="${change.doc.id}"]`);
                        if (el) el.remove();
                    }
                });
            });
    }
    
    // Add a chat message to the DOM. All user-supplied text is escaped before
    // it is ever placed in innerHTML, so a message can never inject markup/scripts.
    function addChatMessage(username, message, time = null, senderId = null, messageId = null, replyTo = null) {
        const safeUsername = escapeHtml(username);
        const isMine = !!(senderId && currentUser && senderId === currentUser.uid);
        
        const messageElement = document.createElement('div');
        messageElement.className = `chat-message ${isMine ? 'user' : ''}`;
        if (messageId) {
            messageElement.setAttribute('data-message-id', messageId);
        }
        
        if (!time) {
            const now = new Date();
            time = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        }
        
        // Reply indicator (escaped)
        let replyIndicator = '';
        if (replyTo) {
            replyIndicator = `
                <div class="reply-indicator" style="font-size: 0.8rem; color: rgba(255,255,255,0.6); margin-bottom: 0.3rem; padding-left: 0.5rem; border-left: 2px solid var(--accent);">
                    ↪ Replying to ${escapeHtml(replyTo.username)}: ${escapeHtml(truncateText(replyTo.message, 60))}
                </div>
            `;
        }
        
        // formatMessage escapes the raw text and adds links and mentions safely
        const processedMessage = formatMessage(message);
        
        const deleteBtn = isMine && messageId
            ? `<button class="delete-btn" style="background: none; border: none; color: var(--danger); cursor: pointer; font-size: 0.8rem;" title="Delete message">🗑️</button>`
            : '';
        
        messageElement.innerHTML = `
            <div class="message-header">
                <div class="message-avatar">${escapeHtml(String(username || "?").charAt(0).toUpperCase())}</div>
                <div class="message-username">${safeUsername}</div>
                <div class="message-time">${escapeHtml(time)}</div>
                <div class="message-actions" style="margin-left: auto; display: flex; gap: 0.5rem;">
                    <button class="reply-btn" style="background: none; border: none; color: var(--accent); cursor: pointer; font-size: 0.8rem;" title="Reply">↪</button>
                    <button class="whatsapp-btn" style="background: none; border: none; color: #25D366; cursor: pointer; font-size: 0.8rem;" title="Share via WhatsApp">📱</button>
                    ${deleteBtn}
                </div>
            </div>
            ${replyIndicator}
            <div class="message-content">${processedMessage}</div>
        `;
        
        messageElement.querySelector('.reply-btn').addEventListener('click', () => {
            setReplyMessage({ username, message, messageId });
        });
        
        messageElement.querySelector('.whatsapp-btn').addEventListener('click', () => {
            shareMessageOnWhatsApp(username, message, time);
        });
        
        const delBtn = messageElement.querySelector('.delete-btn');
        if (delBtn) {
            delBtn.addEventListener('click', async () => {
                if (confirm('Delete this message?')) {
                    try {
                        await db.collection('globalChat').doc(messageId).delete();
                    } catch (error) {
                        console.error('Error deleting message:', error);
                        alert('Could not delete message. Please try again.');
                    }
                }
            });
        }
        
        chatMessagesContainer.appendChild(messageElement);
        chatMessagesContainer.scrollTop = chatMessagesContainer.scrollHeight;
    }
    
    // Set reply message and show the reply preview bar
    function setReplyMessage(message) {
        replyingToMessage = message;
        renderReplyPreview();
        chatInput.focus();
        
        if (!chatInput.value.includes(`@${message.username}`)) {
            chatInput.value = `@${message.username} ` + chatInput.value;
        }
    }
    
    // Share message on WhatsApp
    function shareMessageOnWhatsApp(username, message, time) {
        const whatsappMessage = `💬 Message from ${username} at ${time}:\n"${message}"\n\n💻 Join the conversation at Legend Tech Academy! legendtech07.github.io`;
        const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(whatsappMessage)}`;
        window.open(whatsappUrl, '_blank');
    }
    
    sendBtn.addEventListener('click', sendMessage);
    chatInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            sendMessage();
        }
    });
    
    // Send message to global chat, with reply support and duplicate-submit protection
    async function sendMessage() {
        const message = chatInput.value.trim();
        if (!message || currentUser.restricted) return;
        if (message.length > 500) {
            alert('Messages are limited to 500 characters.');
            return;
        }
        
        sendBtn.disabled = true;
        
        const now = new Date();
        const newMessage = {
            username: currentUser.username,
            message,
            time: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            timestamp: firebase.firestore.FieldValue.serverTimestamp(),
            userId: currentUser.uid
        };
        
        if (replyingToMessage) {
            newMessage.replyTo = {
                username: replyingToMessage.username,
                message: replyingToMessage.message,
                messageId: replyingToMessage.messageId
            };
        }
        
        try {
            await db.collection('globalChat').add(newMessage);
            chatInput.value = '';
            
            if (replyingToMessage) {
                replyingToMessage = null;
                renderReplyPreview();
            }
        } catch (error) {
            console.error('Error sending message:', error);
            alert('Error sending message. Please try again.');
        } finally {
            sendBtn.disabled = currentUser.restricted === true;
            chatInput.focus();
        }
    }
    
    // Feedback: reliably saved to Firestore (no more coin-flip between WhatsApp/email)
    const feedbackCharCounter = document.getElementById('feedback-char-counter');
    if (feedbackMessage && feedbackCharCounter) {
        feedbackMessage.addEventListener('input', () => {
            feedbackCharCounter.textContent = `${feedbackMessage.value.length} / 1000`;
        });
    }
    
    sendFeedbackBtn.addEventListener('click', async () => {
        const message = feedbackMessage.value.trim();
        if (!message) return;
        
        sendFeedbackBtn.disabled = true;
        try {
            await db.collection('feedback').add({
                message,
                username: currentUser.username,
                email: currentUser.email,
                userId: currentUser.uid,
                status: 'new',
                createdAt: firebase.firestore.FieldValue.serverTimestamp()
            });
            
            feedbackMessage.value = '';
            if (feedbackCharCounter) feedbackCharCounter.textContent = '0 / 1000';
            showSuccess('Thank you for your feedback! Our team will review it shortly.');
        } catch (error) {
            console.error('Error sending feedback:', error);
            showSuccess('Could not send feedback right now. Please try WhatsApp or email below.', false);
        } finally {
            sendFeedbackBtn.disabled = currentUser.restricted === true;
        }
    });
    
    function setupNavigation() {
        navItems.forEach(item => {
            item.addEventListener('click', (e) => {
                e.preventDefault();
                
                navItems.forEach(nav => nav.classList.remove('active'));
                item.classList.add('active');
                
                const pageId = `${item.dataset.page}-page`;
                pages.forEach(page => page.classList.remove('active'));
                document.getElementById(pageId).classList.add('active');
                window.scrollTo(0, 0);
                
                // Refresh content if needed
                if (item.dataset.page === 'learn') {
                    initializeCourses();
                } else if (item.dataset.page === 'community') {
                    // Ensure chat is scrolled to bottom when switching to community page
                    setTimeout(() => {
                        chatMessagesContainer.scrollTop = chatMessagesContainer.scrollHeight;
                    }, 100);
                }
            });
        });
    }

    // Make functions globally available
    window.showAllAnnouncements = function() {
        if (!announcementManager || announcementManager.announcements.length === 0) {
            alert('No announcements available.');
            return;
        }
        
        announcementManager.showAnnouncementModal(announcementManager.announcements);
    };
    
        
    window.addEventListener('click', (e) => {
        if (e.target === courseModal) {
            closeModals();
        }
        if (e.target === successModal) {
            closeModals();
        }
    });
});