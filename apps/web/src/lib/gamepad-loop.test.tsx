// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGamepad } from "@/lib/gamepad";
import type { ActionSource, GamepadAction } from "@/lib/gamepad-core";

/**
 * The polling loop itself, with a pad-shaped object behind the real Gamepad
 * API. The one thing pinned here is the `repeated` flag: a first press must
 * report `false` (a screen acts on A, B and the shoulder buttons only then)
 * and only a held direction may report `true`.
 */
interface Call {
  action: GamepadAction;
  repeated: boolean | undefined;
}

function makePad() {
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
  const pad = {
    id: "Test pad (STANDARD GAMEPAD)",
    index: 0,
    connected: true,
    mapping: "standard",
    timestamp: 1,
    axes: [0, 0, 0, 0],
    buttons,
    vibrationActuator: null,
  };
  const set = (index: number, pressed: boolean) => {
    buttons[index] = { pressed, touched: pressed, value: pressed ? 1 : 0 };
    pad.timestamp += 1;
  };
  return { pad, set };
}

function Probe({ onAction }: { onAction: (action: GamepadAction, source: ActionSource | null, repeated?: boolean) => void }) {
  useGamepad(onAction, { haptics: false });
  return null;
}

let frames: Array<(now: number) => void> = [];
let now = 1000;

function tick(ms = 16) {
  now += ms;
  const due = frames;
  frames = [];
  act(() => {
    for (const frame of due) frame(now);
  });
}

beforeEach(() => {
  frames = [];
  now = 1000;
  vi.stubGlobal("requestAnimationFrame", (callback: (now: number) => void) => {
    frames.push(callback);
    return frames.length;
  });
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  vi.spyOn(performance, "now").mockImplementation(() => now);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("gamepad loop", () => {
  it("reports a first press as not repeated, and a held direction as repeated", () => {
    const { pad, set } = makePad();
    Object.defineProperty(navigator, "getGamepads", { configurable: true, value: () => [pad] });
    const calls: Call[] = [];
    render(<Probe onAction={(action, _source, repeated) => calls.push({ action, repeated })} />);
    tick();
    tick();

    // A: one event, not a repeat, and none while it stays down.
    set(0, true);
    tick();
    tick();
    tick(600);
    set(0, false);
    tick();
    expect(calls).toEqual([{ action: "confirm", repeated: false }]);

    // B and a shoulder button behave the same way.
    calls.length = 0;
    set(1, true);
    tick();
    set(1, false);
    tick();
    set(5, true);
    tick();
    set(5, false);
    tick();
    expect(calls).toEqual([
      { action: "back", repeated: false },
      { action: "nextTab", repeated: false },
    ]);

    // D-pad right, held: the first event is a press, the next ones repeats.
    calls.length = 0;
    set(15, true);
    tick();
    expect(calls).toEqual([{ action: "right", repeated: false }]);
    for (let index = 0; index < 60; index += 1) tick();
    set(15, false);
    tick();
    expect(calls.length).toBeGreaterThan(2);
    expect(calls.slice(1).every((call) => call.action === "right" && call.repeated === true)).toBe(true);
  });

  it("ignores a button that is already held when the loop starts", () => {
    const { pad, set } = makePad();
    Object.defineProperty(navigator, "getGamepads", { configurable: true, value: () => [pad] });
    // A is still down from the press that caused this mount.
    set(0, true);
    const calls: Call[] = [];
    render(<Probe onAction={(action, _source, repeated) => calls.push({ action, repeated })} />);
    tick();
    tick();
    tick(600);
    expect(calls).toEqual([]);

    // Released and pressed again: now it is a press for this screen.
    set(0, false);
    tick();
    set(0, true);
    tick();
    expect(calls).toEqual([{ action: "confirm", repeated: false }]);
  });

  it("still acts on the press that reveals a pad after the loop started", () => {
    const { pad, set } = makePad();
    let visible = false;
    Object.defineProperty(navigator, "getGamepads", { configurable: true, value: () => (visible ? [pad] : []) });
    const calls: Call[] = [];
    render(<Probe onAction={(action, _source, repeated) => calls.push({ action, repeated })} />);
    tick();
    tick();
    // Browsers expose a pad only once one of its buttons is pressed.
    set(0, true);
    visible = true;
    tick();
    tick();
    expect(calls).toEqual([{ action: "confirm", repeated: false }]);
  });
});
