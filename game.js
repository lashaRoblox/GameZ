const API_URL = "https://script.google.com/macros/s/AKfycbz9zAFVhhAB_AyURnVvfiLA0VhCH3GB7HIgzENT44KOAaVWSR3iJmZM3TRxeo1ib4aXAw/exec";

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

// ตัวแปรควบคุมการเปลี่ยนหน้าจอหลัก
const loginScreen = document.getElementById("login-screen");
const gameScreen = document.getElementById("game-screen");
const upgradeScreen = document.getElementById("upgrade-screen");
const leaderboardScreen = document.getElementById("leaderboard-screen");

// โครงสร้างข้อมูผู้เล่น คีย์บอร์ดและสถานะของห้องเกม
let gameActive = false;
let gameState = "LOGIN"; // LOGIN, PLAYING, UPGRADE, GAMEOVER
let p1Name = "Player 1", p2Name = "Player 2";
let currentWave = 1;
const maxWaves = 15;
let totalKills = 0;
let startTime = 0;
let elapsedTime = 0;

let players = {};
let zombies = [];
let bullets = [];

const keys = {};

// ตรวจจับการกดแป้นพิมพ์
window.addEventListener("keydown", (e) => { keys[e.key] = true; });
window.addEventListener("keyup", (e) => { keys[e.key] = false; });

// กดเริ่มเข้าสู่เกมจากหน้าล็อคอิน
document.getElementById("start-btn").addEventListener("click", () => {
    p1Name = document.getElementById("p1-name").value.trim() || "Player 1";
    p2Name = document.getElementById("p2-name").value.trim() || "Player 2";
    
    document.getElementById("hud-p1-name").innerText = p1Name;
    document.getElementById("hud-p2-name").innerText = p2Name;
    
    loginScreen.classList.remove("active");
    gameScreen.classList.add("active");
    
    initGame();
});

document.getElementById("restart-btn").addEventListener("click", () => {
    leaderboardScreen.classList.remove("active");
    loginScreen.classList.add("active");
});

function initGame() {
    currentWave = 1;
    totalKills = 0;
    startTime = Date.now();
    elapsedTime = 0;
    zombies = [];
    bullets = [];
    
    // ตั้งค่าเริ่มต้นของผู้เล่นทั้ง 2 คน
    players = {
        p1: {
            x: 300, y: 300, radius: 15, color: "#3182ce", speed: 3.5,
            hp: 100, maxHp: 100, dmg: 15, lastShot: 0, fireRate: 350,
            isDead: false, respawnTimer: 0, kills: 0, faceDir: { x: 1, y: 0 }
        },
        p2: {
            x: 700, y: 300, radius: 15, color: "#dd6b20", speed: 3.5,
            hp: 100, maxHp: 100, dmg: 15, lastShot: 0, fireRate: 350,
            isDead: false, respawnTimer: 0, kills: 0, faceDir: { x: -1, y: 0 }
        }
    };
    
    gameState = "PLAYING";
    gameActive = true;
    startWave();
    requestAnimationFrame(gameLoop);
}

// ระบบสร้างเวฟและอัตราการเจริญเติบโตของซอมบี้
let zombiesToSpawn = 0;
let spawnInterval = 0;
let lastSpawnTime = 0;

function startWave() {
    zombies = [];
    bullets = [];
    zombiesToSpawn = currentWave * 5 + 5; // เวฟสูงขึ้นซอมบี้ยิ่งมาเยอะ
    spawnInterval = Math.max(400, 1500 - (currentWave * 70)); 
    lastSpawnTime = Date.now();
    
    document.getElementById("ui-wave").innerText = `${currentWave}/${maxWaves}`;
}

