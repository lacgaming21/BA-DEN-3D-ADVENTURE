import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  MAX_INVENTORY_ITEMS,
  addItemToInventory,
  canAddInventoryItem,
  consumeInventoryItem,
  dropInventoryItem,
  getRemainingInventoryCapacity,
  getTotalInventoryCount,
  sanitizeInventory,
} from './inventorySystem';

const BANH_TRANG = {
  itemId: 'banh-trang',
  name: 'Bánh tráng phơi sương',
  category: 'food' as const,
  effectLabel: '+35 Đói · +10 Máu',
  effect: { costVnd: 0, hungerDelta: 35, hpDelta: 10 },
};

const NUOC_MIA = {
  itemId: 'nuoc-mia',
  name: 'Nước mía ép tắc',
  category: 'drink' as const,
  effectLabel: 'Đầy 100% Nước · +12 Máu',
  effect: { costVnd: 0, setFullThirst: true, hpDelta: 12 },
};

describe('inventorySystem', () => {
  it('stacks food/drink items and enforces the 200-item cap strictly', () => {
    let bag = addItemToInventory([], BANH_TRANG, 120);
    assert.equal(bag.ok, true);
    assert.equal(bag.totalCount, 120);
    assert.equal(getRemainingInventoryCapacity(bag.items), 80);

    bag = addItemToInventory(bag.items, NUOC_MIA, 80);
    assert.equal(bag.ok, true);
    assert.equal(bag.totalCount, MAX_INVENTORY_ITEMS);
    assert.equal(canAddInventoryItem(bag.items, 1), false);

    const overflow = addItemToInventory(bag.items, BANH_TRANG, 1);
    assert.equal(overflow.ok, false);
    assert.equal(overflow.totalCount, MAX_INVENTORY_ITEMS);
    assert.ok(overflow.reason?.includes('200'));
  });

  it('consumes and drops single items accurately without leaving zero-qty entries', () => {
    const start = addItemToInventory([], BANH_TRANG, 2).items;
    const eat1 = consumeInventoryItem(start, 'banh-trang');
    assert.equal(eat1.ok, true);
    assert.equal(eat1.consumed?.itemId, 'banh-trang');
    assert.equal(eat1.totalCount, 1);

    const eat2 = consumeInventoryItem(eat1.items, 'banh-trang');
    assert.equal(eat2.ok, true);
    assert.equal(eat2.items.length, 0);

    const missing = consumeInventoryItem(eat2.items, 'banh-trang');
    assert.equal(missing.ok, false);

    const dropped = dropInventoryItem(addItemToInventory([], NUOC_MIA, 3).items, 'nuoc-mia', 2);
    assert.equal(dropped.ok, true);
    assert.equal(getTotalInventoryCount(dropped.items), 1);
  });

  it('sanitizes persisted inventory safely and clamps overflow at 200', () => {
    const cleaned = sanitizeInventory([
      { ...BANH_TRANG, quantity: 140 },
      { bad: true },
      { ...NUOC_MIA, quantity: 99 },
      { ...BANH_TRANG, quantity: -5 },
    ]);
    assert.equal(getTotalInventoryCount(cleaned), MAX_INVENTORY_ITEMS);
    assert.equal(cleaned[0].quantity, 140);
    assert.equal(cleaned[1].quantity, 60);
  });
});
