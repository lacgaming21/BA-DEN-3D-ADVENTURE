import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BASE_STATION_X,
  BASE_STATION_Z,
  BUDDHA_X,
  BUDDHA_Z,
  CHUA_BA_X,
  CHUA_BA_Z,
  LAKE_CENTER_X,
  LAKE_CENTER_Z,
  PLAYER_CROUCH_EYE_HEIGHT,
  PLAYER_EYE_HEIGHT,
  PLAYER_RADIUS,
  TRONG_DONG_X,
  TRONG_DONG_Z,
  WALK_SPEED,
  WATER_SURFACE_Y,
  Y_PAGODA,
  Y_SUMMIT,
  HIKING_TRAILER_DURATION_SEC,
  computeSafeVehicleExit,
  createInitialPlayerState,
  createInitialTourVehicle,
  distanceToTrail,
  elevationToAltitudeMeters,
  evaluateCableCarRide,
  evaluateHikingTrailer,
  findNearestCableStation,
  generateForestLayout,
  getHikingTrailLanternPoints,
  getNearestLandmark,
  getVehicleObbCollider,
  groundHeightAt,
  isInWaterArea,
  resolveCameraObstruction,
  resolvePlayerCollision,
  sampleClosedLoop,
  stepDynamicProps,
  stepPlayerPhysics,
  stepThrowables,
  stepTourVehicle,
  streamCenterZ,
  surfaceHeightAt,
  waterSurfaceAt,
  yawToCardinalVi,
  type PlayerHitTarget,
  type PlayerInput,
  type ThrowableState,
} from './forestMath';
import {
  createInitialWildlife,
  feedAnimal,
  findNearestInteractableAnimal,
  petAnimal,
  stepWildlife,
} from './forestWildlife';

const idleInput: PlayerInput = {
  forward: false,
  backward: false,
  left: false,
  right: false,
  jumpHeld: false,
  jumpJustPressed: false,
  lookDeltaX: 0,
  lookDeltaY: 0,
};

test('Núi Bà Đen layout generates 250+ trees, 12 cultural & mountain landmarks, and clear spawn', () => {
  const layout = generateForestLayout(20260419);
  assert.ok(layout.trees.length >= 250, `expected >= 250 trees, got ${layout.trees.length}`);
  assert.equal(layout.landmarks.length, 12);
  assert.equal(layout.cableStations.length, 3);
  assert.ok(layout.initialDynamicProps.length >= 5);

  const distToPath = distanceToTrail(layout.spawn.x, layout.spawn.z);
  assert.ok(distToPath < 0.25, `spawn should sit on main avenue center, got ${distToPath}`);

  for (const col of layout.colliders) {
    const d = Math.hypot(col.x - layout.spawn.x, col.z - layout.spawn.z);
    assert.ok(d > col.radius + 1.5, 'spawn must be clear of obstacles');
  }
});

test('Núi Bà Đen elevation rises cleanly from Base -> Chùa Bà -> Summit Peak 986m and supports climbing', () => {
  const layout = generateForestLayout();
  const baseY = groundHeightAt(0, 74);
  const pagodaY = groundHeightAt(CHUA_BA_X, CHUA_BA_Z);
  const summitY = groundHeightAt(BUDDHA_X, BUDDHA_Z);

  assert.ok(baseY > 0 && baseY < 1.2, `Base plaza should be level low elevation, got ${baseY}`);
  assert.ok(Math.abs(pagodaY - Y_PAGODA) < 0.35, `Chùa Bà terrace expected ~${Y_PAGODA}, got ${pagodaY}`);
  assert.ok(Math.abs(summitY - Y_SUMMIT) < 0.35, `Summit plateau expected ~${Y_SUMMIT}, got ${summitY}`);

  // Walking along East ascent trail from Base (6, 36) toward Động Kim Quang climbs smoothly
  let walker = { ...createInitialPlayerState(layout), x: 6, y: groundHeightAt(6, 36), z: 36, yaw: 0 };
  for (let i = 0; i < 80; i++) {
    walker = stepPlayerPhysics(
      walker,
      { ...idleInput, forward: true },
      0.016,
      layout.colliders,
      layout.boxColliders,
      layout.platforms,
    );
  }
  assert.ok(walker.z < 30, 'walker should advance smoothly North up the stone mountain trail');
  assert.ok(walker.grounded, 'walker stays grounded while ascending gradual slope');
});

