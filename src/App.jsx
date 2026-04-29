import { useEffect, useRef, useState, useCallback } from "react";

// ── constants ──────────────────────────────────────────────────────────────
const W = 420, H = 620;
const ROAD_LEFT = 60, ROAD_RIGHT = 360, ROAD_W = ROAD_RIGHT - ROAD_LEFT;
const LANE_W = ROAD_W / 3;
const LANES = [ROAD_LEFT + LANE_W * 0.5, ROAD_LEFT + LANE_W * 1.5, ROAD_LEFT + LANE_W * 2.5];
const PLAYER_W = 48, PLAYER_H = 80;
const ENEMY_W = 44, ENEMY_H = 76;
const COIN_R = 10;

const ENEMY_COLORS = ["#e74c3c","#e67e22","#8e44ad","#16a085","#2980b9","#c0392b"];
const PLAYER_COLOR = "#f1c40f";
const STRIPE_SPEED_BASE = 4;

function rand(min, max) { return Math.random() * (max - min) + min; }
function randInt(min, max) { return Math.floor(rand(min, max + 1)); }

// ── draw helpers ────────────────────────────────────────────────────────────
function drawRoad(ctx, stripeY) {
  // asphalt
  ctx.fillStyle = "#1a1a2e";
  ctx.fillRect(0, 0, W, H);

  // grass
  ctx.fillStyle = "#145a32";
  ctx.fillRect(0, 0, ROAD_LEFT, H);
  ctx.fillRect(ROAD_RIGHT, 0, W - ROAD_RIGHT, H);

  // road surface
  ctx.fillStyle = "#2c3e50";
  ctx.fillRect(ROAD_LEFT, 0, ROAD_W, H);

  // edge lines
  ctx.strokeStyle = "#f39c12";
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(ROAD_LEFT, 0); ctx.lineTo(ROAD_LEFT, H); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(ROAD_RIGHT, 0); ctx.lineTo(ROAD_RIGHT, H); ctx.stroke();

  // lane dashes
  ctx.setLineDash([40, 30]);
  ctx.strokeStyle = "#ecf0f1";
  ctx.lineWidth = 2;
  for (let i = 1; i < 3; i++) {
    const x = ROAD_LEFT + LANE_W * i;
    ctx.beginPath();
    ctx.moveTo(x, stripeY % 70 - 70);
    ctx.lineTo(x, H + 70);
    ctx.stroke();
  }
  ctx.setLineDash([]);
}