function spawnZombie() {
    if (zombiesToSpawn <= 0) return;
    
    // สุ่มเกิดซอมบี้จากขอบสนามด้านใดด้านหนึ่ง
    let x, y;
    if (Math.random() < 0.5) {
        x = Math.random() < 0.5 ? -20 : canvas.width + 20;
        y = Math.random() * canvas.height;
    } else {
        x = Math.random() * canvas.width;
        y = Math.random() < 0.5 ? -20 : canvas.height + 20;
    }
    
    // ระดับความโหดของซอมบี้แต่ละเวฟ
    const hp = 20 + currentWave * 8;
    const speed = 1.0 + (currentWave * 0.12);
    
    zombies.push({
        x: x, y: y, radius: 12, color: "#48bb78",
        hp: hp, maxHp: hp, speed: speed, dmg: 10
    });
    
    zombiesToSpawn--;
}

// ลูปควบคุมสเตจหลักของเกมยิงซอมบี้
function gameLoop() {
    if (!gameActive || gameState !== "PLAYING") return;
    
    update();
    render();
    
    requestAnimationFrame(gameLoop);
}

function update() {
    const now = Date.now();
    elapsedTime = ((now - startTime) / 1000).toFixed(1);
    document.getElementById("ui-timer").innerText = `${elapsedTime} วินาที`;
    document.getElementById("ui-kills").innerText = `${totalKills} ตัว`;

    // --- อัปเดตสถานะของผู้เล่นคนแรก P1 (W, A, S, D | E ยิง) ---
    if (!players.p1.isDead) {
        let dx = 0, dy = 0;
        if (keys['w'] || keys['W']) dy = -1;
        if (keys['s'] || keys['S']) dy = 1;
        if (keys['a'] || keys['A']) dx = -1;
        if (keys['d'] || keys['D']) dx = 1;
        
        if (dx !== 0 || dy !== 0) {
            // ปรับทิศทางหน้าเดิน
            const len = Math.hypot(dx, dy);
            players.p1.faceDir = { x: dx / len, y: dy / len };
            players.p1.x = Math.max(players.p1.radius, Math.min(canvas.width - players.p1.radius, players.p1.x + (dx / len) * players.p1.speed));
            players.p1.y = Math.max(players.p1.radius, Math.min(canvas.height - players.p1.radius, players.p1.y + (dy / len) * players.p1.speed));
        }
        
        if ((keys['e'] || keys['E']) && now - players.p1.lastShot > players.p1.fireRate) {
            fireBullet(players.p1);
            players.p1.lastShot = now;
        }
    } else {
        handleRespawn(players.p1, "p1-respawn");
    }

    // --- อัปเดตสถานะของผู้เล่นคนที่สอง P2 (Arrow Keys | K ยิง) ---
    if (!players.p2.isDead) {
        let dx = 0, dy = 0;
        if (keys['ArrowUp']) dy = -1;
        if (keys['ArrowDown']) dy = 1;
        if (keys['ArrowLeft']) dx = -1;
        if (keys['ArrowRight']) dx = 1;
        
        if (dx !== 0 || dy !== 0) {
            const len = Math.hypot(dx, dy);
            players.p2.faceDir = { x: dx / len, y: dy / len };
            players.p2.x = Math.max(players.p2.radius, Math.min(canvas.width - players.p2.radius, players.p2.x + (dx / len) * players.p2.speed));
            players.p2.y = Math.max(players.p2.radius, Math.min(canvas.height - players.p2.radius, players.p2.y + (dy / len) * players.p2.speed));
        }
        
        if ((keys['k'] || keys['K']) && now - players.p2.lastShot > players.p2.fireRate) {
            fireBullet(players.p2);
            players.p2.lastShot = now;
        }
    } else {
        handleRespawn(players.p2, "p2-respawn");
    }

    // ตรวจสอบสถานะแพ้ (ตายคู่)
    if (players.p1.isDead && players.p2.isDead) {
        endGame(false);
        return;
    }

    // ระบบเกิดของมอนสเตอร์ในเวฟ
    if (zombiesToSpawn > 0 && now - lastSpawnTime > spawnInterval) {
        spawnZombie();
        lastSpawnTime = now;
    }

    // อัปเดตลูกกระสุน
    bullets.forEach((b, index) => {
        b.x += b.vx * b.speed;
        b.y += b.vy * b.speed;
        if (b.x < 0 || b.x > canvas.width || b.y < 0 || b.y > canvas.height) {
            bullets.splice(index, 1);
        }
    });

    // อัปเดตลอจิกซอมบี้
    zombies.forEach((z, zIndex) => {
        // หาผู้เล่นที่ยังมีชีวิตและอยู่ใกล้ที่สุดเพื่อวิ่งเข้าหา
        let target = null;
        let minDist = Infinity;
        
        Object.values(players).forEach(p => {
            if (!p.isDead) {
                const dist = Math.hypot(p.x - z.x, p.y - z.y);
                if (dist < minDist) { minDist = dist; target = p; }
            }
        });

        // เดินเข้าหาเป้าหมาย
        if (target) {
            const dx = target.x - z.x;
            const dy = target.y - z.y;
            const dist = Math.hypot(dx, dy);
            if (dist > 0) {
                z.x += (dx / dist) * z.speed;
                z.y += (dy / dist) * z.speed;
            }
            
            // ซอมบี้กัดโดนผู้เล่น
            if (dist < z.radius + target.radius) {
                target.hp = Math.max(0, target.hp - 0.5); // ดาเมจต่อเนื่องแบบ Tick
                updateHUD();
                if (target.hp <= 0) {
                    target.isDead = true;
                    target.respawnTimer = Date.now() + 5000; // นับเวลาถอยหลัง 5 วินาที
                }
            }
        }

        // --- เงื่อนไขข้อที่ 4: หากผู้เล่นตาย ดันซอมบี้ตัวใกล้ๆ ถอยห่างออกไปเพื่อไม่ให้ดักรุมจุดเกิด ---
        Object.values(players).forEach(p => {
            if (p.isDead) {
                const deadDist = Math.hypot(z.x - p.x, z.y - p.y);
                if (deadDist < 160) { // หากรัศมีอยู่ใกล้หลุมศพเกินไป
                    const pushDx = z.x - p.x;
                    const pushDy = z.y - p.y;
                    const len = Math.hypot(pushDx, pushDy) || 1;
                    z.x += (pushDx / len) * 4; // ผลักซอมบี้ออกห่างความเร็วสูง
                    z.y += (pushDy / len) * 4;
                }
            }
        });

        // กระสุนยิงเจาะซอมบี้
        bullets.forEach((b, bIndex) => {
            const hitDist = Math.hypot(z.x - b.x, z.y - b.y);
            if (hitDist < z.radius + b.radius) {
                z.hp -= b.dmg;
                bullets.splice(bIndex, 1);
                
                if (z.hp <= 0) {
                    zombies.splice(zIndex, 1);
                    totalKills++;
                }
            }
        });
    });

    // เงื่อนไขการชนะและผ่านเวฟ
    if (zombies.length === 0 && zombiesToSpawn === 0) {
        if (currentWave >= maxWaves) {
            endGame(true); // เคลียร์ครบ 15 เวฟชนะ
        } else {
            openUpgradeScreen(); // ผ่านรอบ เข้าสู่หน้าต่างอัปเกรด
        }
    }
}