test('bridge, Chùa Một Cột causeway, and Trống Đồng terrace platforms work and railings/walls block clipping', () => {
  const layout = generateForestLayout();
  const bridgeX = 16;
  const bridgeZ = streamCenterZ(bridgeX);
  const bed = groundHeightAt(bridgeX, bridgeZ);
  const deck = surfaceHeightAt(bridgeX, bridgeZ, 1.0, layout.platforms);
  assert.ok(bed < -0.35, 'Suối Núi Bà bed dips below water');
  assert.ok(deck.y > 0.3, `bridge deck should sit cleanly above water, got ${deck.y}`);
  assert.equal(deck.surface, 'wood');

  // Chùa Một Cột stone bridge over Ao Sen
  const onePillarBridge = surfaceHeightAt(-43, 25, 0.5, layout.platforms);
  assert.equal(onePillarBridge.surface, 'stone');
  assert.ok(onePillarBridge.y > 0.3, 'Chùa Một Cột bridge stays dry above Ao Sen');

  // Trống Đồng stone terrace elevates player on approach steps
  const drumDais = surfaceHeightAt(TRONG_DONG_X + 2.8, TRONG_DONG_Z, 0.5, layout.platforms);
  assert.equal(drumDais.surface, 'stone');
  assert.ok(drumDais.y > groundHeightAt(TRONG_DONG_X + 4.8, TRONG_DONG_Z));

  // Bridge railing blocks sideways walk-off
  const clamped = resolvePlayerCollision(
    bridgeX + 1.65,
    0.5,
    bridgeZ,
    PLAYER_RADIUS,
    layout.colliders,
    layout.boxColliders,
  );
  assert.ok(clamped.x < bridgeX + 1.56, 'bridge railing should block walking through side');

  // Nhà Ga Bà Đen walls block passing straight through solid terminal
  const stationPush = resolvePlayerCollision(
    BASE_STATION_X,
    groundHeightAt(BASE_STATION_X, BASE_STATION_Z),
    BASE_STATION_Z,
    PLAYER_RADIUS,
    layout.colliders,
    layout.boxColliders,
  );
  assert.ok(
    Math.abs(stationPush.x) > 6.0 || Math.abs(stationPush.z - BASE_STATION_Z) > 3.5,
    'Nhà Ga Bà Đen solid box collider must push player cleanly outside building',
  );
});

test('anti-clipping colliders block fallen log, dynamic crates, Buddha lotus base, and camera obstruction', () => {
  const layout = generateForestLayout();
  const logGround = groundHeightAt(11.2, 28.5);

  const logPush = resolvePlayerCollision(
    11.3,
    logGround,
    28.5,
    PLAYER_RADIUS,
    layout.colliders,
    layout.boxColliders,
  );
  assert.ok(
    Math.abs(logPush.x - 11.2) >= 0.52 + PLAYER_RADIUS - 0.02,
    'player should not clip sideways inside fallen log',
  );

  const crate = layout.initialDynamicProps[0];
  const cratePush = resolvePlayerCollision(
    crate.x + 0.1,
    crate.y - crate.halfHeight,
    crate.z,
    PLAYER_RADIUS,
    layout.colliders,
    layout.boxColliders,
    layout.initialDynamicProps,
  );
  assert.ok(
    Math.hypot(cratePush.x - crate.x, cratePush.z - crate.z) >= PLAYER_RADIUS + crate.radius * 0.9,
    'solid dynamic crate should repel overlapping player',
  );

  // Camera obstruction pulls camera out of tree trunk and above terrain
  const tree = layout.trees[0];
  const camSafe = resolveCameraObstruction(
    tree.x + 4,
    tree.y + 1.6,
    tree.z,
    tree.x,
    tree.y - 1.0,
    tree.z,
    layout.colliders,
    layout.boxColliders,
  );
  assert.ok(
    Math.hypot(camSafe.x - tree.x, camSafe.z - tree.z) >= tree.trunkRadius,
    'camera should not clip inside tree trunk',
  );
  assert.ok(
    camSafe.y >= groundHeightAt(camSafe.x, camSafe.z) + 0.3,
    'camera must remain above mountain terrain surface',
  );
});

