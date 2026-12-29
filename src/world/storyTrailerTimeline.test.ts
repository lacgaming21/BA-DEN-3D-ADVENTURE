import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BOARDING_DURATION_S,
  DRIVING_DURATION_S,
  ENTERING_DURATION_S,
  TICKET_ACCEPT_DURATION_S,
  TICKET_APPROACH_DURATION_S,
  advanceTrailerState,
  computeTrailerFrame,
  createInitialTrailerState,
  skipToNextAct,
  submitPlayerTicket,
} from './storyTrailerTimeline';

function stepSeconds(state: ReturnType<typeof createInitialTrailerState>, seconds: number) {
  let s = state;
  const steps = Math.ceil(seconds / 0.05);
  for (let i = 0; i < steps; i++) {
    s = advanceTrailerState(s, 0.05);
  }
  return s;
}

test('boarding act boards all 5 passengers sequentially and closes bus door before driving', () => {
  let state = createInitialTrailerState('Huy', '#4f8f5b');
  const f0 = computeTrailerFrame(state);
  assert.equal(f0.act, 'boarding');
  assert.equal(f0.boardedCount, 0);
  assert.equal(f0.totalPassengers, 5);
  assert.equal(f0.passengers[4].profile.name, 'Huy');

  state = stepSeconds(state, 4.0);
  const fMid = computeTrailerFrame(state);
  assert.equal(fMid.act, 'boarding');
  assert.ok(fMid.boardedCount >= 1 && fMid.boardedCount < 5, `expected mid boarding, got ${fMid.boardedCount}`);

  state = stepSeconds(state, BOARDING_DURATION_S - 3.8);
  const fDrive = computeTrailerFrame(state);
  assert.equal(fDrive.act, 'driving');
  assert.equal(fDrive.boardedCount, 5);
  assert.equal(fDrive.busDoorOpen, 0);
});

test('driving act scrolls road and grows Núi Bà Đen silhouette until arriving at ticket booth', () => {
  let state = skipToNextAct(createInitialTrailerState('Lan', '#e3b549'));
  assert.equal(state.act, 'driving');
  const startFrame = computeTrailerFrame(state);

  state = stepSeconds(state, DRIVING_DURATION_S * 0.6);
  const midFrame = computeTrailerFrame(state);
  assert.ok(midFrame.roadScroll > startFrame.roadScroll);
  assert.ok(midFrame.mountainScale > startFrame.mountainScale);

  state = stepSeconds(state, DRIVING_DURATION_S * 0.5);
  assert.equal(state.act, 'ticket_booth');
});

test('ticket booth act pauses for player ticket handoff, stamps ticket, lifts barrier, and completes', () => {
  let state = skipToNextAct(skipToNextAct(createInitialTrailerState('Minh', '#4fb3d9')));
  assert.equal(state.act, 'ticket_booth');

  // Advance well past approach time without submitting ticket -> MUST wait at booth!
  state = stepSeconds(state, TICKET_APPROACH_DURATION_S + 3);
  const waitingFrame = computeTrailerFrame(state);
  assert.equal(waitingFrame.act, 'ticket_booth');
  assert.equal(waitingFrame.awaitingPlayerTicket, true);
  assert.equal(waitingFrame.ticketStamped, false);
  assert.equal(state.completed, false);

  // Hand over the ticket
  state = submitPlayerTicket(state);
  state = stepSeconds(state, 1.1);
  const stampedFrame = computeTrailerFrame(state);
  assert.equal(stampedFrame.ticketStamped, true);
  assert.ok(stampedFrame.barrierOpen > 0.7);
  assert.equal(stampedFrame.ticketCheckedCount, 5);

  // Finish accept + entering transition
  state = stepSeconds(state, TICKET_ACCEPT_DURATION_S + ENTERING_DURATION_S);
  assert.equal(state.completed, true);
});

test('skipToNextAct progresses cleanly across every act', () => {
  let state = createInitialTrailerState('An', '#d96b52');
  assert.equal(state.act, 'boarding');
  state = skipToNextAct(state);
  assert.equal(state.act, 'driving');
  state = skipToNextAct(state);
  assert.equal(state.act, 'ticket_booth');
  state = skipToNextAct(state); // jumps player right to ticket window
  assert.equal(computeTrailerFrame(state).awaitingPlayerTicket, true);
  state = submitPlayerTicket(state);
  state = skipToNextAct(state);
  assert.equal(state.act, 'entering');
  state = skipToNextAct(state);
  assert.equal(state.completed, true);
});
