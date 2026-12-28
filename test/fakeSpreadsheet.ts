import { vi } from "vitest";

export class FakeSheet {
  constructor(
    private readonly name: string,
    readonly cells: unknown[][],
  ) {}

  getName(): string {
    return this.name;
  }

  getLastRow(): number {
    return this.cells.length;
  }

  getLastColumn(): number {
    return Math.max(0, ...this.cells.map((row) => row.length));
  }

  getDataRange() {
    return this.getRange(1, 1, this.getLastRow(), this.getLastColumn());
  }

  getRange(row: number, column: number, rows = 1, columns = 1) {
    const getValues = () =>
      Array.from({ length: rows }, (_, r) =>
        Array.from({ length: columns }, (_, c) => this.cells[row - 1 + r]?.[column - 1 + c] ?? ""),
      );
    const setValues = (values: unknown[][]) => {
      values.forEach((line, r) => {
        line.forEach((value, c) => {
          while (this.cells.length < row + r) this.cells.push([]);
          const cells = this.cells[row - 1 + r];
          if (cells) cells[column - 1 + c] = value;
        });
      });
    };
    return {
      getValues,
      getValue: () => getValues()[0]?.[0],
      setValues,
      setValue: (value: unknown) => setValues([[value]]),
    };
  }
}

export function useFakeSpreadsheet(sheets: FakeSheet[]): void {
  vi.stubGlobal("SpreadsheetApp", {
    getActiveSpreadsheet: () => ({
      getSheets: () => [...sheets],
      getSheetByName: (name: string) => sheets.find((s) => s.getName() === name) ?? null,
      deleteSheet: (sheet: FakeSheet) => sheets.splice(sheets.indexOf(sheet), 1),
    }),
  });
}
