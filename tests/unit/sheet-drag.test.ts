import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SHEET_FLICK_VELOCITY,
  settleSheetCollapsed,
  sheetDragOffset,
} from "../../src/widgets/registration/model/sheet-drag";

const travel = 300;

test("sheet follows the finger between expanded and collapsed", () => {
  assert.equal(sheetDragOffset(false, 120, travel), 120);
  assert.equal(sheetDragOffset(true, -120, travel), 180);
});

test("sheet resists dragging past either end", () => {
  assert.equal(sheetDragOffset(false, -100, travel), -20);
  assert.equal(sheetDragOffset(true, 100, travel), 320);
});

test("dragging down past a quarter collapses, a short drag springs back", () => {
  const base = { collapsed: false, velocityY: 0, travel };
  assert.equal(settleSheetCollapsed({ ...base, deltaY: 100 }), true);
  assert.equal(settleSheetCollapsed({ ...base, deltaY: 40 }), false);
});

test("dragging up past a quarter expands a collapsed sheet", () => {
  const base = { collapsed: true, velocityY: 0, travel };
  assert.equal(settleSheetCollapsed({ ...base, deltaY: -100 }), false);
  assert.equal(settleSheetCollapsed({ ...base, deltaY: -40 }), true);
});

test("a quick flick decides the direction even over a short distance", () => {
  assert.equal(
    settleSheetCollapsed({
      collapsed: false,
      deltaY: 20,
      velocityY: SHEET_FLICK_VELOCITY,
      travel,
    }),
    true,
  );
  assert.equal(
    settleSheetCollapsed({
      collapsed: true,
      deltaY: -20,
      velocityY: -SHEET_FLICK_VELOCITY,
      travel,
    }),
    false,
  );
});