test('Hồ Thủy Dương water physics provides buoyancy and swimming upward with Space', () => {
  const layout = generateForestLayout();
  const lakeFloor = groundHeightAt(LAKE_CENTER_X, LAKE_CENTER_Z);
  const waterY = waterSurfaceAt(LAKE_CENTER_X, LAKE_CENTER_Z);
  assert.ok(waterY !== null && waterY > lakeFloor + 1.2, 'Hồ Thủy Dương should have deep water');

  let state = {
    ...createInitialPlayerState(layout),
    x: LAKE_CENTER_X,
    y: WATER_SURFACE_Y - 1.6,
    z: LAKE_CENTER_Z,
    grounded: false,
  };

  for (let i = 0; i < 45; i++) {
    state = stepPlayerPhysics(
      state,
      idleInput,
      0.016,
      layout.colliders,
      layout.boxColliders,
      layout.platforms,
    );
  }
  assert.equal(state.inWater, true);
  assert.equal(state.surface, 'water');
  assert.ok(state.y > lakeFloor + 0.4, 'buoyancy should keep swimmer floating above lake bed');

  const floatY = state.y;
  for (let i = 0; i < 20; i++) {
    state = stepPlayerPhysics(
      state,
      { ...idleInput, jumpHeld: true },
      0.016,
      layout.colliders,
      layout.boxColliders,
      layout.platforms,
    );
  }
  assert.ok(state.y > floatY + 0.15, 'holding Space while swimming should ascend');
});

test('dynamic crates/barrels respond to player push and float in Hồ Thủy Dương', () => {
  const layout = generateForestLayout();
  const props = layout.initialDynamicProps.map((p) => ({ ...p }));
  const crate = props[0];
  const startX = crate.x;

  for (let i = 0; i < 20; i++) {
    stepDynamicProps(
      props,
      { x: crate.x - 0.65, y: crate.y - crate.halfHeight, z: crate.z, vx: 5.5, vz: 0 },
      0.016,
      layout.colliders,
      layout.platforms,
      i * 0.016,
    );
  }
  assert.ok(crate.x > startX + 0.25, 'pushing crate should slide it forward');

  const floatingBarrel = props.find((p) => p.id === 5)!;
  const barrelLakeBed = groundHeightAt(floatingBarrel.x, floatingBarrel.z);
  for (let i = 0; i < 40; i++) {
    stepDynamicProps(
      props,
      { x: 0, y: 0, z: 0, vx: 0, vz: 0 },
      0.016,
      layout.colliders,
      layout.platforms,
      i * 0.016,
    );
  }
  assert.equal(floatingBarrel.inWater, true);
  assert.ok(
    floatingBarrel.y > barrelLakeBed + 0.8,
    'floating barrel should stay buoyant at water surface instead of sinking to lake bed',
  );
});

test('FPS sprint consumes stamina and crouch lowers eyeHeight smoothly', () => {
  const layout = generateForestLayout();
  let state = { ...createInitialPlayerState(layout), yaw: 0 };

  for (let i = 0; i < 25; i++) {
    state = stepPlayerPhysics(
      state,
      { ...idleInput, forward: true, sprint: true },
      0.016,
      layout.colliders,
      layout.boxColliders,
      layout.platforms,
    );
  }
  assert.equal(state.sprinting, true);
  assert.ok(Math.hypot(state.vx, state.vz) > WALK_SPEED + 0.8, 'sprinting should exceed walk speed');
  assert.ok(state.stamina < 100, 'sprinting should consume stamina');

  for (let i = 0; i < 30; i++) {
    state = stepPlayerPhysics(
      state,
      { ...idleInput, crouch: true },
      0.016,
      layout.colliders,
      layout.boxColliders,
      layout.platforms,
    );
  }
  assert.equal(state.crouching, true);
  assert.ok(state.eyeHeight < PLAYER_EYE_HEIGHT - 0.5 && state.eyeHeight >= PLAYER_CROUCH_EYE_HEIGHT - 0.01);
});

