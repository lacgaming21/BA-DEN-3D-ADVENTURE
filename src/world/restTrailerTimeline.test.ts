import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CAMP_TRAILER_DURATION_S,
  HAMMOCK_TRAILER_DURATION_S,
  MAX_CAMP_VISUAL_PARTICIPANTS,
  advanceRestTrailerState,
  computeRestTrailerFrame,
  createRestTrailerState,
  toggleRestTrailerPause,
} from './restTrailerTimeline';

describe('restTrailerTimeline', () => {
  it('advances hammock nap trailer cleanly from midday to afternoon and respects pause', () => {
    let st = createRestTrailerState({
      kind: 'hammock',
      startTimeMinutes: 12 * 60,
      targetTimeMinutes: 14 * 60 + 30,
      participants: [{ id: 'me', name: 'An', color: '#4f8f5b', isPlayer: true }],
    });
    const paused = toggleRestTrailerPause(st);
    assert.equal(advanceRestTrailerState(paused, 0.05).elapsed, 0);

    for (let i = 0; i < 65; i += 1) {
      st = advanceRestTrailerState(st, 0.05);
    }
    const mid = computeRestTrailerFrame(st);
    assert.equal(mid.kind, 'hammock');
    assert.equal(mid.actIndex, 1);
    assert.ok(mid.clockMinutes > 12 * 60);

    for (let i = 0; i < 100; i += 1) {
      st = advanceRestTrailerState(st, 0.05);
    }
    assert.equal(st.completed, true);
    assert.equal(st.elapsed, HAMMOCK_TRAILER_DURATION_S);
  });

  it('scales campfire gathering trailer dynamically across solo, cozy, and lively crowds', () => {
    const solo = createRestTrailerState({
      kind: 'camp_gathering',
      startTimeMinutes: 20 * 60,
      targetTimeMinutes: 6 * 60 + 30,
      participants: [{ id: 'p1', name: 'Huy', color: '#4f8f5b', isPlayer: true }],
    });
    const soloFrame = computeRestTrailerFrame(advanceRestTrailerState({ ...solo, elapsed: 4.0 }, 0.01));
    assert.equal(soloFrame.crowdMood, 'solo');
    assert.equal(soloFrame.seats.length, 1);

    const cozy = createRestTrailerState({
      kind: 'camp_gathering',
      startTimeMinutes: 20 * 60,
      targetTimeMinutes: 6 * 60 + 30,
      participants: [
        { id: 'p1', name: 'Huy', color: '#4f8f5b', isPlayer: true },
        { id: 'p2', name: 'Lan', color: '#d97757', isPlayer: false },
        { id: 'p3', name: 'Minh', color: '#3b82f6', isPlayer: false },
      ],
    });
    const cozyFrame = computeRestTrailerFrame({ ...cozy, elapsed: 4.2 });
    assert.equal(cozyFrame.crowdMood, 'cozy');
    assert.equal(cozyFrame.seats.length, 3);
    assert.ok(cozyFrame.seats.some((s) => s.speaking));

    const crowd = Array.from({ length: 12 }, (_, idx) => ({
      id: `u${idx}`,
      name: `P${idx}`,
      color: '#eab308',
      isPlayer: idx === 0,
    }));
    const lively = createRestTrailerState({
      kind: 'camp_gathering',
      startTimeMinutes: 20 * 60,
      targetTimeMinutes: 6 * 60 + 30,
      participants: crowd,
    });
    const livelyFrame = computeRestTrailerFrame({ ...lively, elapsed: CAMP_TRAILER_DURATION_S * 0.5 });
    assert.equal(livelyFrame.crowdMood, 'lively');
    assert.equal(livelyFrame.seats.length, MAX_CAMP_VISUAL_PARTICIPANTS);
  });
});
