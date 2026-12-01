/**
 * Dibuja un cuadro de la partida: cielo, agujero negro, anillos, asteroides, jugador, partículas y
 * textos, en ese orden (lo de abajo se pinta primero). En el Sistema solar los planetas pasan en el
 * fondo en su orden real.
 */
import {
  BONE,
  CX,
  CY,
  H,
  PR,
  R0,
  S,
  SUN,
  W,
  clamp,
  ctx,
  frac,
  reduceMotion,
  rgba,
  stars,
} from '../core/display.js';
import { dangerFlash, dangerNow } from '../audio/music-tracks.js';
import { run, state } from '../core/state.js';
import { chargeMax } from '../game/planets.js';
import {
  TUT_TIPS,
  curGoal,
  effects,
  hole,
  outcome,
  time,
  tutorialState,
} from '../core/run-state.js';
import {
  bassBreath,
  beatKick,
  drawCoin,
  drawNebula,
  drawPulsar,
  obsAng,
  obsRad,
  stretchAt,
} from '../game/beat.js';
import { skyFlash } from '../game/hazard-state.js';
import { bhWob, setStrainK, strainK, strainNow } from '../game/powers.js';
import { wh } from '../game/wormhole.js';
import { bend, bendRad, bendW, lensJ, lensP } from '../game/gravitational-lens.js';
import { drawFlare, drawHazards, drawNova } from '../game/hazards.js';

import { drawAndromeda, drawGalBG, drawMagallanes } from './backgrounds/fallback-2d.js';
import { GLBG, REMOLINO_PHOTO, remolinoSource } from './backgrounds/engine.js';
import { drawPlayer } from './planets.js';
import { brandHole, drawLogo } from './black-hole.js';
import {
  camZoom,
  hideEarth,
  homeT,
  introFade,
  logoT0,
  setCamZoom,
  viewInside,
} from '../core/screen.js';
import { GOAL } from '../data/levels.js';
import { zoneOf } from '../game/zones.js';
import { rr } from '../core/geometry.js';
import { drawPowerFx, drawPowerScene, drawRingPower } from './powers.js';
import { drawAst, drawCharge, drawPowerAura } from './sprites.js';
import { drawBendSphere } from './lens.js';

/**
 * Dibuja la escena completa de la partida en el lienzo principal, con temblor y zoom de cámara.
 * Lo llama 21-dibujo en cada cuadro de juego.
 */
