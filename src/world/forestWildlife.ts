import {
  BUDDHA_X,
  BUDDHA_Z,
  CHUA_BA_X,
  CHUA_BA_Z,
  GATE_X,
  GATE_Z,
  KHUE_VAN_CAC_X,
  TRONG_DONG_X,
  TRONG_DONG_Z,
  createRng,
  groundHeightAt,
  isInWaterArea,
  resolveObbCollision,
  type CircleCollider,
  type SolidBoxCollider,
  type VehicleObbCollider,
} from './forestMath';

export type AnimalSpecies = 'dog' | 'cat' | 'fox' | 'tiger' | 'deer' | 'rabbit';

export type AnimalMood = 'idle' | 'wander' | 'approach' | 'happy' | 'eat' | 'follow';

export interface AnimalState {
  id: number;
  species: AnimalSpecies;
  name: string;
  x: number;
  y: number;
  z: number;
  homeX: number;
  homeZ: number;
  targetX: number;
  targetZ: number;
  vx: number;
  vz: number;
  yaw: number;
  mood: AnimalMood;
  moodTimer: number;
  happyTimer: number;
  affection: number;
  treatX: number | null;
  treatZ: number | null;
  walkPhase: number;
  tailPhase: number;
  petCount: number;
  fedCount: number;
  scale: number;
  wanderRadius: number;
  baseSpeed: number;
}

export interface NearestAnimalInfo {
  id: number;
  name: string;
  species: AnimalSpecies;
  affection: number;
  mood: AnimalMood;
  distance: number;
}

export function createInitialWildlife(): AnimalState[] {
  const specs: Array<{
    id: number;
    species: AnimalSpecies;
    name: string;
    x: number;
    z: number;
    scale: number;
    wanderRadius: number;
    baseSpeed: number;
  }> = [
    {
      id: 1,
      species: 'dog',
      name: 'Chó Vàng',
      x: GATE_X - 3.0,
      z: GATE_Z + 4.2,
      scale: 0.96,
      wanderRadius: 7.5,
      baseSpeed: 2.3,
    },
    {
      id: 2,
      species: 'rabbit',
      name: 'Thỏ Bông',
      x: GATE_X + 3.4,
      z: GATE_Z + 2.8,
      scale: 0.9,
      wanderRadius: 6.5,
      baseSpeed: 1.9,
    },
    {
      id: 3,
      species: 'cat',
      name: 'Mèo Mướp',
      x: TRONG_DONG_X + 4.5,
      z: TRONG_DONG_Z - 3.5,
      scale: 0.92,
      wanderRadius: 7.0,
      baseSpeed: 1.85,
    },
    {
      id: 4,
      species: 'cat',
      name: 'Mèo Tam Thể',
      x: CHUA_BA_X - 4.8,
      z: CHUA_BA_Z - 0.5,
      scale: 0.9,
      wanderRadius: 6.0,
      baseSpeed: 1.85,
    },
    {
      id: 5,
      species: 'fox',
      name: 'Cáo Đỏ',
      x: 15.2,
      z: 30.2,
      scale: 0.95,
      wanderRadius: 8.5,
      baseSpeed: 2.4,
    },
    {
      id: 6,
      species: 'fox',
      name: 'Cáo Tuyết Cam',
      x: KHUE_VAN_CAC_X + 9.2,
      z: 33.5,
      scale: 0.92,
      wanderRadius: 7.5,
      baseSpeed: 2.3,
    },
    {
      id: 7,
      species: 'tiger',
      name: 'Hổ Núi Bà',
      x: BUDDHA_X + 12.5,
      z: BUDDHA_Z - 1.5,
      scale: 1.08,
      wanderRadius: 8.5,
      baseSpeed: 2.2,
    },
    {
      id: 8,
      species: 'deer',
      name: 'Hươu Sao',
      x: 15.8,
      z: 42.0,
      scale: 1.02,
      wanderRadius: 9.5,
      baseSpeed: 2.1,
    },
  ];

  return specs.map((s, idx) => ({
    id: s.id,
    species: s.species,
    name: s.name,
    x: s.x,
    y: groundHeightAt(s.x, s.z),
    z: s.z,
    homeX: s.x,
    homeZ: s.z,
    targetX: s.x,
    targetZ: s.z,
    vx: 0,
    vz: 0,
    yaw: idx * 0.9,
    mood: 'idle',
    moodTimer: 1.2 + idx * 0.45,
    happyTimer: 0,
    affection: s.species === 'dog' ? 35 : s.species === 'cat' ? 25 : 15,
    treatX: null,
    treatZ: null,
    walkPhase: idx * 1.1,
    tailPhase: idx * 0.7,
    petCount: 0,
    fedCount: 0,
    scale: s.scale,
    wanderRadius: s.wanderRadius,
    baseSpeed: s.baseSpeed,
  }));
}

function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

