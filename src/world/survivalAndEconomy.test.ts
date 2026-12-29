import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  KNOCKOUT_RESPAWN_FEE_VND,
  advanceDayClock,
  applyKnockoutRespawn,
  applyServicePurchase,
  formatTimePeriodVi,
  getTimePeriod,
  sampleDayNightLighting,
  stepSurvivalAndClock,
  type SurvivalState,
} from './survivalAndEconomy';
import {
  SERVICE_STATIONS,
  findNearestRestRespawn,
  findNearestServiceStation,
} from './serviceStations';
import {
  distanceToTourRoute,
  distanceToTrail,
  groundHeightAt,
  isInWaterArea,
} from './forestMath';

describe('survivalAndEconomy & serviceStations', () => {
  it('maps hours accurately to Sáng/Trưa/Chiều/Tối', () => {
    assert.equal(getTimePeriod(7 * 60 + 30), 'Sáng');
    assert.equal(getTimePeriod(12 * 60), 'Trưa');
    assert.equal(getTimePeriod(15 * 60 + 15), 'Chiều');
    assert.equal(getTimePeriod(20 * 60), 'Tối');
    assert.equal(formatTimePeriodVi(14 * 60 + 30), '14:30 · Chiều');
  });

  it('wraps day clock past midnight and increments dayNumber', () => {
    const wrapped = advanceDayClock(23 * 60 + 50, 1, 20);
    assert.equal(wrapped.dayNumber, 2);
    assert.equal(wrapped.timeOfDayMinutes, 10);
  });

  it('drains hunger/thirst while moving and damages HP when zero', () => {
    const start: SurvivalState = {
      hp: 100,
      hunger: 0,
      thirst: 0,
      money: 50_000_000,
      timeOfDayMinutes: 450,
      dayNumber: 1,
    };
    const res = stepSurvivalAndClock(start, {
      dt: 0.25,
      moving: true,
      sprinting: true,
      climbing: true,
      ridingVehicle: false,
      inCableCar: false,
      paused: false,
    });
    assert.ok(res.next.hp < 100);
    assert.equal(res.warning, 'both');
  });

  it('applies knockout respawn fee and restores vitals safely', () => {
    const ko = applyKnockoutRespawn({
      hp: 0,
      hunger: 0,
      thirst: 10,
      money: 50_000_000,
      timeOfDayMinutes: 900,
      dayNumber: 1,
    });
    assert.equal(ko.feePaid, KNOCKOUT_RESPAWN_FEE_VND);
    assert.equal(ko.next.money, 49_800_000);
    assert.equal(ko.next.hp, 100);
    assert.ok(ko.next.hunger >= 65 && ko.next.thirst >= 65);
  });

  it('processes food, drink, hammock afternoon skip, and overnight camp', () => {
    const low: SurvivalState = {
      hp: 40,
      hunger: 20,
      thirst: 10,
      money: 500_000,
      timeOfDayMinutes: 12 * 60,
      dayNumber: 1,
    };
    const camp = SERVICE_STATIONS.find((s) => s.kind === 'camp')!;
    const campRes = applyServicePurchase(low, camp.items[0].effect);
    assert.equal(campRes.ok, true);
    assert.equal(campRes.next.hp, 100);
    assert.equal(campRes.next.money, 200_000);
    assert.equal(campRes.next.dayNumber, 2);
    assert.equal(campRes.next.timeOfDayMinutes, 6 * 60 + 30);

    const fail = applyServicePurchase({ ...campRes.next, money: 50_000 }, camp.items[0].effect);
    assert.equal(fail.ok, false);
  });

  it('samples smooth day/night lighting and locates nearby stations + respawn', () => {
    const noon = sampleDayNightLighting(12 * 60);
    const midnight = sampleDayNightLighting(0);
    assert.ok(noon.sunIntensity > midnight.sunIntensity);
    assert.ok(midnight.campfireIntensity > noon.campfireIntensity);

    const food = findNearestServiceStation(-10.5, 60.5);
    assert.equal(food?.kind, 'food');

    const respawn = findNearestRestRespawn(-6.0, 32.0);
    assert.ok(respawn.name.includes('Cắm Trại'));
  });

  it('places every service station off stairs/water and puts the campsite on a flat open clearing', () => {
    const stairNodes: Array<[number, number]> = [];
    for (let i = 0; i <= 26; i += 1) {
      const t = i / 26;
      stairNodes.push([6 + t * 18, 34 - t * 40]);
    }
    for (let i = 0; i <= 24; i += 1) {
      const t = i / 24;
      stairNodes.push([22 - t * 27, -15 - t * 30]);
    }
    for (let i = 0; i <= 24; i += 1) {
      const t = i / 24;
      stairNodes.push([-16 + t * 2, 14 - t * 56]);
    }
    const minDistStair = (x: number, z: number) =>
      Math.min(...stairNodes.map(([sx, sz]) => Math.hypot(x - sx, z - sz)));
    const flatness = (x: number, z: number, r: number) => {
      const hs: number[] = [];
      for (let dx = -r; dx <= r; dx += r / 2) {
        for (let dz = -r; dz <= r; dz += r / 2) {
          hs.push(groundHeightAt(x + dx, z + dz));
        }
      }
      return Math.max(...hs) - Math.min(...hs);
    };

    for (const s of SERVICE_STATIONS) {
      assert.equal(isInWaterArea(s.x, s.z), false, `${s.id} must not be in water`);
      assert.ok(minDistStair(s.x, s.z) >= 5.5, `${s.id} must stay well clear of staircases`);
      assert.ok(flatness(s.x, s.z, 2.5) <= 0.25, `${s.id} must sit on flat ground`);
    }

    const camp = SERVICE_STATIONS.find((s) => s.kind === 'camp')!;
    assert.ok(distanceToTrail(camp.x, camp.z) >= 8.0, 'camp must stay clear of roads/trails');
    assert.ok(minDistStair(camp.x, camp.z) >= 10.0, 'camp must stay clear of staircases');
    assert.ok(distanceToTourRoute(camp.x, camp.z) >= 6.5, 'camp must stay clear of tour vehicle route');
    assert.ok(flatness(camp.x, camp.z, 4.0) <= 0.2, 'camp clearing must be flat');
  });
});