function renderScene() {
  const zone = zoneOf(run.level);
  ctx.save();
  ctx.fillStyle = zone.bg;
  ctx.fillRect(0, 0, W, H);
  if (effects.shake > 0) {
    ctx.translate((Math.random() - 0.5) * effects.shake, (Math.random() - 0.5) * effects.shake);
  }
  if (run.lvl === 2 && !tutorialState.tutorial && !reduceMotion) {
    setCamZoom(camZoom + (1 + 0.05 * dangerNow() - camZoom) * 0.06);
    ctx.translate(CX, CY);
    ctx.scale(camZoom, camZoom);
    ctx.translate(-CX, -CY);
  }

  drawSky();

  // agujero negro: crece desde el centro y se traga los anillos
  const holeRadius = Math.max(rr(hole.sunLevel), SUN);
  drawBlackHole(holeRadius, zone);

  const kick = state === 'play' || state === 'menu' ? beatKick() : 0,
    breath = state === 'play' ? bassBreath() : 0;
  if (kick > 0.01 || breath > 0.01) {
    const currentZone = zoneOf(run.level),
      beatGlow = ctx.createRadialGradient(CX, CY, 0, CX, CY, Math.max(W, H) * 0.75);
    if (beatGlow && beatGlow.addColorStop) {
      beatGlow.addColorStop(0, rgba(currentZone.s1, 0.05 * breath + 0.07 * kick));
      beatGlow.addColorStop(1, rgba(currentZone.s1, 0));
      ctx.fillStyle = beatGlow;
      ctx.fillRect(0, 0, W, H);
    }
  }
  // anillos y asteroides
  const ringLevels = [...run.rings.keys()].sort((a, b) => a - b);
  for (const ringLevel of ringLevels) {
    const ringRadius = rr(ringLevel);
    if (ringLevel <= hole.sunLevel || ringRadius < holeRadius + 2) {
      continue;
    }
    const ring = run.rings.get(ringLevel),
      ringZone = zoneOf(ringLevel);
    let alpha;
    if (ringLevel < run.level) {
      alpha = clamp((ringRadius - SUN) / (R0 - SUN), 0, 1) * 0.35;
    } else {
      alpha = [1, 0.85, 0.14, 0.07, 0.04, 0.02, 0.01][Math.min(ringLevel - run.level, 6)];
    }
    alpha *= clamp((226 - ringRadius) / 30, 0, 1);
    if (alpha <= 0.01) {
      continue;
    }
    const isCurrent = ringLevel === run.level && state !== 'dead';
    const ringKick = ringLevel <= run.level + 1 ? kick : 0;
    ctx.globalAlpha = Math.min(1, alpha * (isCurrent ? 0.9 : 0.55) + ringKick * 0.35 * alpha);
    ctx.strokeStyle = ringZone.ring;
    ctx.lineWidth = (isCurrent ? 2 : 1) + (isCurrent ? effects.pulse * 1.2 : 0) + ringKick * 1.3;
    if (run.lvl === 2 && !tutorialState.tutorial) {
      // órbita de luz: un halo suave y una línea fina y brillante
      const baseAlpha = ctx.globalAlpha,
        baseWidth = ctx.lineWidth;
      ctx.strokeStyle = 'rgba(190,210,255,1)';
      ctx.globalAlpha = baseAlpha * 0.18;
      ctx.lineWidth = baseWidth * 4.5;
      ctx.beginPath();
      ctx.arc(CX, CY, ringRadius * S, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = baseAlpha;
      ctx.lineWidth = Math.max(1, baseWidth * 0.75);
      ctx.strokeStyle = '#f4f1ff';
    }
    const traceRingPath = () => {
      ctx.beginPath();
      if (bend.str > 0.01) {
        for (let i = 0; i <= 160; i++) {
          const angle = (i / 160) * Math.PI * 2,
            [x, y] = lensP(Math.cos(angle) * ringRadius, Math.sin(angle) * ringRadius);
          i ? ctx.lineTo(CX + x * S, CY + y * S) : ctx.moveTo(CX + x * S, CY + y * S);
        }
        ctx.closePath();
        return;
      }
      if (ring.type === 'marea') {
        ctx.ellipse(CX, CY, ringRadius * S * 1.05, ringRadius * S * 0.95, ring.tid, 0, Math.PI * 2);
      } else {
        ctx.arc(CX, CY, ringRadius * S, 0, Math.PI * 2);
      }
    };
    if (!tutorialState.tutorial && ringLevel >= run.level) {
      // contorno oscuro detrás y el anillo en blanco firme, para que se lea sobre cielos claros
      const baseAlpha = ctx.globalAlpha,
        baseWidth = ctx.lineWidth,
        baseStroke = ctx.strokeStyle;
      ctx.strokeStyle = '#03040a';
      ctx.globalAlpha = Math.min(1, baseAlpha * 0.55);
      ctx.lineWidth = baseWidth + 5;
      traceRingPath();
      ctx.stroke();
      if (isCurrent) {
        ctx.strokeStyle = 'rgba(255,255,255,1)';
        ctx.globalAlpha = baseAlpha * 0.16;
        ctx.lineWidth = baseWidth * 5;
        traceRingPath();
        ctx.stroke();
      }
      ctx.strokeStyle = isCurrent || ringLevel === run.level + 1 ? '#ffffff' : baseStroke;
      ctx.globalAlpha = Math.min(1, baseAlpha * (isCurrent ? 1.15 : 1.35));
      ctx.lineWidth = baseWidth * (isCurrent ? 1.3 : 1.25);
    }
    traceRingPath();
    ctx.stroke();
    ctx.globalAlpha = alpha;
    if (ring.type === 'arrastre' && ringLevel >= run.level && ringLevel <= run.level + 1) {
      ctx.strokeStyle = '#c9a0ff';
      ctx.lineWidth = 2.5;
      ctx.globalAlpha = alpha * 0.8;
      const direction = ring.w >= 0 ? 1 : -1;
      for (let i = 0; i < 12; i++) {
        const angle = ring.phase + (i * Math.PI) / 6;
        ctx.beginPath();
        ctx.arc(CX, CY, ringRadius * S, angle, angle + direction * 0.14, direction < 0);
        ctx.stroke();
      }
      ctx.globalAlpha = alpha;
    }
    if (ring.flash > 0 && ringLevel === run.level + 1) {
      ctx.globalAlpha = ring.flash;
      ctx.strokeStyle = ringZone.s2;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(CX, CY, ringRadius * S, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = alpha;
    }
    // asteroides visibles solo en el anillo al que vas a saltar
    let asteroidAlpha = 0,
      asteroidScale = 1;
    if (ringLevel === run.level + 1) {
      asteroidAlpha = run.appear;
      asteroidScale = 0.4 + 0.6 * run.appear;
    } else if (ringLevel === run.level && run.astFade > 0) {
      asteroidAlpha = run.astFade;
      asteroidScale = 0.5 + 0.5 * run.astFade;
    } else if (wh && wh.ph === 'orb' && ringLevel === run.level + 2 && ring.type === 'orbita') {
      asteroidAlpha = 0.3;
      asteroidScale = 0.8;
    }
    if (asteroidAlpha > 0.01) {
      for (const obstacle of ring.obs) {
        if (obstacle.star || obstacle.gone) {
          continue;
        }
        if (obstacle.melt) {
          const meltProgress = Math.min(1, (time.t - obstacle.melt) / (obstacle.burn ? 0.16 : 0.7)),
            obstacleAngle = obsAng(ring, obstacle),
            x = CX + Math.cos(obstacleAngle) * ringRadius * S,
            y = CY + Math.sin(obstacleAngle) * ringRadius * S,
            asteroidRadius =
              obsRad(ring, obstacle) *
              S *
              asteroidScale *
              (obstacle.burn ? 1 + meltProgress : 1.15 - 0.65 * meltProgress * meltProgress);
          if (obstacle.burn) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const plasmaGlow = ctx.createRadialGradient(x, y, 0, x, y, asteroidRadius * 2);
            plasmaGlow.addColorStop(0, 'rgba(255,255,245,' + (1 - meltProgress) + ')');
            plasmaGlow.addColorStop(0.5, 'rgba(255,190,90,' + 0.8 * (1 - meltProgress) + ')');
            plasmaGlow.addColorStop(1, 'rgba(255,90,20,0)');
            ctx.fillStyle = plasmaGlow;
            ctx.beginPath();
            ctx.arc(x, y, asteroidRadius * 2, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
            continue;
          }
          // Venus: la roca pasa de rojo oscuro a naranja y a blanco, y se escurre hacia el agujero
          // negro
          const holeAngle = Math.atan2(CY - y, CX - x),
            heatColor =
              meltProgress < 0.45
                ? [170 + 180 * meltProgress, 40 + 120 * meltProgress, 20]
                : [255, 95 + 300 * (meltProgress - 0.45), 30 + 360 * (meltProgress - 0.45)];
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(holeAngle);
          ctx.scale(1 + 0.9 * meltProgress * meltProgress, 1 - 0.25 * meltProgress);
          ctx.rotate(-holeAngle);
          drawAst(
            0,
            0,
            asteroidRadius,
            obstacle.seed,
            time.t * 0.8 + obstacle.seed,
            ringZone.ast,
            (1 - meltProgress * 0.8) * asteroidAlpha,
          );
          ctx.globalCompositeOperation = 'lighter';
          const heatGlow = ctx.createRadialGradient(
            0,
            0,
            0,
            0,
            0,
            asteroidRadius * (1.6 + meltProgress),
          );
          heatGlow.addColorStop(
            0,
            'rgba(' +
              heatColor.map(channel => Math.min(255, channel | 0)).join(',') +
              ',' +
              (0.6 + 0.35 * meltProgress) +
              ')',
          );
          heatGlow.addColorStop(0.55, 'rgba(255,90,30,' + 0.45 * (1 - meltProgress * 0.4) + ')');
          heatGlow.addColorStop(1, 'rgba(255,60,20,0)');
          ctx.fillStyle = heatGlow;
          ctx.beginPath();
          ctx.arc(0, 0, asteroidRadius * (1.6 + meltProgress), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          if (Math.random() < 0.35 * asteroidAlpha) {
            const worldX = (x - CX) / S,
              worldY = (y - CY) / S,
              speed = 30 + Math.random() * 50;
            effects.particles.push({
              x: worldX,
              y: worldY,
              vx: Math.cos(holeAngle) * speed + (Math.random() - 0.5) * 20,
              vy: Math.sin(holeAngle) * speed + (Math.random() - 0.5) * 20,
              life: 0.5 + Math.random() * 0.5,
              col: meltProgress < 0.5 ? '#ff6a2a' : '#ffd08a',
              s: 1.4 + Math.random() * 1.8,
            });
          } // gotas
          continue;
        }
        const obstacleAngle = obsAng(ring, obstacle);
        const stretchedRadius = ringRadius * stretchAt(ring, obstacleAngle),
          worldX = Math.cos(obstacleAngle) * stretchedRadius,
          worldY = Math.sin(obstacleAngle) * stretchedRadius,
          [lensedX, lensedY] = lensP(worldX, worldY);
        if (bend.str > 0.01) {
          const [tangentialScale, radialScale, lensAngle] = lensJ(worldX, worldY);
          ctx.save();
          ctx.translate(CX + lensedX * S, CY + lensedY * S);
          ctx.rotate(lensAngle);
          ctx.scale(radialScale, Math.min(tangentialScale, 3.2));
          ctx.rotate(-lensAngle);
          drawAst(
            0,
            0,
            obsRad(ring, obstacle) * S * asteroidScale,
            obstacle.seed,
            time.t * 0.8 + obstacle.seed,
            ringZone.ast,
            asteroidAlpha,
          );
          ctx.restore();
        } else {
          drawAst(
            CX + lensedX * S,
            CY + lensedY * S,
            obsRad(ring, obstacle) * S * asteroidScale,
            obstacle.seed,
            time.t * 0.8 + obstacle.seed,
            ringZone.ast,
            asteroidAlpha,
          );
        }
      }
    }
    if (
      ringLevel >= run.level &&
      ringLevel <= run.level + 2 &&
      (ring.frozenT > 0 || ring.revT > 0 || ring.windT > 0)
    ) {
      drawRingPower(ring, ringRadius, Math.max(alpha, ringLevel === run.level + 2 ? 0.5 : alpha));
    }
    if (
      ring.type === 'nova' &&
      !tutorialState.tutorial &&
      ringLevel >= run.level &&
      ringLevel <= run.level + 2
    ) {
      drawNova(
        ring,
        ringRadius,
        ringLevel === run.level + 1
          ? Math.max(asteroidAlpha, 0.0)
          : ringLevel === run.level
            ? Math.max(0.25, asteroidAlpha)
            : 0.35 * alpha,
        ringLevel === run.level + 1,
      );
    }
    if (asteroidAlpha > 0.01 && ringLevel === run.level + 1) {
      if (ring.obj && !ring.obj.got) {
        const objectAngle = ring.obj.a + ring.phase - (ring.poff || 0),
          objectX = CX + Math.cos(objectAngle) * ringRadius * S,
          objectY = CY + Math.sin(objectAngle) * ringRadius * S;
        if (ring.obj.kind === 'pulsar') {
          drawPulsar(objectX, objectY, 4.5 * S, asteroidAlpha);
        } else {
          drawNebula(objectX, objectY, 5 * S, asteroidAlpha);
        }
      }
      if (ring.coin && !ring.coin.got) {
        const coinAngle = ring.coin.a + ring.phase - (ring.poff || 0);
        drawCoin(
          CX + Math.cos(coinAngle) * ringRadius * S,
          CY + Math.sin(coinAngle) * ringRadius * S,
          4.2 * S,
          asteroidAlpha,
        );
      }
    }
  }
  ctx.globalAlpha = 1;

  drawRouteMarkers(holeRadius, zone);

  drawBendSphere(); // la boca tapa lo que pasa detrás de ella
  if (state === 'play' || state === 'dead') {
    drawPowerScene();
  }
  // estela y jugador
  if (state !== 'dead' && !hideEarth) {
    if (!bend.fixed) {
      for (let i = 1; i < effects.trail.length; i++) {
        const prevPoint = effects.trail[i - 1],
          point = effects.trail[i],
          prevRadius = rr(prevPoint.l) * S,
          radius = rr(point.l) * S;
        const isPowerReady = state === 'play' && run.charge >= chargeMax();
        ctx.globalAlpha = (i / effects.trail.length) * (isPowerReady ? 0.6 : 0.3);
        ctx.strokeStyle = isPowerReady ? '#ffd36b' : '#8fd0ff';
        ctx.lineWidth = (i / effects.trail.length) * PR * (isPowerReady ? 2 : 1.4) * S;
        ctx.lineCap = 'round';
        ctx.beginPath();
        const [fromX, fromY] = lensP(
            (Math.cos(prevPoint.a) * prevRadius) / S,
            (Math.sin(prevPoint.a) * prevRadius) / S,
          ),
          [toX, toY] = lensP((Math.cos(point.a) * radius) / S, (Math.sin(point.a) * radius) / S);
        ctx.moveTo(CX + fromX * S, CY + fromY * S);
        ctx.lineTo(CX + toX * S, CY + toY * S);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    const isOnTide =
      !run.jumping && run.rings.get(run.level) && run.rings.get(run.level).type === 'marea';
    const orbitRadius =
        rr(run.pLevel) * S * (isOnTide ? stretchAt(run.rings.get(run.level), run.pAng) : 1),
      [lensedX, lensedY] = lensP(
        (Math.cos(run.pAng) * orbitRadius) / S,
        (Math.sin(run.pAng) * orbitRadius) / S,
      ),
      playerX = CX + lensedX * S,
      playerY = CY + lensedY * S;
    if (state === 'play') {
      drawHazards();
    }
    if (state === 'play') {
      drawPowerAura(playerX, playerY);
    }
    if (bend.str > 0.01 && !viewInside) {
      const [tangentialScale, radialScale, lensAngle] = lensJ(
        (Math.cos(run.pAng) * orbitRadius) / S,
        (Math.sin(run.pAng) * orbitRadius) / S,
      );
      ctx.save();
      ctx.translate(playerX, playerY);
      ctx.rotate(lensAngle);
      ctx.scale(radialScale, Math.min(tangentialScale, 4.5));
      ctx.rotate(-lensAngle);
      drawPlayer(
        0,
        0,
        PR * S * 1.15 * (run.jumping ? 1.1 : 1) * (1 + effects.landPop * 0.25) * (1 + 0.08 * kick),
      );
      ctx.restore();
    } else {
      setStrainK(strainNow());
      const holeAngle = Math.atan2(CY - playerY, CX - playerX),
        jitter = strainK > 0.3 ? (Math.random() - 0.5) * strainK * 1.6 : 0;
      ctx.save();
      ctx.translate(playerX + jitter, playerY + jitter);
      ctx.rotate(holeAngle);
      ctx.scale(1 + 0.22 * strainK, 1 - 0.1 * strainK);
      ctx.rotate(-holeAngle);
      drawPlayer(
        0,
        0,
        PR * S * 1.15 * (run.jumping ? 1.1 : 1) * (1 + effects.landPop * 0.25) * (1 + 0.08 * kick),
      );
      ctx.restore();
    }
    if (state === 'play') {
      drawPowerFx(playerX, playerY, PR * S * 1.15);
      drawCharge(playerX, playerY, zone);
    }
  }
  if (hole.swallow && !hole.swallow.done) {
    const progress = hole.swallow.p,
      swallowRadius = hole.swallow.r * S;
    const swallowX = CX + Math.cos(hole.swallow.a) * swallowRadius,
      swallowY = CY + Math.sin(hole.swallow.a) * swallowRadius;
    const planetRadius = PR * S * 1.15 * (1 - 0.5 * progress);
    ctx.save();
    ctx.translate(swallowX, swallowY);
    ctx.rotate(Math.atan2(CY - swallowY, CX - swallowX) - Math.PI / 2);
    ctx.translate(0, planetRadius * 1.4 * progress * progress);
    ctx.scale(1 - 0.6 * progress, 1 + 2.8 * progress * progress);
    ctx.globalAlpha = 1 - clamp((progress - 0.82) / 0.18, 0, 1);
    drawPlayer(0, 0, planetRadius);
    ctx.beginPath();
    ctx.arc(0, 0, planetRadius, 0, Math.PI * 2);
    ctx.fillStyle = rgba(zone.s2, 0.35 * progress);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,' + 0.85 * progress * progress + ')';
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // partículas
  for (const particle of effects.particles) {
    ctx.globalAlpha = clamp(particle.life, 0, 1);
    ctx.fillStyle = particle.col;
    if (particle.s > 1.8) {
      ctx.beginPath();
      ctx.arc(CX + particle.x * S, CY + particle.y * S, particle.s * 0.55, 0, Math.PI * 2);
      ctx.fill();
    } // las partículas grandes, redondas
    else {
      ctx.fillRect(
        CX + particle.x * S - particle.s / 2,
        CY + particle.y * S - particle.s / 2,
        particle.s,
        particle.s,
      );
    }
  }
  ctx.globalAlpha = 1;

  // textos flotantes
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const text of effects.texts) {
    ctx.globalAlpha = clamp(text.life, 0, 1);
    ctx.font = '900 ' + text.size + 'px Unbounded, system-ui, sans-serif';
    ctx.fillStyle = text.col;
    ctx.fillText(text.txt, CX + text.x * S, CY + text.y * S);
  }
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
  ctx.restore();

  drawOverlays();
}

/**
 * Dibuja el agujero negro y su halo naranja, los restos que caen en espiral y los anillos
 * que acaba de tragarse (se estiran hacia dentro).
 */
function drawBlackHole(holeRadius, zone) {
  // bhWob: el empujón de Júpiter lo hace temblar
  const holeScreenRadius =
    (holeRadius + effects.pulse * 2) * S * (1 + 0.07 * Math.sin(time.t * 38) * bhWob);
  const holeGlow = ctx.createRadialGradient(
    CX,
    CY,
    holeScreenRadius * 0.9,
    CX,
    CY,
    holeScreenRadius * 2.5,
  );
  holeGlow.addColorStop(0, 'rgba(255,90,31,.32)');
  holeGlow.addColorStop(0.35, 'rgba(255,90,31,.08)');
  holeGlow.addColorStop(1, 'rgba(255,90,31,0)');
  ctx.fillStyle = holeGlow;
  ctx.beginPath();
  ctx.arc(CX, CY, holeScreenRadius * 2.5, 0, Math.PI * 2);
  ctx.fill();
  // restos cayendo en espiral
  for (const piece of effects.debris) {
    ctx.globalAlpha = 0.22 * clamp((piece.r - holeRadius) / 40, 0, 1);
    ctx.fillStyle = BONE;
    ctx.fillRect(
      CX + Math.cos(piece.a) * piece.r * S - 0.8,
      CY + Math.sin(piece.a) * piece.r * S - 0.8,
      1.6,
      1.6,
    );
  }
  ctx.globalAlpha = 1;
  brandHole(CX, CY, holeScreenRadius, 1, effects.pulse * 0.35 + effects.holeFlare);
  // anillos que el agujero negro acaba de tragarse: se estiran y caen dentro
  for (const burn of effects.burns) {
    const burnRadius = holeRadius * S * (1 + 0.3 * burn.life);
    ctx.globalAlpha = burn.life * 0.8;
    ctx.strokeStyle = zone.s1;
    ctx.lineWidth = 5 * burn.life + 1;
    ctx.beginPath();
    ctx.arc(CX, CY, burnRadius, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/**
 * Dibuja las marcas del recorrido: la salida (o meta), tu récord anterior, dónde vas a caer
 * y el asteroide que te mató.
 */
function drawRouteMarkers(holeRadius, zone) {
  // la salida del sistema solar
  if (state === 'play' && curGoal() > run.level) {
    const exitRadius = rr(curGoal()),
      visibility = clamp((262 - exitRadius) / 44, 0, 1);
    if (visibility > 0.01) {
      const exitScreenRadius = exitRadius * S,
        blink = 0.5 + 0.5 * Math.sin(time.t * 5);
      ctx.globalAlpha = visibility * (0.6 + 0.35 * blink);
      ctx.strokeStyle = zone.s2;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.arc(CX, CY, exitScreenRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      const labelAngle = -Math.PI / 2 + 0.45;
      ctx.globalAlpha = visibility;
      ctx.fillStyle = zone.s2;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 12px Unbounded, system-ui, sans-serif';
      const ringsLeft = curGoal() - run.level,
        label = tutorialState.tutorial ? 'Meta' : 'Salida';
      ctx.fillText(
        ringsLeft === 1 ? label + ' · ¡el último!' : label + ' · faltan ' + ringsLeft,
        CX + Math.cos(labelAngle) * (exitScreenRadius + 16),
        CY + Math.sin(labelAngle) * (exitScreenRadius + 16),
      );
      ctx.globalAlpha = 1;
    }
  }
  // tu récord (donde caíste la última vez) marcado en el recorrido, en azul como la Tierra
  if (state === 'play' && run.runRecord > run.level && run.runRecord < GOAL) {
    const recordRadius = rr(run.runRecord),
      visibility = clamp((250 - recordRadius) / 40, 0, 1);
    if (visibility > 0.01 && recordRadius > holeRadius + 2) {
      const recordScreenRadius = recordRadius * S,
        blink = 0.5 + 0.5 * Math.sin(time.t * 4);
      ctx.globalAlpha = visibility * (0.5 + 0.3 * blink);
      ctx.strokeStyle = '#8fd0ff';
      ctx.lineWidth = 2;
      ctx.setLineDash([3, 6]);
      ctx.beginPath();
      ctx.arc(CX, CY, recordScreenRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      const labelAngle = -Math.PI / 2 - 0.45;
      ctx.globalAlpha = visibility;
      ctx.fillStyle = '#8fd0ff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 12px Unbounded, system-ui, sans-serif';
      ctx.fillText(
        'Tu récord',
        CX + Math.cos(labelAngle) * (recordScreenRadius + 16),
        CY + Math.sin(labelAngle) * (recordScreenRadius + 16),
      );
      ctx.globalAlpha = 1;
    }
  }
  // marca de dónde vas a caer: justo encima de ti
  if (state === 'play' && !run.jumping) {
    const nextRingRadius = rr(run.level + 1) * S;
    ctx.strokeStyle = BONE;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(CX, CY, nextRingRadius, run.pAng - 0.07, run.pAng + 0.07);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // el asteroide que te mató, señalado
  if (outcome.culprit && outcome.culpritT > 0) {
    const culpritRing = run.rings.get(outcome.culprit.k);
    if (culpritRing) {
      const culpritAngle = obsAng(culpritRing, outcome.culprit.o),
        culpritRadius = rr(outcome.culprit.k) * S;
      ctx.globalAlpha = Math.min(1, outcome.culpritT);
      ctx.strokeStyle = zone.s2;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(
        CX + Math.cos(culpritAngle) * culpritRadius,
        CY + Math.sin(culpritAngle) * culpritRadius,
        Math.max(1, (outcome.culprit.o.r + 7) * S),
        0,
        Math.PI * 2,
      );
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
}

/**
 * Dibuja el cielo del nivel: el fondo de galaxia (o su respaldo 2D) o, si no hay fondo,
 * el campo de estrellas que gira; y el halo de la nova en la Gran Nube.
 */
function drawSky() {
  // estrellas (en Andrómeda, la galaxia entera ocupa el cielo)
  const starFieldRadius = Math.max(W, H) * 0.62;
  const winWarp = state === 'win' ? Math.min(1, outcome.winT / 1.2) : 0;
  const isGalaxyLevel =
    run.lvl >= 1 &&
    !tutorialState.tutorial &&
    (state === 'play' || state === 'dead' || state === 'win' || state === 'menu');
  const isSolarLevel =
    run.lvl === 0 &&
    !tutorialState.tutorial &&
    (state === 'play' || state === 'dead' || state === 'win' || state === 'menu');
  let lensMouth = null;
  if (bend.str > 0.01 && !viewInside) {
    const [mouthX, mouthY] = bendW();
    lensMouth = [CX + mouthX * S, CY + mouthY * S, bendRad() * S * 0.92, bend.str];
  }
  if (isSolarLevel) {
    GLBG.draw('mw', { beat: beatKick(), wh: lensMouth });
  }
  if (isGalaxyLevel) {
    if (run.lvl === 1) {
      if (!GLBG.draw('lmc', { beat: beatKick() })) {
        drawMagallanes();
      }
    } else if (run.lvl === 2) {
      if (!GLBG.draw('and2', { beat: beatKick() }) && !GLBG.draw('and', { beat: beatKick() })) {
        drawAndromeda();
      }
    } else if (
      run.lvl >= 3 &&
      GLBG.draw('gx', { beat: beatKick(), kind: run.lvl, wh: lensMouth })
    ) {
    } else if (run.lvl === 4) {
      const src = remolinoSource();
      if (
        !src ||
        !GLBG.draw('photo', {
          name: REMOLINO_PHOTO ? 'm51' : 'm51-dibujo',
          src,
          beat: beatKick(),
          fx: 0.5,
          fy: 0.42,
          zoom: REMOLINO_PHOTO ? 1.2 : 1.05,
        })
      ) {
        drawGalBG(run.lvl);
      }
    } else {
      drawGalBG(run.lvl);
    }
  }
  if (skyFlash > 0 && run.lvl === 1) {
    // la Gran Nube se ilumina con la explosión
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const novaGlow = ctx.createRadialGradient(CX, CY, 0, CX, CY, Math.max(W, H) * 0.8);
    if (novaGlow && novaGlow.addColorStop) {
      novaGlow.addColorStop(0, 'rgba(255,190,220,' + (0.42 * skyFlash).toFixed(3) + ')');
      novaGlow.addColorStop(0.5, 'rgba(255,110,170,' + (0.22 * skyFlash).toFixed(3) + ')');
      novaGlow.addColorStop(1, 'rgba(160,120,255,' + (0.08 * skyFlash).toFixed(3) + ')');
      ctx.fillStyle = novaGlow;
    }
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
  if ((!isGalaxyLevel && !isSolarLevel) || winWarp > 0) {
    for (const star of stars) {
      const angle = star.a + time.t * 0.015,
        starRadius =
          star.r * starFieldRadius * (1 + winWarp * frac(outcome.winT * 0.35 + star.tw) * 0.8),
        x = CX + Math.cos(angle) * starRadius,
        y = CY + Math.sin(angle) * starRadius;
      if (winWarp > 0) {
        const streakStart = starRadius * (1 - 0.18 * winWarp);
        ctx.globalAlpha = 0.4 * winWarp;
        ctx.strokeStyle = BONE;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(CX + Math.cos(angle) * streakStart, CY + Math.sin(angle) * streakStart);
        ctx.lineTo(x, y);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.12 + 0.22 * (0.5 + 0.5 * Math.sin(time.t * 1.3 + star.tw));
      ctx.fillStyle = BONE;
      ctx.fillRect(x, y, star.s * 0.8, star.s * 0.8);
    }
  }
  ctx.globalAlpha = 1;
}

/**
 * Dibuja las capas de encima del juego, ya fuera del zoom de cámara: viñeta de peligro,
 * destello, pista del tutorial, logo del inicio, borde de alarma y fundido de entrada.
 */
function drawOverlays() {
  if (state === 'play') {
    const danger = clamp((1.1 - (run.pLevel - hole.sunLevel)) / 0.8, 0, 1);
    if (danger > 0) {
      const vignette = ctx.createRadialGradient(
        W / 2,
        H / 2,
        Math.min(W, H) * 0.35,
        W / 2,
        H / 2,
        Math.max(W, H) * 0.75,
      );
      vignette.addColorStop(0, 'rgba(255,40,70,0)');
      vignette.addColorStop(
        1,
        'rgba(255,40,70,' + danger * (0.35 + 0.15 * Math.sin(time.t * 14)) + ')',
      );
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, W, H);
    }
  }
  if (effects.flash > 0) {
    ctx.globalAlpha = effects.flash * 0.35;
    ctx.fillStyle = '#fffaf0';
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }
  if (tutorialState.tutorial && state === 'play' && TUT_TIPS[run.level]) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = BONE;
    let fontSize = 16;
    ctx.font = '500 ' + fontSize + 'px Unbounded, system-ui, sans-serif';
    const tip = TUT_TIPS[run.level],
      metrics = ctx.measureText ? ctx.measureText(tip) : null,
      textWidth = (metrics && metrics.width) || 0;
    if (textWidth > W - 48) {
      fontSize = Math.max(12, (fontSize * (W - 48)) / textWidth);
      ctx.font = '500 ' + fontSize + 'px Unbounded, system-ui, sans-serif';
    }
    ctx.globalAlpha = 0.92;
    ctx.fillText(tip, CX, Math.max(150, H * 0.24));
    ctx.restore();
  }
  if (state === 'home' && homeT >= logoT0) {
    drawLogo(W / 2, Math.max(120, H * 0.24), Math.min(46, W * 0.1), homeT - logoT0);
  }
  if (dangerFlash > 0 && state === 'play') {
    // borde rojo que late con la alarma
    const alarmGlow = ctx.createRadialGradient(
      W / 2,
      H / 2,
      Math.min(W, H) * 0.35,
      W / 2,
      H / 2,
      Math.max(W, H) * 0.75,
    );
    if (alarmGlow && alarmGlow.addColorStop) {
      alarmGlow.addColorStop(0, 'rgba(255,40,20,0)');
      alarmGlow.addColorStop(1, 'rgba(255,40,20,' + (dangerFlash * 0.55).toFixed(3) + ')');
      ctx.fillStyle = alarmGlow;
      ctx.fillRect(0, 0, W, H);
    }
  }
  if (introFade > 0) {
    ctx.globalAlpha = introFade;
    ctx.fillStyle = '#05070f';
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }
  drawFlare();
}

export { renderScene };
