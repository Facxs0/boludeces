const canvas = document.querySelector('#arena');
const ctx = canvas.getContext('2d');
const force = document.querySelector('#force');
const angle = document.querySelector('#angle');
const forceValue = document.querySelector('#forceValue');
const angleValue = document.querySelector('#angleValue');
const launchButton = document.querySelector('#launch');
const resetButton = document.querySelector('#reset');
const bouncesText = document.querySelector('#bounces');
const ballsText = document.querySelector('#balls');
const noteText = document.querySelector('#note');

const center = { x: canvas.width / 2, y: canvas.height / 2 };
const arenaRadius = 342;
const ballRadius = 13;
const spawnEvery = 10;
const maxBalls = 18;
const palette = ['#7cf7d4', '#ff8bd1', '#8eb5ff', '#ffe176', '#c69cff', '#ff9b73'];
const scale = [261.63, 293.66, 329.63, 392, 440, 493.88, 523.25, 587.33, 659.25];
const noteNames = ['Do', 'Re', 'Mi', 'Sol', 'La', 'Si', 'Do↑', 'Re↑', 'Mi↑'];

let audio;
let balls = [];
let trails = [];
let totalBounces = 0;
let lastSpawnBounce = 0;
let animationId;
let previousTime = performance.now();

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function updateLabels() {
  forceValue.textContent = force.value;
  angleValue.textContent = `${angle.value}°`;
}

function createBall(theta, speed, generation = 0) {
  const wobble = randomBetween(-0.22, 0.22);
  return {
    x: center.x,
    y: center.y,
    vx: Math.cos(theta + wobble) * speed,
    vy: Math.sin(theta + wobble) * speed,
    color: palette[balls.length % palette.length],
    phase: randomBetween(0, Math.PI * 2),
    generation,
  };
}

function reset() {
  cancelAnimationFrame(animationId);
  balls = [createBall(Number(angle.value) * Math.PI / 180, Number(force.value) * 3.8)];
  trails = [];
  totalBounces = 0;
  lastSpawnBounce = 0;
  previousTime = performance.now();
  updateStats('—');
  loop(previousTime);
}

function ensureAudio() {
  audio ||= new AudioContext();
  if (audio.state === 'suspended') audio.resume();
}

function playNote(ball, intensity) {
  if (!audio) return;
  const index = (totalBounces + ball.generation * 2) % scale.length;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  const filter = audio.createBiquadFilter();
  oscillator.type = ['sine', 'triangle', 'square'][ball.generation % 3];
  oscillator.frequency.value = scale[index] * (1 + ball.generation * 0.015);
  filter.type = 'lowpass';
  filter.frequency.value = 900 + intensity * 11;
  gain.gain.setValueAtTime(0.0001, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.14, audio.currentTime + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.42);
  oscillator.connect(filter).connect(gain).connect(audio.destination);
  oscillator.start();
  oscillator.stop(audio.currentTime + 0.46);
  updateStats(noteNames[index]);
}

function updateStats(note) {
  bouncesText.textContent = totalBounces;
  ballsText.textContent = balls.length;
  noteText.textContent = note;
}

function spawnBall() {
  if (balls.length >= maxBalls) return;
  const theta = randomBetween(-Math.PI, Math.PI);
  const speed = randomBetween(115, 260);
  balls.push(createBall(theta, speed, balls.length));
}

function step(dt) {
  for (const ball of balls) {
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.phase += dt * 5;
    const dx = ball.x - center.x;
    const dy = ball.y - center.y;
    const distance = Math.hypot(dx, dy);
    const limit = arenaRadius - ballRadius;
    if (distance > limit) {
      const nx = dx / distance;
      const ny = dy / distance;
      const dot = ball.vx * nx + ball.vy * ny;
      ball.vx = (ball.vx - 2 * dot * nx) * 0.996;
      ball.vy = (ball.vy - 2 * dot * ny) * 0.996;
      ball.x = center.x + nx * limit;
      ball.y = center.y + ny * limit;
      totalBounces += 1;
      trails.push({ x: ball.x, y: ball.y, color: ball.color, life: 1 });
      playNote(ball, Math.hypot(ball.vx, ball.vy));
      if (totalBounces - lastSpawnBounce >= spawnEvery) {
        lastSpawnBounce = totalBounces;
        spawnBall();
      }
    }
  }
  trails = trails.map(t => ({ ...t, life: t.life - dt * 1.7 })).filter(t => t.life > 0);
}

function drawAim() {
  const theta = Number(angle.value) * Math.PI / 180;
  const length = 80 + Number(force.value) * 1.8;
  ctx.save();
  ctx.translate(center.x, center.y);
  ctx.rotate(theta);
  ctx.strokeStyle = 'rgba(255,255,255,.55)';
  ctx.lineWidth = 5;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(length, 0);
  ctx.stroke();
  ctx.restore();
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const gradient = ctx.createRadialGradient(center.x, center.y, 40, center.x, center.y, arenaRadius);
  gradient.addColorStop(0, 'rgba(124,247,212,.08)');
  gradient.addColorStop(1, 'rgba(255,139,209,.03)');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(center.x, center.y, arenaRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(124,247,212,.8)';
  ctx.lineWidth = 4;
  ctx.stroke();
  drawAim();
  for (const trail of trails) {
    ctx.globalAlpha = trail.life;
    ctx.strokeStyle = trail.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(trail.x, trail.y, (1 - trail.life) * 42, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (const ball of balls) {
    ctx.fillStyle = ball.color;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ballRadius + Math.sin(ball.phase) * 2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function loop(time) {
  const dt = Math.min((time - previousTime) / 1000, 0.033);
  previousTime = time;
  step(dt);
  draw();
  animationId = requestAnimationFrame(loop);
}

force.addEventListener('input', updateLabels);
angle.addEventListener('input', updateLabels);
launchButton.addEventListener('click', () => {
  ensureAudio();
  reset();
});
resetButton.addEventListener('click', reset);

updateLabels();
reset();
