window.onload = () => {
    const canvas = document.getElementById('game');
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    let config = { volume: 0.5, joySize: 80 };
    let gameStarted = false;
    let score = { ct: 0, t: 0 };
    let npcs = [], bullets = [];
    let lastShootTime = 0;
    const WORLD = { w: 5000, h: 4000 };
    const SCALE = 0.55;

    const WEAPONS = {
        pistol: { name: "Pistol", ammo: 12, maxAmmo: 12, rate: 350, reload: 1000, pellets: 1, spread: 0.03, dmg: 35 },
        shotgun: { name: "Shotgun", ammo: 5, maxAmmo: 5, rate: 900, reload: 1800, pellets: 8, spread: 0.25, dmg: 18 },
        ak47: { name: "AK-47", ammo: 30, maxAmmo: 30, rate: 120, reload: 2500, pellets: 1, spread: 0.08, dmg: 45 },
        awp: { name: "AWP", ammo: 10, maxAmmo: 10, rate: 1500, reload: 3500, pellets: 1, spread: 0.005, dmg: 150 }
    };
    let currentWeapon = WEAPONS.pistol;

    const player = { x: 2500, y: 3500, hp: 100, maxHp: 100, angle: 0, speed: 9, ammo: 12, reloading: false, dead: false };
    const joyL = { active: false, x: 0, y: 0, curX: 0, curY: 0, id: null };
    const joyR = { active: false, x: 0, y: 0, curX: 0, curY: 0, id: null };
    const objects = [];

    window.showUI = (id) => {
        document.querySelectorAll('.cs-panel').forEach(p => p.style.display = 'none');
        document.getElementById(id).style.display = 'block';
    };

    window.selectWeapon = (type) => {
        currentWeapon = WEAPONS[type];
        player.ammo = currentWeapon.maxAmmo;
        document.getElementById('selected-info').innerText = "SELECTED: " + currentWeapon.name.toUpperCase();
    };

    // Настройки
    document.getElementById('vol-range').oninput = (e) => {
        config.volume = e.target.value / 100;
        document.getElementById('vol-txt').innerText = e.target.value + "%";
    };
    document.getElementById('joy-range').oninput = (e) => {
        config.joySize = parseInt(e.target.value);
        document.getElementById('joy-txt').innerText = e.target.value + "px";
    };

    const audio = {
        ctx: null,
        init() { if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)(); },
        shoot(w) {
            if (!this.ctx) return;
            const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
            o.type = (w === 'awp') ? 'sawtooth' : 'square';
            o.frequency.setValueAtTime(w === 'awp' ? 80 : 140, this.ctx.currentTime);
            g.gain.setValueAtTime(0.08 * config.volume, this.ctx.currentTime);
            g.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.15);
            o.connect(g); g.connect(this.ctx.destination);
            o.start(); o.stop(this.ctx.currentTime + 0.15);
        }
    };

    function initMap() {
        objects.length = 0;
        objects.push({x:0, y:0, w:WORLD.w, h:100}, {x:0, y:WORLD.h-100, w:WORLD.w, h:100});
        objects.push({x:0, y:0, w:100, h:WORLD.h}, {x:WORLD.w-100, y:0, w:100, h:WORLD.h});
        for(let i=1; i<6; i++) for(let j=1; j<5; j++) objects.push({x: i*850, y: j*750, w: 350, h: 150});
    }

    function checkCol(nx, ny, r) {
        if (nx < r || nx > WORLD.w - r || ny < r || ny > WORLD.h - r) return true;
        for (let o of objects) {
            if (nx + r > o.x && nx - r < o.x + o.w && ny + r > o.y && ny - r < o.y + o.h) return true;
        }
        return false;
    }

    // ИСПРАВЛЕННЫЙ СПАВН: игрок всегда внизу (База CT)
    function findSafeSpawn() {
        let safe = false;
        while(!safe) {
            let tx = 500 + Math.random() * (WORLD.w - 1000);
            let ty = WORLD.h - 800 + Math.random() * 600; // Только нижняя часть карты
            if (!checkCol(tx, ty, 150)) { player.x = tx; player.y = ty; safe = true; }
        }
    }

    canvas.addEventListener('touchstart', e => {
        if (player.dead || !gameStarted) return;
        for (let t of e.changedTouches) {
            if (t.clientX < canvas.width / 2) { joyL.active = true; joyL.id = t.identifier; joyL.x = joyL.curX = t.clientX; joyL.y = joyL.curY = t.clientY; }
            else { joyR.active = true; joyR.id = t.identifier; joyR.x = joyR.curX = t.clientX; joyR.y = joyR.curY = t.clientY; }
        }
    });

    canvas.addEventListener('touchmove', e => {
        if (player.dead || !gameStarted) return;
        e.preventDefault();
        for (let t of e.changedTouches) {
            if (t.identifier === joyL.id) { joyL.curX = t.clientX; joyL.curY = t.clientY; }
            if (t.identifier === joyR.id) {
                joyR.curX = t.clientX; joyR.curY = t.clientY;
                player.angle = Math.atan2(joyR.curY - joyR.y, joyR.curX - joyR.x);
                let now = Date.now();
                if (now - lastShootTime > currentWeapon.rate && player.ammo > 0 && !player.reloading) {
                    for(let i=0; i<currentWeapon.pellets; i++) {
                        let s = (Math.random()-0.5)*currentWeapon.spread;
                        bullets.push({x:player.x, y:player.y, a:player.angle+s, s:45, team:'ct', dmg:currentWeapon.dmg});
                    }
                    audio.shoot(currentWeapon.name.toLowerCase());
                    player.ammo--; lastShootTime = now;
                    if(player.ammo <= 0) { player.reloading = true; setTimeout(() => { player.ammo = currentWeapon.maxAmmo; player.reloading = false; }, currentWeapon.reload); }
                }
            }
        }
    }, {passive: false});

    canvas.addEventListener('touchend', e => {
        for (let t of e.changedTouches) {
            if (t.identifier === joyL.id) joyL.active = false;
            if (t.identifier === joyR.id) joyR.active = false;
        }
    });

    document.getElementById('startClassicBtn').onclick = () => {
        showUI('shop-ui');
        let time = 8;
        const bar = document.getElementById('timer-bar');
        let timer = setInterval(() => {
            time--;
            if(bar) bar.style.width = (time / 8 * 100) + "%";
            if (time <= 0) { clearInterval(timer); startGame(); }
        }, 1000);
    };

    function startGame() {
        audio.init(); document.getElementById('menu').style.display = 'none';
        initMap(); findSafeSpawn();
        npcs = []; bullets = [];
        for(let i=0; i<6; i++) npcs.push(new Bot('ct', WORLD, objects));
        for(let i=0; i<7; i++) npcs.push(new Bot('t', WORLD, objects));
        gameStarted = true; mainLoop();
    }

    function mainLoop() {
        if (!gameStarted) return;
        ctx.fillStyle = '#dbceac'; ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.save(); ctx.translate(canvas.width/2, canvas.height/2); ctx.scale(SCALE, SCALE); ctx.translate(-player.x, -player.y);

        ctx.fillStyle = '#95a5a6';
        objects.forEach(o => { ctx.fillRect(o.x, o.y, o.w, o.h); ctx.strokeStyle = '#7f8c8d'; ctx.lineWidth = 8; ctx.strokeRect(o.x, o.y, o.w, o.h); });

        if (joyL.active && !player.dead) {
            let dx = joyL.curX - joyL.x, dy = joyL.curY - joyL.y, d = Math.hypot(dx, dy);
            if (d > 5) {
                let vx = (dx/d) * player.speed, vy = (dy/d) * player.speed;
                if (!checkCol(player.x + vx, player.y, 45)) player.x += vx;
                if (!checkCol(player.x, player.y + vy, 45)) player.y += vy;
            }
        }

        if (!player.dead) {
            ctx.save(); ctx.translate(player.x, player.y); ctx.rotate(player.angle);
            ctx.fillStyle = '#3498db'; ctx.fillRect(-45, -45, 90, 90);
            ctx.fillStyle = '#222'; ctx.fillRect(45, -15, 65, 30); ctx.restore();
        }

        npcs.forEach(n => { n.update(player, npcs, bullets); n.draw(ctx); });

        bullets.forEach((b, i) => {
            b.x += Math.cos(b.a) * b.s; b.y += Math.sin(b.a) * b.s;
            ctx.fillStyle = (b.team === 'ct') ? '#3498db' : '#e74c3c';
            ctx.beginPath(); ctx.arc(b.x, b.y, 10, 0, Math.PI*2); ctx.fill();
            if (!player.dead && b.team !== 'ct' && Math.hypot(b.x - player.x, b.y - player.y) < 60) {
                player.hp -= 15; bullets.splice(i, 1);
                if (player.hp <= 0) { player.dead = true; score.t++; setTimeout(() => { player.dead = false; player.hp = 100; findSafeSpawn(); }, 3000); }
            }
            npcs.forEach(n => {
                if (b.team !== n.team && Math.hypot(b.x - n.x, b.y - n.y) < 65) {
                    n.hp -= b.dmg || 25; bullets.splice(i, 1);
                    if (n.hp <= 0) { n.spawn(); (n.team === 't') ? score.ct++ : score.t++; }
                }
            });
            if (checkCol(b.x, b.y, 15)) bullets.splice(i, 1);
        });
        ctx.restore();

        // РИСУЕМ ДЖОЙСТИКИ (Визуально)
        if (joyL.active) {
            ctx.strokeStyle = "rgba(255,255,255,0.4)"; ctx.lineWidth = 4;
            ctx.beginPath(); ctx.arc(joyL.x, joyL.y, config.joySize, 0, Math.PI*2); ctx.stroke();
            ctx.fillStyle = "rgba(255,255,255,0.2)";
            ctx.beginPath(); ctx.arc(joyL.curX, joyL.curY, config.joySize/2, 0, Math.PI*2); ctx.fill();
        }
        if (joyR.active) {
            ctx.strokeStyle = "rgba(255,255,255,0.4)"; ctx.lineWidth = 4;
            ctx.beginPath(); ctx.arc(joyR.x, joyR.y, config.joySize, 0, Math.PI*2); ctx.stroke();
        }

        // UI
        ctx.textAlign = "left"; ctx.fillStyle = "#2d3223"; ctx.font = "bold 28px Courier New";
        ctx.fillText(`+ HP: ${Math.max(0, Math.ceil(player.hp))}`, 20, canvas.height - 30);
        ctx.textAlign = "right"; ctx.fillText(`${currentWeapon.name.toUpperCase()} | ${player.ammo}`, canvas.width - 20, canvas.height - 30);
        ctx.textAlign = "center"; ctx.fillText(`${score.ct}:${score.t}`, canvas.width/2, 50);
        requestAnimationFrame(mainLoop);
    }
};
