import { describe, it, expect } from "vitest";
import { sanitizeCsvCell } from "./exportCsv";

describe("sanitizeCsvCell", () => {
  it("neutraliza prefijos de fórmula (=, +, -, @, tab, CR)", () => {
    expect(sanitizeCsvCell("=SUM(A1:A2)")).toBe(`"'=SUM(A1:A2)"`);
    expect(sanitizeCsvCell("+1+1")).toBe(`"'+1+1"`);
    expect(sanitizeCsvCell("-10")).toBe(`"'-10"`);
    expect(sanitizeCsvCell("@cmd")).toBe(`"'@cmd"`);
    expect(sanitizeCsvCell("\tfoo")).toBe(`"'\tfoo"`);
    expect(sanitizeCsvCell("\rbar")).toBe(`"'\rbar"`);
  });

  it("escapa comillas dobles internas", () => {
    expect(sanitizeCsvCell('Ana "La Pro"')).toBe(`"Ana ""La Pro"""`);
  });

  it("combina neutralización de fórmula y escape de comillas", () => {
    expect(sanitizeCsvCell('=HYPERLINK("https://evil.test")')).toBe(
      `"'=HYPERLINK(""https://evil.test"")"`
    );
  });

  it("mantiene texto normal y números sin prefijo", () => {
    expect(sanitizeCsvCell("Carlos Pérez")).toBe(`"Carlos Pérez"`);
    expect(sanitizeCsvCell(250)).toBe(`"250"`);
    expect(sanitizeCsvCell(0)).toBe(`"0"`);
  });

  it("maneja null y undefined como cadena vacía", () => {
    expect(sanitizeCsvCell(null)).toBe(`""`);
    expect(sanitizeCsvCell(undefined)).toBe(`""`);
  });
});
