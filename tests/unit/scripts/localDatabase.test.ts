import { describe, expect, it } from "vitest";
import { isLocalDatabaseUrl } from "../../../scripts/scene/localDatabase";

describe("isLocalDatabaseUrl (scripts de revue Scène)", () => {
  it("accepte une base sur localhost, 127.0.0.1 ou ::1", () => {
    expect(isLocalDatabaseUrl("postgres://ghanni:ghanni@localhost:5433/ghanni_test_plan6")).toBe(true);
    expect(isLocalDatabaseUrl("postgres://ghanni:ghanni@127.0.0.1:5433/ghanni")).toBe(true);
    expect(isLocalDatabaseUrl("postgres://ghanni:ghanni@[::1]:5433/ghanni")).toBe(true);
    expect(isLocalDatabaseUrl("postgresql://u@LOCALHOST/db")).toBe(true);
  });

  it("refuse une base distante, même si « @localhost/ » apparaît ailleurs dans l'adresse", () => {
    expect(isLocalDatabaseUrl("postgres://a:b@prod.example.com/db?x=@localhost/")).toBe(false);
    expect(isLocalDatabaseUrl("postgres://a:b@localhost.example.com:5432/db")).toBe(false);
    expect(isLocalDatabaseUrl("postgres://a:b@db.neon.tech/db")).toBe(false);
  });

  it("refuse une adresse vide ou illisible", () => {
    expect(isLocalDatabaseUrl("")).toBe(false);
    expect(isLocalDatabaseUrl("pas une adresse")).toBe(false);
  });
});
