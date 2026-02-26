function canSee(x1, y1, x2, y2, objects) {
    let dx = x2 - x1, dy = y2 - y1;
    let dist = Math.hypot(dx, dy);
    let steps = Math.min(dist / 20, 50); 
    for (let i = 1; i <= steps; i++) {
        let t = i / steps;
        let cx = x1 + dx * t;
        let cy = y1 + dy * t;
        for (let o of objects) {
            if (cx > o.x && cx < o.x + o.w && cy > o.y && cy < o.y + o.h) return false;
        }
    }
    return true;
}

class Bot {
    constructor(team, world, objects) { 
        this.team = team; 
        this.world = world;
        this.objects = objects;
        this.patrolAngle = Math.random() * Math.PI * 2;
        this.lastSeenX = null;
        this.lastSeenY = null;
        this.memoryTimer = 0;
        this.stuckTimer = 0; 
        this.spawn(); 
    }

    spawn() {
        this.hp = 100; 
        this.speed = 4.2;
        let safe = false;
        // Цикл ищет свободное место, чтобы не застрять в стене
        while(!safe) {
            this.x = Math.random() * (this.world.w - 400) + 200;
            this.y = (this.team === 'ct') ? (this.world.h - 600) : 600;
            if (!this.checkInternalCol(this.x, this.y, 80)) safe = true;
        }
    }

    checkInternalCol(nx, ny, r) {
        if (nx < r || nx > this.world.w - r || ny < r || ny > this.world.h - r) return true;
        for (let o of this.objects) {
            if (nx + r > o.x && nx - r < o.x + o.w && ny + r > o.y && ny - r < o.y + o.h) return true;
        }
        return false;
    }

    update(player, allNpcs, bullets) {
        let targets = (this.team === 'ct') ? 
            allNpcs.filter(n => n.team === 't') : 
            (player.dead ? allNpcs.filter(n => n.team === 'ct') : [player, ...allNpcs.filter(n => n.team === 'ct')]);
        
        let nearest = null; let minDist = Infinity;
        targets.forEach(t => {
            let d = Math.hypot(t.x - this.x, t.y - this.y);
            if (d < minDist) { minDist = d; nearest = t; }
        });

        if (nearest) {
            let visible = canSee(this.x, this.y, nearest.x, nearest.y, this.objects);
            if (visible) {
                this.lastSeenX = nearest.x;
                this.lastSeenY = nearest.y;
                this.memoryTimer = 180; 
                this.angle = Math.atan2(nearest.y - this.y, nearest.x - this.x);
                if (minDist > 300) this.move(this.angle);
                if (minDist < 1100 && Math.random() < 0.04) {
                    bullets.push({x: this.x, y: this.y, a: this.angle, s: 22, team: this.team});
                }
            } else if (this.memoryTimer > 0) {
                this.memoryTimer--;
                let angToLastSeen = Math.atan2(this.lastSeenY - this.y, this.lastSeenX - this.x);
                this.angle = angToLastSeen;
                this.move(angToLastSeen);
                if (Math.hypot(this.x - this.lastSeenX, this.y - this.lastSeenY) < 60) this.memoryTimer = 0;
            } else {
                if (Math.random() < 0.02) this.patrolAngle += (Math.random() - 0.5);
                this.move(this.patrolAngle);
                this.angle = this.patrolAngle;
            }
        }
    }

    move(ang) {
        let vx = Math.cos(ang) * this.speed;
        let vy = Math.sin(ang) * this.speed;
        if (!this.checkInternalCol(this.x + vx, this.y + vy, 55)) {
            this.x += vx; this.y += vy;
            this.stuckTimer = 0;
        } else {
            this.stuckTimer++;
            if (!this.checkInternalCol(this.x + vx, this.y, 55)) this.x += vx;
            else if (!this.checkInternalCol(this.x, this.y + vy, 55)) this.y += vy;
            else {
                this.patrolAngle += Math.PI / 2;
                this.x -= Math.cos(ang) * 2; this.y -= Math.sin(ang) * 2;
            }
            if (this.stuckTimer > 30) { this.patrolAngle = Math.random() * Math.PI * 2; this.memoryTimer = 0; }
        }
    }

    draw(ctx) {
        ctx.save(); ctx.translate(this.x, this.y); ctx.rotate(this.angle);
        ctx.fillStyle = (this.team === 'ct') ? '#3498db' : '#e74c3c';
        ctx.fillRect(-35, -35, 70, 70); 
        ctx.fillStyle = '#222'; ctx.fillRect(35, -10, 45, 20);
        ctx.restore();
        ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(this.x - 35, this.y - 60, 70, 6);
        ctx.fillStyle = '#2ecc71'; ctx.fillRect(this.x - 35, this.y - 60, (this.hp/100)*70, 6);
    }
}