test('autonomous electric tour buggy drives smooth obstacle-free loop at calm speeds without clipping', () => {
  const layout = generateForestLayout();

  // Verify every single point along the 360-step arc-length LUT is flat, dry, and clear of colliders
  for (let i = 0; i < 360; i++) {
    const pt = sampleClosedLoop(i / 360);
    const gh = groundHeightAt(pt.x, pt.z);
    assert.equal(
      isInWaterArea(pt.x, pt.z),
      false,
      `tour LUT sample ${i} (${pt.x.toFixed(2)}, ${pt.z.toFixed(2)}) must stay out of water`,
    );
    assert.ok(
      gh >= WATER_SURFACE_Y + 0.15 && gh <= 1.25,
      `tour LUT sample ${i} (${pt.x.toFixed(2)}, ${pt.z.toFixed(2)}) must stay on flat valley road, got y=${gh.toFixed(2)}`,
    );
    for (const col of layout.colliders) {
      const colMin = col.minY ?? -20;
      const colMax = col.maxY ?? gh + 5;
      if (gh + 1.4 < colMin || gh > colMax) continue;
      const dist = Math.hypot(pt.x - col.x, pt.z - col.z);
      assert.ok(
        dist >= col.radius + 0.9,
        `tour LUT sample ${i} (${pt.x.toFixed(2)}, ${pt.z.toFixed(2)}) too close to circle collider (${col.x}, ${col.z}) dist=${dist.toFixed(2)}`,
      );
    }
    for (const box of layout.boxColliders) {
      if (gh + 1.5 < box.minY || gh > box.maxY) continue;
      const cx = Math.max(box.minX, Math.min(pt.x, box.maxX));
      const cz = Math.max(box.minZ, Math.min(pt.z, box.maxZ));
      const dist = Math.hypot(pt.x - cx, pt.z - cz);
      assert.ok(
        dist >= 0.9,
        `tour LUT sample ${i} (${pt.x.toFixed(2)}, ${pt.z.toFixed(2)}) clips box collider [${box.minX}..${box.maxX}, ${box.minZ}..${box.maxZ}] dist=${dist.toFixed(2)}`,
      );
    }
  }

  const vehicle = createInitialTourVehicle();
  vehicle.autoDriving = true;

  // Boost held while unmanned must NOT accelerate buggy beyond calm cruise speed
  for (let step = 0; step < 950; step++) {
    const prevYaw = vehicle.yaw;
    stepTourVehicle(vehicle, 0.05, true, false);
    let dYaw = vehicle.yaw - prevYaw;
    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
    while (dYaw < -Math.PI) dYaw += Math.PI * 2;
    assert.ok(
      Math.abs(dYaw) < 0.28,
      `tour buggy yaw step must remain smooth, got dYaw=${dYaw.toFixed(3)} at step=${step}`,
    );
    assert.ok(
      vehicle.y > WATER_SURFACE_Y + 0.15,
      `tour vehicle must remain well above water surface across entire loop, got y=${vehicle.y} at (${vehicle.x}, ${vehicle.z})`,
    );
  }
  assert.ok(vehicle.wheelRot > 10, 'wheels should rotate while driving');
  assert.ok(
    vehicle.speed >= 4.0 && vehicle.speed <= 4.8,
    `unmanned cruise speed must stay calm (~4.4 m/s), got ${vehicle.speed}`,
  );

  // Boarding allows boost (7.4 m/s) and brake (1.8 m/s)
  vehicle.riderInside = true;
  for (let i = 0; i < 40; i++) stepTourVehicle(vehicle, 0.05, true, false);
  assert.ok(vehicle.speed >= 6.8 && vehicle.speed <= 7.6, `rider boost expected ~7.4 m/s, got ${vehicle.speed}`);
  for (let i = 0; i < 40; i++) stepTourVehicle(vehicle, 0.05, false, true);
  assert.ok(vehicle.speed >= 1.6 && vehicle.speed <= 2.4, `rider brake expected ~1.8 m/s, got ${vehicle.speed}`);

  const orbs: ThrowableState[] = [
    {
      id: 0,
      active: true,
      x: LAKE_CENTER_X,
      y: WATER_SURFACE_Y + 0.35,
      z: LAKE_CENTER_Z,
      vx: 2,
      vy: -5,
      vz: 0,
      life: 3,
      splashed: false,
    },
  ];
  const props = layout.initialDynamicProps.map((p) => ({ ...p }));
  let sawSplash = false;
  for (let i = 0; i < 15; i++) {
    const evs = stepThrowables(orbs, 0.02, layout.colliders, props, layout.boxColliders);
    if (evs.some((e) => e.kind === 'water')) sawSplash = true;
  }
  assert.equal(sawSplash, true, 'throwing orb into lake should emit water splash event');

  const bridgeX = 16;
  const bridgeZ = streamCenterZ(bridgeX);
  const bridgeBuggy = {
    ...vehicle,
    x: bridgeX,
    z: bridgeZ,
    y: 0.72,
    yaw: Math.PI,
  };
  const safeExit = computeSafeVehicleExit(
    bridgeBuggy,
    layout.colliders,
    layout.boxColliders,
    layout.platforms,
    props,
  );
  assert.ok(
    safeExit.y > WATER_SURFACE_Y + 0.1 || !isInWaterArea(safeExit.x, safeExit.z),
    `vehicle exit on bridge must remain safe & dry, got y=${safeExit.y} at (${safeExit.x}, ${safeExit.z})`,
  );

  const openBuggy = { ...vehicle, x: 0, y: groundHeightAt(0, 60), z: 60, yaw: 0 };
  const vehicleObb = getVehicleObbCollider(openBuggy);
  const bumped = resolvePlayerCollision(
    openBuggy.x,
    openBuggy.y,
    openBuggy.z,
    PLAYER_RADIUS,
    layout.colliders,
    layout.boxColliders,
    props,
    vehicleObb,
  );
  assert.ok(
    Math.hypot(bumped.x - openBuggy.x, bumped.z - openBuggy.z) >= 0.96 + PLAYER_RADIUS - 0.02,
    'buggy OBB collider should push overlapping player cleanly outside chassis',
  );
});