export function findNearestInteractableAnimal(
  animals: readonly AnimalState[],
  playerX: number,
  playerZ: number,
  maxDistance = 4.0,
): NearestAnimalInfo | null {
  let best: NearestAnimalInfo | null = null;
  let bestDist = maxDistance;
  for (let i = 0; i < animals.length; i++) {
    const a = animals[i];
    const d = Math.hypot(a.x - playerX, a.z - playerZ);
    if (d <= bestDist) {
      bestDist = d;
      best = {
        id: a.id,
        name: a.name,
        species: a.species,
        affection: a.affection,
        mood: a.mood,
        distance: d,
      };
    }
  }
  return best;
}

export function petAnimal(
  animals: AnimalState[],
  animalId: number,
  playerX: number,
  playerZ: number,
): AnimalState | null {
  const a = animals.find((item) => item.id === animalId);
  if (!a) return null;
  a.affection = Math.min(100, a.affection + 22);
  a.petCount += 1;
  a.mood = 'happy';
  a.happyTimer = 2.4;
  a.moodTimer = 2.4;
  a.vx = 0;
  a.vz = 0;
  a.yaw = Math.atan2(playerX - a.x, playerZ - a.z);
  return a;
}

export function feedAnimal(
  animals: AnimalState[],
  animalId: number,
  playerX: number,
  playerZ: number,
  playerYaw: number,
): { animal: AnimalState; treatX: number; treatZ: number } | null {
  const a = animals.find((item) => item.id === animalId);
  if (!a) return null;

  const dirX = -Math.sin(playerYaw);
  const dirZ = -Math.cos(playerYaw);
  let tx = playerX + dirX * 1.15;
  let tz = playerZ + dirZ * 1.15;
  if (isInWaterArea(tx, tz)) {
    tx = (playerX + a.x) * 0.5;
    tz = (playerZ + a.z) * 0.5;
  }

  a.treatX = tx;
  a.treatZ = tz;
  a.targetX = tx;
  a.targetZ = tz;
  a.mood = 'eat';
  a.moodTimer = 3.2;
  a.happyTimer = 2.8;
  a.affection = Math.min(100, a.affection + 30);
  a.fedCount += 1;
  return { animal: a, treatX: tx, treatZ: tz };
}

