import { describe, it, expect } from "vitest";
import { getRouteMeta, SITE_URL } from "./routeMeta";

describe("getRouteMeta", () => {
  it("marca rutas públicas como index, follow con canonical HTTPS", () => {
    const home = getRouteMeta("/");
    expect(home.robots).toBe("index, follow");
    expect(home.canonical).toBe(`${SITE_URL}/`);
    expect(home.title).toContain("CYRAQuiz");

    const join = getRouteMeta("/join");
    expect(join.robots).toBe("index, follow");
    expect(join.canonical).toBe(`${SITE_URL}/join`);

    const bank = getRouteMeta("/banco");
    expect(bank.robots).toBe("index, follow");
    expect(bank.canonical).toBe(`${SITE_URL}/banco`);
  });

  it("normaliza barra final en rutas", () => {
    expect(getRouteMeta("/join/").canonical).toBe(`${SITE_URL}/join`);
  });

  it("marca rutas privadas y de sesión en vivo como noindex, nofollow", () => {
    const privatePaths = [
      "/ghost",
      "/host",
      "/tareas",
      "/reset-password",
      "/student-login",
      "/student-history",
      "/edit/42",
      "/room/42",
      "/host-game/123456",
      "/game/123456",
      "/student/lobby/123456",
      "/podium/123456",
      "/reports/123456",
      "/asignacion/abc-token",
    ];
    for (const p of privatePaths) {
      const meta = getRouteMeta(p);
      expect(meta.robots, p).toBe("noindex, nofollow");
      expect(meta.canonical.startsWith("https://"), p).toBe(true);
    }
  });
});