test('stepThrowables detects playful rock hits on remote targets without hitting the thrower', () => {
  const targets: PlayerHitTarget[] = [
    { id: 'self-1', name: 'An', x: 0, y: 0.3, z: 72, crouching: false },
    { id: 'peer-2', name: 'Bình', x: 0, y: 0.3, z: 68, crouching: false },
  ];
  const rocks: ThrowableState[] = [
    {
      id: 0,
      active: true,
      x: 0,
      y: 1.5,
      z: 71.9,
      vx: 0,
      vy: 0.5,
      vz: -18,
      life: 2.5,
      splashed: false,
      ownerId: 'self-1',
      ownerName: 'An',
    },
  ];
  const hits: string[] = [];
  for (let i = 0; i < 20; i++) {
    const evs = stepThrowables(rocks, 0.02, [], [], [], targets);
    for (const ev of evs) {
      if (ev.kind === 'player-hit' && ev.targetId) {
        hits.push(ev.targetId);
      }
    }
  }
  assert.deepEqual(hits, ['peer-2'], 'rock must skip self-1 and hit peer-2 once within cooldown');
  assert.ok(rocks[0].vz > 0, 'rock should bounce back after hitting player');
});

test('WASD movement and Space jump work smoothly on plaza & cable car station lookup resolves cleanly', () => {
  const layout = generateForestLayout();
  let state = { ...createInitialPlayerState(layout), yaw: 0 };
  const startZ = state.z;

  for (let i = 0; i < 20; i++) {
    state = stepPlayerPhysics(
      state,
      { ...idleInput, forward: true },
      0.016,
      layout.colliders,
      layout.boxColliders,
      layout.platforms,
    );
  }
  assert.ok(state.z < startZ - 0.5, 'holding W should move forward');

  const groundY = state.y;
  state = stepPlayerPhysics(
    state,
    { ...idleInput, jumpHeld: true, jumpJustPressed: true },
    0.016,
    layout.colliders,
    layout.boxColliders,
    layout.platforms,
  );
  assert.equal(state.justJumped, true);

  let peak = state.y;
  for (let i = 0; i < 65; i++) {
    state = stepPlayerPhysics(
      state,
      { ...idleInput, jumpHeld: true },
      0.016,
      layout.colliders,
      layout.boxColliders,
      layout.platforms,
    );
    if (state.y > peak) peak = state.y;
  }
  assert.ok(peak > groundY + 0.8);
  assert.equal(state.grounded, true);

  const nearStation = findNearestCableStation(0, 50.5);
  assert.equal(nearStation?.id, 'ga-ba-den');
  const nearGate = getNearestLandmark(layout.spawn.x, layout.spawn.z, layout.landmarks);
  assert.equal(nearGate?.id, 'gate');
  const nearDrum = getNearestLandmark(TRONG_DONG_X, TRONG_DONG_Z, layout.landmarks);
  assert.equal(nearDrum?.id, 'trong-dong');
  assert.equal(yawToCardinalVi(0), 'Bắc');
});

