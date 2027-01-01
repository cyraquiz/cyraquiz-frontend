import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React, { act } from "react";
import { createRoot } from "react-dom/client";

const { socketListeners, mockSocket, soundState } = vi.hoisted(() => {
  const listeners = new Map();
  return {
    socketListeners: listeners,
    mockSocket: {
      on: vi.fn((event, cb) => {
        listeners.set(event, cb);
      }),
      off: vi.fn((event, cb) => {
        if (!cb || listeners.get(event) === cb) listeners.delete(event);
      }),
      emit: vi.fn(),
    },
    soundState: { generation: 0 },
  };
});

vi.mock("../socket", () => ({ socket: mockSocket }));
vi.mock("canvas-confetti", () => ({ default: vi.fn() }));
vi.mock("../utils/api", () => ({
  apiFetch: vi.fn(() => Promise.resolve({ ok: false })),
}));
vi.mock("use-sound", () => ({
  default: () => {
    const gen = soundState.generation;
    const play = () => gen;
    const pause = () => gen;
    const stop = () => gen;
    return [play, { pause, stop }];
  },
}));
vi.mock("react-router-dom", () => ({
  useParams: () => ({ roomCode: "123456" }),
  useLocation: () => ({ state: { hostToken: "tok", quizData: { title: "Demo" } } }),
  useNavigate: () => vi.fn(),
}));

import Podium from "./Podium.jsx";

describe("Podium", () => {
  let container;
  let root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    vi.useFakeTimers();
    socketListeners.clear();
    mockSocket.on.mockClear();
    mockSocket.off.mockClear();
    mockSocket.emit.mockClear();
    soundState.generation = 0;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.useRealTimers();
  });

  it("advances past 'Calculando posiciones...' even when useSound replaces stop callbacks after results arrive", async () => {
    await act(async () => {
      root.render(<Podium />);
    });

    expect(container.textContent).toContain("Calculando posiciones...");

    const handleResults = socketListeners.get("final_results");
    expect(typeof handleResults).toBe("function");

    await act(async () => {
      handleResults([
        { name: "Ana", score: 3000, timeAccumulated: 4200, avatar: "A" },
        { name: "Luis", score: 2000, timeAccumulated: 5100, avatar: "B" },
        { name: "Sofía", score: 1000, timeAccumulated: 6300, avatar: "C" },
      ]);
    });

    // Simulate Howler finishing async audio loads and creating new stop function refs
    soundState.generation = 1;
    await act(async () => {
      vi.advanceTimersByTime(200);
      root.render(<Podium />);
    });

    soundState.generation = 2;
    await act(async () => {
      vi.advanceTimersByTime(200);
      root.render(<Podium />);
    });

    // Advance past the 3s, 6s, and 10s podium reveal steps plus exit animation
    await act(async () => {
      vi.advanceTimersByTime(10000);
    });
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });

    expect(container.textContent).not.toContain("Calculando posiciones...");
    expect(container.textContent).toContain("Ana");
    expect(container.textContent).toContain("Luis");
    expect(container.textContent).toContain("Sofía");
  });
});