function fireBullet(player) {
    bullets.push({
        x: player.x + player.faceDir.x * player.radius,
        y: player.y + player.faceDir.y * player.radius,
        vx: player.faceDir.x,
        vy: player.faceDir.y,
        speed: 7, radius: 4, dmg: player.dmg
    });
}

function handleRespawn(player, elementId) {
    const remain = Math.ceil((player.respawnTimer - Date.now()) / 1000);
    if (remain > 0) {
        document.getElementById(elementId).innerText = `💀 เกิดใหม่ใน ${remain} วินาที`;
    } else {
        // เกิดใหม่สำเร็จ
        player.isDead = false;
        player.hp = player.maxHp;
        document.getElementById(elementId).innerText = "";
        updateHUD();
    }
}

function updateHUD() {
    document.getElementById("p1-hp").style.width = `${(players.p1.hp / players.p1.maxHp) * 100}%`;
    document.getElementById("p2-hp").style.width = `${(players.p2.hp / players.p2.maxHp) * 100}%`;
}

// เรนเดอร์กราฟิกเกมเพลย์ลงบนหน้า Canvas
function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // วาดพื้นห้องหลอนๆ มืดๆ
    ctx.fillStyle = "#15181f";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // วาดกริตตารางพื้นบางๆ เพิ่มความลึก
    ctx.strokeStyle = "rgba(255, 255, 255, 0.02)";
    ctx.lineWidth = 1;
    for (let x = 0; x < canvas.width; x += 40) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
    }
    for (let y = 0; y < canvas.height; y += 40) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
    }

    // วาดผู้เล่น P1
    if (!players.p1.isDead) {
        ctx.beginPath();
        ctx.arc(players.p1.x, players.p1.y, players.p1.radius, 0, Math.PI * 2);
        ctx.fillStyle = players.p1.color;
        ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = "#fff"; ctx.stroke();
        // ทิศทางปืน
        ctx.beginPath();
        ctx.moveTo(players.p1.x, players.p1.y);
        ctx.lineTo(players.p1.x + players.p1.faceDir.x * 23, players.p1.y + players.p1.faceDir.y * 23);
        ctx.lineWidth = 4; ctx.strokeStyle = "#fff"; ctx.stroke();
    }

    // วาดผู้เล่น P2
    if (!players.p2.isDead) {
        ctx.beginPath();
        ctx.arc(players.p2.x, players.p2.y, players.p2.radius, 0, Math.PI * 2);
        ctx.fillStyle = players.p2.color;
        ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = "#fff"; ctx.stroke();
        // ทิศทางปืน
        ctx.beginPath();
        ctx.moveTo(players.p2.x, players.p2.y);
        ctx.lineTo(players.p2.x + players.p2.faceDir.x * 23, players.p2.y + players.p2.faceDir.y * 23);
        ctx.lineWidth = 4; ctx.strokeStyle = "#fff"; ctx.stroke();
    }

    // วาดฝูงซอมบี้
    zombies.forEach(z => {
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
        ctx.fillStyle = z.color;
        ctx.fill();
        ctx.lineWidth = 1; ctx.strokeStyle = "#000"; ctx.stroke();
        
        // แถบเลือดเล็กๆ เหนือหัวซอมบี้
        const hpPercent = z.hp / z.maxHp;
        ctx.fillStyle = "rgba(0,0,0,0.5)";
        ctx.fillRect(z.x - 15, z.y - 20, 30, 4);
        ctx.fillStyle = "#ff4a4a";
        ctx.fillRect(z.x - 15, z.y - 20, 30 * hpPercent, 4);
    });

    // วาดลูกกระสุนปืน
    bullets.forEach(b => {
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.fillStyle = "#ffd700";
        ctx.fill();
    });
}