test('wildlife spawns across Base, Heritage, Chùa Bà & Summit on dry ground and supports petting/feeding', () => {
  const layout = generateForestLayout();
  const animals = createInitialWildlife();
  const speciesSet = new Set(animals.map((a) => a.species));
  assert.ok(speciesSet.has('dog'));
  assert.ok(speciesSet.has('cat'));
  assert.ok(speciesSet.has('fox'));
  assert.ok(speciesSet.has('tiger'));

  const dog = animals.find((a) => a.species === 'dog')!;
  const near = findNearestInteractableAnimal(animals, dog.x + 1.2, dog.z, 4.0);
  assert.equal(near?.id, dog.id);

  const startAff = dog.affection;
  petAnimal(animals, dog.id, dog.x + 1.2, dog.z);
  assert.ok(dog.affection > startAff, 'petting should raise affection');
  assert.equal(dog.mood, 'happy');
  assert.equal(dog.petCount, 1);

  const tiger = animals.find((a) => a.species === 'tiger')!;
  const fed = feedAnimal(animals, tiger.id, tiger.x + 2.0, tiger.z, Math.PI / 2);
  assert.ok(fed !== null);
  assert.equal(tiger.mood, 'eat');
  assert.equal(tiger.fedCount, 1);

  for (let i = 0; i < 40; i++) {
    stepWildlife(animals, layout.spawn.x, layout.spawn.z, 0.016, layout.colliders, i * 0.02);
  }
  for (const a of animals) {
    assert.ok(
      a.y >= WATER_SURFACE_Y - 0.1,
      `animal ${a.name} should stay on dry land, got y=${a.y}`,
    );
  }
});

test('Hiking Trailer route climbs safely from Base Gate 35m to Summit 986m across 4 stages & trail lanterns exist', () => {
  assert.ok(HIKING_TRAILER_DURATION_SEC >= 20);
  assert.equal(elevationToAltitudeMeters(0.28), 35);
  assert.equal(elevationToAltitudeMeters(Y_SUMMIT), 986);

  const stagesSeen = new Set<string>();
  let prevAlt = 0;
  for (let i = 0; i <= 20; i++) {
    const p = i / 20;
    const sample = evaluateHikingTrailer(p);
    stagesSeen.add(sample.stageTitle);
    assert.ok(sample.y > WATER_SURFACE_Y + 0.1, `trailer sample ${p} must stay on dry trail, got y=${sample.y}`);
    assert.equal(isInWaterArea(sample.x, sample.z), false, `trailer sample ${p} should not clip into water`);
    assert.ok(sample.altitudeMeters >= prevAlt - 2, `altitude should rise steadily along ascent, got ${sample.altitudeMeters} < ${prevAlt}`);
    prevAlt = sample.altitudeMeters;
  }

  assert.equal(stagesSeen.size, 4, 'expected all 4 hiking trailer stage titles');
  const endSample = evaluateHikingTrailer(1);
  assert.ok(endSample.altitudeMeters >= 975, `expected summit altitude near 986m, got ${endSample.altitudeMeters}`);

  const lanterns = getHikingTrailLanternPoints();
  assert.ok(lanterns.length >= 8, `expected >= 8 stone trail lanterns, got ${lanterns.length}`);
});