export function stepWildlife(
  animals: AnimalState[],
  playerX: number,
  playerZ: number,
  rawDt: number,
  colliders: readonly CircleCollider[],
  seedOffset = 1,
  boxColliders: readonly SolidBoxCollider[] = [],
  vehicleObb: VehicleObbCollider | null = null,
): void {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  if (dt === 0) return;

  const rng = createRng(7331 + Math.floor(seedOffset * 100));

  for (let i = 0; i < animals.length; i++) {
    const a = animals[i];
    a.tailPhase += dt * (a.mood === 'happy' || a.mood === 'eat' ? 11.5 : 4.2);
    if (a.happyTimer > 0) {
      a.happyTimer = Math.max(0, a.happyTimer - dt);
    }

    const distToPlayer = Math.hypot(playerX - a.x, playerZ - a.z);
    a.moodTimer -= dt;

    if (a.mood === 'eat' && a.treatX !== null && a.treatZ !== null) {
      const distTreat = Math.hypot(a.treatX - a.x, a.treatZ - a.z);
      if (distTreat > 0.55) {
        a.targetX = a.treatX;
        a.targetZ = a.treatZ;
      } else {
        a.vx *= Math.exp(-10 * dt);
        a.vz *= Math.exp(-10 * dt);
        a.yaw = Math.atan2(a.treatX - a.x, a.treatZ - a.z);
        if (a.moodTimer <= 0) {
          a.treatX = null;
          a.treatZ = null;
          a.mood = a.affection >= 45 ? 'follow' : 'happy';
          a.moodTimer = 4.5;
        }
      }
    } else if (a.mood === 'happy') {
      a.vx *= Math.exp(-9 * dt);
      a.vz *= Math.exp(-9 * dt);
      a.yaw = a.yaw + wrapAngle(Math.atan2(playerX - a.x, playerZ - a.z) - a.yaw) * Math.min(1, dt * 6);
      if (a.moodTimer <= 0) {
        a.mood =
          a.affection >= 45 && (a.species === 'dog' || a.species === 'cat' || a.species === 'fox')
            ? 'follow'
            : 'wander';
        a.moodTimer = 5.0;
      }
    } else if (a.mood === 'follow') {
      const distHome = Math.hypot(playerX - a.homeX, playerZ - a.homeZ);
      if (distHome > 34 || a.moodTimer <= 0) {
        a.mood = 'wander';
        a.targetX = a.homeX;
        a.targetZ = a.homeZ;
        a.moodTimer = 4.0;
      } else if (distToPlayer > 2.3) {
        a.targetX = playerX;
        a.targetZ = playerZ;
      } else {
        a.targetX = a.x;
        a.targetZ = a.z;
        a.yaw = a.yaw + wrapAngle(Math.atan2(playerX - a.x, playerZ - a.z) - a.yaw) * Math.min(1, dt * 5);
      }
    } else {
      if (distToPlayer < 4.5 && a.affection >= 30 && a.mood === 'idle') {
        a.yaw = a.yaw + wrapAngle(Math.atan2(playerX - a.x, playerZ - a.z) - a.yaw) * Math.min(1, dt * 4);
      }
      if (a.moodTimer <= 0) {
        if (a.mood === 'idle') {
          a.mood = 'wander';
          a.moodTimer = 2.6 + rng() * 3.0;
          for (let tries = 0; tries < 6; tries++) {
            const ang = rng() * Math.PI * 2;
            const rad = 1.2 + rng() * a.wanderRadius;
            const cx = a.homeX + Math.cos(ang) * rad;
            const cz = a.homeZ + Math.sin(ang) * rad;
            if (!isInWaterArea(cx, cz) && Math.abs(groundHeightAt(cx, cz) - groundHeightAt(a.homeX, a.homeZ)) < 1.8) {
              a.targetX = cx;
              a.targetZ = cz;
              break;
            }
          }
        } else {
          a.mood = 'idle';
          a.moodTimer = 1.6 + rng() * 2.6;
          a.targetX = a.x;
          a.targetZ = a.z;
        }
      }
    }

    const dx = a.targetX - a.x;
    const dz = a.targetZ - a.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.35 && a.mood !== 'idle' && a.mood !== 'happy') {
      const speedMul = a.mood === 'eat' ? 1.15 : a.mood === 'follow' ? 1.05 : 0.72;
      const desiredVx = (dx / dist) * a.baseSpeed * speedMul;
      const desiredVz = (dz / dist) * a.baseSpeed * speedMul;
      const blend = 1 - Math.exp(-6.5 * dt);
      a.vx += (desiredVx - a.vx) * blend;
      a.vz += (desiredVz - a.vz) * blend;

      const targetYaw = Math.atan2(a.vx, a.vz);
      a.yaw += wrapAngle(targetYaw - a.yaw) * Math.min(1, dt * 7.5);
    } else {
      a.vx *= Math.exp(-8 * dt);
      a.vz *= Math.exp(-8 * dt);
      if (a.mood === 'wander' && dist <= 0.35) {
        a.mood = 'idle';
        a.moodTimer = 1.5 + rng() * 2.0;
      }
    }

    const nextX = a.x + a.vx * dt;
    const nextZ = a.z + a.vz * dt;
    if (!isInWaterArea(nextX, nextZ)) {
      a.x = nextX;
      a.z = nextZ;
    } else {
      a.vx *= -0.4;
      a.vz *= -0.4;
      a.targetX = a.homeX;
      a.targetZ = a.homeZ;
    }

    const animalRadius = 0.42 * a.scale;
    const ay = groundHeightAt(a.x, a.z);
    for (let c = 0; c < colliders.length; c++) {
      const col = colliders[c];
      const cdx = a.x - col.x;
      const cdz = a.z - col.z;
      const minD = col.radius + animalRadius;
      const dSq = cdx * cdx + cdz * cdz;
      if (dSq < minD * minD && dSq > 0.0001) {
        const d = Math.sqrt(dSq);
        a.x = col.x + (cdx / d) * minD;
        a.z = col.z + (cdz / d) * minD;
      }
    }
    if (vehicleObb) {
      const pushed = resolveObbCollision(a.x, a.z, animalRadius, vehicleObb);
      a.x = pushed.x;
      a.z = pushed.z;
    }
    for (let b = 0; b < boxColliders.length; b++) {
      const box = boxColliders[b];
      if (ay + 1.2 < box.minY || ay > box.maxY) continue;
      const cx = Math.max(box.minX, Math.min(a.x, box.maxX));
      const cz = Math.max(box.minZ, Math.min(a.z, box.maxZ));
      const bdx = a.x - cx;
      const bdz = a.z - cz;
      const dSq = bdx * bdx + bdz * bdz;
      if (dSq < animalRadius * animalRadius && dSq > 0.0001) {
        const d = Math.sqrt(dSq);
        a.x = cx + (bdx / d) * animalRadius;
        a.z = cz + (bdz / d) * animalRadius;
      }
    }

    const pDx = a.x - playerX;
    const pDz = a.z - playerZ;
    const minPlayerD = animalRadius + 0.55;
    const pDistSq = pDx * pDx + pDz * pDz;
    if (pDistSq < minPlayerD * minPlayerD && pDistSq > 0.0001) {
      const d = Math.sqrt(pDistSq);
      a.x = playerX + (pDx / d) * minPlayerD;
      a.z = playerZ + (pDz / d) * minPlayerD;
    }

    const speed = Math.hypot(a.vx, a.vz);
    if (speed > 0.15) {
      a.walkPhase += speed * dt * 4.4;
    }
    a.y = groundHeightAt(a.x, a.z);
  }
}
