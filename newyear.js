// New Year theme: countdown banner and light fireworks.
// To remove it, delete the two "New Year theme" lines in each HTML page.
(function () {
    const NEW_YEAR = new Date(2027, 0, 1);
    const THEME_ENDS = new Date(2027, 0, 16); // off from 16 January
    if (new Date() >= THEME_ENDS) return;
    document.documentElement.classList.add('ny');

    function bannerText(banner) {
        const left = NEW_YEAR - new Date();
        if (left <= 0) {
            banner.innerHTML = '🎉 Happy New Year 2027! <span>From all of us at Legend Tech</span>';
            return false;
        }
        const h = Math.floor(left / 3600000);
        const m = Math.floor(left / 60000) % 60;
        const s = Math.floor(left / 1000) % 60;
        banner.innerHTML = `🎆 2027 is almost here! <span>${h}h ${m}m ${s}s to go</span>`;
        return true;
    }

    function addBanner(parent, before) {
        if (!parent) return;
        const banner = document.createElement('div');
        banner.className = 'ny-banner';
        parent.insertBefore(banner, before || parent.firstChild);
        if (bannerText(banner)) {
            const timer = setInterval(() => { if (!bannerText(banner)) clearInterval(timer); }, 1000);
        }
    }

    function fireworks() {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const canvas = document.createElement('canvas');
        canvas.id = 'ny-fireworks';
        document.body.appendChild(canvas);
        const ctx = canvas.getContext('2d');
        const colors = ['#ffd166', '#ff5c9d', '#a78bfa', '#7ee8fa', '#ffffff'];
        let sparks = [];
        let nextBurst = 0;

        function resize() { canvas.width = window.innerWidth; canvas.height = window.innerHeight; }
        window.addEventListener('resize', resize);
        resize();

        function frame(time) {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            if (time > nextBurst) {
                const x = canvas.width * (0.1 + Math.random() * 0.8);
                const y = canvas.height * (0.08 + Math.random() * 0.35);
                const color = colors[Math.floor(Math.random() * colors.length)];
                for (let i = 0; i < 28; i++) {
                    const angle = (Math.PI * 2 * i) / 28;
                    const speed = 0.6 + Math.random() * 1.8;
                    sparks.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 1, color });
                }
                nextBurst = time + 2200 + Math.random() * 2500;
            }
            sparks = sparks.filter(p => p.life > 0);
            sparks.forEach(p => {
                p.x += p.vx;
                p.y += p.vy;
                p.vy += 0.015;
                p.life -= 0.012;
                ctx.globalAlpha = Math.max(p.life, 0) * 0.8;
                ctx.fillStyle = p.color;
                ctx.fillRect(p.x, p.y, 2.5, 2.5);
            });
            requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
    }

    document.addEventListener('DOMContentLoaded', function () {
        const auth = document.querySelector('.auth-box');
        addBanner(auth);
        const dashboard = document.getElementById('dashboard-page');
        if (dashboard) addBanner(dashboard, dashboard.querySelector('.daily-reward'));
        const admin = document.getElementById('admin-container');
        if (admin) addBanner(admin, admin.querySelector('.admin-content'));
        const approve = document.getElementById('panel');
        if (approve) addBanner(approve);
        const certificate = document.getElementById('lookup-panel');
        if (certificate) addBanner(certificate.parentNode);
        fireworks();
    });
})();