test('Cable car ride evaluates smooth aerial trajectories across all 3 stations', () => {
  const r1Start = evaluateCableCarRide('ga-ba-den', 0.0, 14.0);
  const r1Mid = evaluateCableCarRide('ga-ba-den', 7.0, 14.0);
  const r1End = evaluateCableCarRide('ga-ba-den', 14.0, 14.0);
  assert.equal(r1Start.active, true);
  assert.ok(r1Mid.speedKmh > 15, `mid-ride speed should exceed 15 km/h, got ${r1Mid.speedKmh}`);
  assert.ok(r1Mid.cabinFloorY > r1Start.cabinFloorY, 'ga-ba-den -> ga-chua-hang climbs up');
  assert.equal(r1End.active, false);
  assert.equal(r1End.progress, 1);

  const r2Mid = evaluateCableCarRide('ga-chua-hang', 7.0, 14.0);
  assert.ok(r2Mid.altitudeMeters > 500, 'second leg climbs high toward 986m summit');

  const r3Start = evaluateCableCarRide('ga-van-son', 0.5, 14.0);
  const r3Late = evaluateCableCarRide('ga-van-son', 13.0, 14.0);
  assert.ok(r3Late.cabinFloorY < r3Start.cabinFloorY, 'ga-van-son return cable descends back down');
});

test('Anti-clipping blocks sprinting into Chùa Bà, Lady Buddha drum & Ao Sen wall while keeping Chùa Một Cột bridge passable', () => {
  const layout = generateForestLayout();

  // Walking North across Chùa Một Cột stone bridge (-43, 28 -> -43, 23) is unobstructed
  let bridgeWalker = {
    ...createInitialPlayerState(layout),
    x: -43,
    y: groundHeightAt(-43, 28),
    z: 28,
    yaw: 0,
  };
  for (let i = 0; i < 45; i++) {
    bridgeWalker = stepPlayerPhysics(
      bridgeWalker,
      { ...idleInput, forward: true },
      0.016,
      layout.colliders,
      layout.boxColliders,
      layout.platforms,
    );
  }
  assert.ok(bridgeWalker.z < 24.5, `player should walk cleanly across Chùa Một Cột bridge, got z=${bridgeWalker.z}`);
  assert.equal(bridgeWalker.inWater, false);

  // Ao Sen coping wall away from bridge blocks walking straight into pond
  const aoSenRimPush = resolvePlayerCollision(
    -46.0,
    0.3,
    26.7,
    PLAYER_RADIUS,
    layout.colliders,
    layout.boxColliders,
  );
  assert.ok(Math.abs(aoSenRimPush.z - 26.7) >= PLAYER_RADIUS + 0.2, 'Ao Sen coping wall should repel player');

  // Sprinting straight toward Chùa Bà sanctuary wall stops outside wall (z >= CHUA_BA_Z - 1.3 + PLAYER_RADIUS - 0.05)
  let pagodaWalker = {
    ...createInitialPlayerState(layout),
    x: CHUA_BA_X,
    y: Y_PAGODA,
    z: CHUA_BA_Z - 0.2,
    yaw: 0,
  };
  for (let i = 0; i < 50; i++) {
    pagodaWalker = stepPlayerPhysics(
      pagodaWalker,
      { ...idleInput, forward: true, sprint: true },
      0.032,
      layout.colliders,
      layout.boxColliders,
      layout.platforms,
    );
  }
  assert.ok(
    pagodaWalker.z >= CHUA_BA_Z - 1.35,
    `sprinting into Chùa Bà must not clip past sanctuary wall, got z=${pagodaWalker.z}`,
  );

  // Sprinting toward Tượng Phật Bà exhibition drum (-4, -67) stops cleanly outside 7.05m drum radius
  let buddhaWalker = {
    ...createInitialPlayerState(layout),
    x: BUDDHA_X,
    y: Y_SUMMIT + 0.45,
    z: BUDDHA_Z + 8.5,
    yaw: 0,
  };
  for (let i = 0; i < 40; i++) {
    buddhaWalker = stepPlayerPhysics(
      buddhaWalker,
      { ...idleInput, forward: true, sprint: true },
      0.032,
      layout.colliders,
      layout.boxColliders,
      layout.platforms,
    );
  }
  assert.ok(
    Math.hypot(buddhaWalker.x - BUDDHA_X, buddhaWalker.z - BUDDHA_Z) >= 7.05 + PLAYER_RADIUS - 0.05,
    'player must not clip inside Tượng Phật Bà exhibition drum',
  );
});


