import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_MONEY_VND,
  DEFAULT_START_TIME_MINUTES,
  createNewSaveRecord,
  emptySaveSlotList,
  formatSaveName,
  formatVnd,
  parseSaveSlots,
  removeSaveSlot,
  serializeSaveSlots,
  summarizeSaveSlot,
  upsertSaveSlot,
} from './saveSystem';

describe('saveSystem', () => {
  it('formats save names as save{name}', () => {
    assert.equal(formatSaveName('Huy'), 'saveHuy');
    assert.equal(formatSaveName('  Minh Anh  '), 'saveMinhAnh');
    assert.equal(formatSaveName('saveLinh'), 'saveLinh');
    assert.equal(formatSaveName(''), 'saveDuKhach');
  });

  it('formats VND currency with dot separators', () => {
    assert.equal(formatVnd(50_000_000), '50.000.000đ');
    assert.equal(formatVnd(200_000), '200.000đ');
    assert.equal(formatVnd(0), '0đ');
  });

  it('supports 5 independent save slots with round-trip serialize/parse and delete', () => {
    let slots = emptySaveSlotList();
    const s1 = createNewSaveRecord({ slotIndex: 1, rawName: 'Huy', nowMs: 1_700_000_000_000 });
    const s5 = createNewSaveRecord({ slotIndex: 5, rawName: 'Lan', nowMs: 1_700_000_100_000 });
    s5.money = 49_500_000;
    s5.timeOfDayMinutes = 15 * 60 + 20;
    s5.position = { x: 16.5, y: 2.1, z: 36.5, yaw: 1.2 };

    slots = upsertSaveSlot(slots, s1);
    slots = upsertSaveSlot(slots, s5);

    const parsed = parseSaveSlots(serializeSaveSlots(slots));
    assert.equal(parsed[0]?.saveName, 'saveHuy');
    assert.equal(parsed[0]?.money, DEFAULT_MONEY_VND);
    assert.equal(parsed[0]?.timeOfDayMinutes, DEFAULT_START_TIME_MINUTES);
    assert.equal(parsed[1], null);
    assert.equal(parsed[4]?.saveName, 'saveLan');
    assert.equal(parsed[4]?.money, 49_500_000);
    assert.equal(parsed[4]?.position.x, 16.5);

    const summary = summarizeSaveSlot(parsed[4]!);
    assert.equal(summary.moneyText, '49.500.000đ');
    assert.equal(summary.periodLabel, 'Chiều');

    const afterDelete = removeSaveSlot(parsed, 1);
    assert.equal(afterDelete[0], null);
    assert.equal(afterDelete[4]?.saveName, 'saveLan');
  });

  it('recovers gracefully from corrupted JSON', () => {
    const parsed = parseSaveSlots('{not-valid-json');
    assert.deepEqual(parsed, [null, null, null, null, null]);
  });
});
