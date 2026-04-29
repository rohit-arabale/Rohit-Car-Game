import { useCallback, useEffect, useRef, useState } from "react";

const W = 420;
const H = 620;
const ROAD_LEFT = 60;
const ROAD_RIGHT = 360;
const ROAD_W = ROAD_RIGHT - ROAD_LEFT;
const LANE_W = ROAD_W / 3;
const LANES = [
  ROAD_LEFT + LANE_W * 0.5,
  ROAD_LEFT + LANE_W * 1.5,
  ROAD_LEFT + LANE_W * 2.5,
];
const PLAYER_W = 48;
const PLAYER_H = 80;
const ENEMY_W = 44;
const ENEMY_H = 76;
const COIN_R = 10;
const ENEMY_COLORS = ["#e74c3c", "#e67e22", "#8e44ad", "#16a085", "#2980b9", "#c0392b"];
const PLAYER_COLOR = "#f1c40f";
const STRIPE_SPEED_BASE = 4;

function rand(min, max) {
  return Math.random() * (max - min) + min;
}

function randInt(min, max) {
  return Math.floor(rand(min, max + 1));
}

function drawRoad(ctx, stripeY) {
  ctx.fillStyle = "#1a1a2e";
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "#145a32";
  ctx.fillRect(0, 0, ROAD_LEFT, H);
  ctx.fillRect(ROAD_RIGHT, 0, W - ROAD_RIGHT, H);

  ctx.fillStyle = "#2c3e50";
  ctx.fillRect(ROAD_LEFT, 0, ROAD_W, H);

  ctx.strokeStyle = "#f39c12";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(ROAD_LEFT, 0);
  ctx.lineTo(ROAD_LEFT, H);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(ROAD_RIGHT, 0);
  ctx.lineTo(ROAD_RIGHT, H);
  ctx.stroke();

  ctx.setLineDash([40, 30]);
  ctx.strokeStyle = "#ecf0f1";
  ctx.lineWidth = 2;
  for (let i = 1; i < 3; i += 1) {
    const x = ROAD_LEFT + LANE_W * i;
    ctx.beginPath();
    ctx.moveTo(x, (stripeY % 70) - 70);
    ctx.lineTo(x, H + 70);
    ctx.stroke();
  }
  ctx.setLineDash([]);
}

function drawRoundRect(ctx, x, y, w, h, radius) {
  if (ctx.roundRect) {
    ctx.roundRect(x, y, w, h, radius);
    return;
  }

  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
}