// --- หน้าต่างเมนูอัปเกรดความสามารถตัวละครเมื่อสิ้นสุดแต่ละเวฟ ---
let p1SelectedUpgrade = null;
let p2SelectedUpgrade = null;

function openUpgradeScreen() {
    gameState = "UPGRADE";
    gameScreen.classList.remove("active");
    upgradeScreen.classList.add("active");
    
    document.getElementById("upgrade-p1-title").innerText = `${p1Name} เลือกบัฟ`;
    document.getElementById("upgrade-p2-title").innerText = `${p2Name} เลือกบัฟ`;
    document.getElementById("upgrade-waiting").innerText = "";

    p1SelectedUpgrade = null;
    p2SelectedUpgrade = null;
    
    document.querySelectorAll(".upgrade-btn").forEach(btn => btn.classList.remove("selected"));
}

document.querySelectorAll(".upgrade-btn").forEach(btn => {
    btn.addEventListener("click", (e) => {
        const pNum = e.target.getAttribute("data-player");
        const type = e.target.getAttribute("data-type");
        
        if (pNum === "1") {
            document.querySelectorAll(".p1-opt").forEach(b => b.classList.remove("selected"));
            p1SelectedUpgrade = type;
        } else {
            document.querySelectorAll(".p2-opt").forEach(b => b.classList.remove("selected"));
            p2SelectedUpgrade = type;
        }
        e.target.classList.add("selected");
        
        if (p1SelectedUpgrade && p2SelectedUpgrade) {
            applyUpgrades();
            upgradeScreen.classList.remove("active");
            gameScreen.classList.add("active");
            gameState = "PLAYING";
            currentWave++;
            startWave();
            requestAnimationFrame(gameLoop);
        } else {
            document.getElementById("upgrade-waiting").innerText = "⏳ รอคู่หูของคุณตัดสินใจเลือกตัวเลือก...";
        }
    });
});

