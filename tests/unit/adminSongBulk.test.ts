// Dashboard d'admin, lot 2 : lecture du formulaire des actions en lot (spec 2026-12-04 § 5.4).
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { BULK_MAX, parseBulk } from "@/lib/admin/songBulk";
import { NOTE_MAX } from "@/lib/moderation/review";

const ID = "3f2b8c1e-9a4d-4e6f-8b2a-1c5d7e9f0a3b";
const ids = (count: number) => Array.from({ length: count }, () => randomUUID());

function form(songIds: string[], fields: Record<string, string> = {}): FormData {
  const data = new FormData();
  for (const id of songIds) data.append("id", id);
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

const refused = (error: string) => ({ ok: false, error });

describe("parseBulk", () => {
  it("lit chaque action", () => {
    expect(parseBulk(form([ID], { bulk: "dialect", dialect: "eg" }))).toEqual({
      ok: true,
      input: { action: "dialect", ids: [ID], dialect: "eg" },
    });
    expect(parseBulk(form([ID], { bulk: "remove", reason: "\nDroits.  \r\n" }))).toEqual({
      ok: true,
      input: { action: "remove", ids: [ID], reason: "Droits." },
    });
    // Les champs d'une autre action sont ignorés.
    expect(parseBulk(form([ID], { bulk: "restore", reason: "x", dialect: "eg" }))).toEqual({
      ok: true,
      input: { action: "restore", ids: [ID] },
    });
  });

  it(`accepte ${BULK_MAX} chansons et en refuse une de plus`, () => {
    expect(BULK_MAX).toBe(50);
    expect(parseBulk(form(ids(50), { bulk: "restore" }))).toMatchObject({ ok: true });
    expect(parseBulk(form(ids(51), { bulk: "restore" }))).toEqual(refused("tooMany"));
  });

  it("ne compte qu'une fois un identifiant répété", () => {
    const fifty = ids(50);
    expect(parseBulk(form([...fifty, fifty[0].toUpperCase(), fifty[1]], { bulk: "restore" }))).toEqual({
      ok: true,
      input: { action: "restore", ids: fifty },
    });
  });

  it("écarte ce qui n'est pas un identifiant", () => {
    expect(parseBulk(form(["", "pas-un-uuid", ID], { bulk: "restore" }))).toMatchObject({ input: { ids: [ID] } });
    const data = form([], { bulk: "restore" });
    data.append("id", new Blob([ID]), "id.txt");
    expect(parseBulk(data)).toEqual(refused("nothing"));
    expect(parseBulk(form(["pas-un-uuid"], { bulk: "restore" }))).toEqual(refused("nothing"));
    expect(parseBulk(form([]))).toEqual(refused("nothing"));
  });

  it("refuse une action absente ou inconnue", () => {
    expect(parseBulk(form([ID]))).toEqual(refused("actionRequired"));
    expect(parseBulk(form([ID], { bulk: "delete" }))).toEqual(refused("actionRequired"));
  });

  it("refuse un dialecte absent ou inconnu", () => {
    expect(parseBulk(form([ID], { bulk: "dialect" }))).toEqual(refused("dialectRequired"));
    expect(parseBulk(form([ID], { bulk: "dialect", dialect: "klingon" }))).toEqual(refused("dialectRequired"));
  });

  it("refuse un retrait sans motif, ou au motif trop long", () => {
    expect(parseBulk(form([ID], { bulk: "remove" }))).toEqual(refused("reasonRequired"));
    expect(parseBulk(form([ID], { bulk: "remove", reason: " \r\n \n" }))).toEqual(refused("reasonRequired"));
    expect(parseBulk(form([ID], { bulk: "remove", reason: "x".repeat(NOTE_MAX) }))).toMatchObject({ ok: true });
    expect(parseBulk(form([ID], { bulk: "remove", reason: "x".repeat(NOTE_MAX + 1) }))).toEqual(refused("reasonTooLong"));
  });
});