function drawCar(ctx, x, y, w, h, color, isPlayer) {
  const cx = x - w / 2;

  ctx.fillStyle = color;
  ctx.beginPath();
  drawRoundRect(ctx, cx, y - h / 2, w, h, 8);
  ctx.fill();

  ctx.fillStyle = isPlayer ? "#85c1e9aa" : "#85c1e955";
  ctx.beginPath();
  drawRoundRect(ctx, cx + 6, y - h / 2 + (isPlayer ? 14 : 8), w - 12, 20, 4);
  ctx.fill();

  ctx.fillStyle = "#111";
  const ww = 10;
  const wh = 18;
  [
    [cx - 4, y - h / 2 + 8],
    [cx + w - 6, y - h / 2 + 8],
    [cx - 4, y + h / 2 - 26],
    [cx + w - 6, y + h / 2 - 26],
  ].forEach(([wx, wy]) => {
    ctx.beginPath();
    drawRoundRect(ctx, wx, wy, ww, wh, 3);
    ctx.fill();
  });

  if (isPlayer) {
    ctx.fillStyle = "#f9e79f";
    ctx.beginPath();
    ctx.ellipse(cx + 8, y - h / 2 + 6, 5, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + w - 8, y - h / 2 + 6, 5, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#e74c3caa";
    ctx.beginPath();
    ctx.ellipse(cx + w / 2, y + h / 2, 10, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = "#c0392b";
    ctx.beginPath();
    ctx.ellipse(cx + 8, y + h / 2 - 6, 5, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + w - 8, y + h / 2 - 6, 5, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCoin(ctx, x, y, r, pulse) {
  ctx.save();
  ctx.shadowBlur = 12 + pulse * 8;
  ctx.shadowColor = "#f1c40f";
  ctx.fillStyle = "#f1c40f";
  ctx.beginPath();
  ctx.arc(x, y, r + pulse * 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f39c12";
  ctx.font = `bold ${r + 2}px serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("$", x, y);
  ctx.restore();
}

function drawHUD(ctx, score, lives, speed) {
  ctx.fillStyle = "#000000aa";
  ctx.fillRect(0, 0, W, 44);

  ctx.fillStyle = "#f1c40f";
  ctx.font = "bold 13px 'Courier New', monospace";
  ctx.textAlign = "left";
  ctx.fillText(`SCORE: ${score}`, 70, 27);

  ctx.textAlign = "center";
  ctx.fillText(`SPEED: ${Math.floor(speed * 10)}`, W / 2, 27);

  ctx.textAlign = "right";
  ctx.fillText(`LIVES: ${lives}`, W - 65, 27);
}

function initState() {
  return {
    player: { x: LANES[1], y: H - 100, lane: 1, targetX: LANES[1] },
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

export default function App() {
  const canvasRef = useRef(null);
  const stateRef = useRef(null);
  const rafRef = useRef(null);
  const keysRef = useRef({});
  const touchStartX = useRef(null);
  const [phase, setPhase] = useState("menu");
  const [finalScore, setFinalScore] = useState(0);
  const [hiScore, setHiScore] = useState(0);

  const startGame = useCallback(() => {
    stateRef.current = initState();
    setPhase("playing");
  }, []);

  useEffect(() => {
    const down = (event) => {
      keysRef.current[event.key] = true;
    };
    const up = (event) => {
      keysRef.current[event.key] = false;
    };

    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  useEffect(() => {
    if (phase !== "playing") {
      return undefined;
    }

    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");

    function update() {
      const s = stateRef.current;
      s.frame += 1;
      s.speed = 1 + s.score / 400;
      s.stripeY += STRIPE_SPEED_BASE * s.speed;
      if (s.invincible > 0) {
        s.invincible -= 1;
      }

      const p = s.player;
      if ((keysRef.current.ArrowLeft || keysRef.current.a) && p.lane > 0) {
        p.lane -= 1;
        p.targetX = LANES[p.lane];
        keysRef.current.ArrowLeft = false;
        keysRef.current.a = false;
      }
      if ((keysRef.current.ArrowRight || keysRef.current.d) && p.lane < 2) {
        p.lane += 1;
        p.targetX = LANES[p.lane];
        keysRef.current.ArrowRight = false;
        keysRef.current.d = false;
      }
      p.x += (p.targetX - p.x) * 0.18;

      s.enemyTimer -= 1;
      if (s.enemyTimer <= 0) {
        const takenLanes = s.enemies.filter((enemy) => enemy.y < 200).map((enemy) => enemy.lane);
        const freeLanes = [0, 1, 2].filter((lane) => !takenLanes.includes(lane));
        if (freeLanes.length) {
          const lane = freeLanes[randInt(0, freeLanes.length - 1)];
          s.enemies.push({
            x: LANES[lane],
            y: -ENEMY_H,
            lane,
            color: ENEMY_COLORS[randInt(0, ENEMY_COLORS.length - 1)],
            speed: rand(0.7, 1.2),
          });
        }
        s.enemyTimer = Math.max(30, 90 - s.score / 10);
      }

      s.coinTimer -= 1;
      if (s.coinTimer <= 0) {
        const lane = randInt(0, 2);
        s.coins.push({ x: LANES[lane], y: -COIN_R, lane, pulse: 0 });
        s.coinTimer = randInt(60, 120);
      }

      s.enemies.forEach((enemy) => {
        enemy.y += (2 + s.speed * 2.5) * enemy.speed;
      });
      s.enemies = s.enemies.filter((enemy) => enemy.y < H + ENEMY_H + 20);

      s.coins.forEach((coin) => {
        coin.y += 1.5 + s.speed * 1.5;
        coin.pulse = Math.sin(s.frame * 0.1) * 0.5 + 0.5;
      });
      s.coins = s.coins.filter((coin) => coin.y < H + 20);

      if (s.invincible === 0) {
        for (const enemy of s.enemies) {
          const hitsX = Math.abs(enemy.x - p.x) < (PLAYER_W + ENEMY_W) / 2 - 8;
          const hitsY = Math.abs(enemy.y - p.y) < (PLAYER_H + ENEMY_H) / 2 - 10;
          if (hitsX && hitsY) {
            s.lives -= 1;
            s.invincible = 120;
            enemy.y = H + 200;
            if (s.lives <= 0) {
              setFinalScore(s.score);
              setHiScore((prev) => Math.max(prev, s.score));
              setPhase("gameover");
              return;
            }
            break;
          }
        }
      }

      s.coins = s.coins.filter((coin) => {
        const hitsX = Math.abs(coin.x - p.x) < PLAYER_W / 2 + COIN_R;
        const hitsY = Math.abs(coin.y - p.y) < PLAYER_H / 2 + COIN_R;
        if (hitsX && hitsY) {
          s.score += 10;
          return false;
        }
        return true;
      });

      if (s.frame % 6 === 0) {
        s.score += 1;
      }
    }

    function draw() {
      const s = stateRef.current;
      const p = s.player;
      drawRoad(ctx, s.stripeY);
      s.coins.forEach((coin) => drawCoin(ctx, coin.x, coin.y, COIN_R, coin.pulse));
      s.enemies.forEach((enemy) => drawCar(ctx, enemy.x, enemy.y, ENEMY_W, ENEMY_H, enemy.color, false));
      if (s.invincible === 0 || s.frame % 8 < 4) {
        drawCar(ctx, p.x, p.y, PLAYER_W, PLAYER_H, PLAYER_COLOR, true);
      }
      drawHUD(ctx, s.score, s.lives, s.speed);
    }

    function loop() {
      update();
      draw();
      rafRef.current = requestAnimationFrame(loop);
    }

    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [phase]);

  const movePlayer = (direction) => {
    const p = stateRef.current?.player;
    if (!p) {
      return;
    }
    if (direction < 0 && p.lane > 0) {
      p.lane -= 1;
    }
    if (direction > 0 && p.lane < 2) {
      p.lane += 1;
    }
    p.targetX = LANES[p.lane];
  };

  const onTouchStart = (event) => {
    touchStartX.current = event.touches[0].clientX;
  };

  const onTouchEnd = (event) => {
    if (touchStartX.current === null || phase !== "playing") {
      return;
    }
    const dx = event.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(dx) >= 20) {
      movePlayer(dx < 0 ? -1 : 1);
    }
  };

  return (
    <div style={styles.page}>
      <div style={styles.heading}>
        <span style={styles.title}>TURBO DASH</span>
        {hiScore > 0 && <div style={styles.hiScore}>HI-SCORE: {hiScore}</div>}
      </div>

      <div style={styles.gameShell}>
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
          style={styles.canvas}
        />

        {phase === "menu" && (
          <Overlay>
            <BigTitle>TURBO DASH</BigTitle>
            <p style={styles.overlayCopy}>
              Avoid traffic. Collect coins.
              <br />
              Survive as long as you can.
            </p>
            <Controls />
            <Btn onClick={startGame}>START GAME</Btn>
          </Overlay>
        )}

        {phase === "gameover" && (
          <Overlay>
            <div style={styles.gameOver}>GAME OVER</div>
            <div style={styles.score}>Score: {finalScore}</div>
            {finalScore >= hiScore && hiScore > 0 && <div style={styles.newBest}>New High Score!</div>}
            <Btn onClick={startGame}>PLAY AGAIN</Btn>
            <Btn secondary onClick={() => setPhase("menu")}>
              MENU
            </Btn>
          </Overlay>
        )}
      </div>

      {phase === "playing" && (
        <div style={styles.mobileControls}>
          <button type="button" onPointerDown={() => movePlayer(-1)} style={styles.mobileButton}>
            LEFT
          </button>
          <button type="button" onPointerDown={() => movePlayer(1)} style={styles.mobileButton}>
            RIGHT
          </button>
        </div>
      )}

      <div style={styles.footer}>Built by Rohit Arabale</div>
    </div>
  );
}

function Overlay({ children }) {
  return <div style={styles.overlay}>{children}</div>;
}

function BigTitle({ children }) {
  return <div style={styles.bigTitle}>{children}</div>;
}

function Controls() {
  return (
    <div style={styles.controls}>
      <div>
        <b>Arrow Keys / A D</b> change lane
      </div>
      <div>
        <b>Swipe / tap buttons</b> on mobile
      </div>
      <div>
        Collect <span style={styles.coinText}>coins (+10)</span> for bonus score
      </div>
      <div>3 lives. Avoid enemy cars.</div>
    </div>
  );
}

function Btn({ children, onClick, secondary }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        ...styles.button,
        ...(secondary ? styles.secondaryButton : null),
      }}
    >
      {children}
    </button>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    background: "linear-gradient(135deg, #101424, #243047, #1b2337)",
    fontFamily: "'Courier New', monospace",
    padding: 16,
    boxSizing: "border-box",
  },
  heading: {
    marginBottom: 12,
    textAlign: "center",
  },
  title: {
    fontSize: 28,
    fontWeight: 900,
    letterSpacing: 4,
    color: "#f1c40f",
    textShadow: "0 0 20px #f1c40f88",
  },
  hiScore: {
    color: "#bac4d3",
    fontSize: 12,
    marginTop: 4,
  },
  gameShell: {
    position: "relative",
    width: "min(420px, 100%)",
    aspectRatio: `${W} / ${H}`,
  },
  canvas: {
    display: "block",
    width: "100%",
    height: "100%",
    borderRadius: 12,
    border: "3px solid #f1c40f55",
    boxShadow: "0 0 40px #f1c40f33",
    boxSizing: "border-box",
  },
  overlay: {
    position: "absolute",
    inset: 0,
    background: "#000000cc",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    gap: 6,
    padding: 16,
    boxSizing: "border-box",
  },
  bigTitle: {
    fontSize: 36,
    fontWeight: 900,
    letterSpacing: 5,
    color: "#f1c40f",
    textShadow: "0 0 24px #f1c40f",
    marginBottom: 4,
    textAlign: "center",
  },
  overlayCopy: {
    color: "#bdc3c7",
    fontSize: 13,
    margin: "8px 0 20px",
    textAlign: "center",
    lineHeight: 1.6,
  },
  controls: {
    background: "#ffffff0f",
    borderRadius: 8,
    padding: "10px 20px",
    color: "#bdc3c7",
    fontSize: 12,
    lineHeight: 2,
    marginBottom: 8,
    textAlign: "left",
  },
  coinText: {
    color: "#f1c40f",
  },
  button: {
    background: "#f1c40f",
    color: "#1a1a2e",
    border: "none",
    padding: "12px 36px",
    borderRadius: 8,
    fontSize: 15,
    fontWeight: 900,
    fontFamily: "inherit",
    cursor: "pointer",
    letterSpacing: 1,
    marginTop: 4,
  },
  secondaryButton: {
    background: "transparent",
    color: "#f1c40f",
    border: "2px solid #f1c40f",
  },
  gameOver: {
    color: "#e74c3c",
    fontSize: 32,
    fontWeight: 900,
    letterSpacing: 4,
    textShadow: "0 0 20px #e74c3c",
    textAlign: "center",
  },
  score: {
    color: "#f1c40f",
    fontSize: 22,
    margin: "12px 0 4px",
  },
  newBest: {
    color: "#2ecc71",
    fontSize: 13,
    marginBottom: 8,
  },
  mobileControls: {
    display: "flex",
    gap: 24,
    marginTop: 16,
  },
  mobileButton: {
    background: "#f1c40f22",
    border: "2px solid #f1c40f66",
    color: "#f1c40f",
    padding: "14px 28px",
    borderRadius: 10,
    fontSize: 15,
    fontFamily: "inherit",
    cursor: "pointer",
    fontWeight: 700,
    userSelect: "none",
  },
  footer: {
    color: "#8b95a5",
    fontSize: 11,
    marginTop: 12,
  },
};