function applyUpgrades() {
    [ {p: players.p1, type: p1SelectedUpgrade}, {p: players.p2, type: p2SelectedUpgrade} ].forEach(item => {
        if (item.type === "hp") { item.p.maxHp += 50; item.p.hp = item.p.maxHp; }
        else if (item.type === "dmg") { item.p.dmg += 6; }
        else if (item.type === "spd") { item.p.speed += 0.6; }
    });
    updateHUD();
}

// --- การประมวลผลช่วงจบการแข่งขัน บันทึกค่าลง Google Sheets อัตโนมัติ ---
function endGame(isWin) {
    gameActive = false;
    gameState = "GAMEOVER";
    
    gameScreen.classList.remove("active");
    leaderboardScreen.classList.add("active");
    
    document.getElementById("end-title").innerText = isWin ? "🎉 ชัยชนะอย่างสมบูรณ์แบบ!" : "💀 คุณถูกฝูงซอมบี้รุมขย้ำ";
    document.getElementById("end-title").style.color = isWin ? "#48bb78" : "#ff4a4a";
    
    document.getElementById("end-players").innerText = `${p1Name} และ ${p2Name}`;
    document.getElementById("end-wave").innerText = `Wave ${currentWave}`;
    document.getElementById("end-kills").innerText = `${totalKills} ตัว`;
    document.getElementById("end-time").innerText = elapsedTime;
    
    // ส่งคำขอบันทึกข้อมูลคะแนนทางอัตโนมัติไปที่ระบบ Cloud Database
    const payload = {
        player1: p1Name,
        player2: p2Name,
        waveReached: currentWave,
        totalKills: totalKills,
        totalTime: parseFloat(elapsedTime)
    };
    
    // เรียกใช้งานบันทึกข้อมูลแบบเบื้องหลัง
    fetch(API_URL, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
    }).then(() => {
        console.log("บันทึกข้อมูลเรียบร้อยแล้ว");
        loadLeaderboard();
    }).catch(err => console.error("ไม่สามารถบันทึกข้อมูลได้:", err));
}

// ทำการดึงรายชื่ออันดับล่าสุดแสดงในตาราง Leaderboard
function loadLeaderboard() {
    const tbody = document.getElementById("leaderboard-body");
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:#ed8936;">กำลังอัปเดตตารางสรุปผล...</td></tr>`;
    
    fetch(`${API_URL}?action=getScores`)
        .then(res => res.json())
        .then(data => {
            tbody.innerHTML = "";
            if(data.length === 0) {
                tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;">ยังไม่มีข้อมูลคะแนน</td></tr>`;
                return;
            }
            data.slice(0, 8).forEach((row, i) => { // แสดงท็อป 8 อันดับ
                const tr = document.createElement("tr");
                tr.innerHTML = `
                    <td>${i + 1}</td>
                    <td>${row.player1} & ${row.player2}</td>
                    <td class="text-green">Wave ${row.waveReached}</td>
                    <td class="text-red">${row.totalKills} ตัว</td>
                    <td class="text-blue">${row.totalTime} วินาที</td>
                `;
                tbody.appendChild(tr);
            });
        })
        .catch(err => {
            tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:#f56565;">ไม่สามารถดึงตารางอันดับได้ (กำลังประมวลผลบนคลาวด์)</td></tr>`;
        });
}