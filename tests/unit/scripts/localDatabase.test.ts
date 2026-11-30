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

  it("refuse les paramètres qui changent l'hôte réel de pg (host, hostaddr), quelle que soit leur casse", () => {
    expect(isLocalDatabaseUrl("postgres://ghanni:ghanni@localhost:5433/ghanni?host=prod.example.com")).toBe(false);
    expect(isLocalDatabaseUrl("postgres://ghanni:ghanni@localhost:5433/ghanni?HOST=prod.example.com")).toBe(false);
    expect(isLocalDatabaseUrl("postgres://ghanni:ghanni@localhost:5433/ghanni?hostaddr=10.0.0.1")).toBe(false);
    expect(isLocalDatabaseUrl("postgres://ghanni:ghanni@localhost:5433/ghanni?sslmode=disable&HostAddr=10.0.0.1")).toBe(false);
    // Les autres paramètres ne changent pas l'hôte : acceptés.
    expect(isLocalDatabaseUrl("postgres://ghanni:ghanni@localhost:5433/ghanni?sslmode=disable")).toBe(true);
  });

  it("refuse un autre schéma que postgres: ou postgresql: (socket:, http:…)", () => {
    expect(isLocalDatabaseUrl("socket://localhost/var/run/postgresql?db=ghanni")).toBe(false);
    expect(isLocalDatabaseUrl("http://localhost:5433/ghanni")).toBe(false);
    expect(isLocalDatabaseUrl("/var/run/postgresql ghanni")).toBe(false);
  });

  it("refuse une adresse entourée d'espaces ou qui contient des caractères de contrôle", () => {
    // `new URL` les retire en silence (espaces et contrôles en bord, tabulations et retours à la ligne partout) :
    // l'hôte qu'il lit pourrait alors différer de celui que pg lirait dans la chaîne brute.
    const local = "postgres://ghanni:ghanni@localhost:5433/ghanni";
    expect(isLocalDatabaseUrl(` ${local}`)).toBe(false);
    expect(isLocalDatabaseUrl(`${local}\n`)).toBe(false);
    expect(isLocalDatabaseUrl("postgres://ghanni:ghanni@local\thost:5433/ghanni")).toBe(false);
    expect(isLocalDatabaseUrl(`${local}\u0000`)).toBe(false);
    expect(isLocalDatabaseUrl(`${local}\u007F`)).toBe(false);
  });

  it("refuse une adresse vide ou illisible", () => {
    expect(isLocalDatabaseUrl("")).toBe(false);
    expect(isLocalDatabaseUrl("pas une adresse")).toBe(false);
  });
});