function drawCar(ctx, x, y, w, h, color, isPlayer) {
  const cx = x - w / 2;
  // body
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(cx, y - h / 2, w, h, 8);
  ctx.fill();

  // windshield
  ctx.fillStyle = isPlayer ? "#85c1e9aa" : "#85c1e955";
  ctx.beginPath();
  ctx.roundRect(cx + 6, y - h / 2 + (isPlayer ? 14 : 8), w - 12, 20, 4);
  ctx.fill();

  // wheels
  ctx.fillStyle = "#111";
  const ww = 10, wh = 18;
  [[cx - 4, y - h / 2 + 8], [cx + w - 6, y - h / 2 + 8],
   [cx - 4, y + h / 2 - 26], [cx + w - 6, y + h / 2 - 26]].forEach(([wx, wy]) => {
    ctx.beginPath(); ctx.roundRect(wx, wy, ww, wh, 3); ctx.fill();
  });

  // headlights / taillights
  if (isPlayer) {
    ctx.fillStyle = "#f9e79f";
    ctx.beginPath(); ctx.ellipse(cx + 8, y - h / 2 + 6, 5, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + w - 8, y - h / 2 + 6, 5, 4, 0, 0, Math.PI * 2); ctx.fill();
    // exhaust glow
    ctx.fillStyle = "#e74c3caa";
    ctx.beginPath(); ctx.ellipse(cx + w / 2, y + h / 2, 10, 6, 0, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = "#c0392b";
    ctx.beginPath(); ctx.ellipse(cx + 8, y + h / 2 - 6, 5, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + w - 8, y + h / 2 - 6, 5, 4, 0, 0, Math.PI * 2); ctx.fill();
  }
}

function drawCoin(ctx, x, y, r, pulse) {
  ctx.save();
  ctx.shadowBlur = 12 + pulse * 8;
  ctx.shadowColor = "#f1c40f";
  ctx.fillStyle = "#f1c40f";
  ctx.beginPath(); ctx.arc(x, y, r + pulse * 2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#f39c12";
  ctx.font = `bold ${r + 2}px serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("$", x, y);
  ctx.restore();
}

function drawHUD(ctx, score, lives, speed) {
  // top bar
  ctx.fillStyle = "#000000aa";
  ctx.fillRect(0, 0, W, 44);

  ctx.fillStyle = "#f1c40f";
  ctx.font = "bold 13px 'Courier New', monospace";
  ctx.textAlign = "left";
  ctx.fillText(`SCORE: ${score}`, 70, 27);

  ctx.textAlign = "center";
  ctx.fillText(`SPEED: ${Math.floor(speed * 10)}`, W / 2, 27);

  // lives
  ctx.textAlign = "right";
  ctx.fillText("❤".repeat(lives), W - 65, 27);
}

// ── main component ──────────────────────────────────────────────────────────
export default function CarGame() {
  const canvasRef = useRef(null);
  const stateRef = useRef(null);
  const rafRef = useRef(null);
  const keysRef = useRef({});
  const [phase, setPhase] = useState("menu"); // menu | playing | gameover
  const [finalScore, setFinalScore] = useState(0);
  const [hiScore, setHiScore] = useState(0);
  const touchStartX = useRef(null);

  function initState() {
    return {
      player: { x: LANES[1], y: H - 100, lane: 1, targetX: LANES[1], moving: false },
      enemies: [],
      coins: [],
      score: 0,
      lives: 3,
      speed: 1,
      stripeY: 0,
      enemyTimer: 0,
      coinTimer: 0,
      frame: 0,
      invincible: 0,
    };
  }

  const startGame = useCallback(() => {
    stateRef.current = initState();
    setPhase("playing");
  }, []);

  // input
  useEffect(() => {
    const down = (e) => { keysRef.current[e.key] = true; };
    const up = (e) => { keysRef.current[e.key] = false; };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, []);

  // game loop
  useEffect(() => {
    if (phase !== "playing") return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");

    function update() {
      const s = stateRef.current;
      s.frame++;
      s.speed = 1 + s.score / 400;
      s.stripeY += STRIPE_SPEED_BASE * s.speed;
      if (s.invincible > 0) s.invincible--;

      // player movement
      const p = s.player;
      if ((keysRef.current["ArrowLeft"] || keysRef.current["a"]) && p.lane > 0) {
        p.lane--; p.targetX = LANES[p.lane]; keysRef.current["ArrowLeft"] = false; keysRef.current["a"] = false;
      }
      if ((keysRef.current["ArrowRight"] || keysRef.current["d"]) && p.lane < 2) {
        p.lane++; p.targetX = LANES[p.lane]; keysRef.current["ArrowRight"] = false; keysRef.current["d"] = false;
      }
      p.x += (p.targetX - p.x) * 0.18;

      // spawn enemies
      s.enemyTimer--;
      if (s.enemyTimer <= 0) {
        const takenLanes = s.enemies.filter(e => e.y < 200).map(e => e.lane);
        const freeLanes = [0, 1, 2].filter(l => !takenLanes.includes(l));
        if (freeLanes.length) {
          const lane = freeLanes[randInt(0, freeLanes.length - 1)];
          s.enemies.push({
            x: LANES[lane], y: -ENEMY_H, lane,
            color: ENEMY_COLORS[randInt(0, ENEMY_COLORS.length - 1)],
            speed: rand(0.7, 1.2),
          });
        }
        s.enemyTimer = Math.max(30, 90 - s.score / 10);
      }

      // spawn coins
      s.coinTimer--;
      if (s.coinTimer <= 0) {
        const lane = randInt(0, 2);
        s.coins.push({ x: LANES[lane], y: -COIN_R, lane, pulse: 0 });
        s.coinTimer = randInt(60, 120);
      }

      // move enemies
      s.enemies.forEach(e => { e.y += (2 + s.speed * 2.5) * e.speed; });
      s.enemies = s.enemies.filter(e => e.y < H + ENEMY_H + 20);

      // move coins
      s.coins.forEach(c => { c.y += 1.5 + s.speed * 1.5; c.pulse = Math.sin(s.frame * 0.1) * 0.5 + 0.5; });
      s.coins = s.coins.filter(c => c.y < H + 20);

      // collision: enemies
      if (s.invincible === 0) {
        for (const e of s.enemies) {
          if (Math.abs(e.x - p.x) < (PLAYER_W + ENEMY_W) / 2 - 8 &&
              Math.abs(e.y - p.y) < (PLAYER_H + ENEMY_H) / 2 - 10) {
            s.lives--;
            s.invincible = 120;
            e.y = H + 200; // remove enemy
            if (s.lives <= 0) {
              setFinalScore(s.score);
              setHiScore(prev => Math.max(prev, s.score));
              setPhase("gameover");
              return;
            }
            break;
          }
        }
      }

      // collision: coins
      s.coins = s.coins.filter(c => {
        if (Math.abs(c.x - p.x) < PLAYER_W / 2 + COIN_R &&
            Math.abs(c.y - p.y) < PLAYER_H / 2 + COIN_R) {
          s.score += 10;
          return false;
        }
        return true;
      });

      // passive score
      if (s.frame % 6 === 0) s.score++;
    }

    function draw() {
      const s = stateRef.current;
      const p = s.player;
      drawRoad(ctx, s.stripeY);

      // coins
      s.coins.forEach(c => drawCoin(ctx, c.x, c.y, COIN_R, c.pulse));

      // enemies
      s.enemies.forEach(e => drawCar(ctx, e.x, e.y, ENEMY_W, ENEMY_H, e.color, false));

      // player (blink when invincible)
      if (s.invincible === 0 || s.frame % 8 < 4) {
        drawCar(ctx, p.x, p.y, PLAYER_W, PLAYER_H, PLAYER_COLOR, true);
      }

      drawHUD(ctx, s.score, s.lives, s.speed);
    }

    function loop() {
      update();
      draw();
      if (phase === "playing") rafRef.current = requestAnimationFrame(loop);
    }
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [phase]);

  // touch swipe
  const onTouchStart = (e) => { touchStartX.current = e.touches[0].clientX; };
  const onTouchEnd = (e) => {
    if (touchStartX.current === null) return;
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (phase !== "playing") return;
    if (Math.abs(dx) < 20) return;
    const p = stateRef.current.player;
    if (dx < 0 && p.lane > 0) { p.lane--; p.targetX = LANES[p.lane]; }
    if (dx > 0 && p.lane < 2) { p.lane++; p.targetX = LANES[p.lane]; }
  };

  // ── UI ────────────────────────────────────────────────────────────────────
  return (
    <div style={{
      minHeight: "100vh", display: "flex", flexDirection: "column",
      alignItems: "center", justifyContent: "center",
      background: "linear-gradient(135deg,#0f0c29,#302b63,#24243e)",
      fontFamily: "'Courier New', monospace",
    }}>
      <div style={{ marginBottom: 12, textAlign: "center" }}>
        <span style={{
          fontSize: 28, fontWeight: 900, letterSpacing: 6,
          color: "#f1c40f", textShadow: "0 0 20px #f1c40f88",
          textTransform: "uppercase",
        }}>🚗 TURBO DASH</span>
        {hiScore > 0 && <div style={{ color: "#aaa", fontSize: 12, marginTop: 2 }}>HI-SCORE: {hiScore}</div>}
      </div>

      <div style={{ position: "relative" }}>
        <canvas
          ref={canvasRef} width={W} height={H}
          onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}
          style={{ display: "block", borderRadius: 12, border: "3px solid #f1c40f55",
                   boxShadow: "0 0 40px #f1c40f33" }}
        />

        {/* MENU overlay */}
        {phase === "menu" && (
          <Overlay>
            <BigTitle>TURBO DASH</BigTitle>
            <p style={{ color: "#bdc3c7", fontSize: 13, margin: "8px 0 20px", textAlign: "center", lineHeight: 1.6 }}>
              Avoid traffic • Collect coins<br />Survive as long as you can!
            </p>
            <Controls />
            <Btn onClick={startGame}>▶ START GAME</Btn>
          </Overlay>
        )}

        {/* GAME OVER overlay */}
        {phase === "gameover" && (
          <Overlay>
            <div style={{ color: "#e74c3c", fontSize: 32, fontWeight: 900, letterSpacing: 4, textShadow: "0 0 20px #e74c3c" }}>
              GAME OVER
            </div>
            <div style={{ color: "#f1c40f", fontSize: 22, margin: "12px 0 4px" }}>Score: {finalScore}</div>
            {finalScore >= hiScore && hiScore > 0 && (
              <div style={{ color: "#2ecc71", fontSize: 13, marginBottom: 8 }}>🏆 New High Score!</div>
            )}
            <Btn onClick={startGame}>🔄 PLAY AGAIN</Btn>
            <Btn secondary onClick={() => setPhase("menu")}>🏠 MENU</Btn>
          </Overlay>
        )}
      </div>

      {/* Mobile buttons */}
      {phase === "playing" && (
        <div style={{ display: "flex", gap: 24, marginTop: 16 }}>
          {["◀ LEFT", "RIGHT ▶"].map((label, i) => (
            <button key={label}
              onPointerDown={() => {
                const p = stateRef.current.player;
                if (i === 0 && p.lane > 0) { p.lane--; p.targetX = LANES[p.lane]; }
                if (i === 1 && p.lane < 2) { p.lane++; p.targetX = LANES[p.lane]; }
              }}
              style={{
                background: "#f1c40f22", border: "2px solid #f1c40f66",
                color: "#f1c40f", padding: "14px 28px", borderRadius: 10,
                fontSize: 15, fontFamily: "inherit", cursor: "pointer", fontWeight: 700,
                userSelect: "none",
              }}
            >{label}</button>
          ))}
        </div>
      )}

      <div style={{ color: "#555", fontSize: 11, marginTop: 12 }}>
        Built with React + Canvas API
      </div>
    </div>
  );
}

function Overlay({ children }) {
  return (
    <div style={{
      position: "absolute", inset: 0,
      background: "#000000cc",
      display: "flex", flexDirection: "column",
      alignItems: "center", justifyContent: "center",
      borderRadius: 12, gap: 6,
    }}>{children}</div>
  );
}

function BigTitle({ children }) {
  return (
    <div style={{
      fontSize: 36, fontWeight: 900, letterSpacing: 6,
      color: "#f1c40f", textShadow: "0 0 24px #f1c40f",
      marginBottom: 4,
    }}>{children}</div>
  );
}

function Controls() {
  return (
    <div style={{
      background: "#ffffff0f", borderRadius: 8, padding: "10px 20px",
      color: "#bdc3c7", fontSize: 12, lineHeight: 2, marginBottom: 8,
    }}>
      <div>⌨️ <b>Arrow Keys / A D</b> — change lane</div>
      <div>📱 <b>Swipe / Tap buttons</b> — mobile</div>
      <div>⭐ Collect <span style={{ color: "#f1c40f" }}>coins (+10)</span> for bonus score</div>
      <div>❤️ 3 lives — avoid enemy cars!</div>
    </div>
  );
}

function Btn({ children, onClick, secondary }) {
  return (
    <button onClick={onClick} style={{
      background: secondary ? "transparent" : "#f1c40f",
      color: secondary ? "#f1c40f" : "#1a1a2e",
      border: secondary ? "2px solid #f1c40f" : "none",
      padding: "12px 36px", borderRadius: 8,
      fontSize: 15, fontWeight: 900, fontFamily: "inherit",
      cursor: "pointer", letterSpacing: 2, marginTop: 4,
      transition: "transform .1s",
    }}
      onMouseDown={e => e.currentTarget.style.transform = "scale(.95)"}
      onMouseUp={e => e.currentTarget.style.transform = "scale(1)"}
    >{children}</button>
  );
}