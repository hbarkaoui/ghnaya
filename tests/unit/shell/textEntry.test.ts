import { describe, expect, it } from "vitest";
import { isTextEntry } from "@/components/shell/textEntry";

describe("isTextEntry", () => {
  it("reconnaît les champs qui ouvrent le clavier", () => {
    expect(isTextEntry({ tagName: "INPUT", type: "search" })).toBe(true);
    expect(isTextEntry({ tagName: "INPUT", type: "email" })).toBe(true);
    expect(isTextEntry({ tagName: "INPUT", type: "text" })).toBe(true);
    expect(isTextEntry({ tagName: "INPUT" })).toBe(true);
    expect(isTextEntry({ tagName: "TEXTAREA" })).toBe(true);
    expect(isTextEntry({ tagName: "DIV", isContentEditable: true })).toBe(true);
  });

  it("ignore les contrôles sans clavier et les champs en lecture seule", () => {
    expect(isTextEntry({ tagName: "INPUT", type: "checkbox" })).toBe(false);
    expect(isTextEntry({ tagName: "INPUT", type: "submit" })).toBe(false);
    expect(isTextEntry({ tagName: "INPUT", type: "text", readOnly: true })).toBe(false);
    expect(isTextEntry({ tagName: "BUTTON" })).toBe(false);
    expect(isTextEntry({ tagName: "A" })).toBe(false);
    expect(isTextEntry(null)).toBe(false);
  });
});
