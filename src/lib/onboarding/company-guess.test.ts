import { describe, expect, it } from "vitest";
import { guessCompany } from "./company-guess";

describe("company guess", () => {
  it("reads the company off a work domain", () => {
    expect(guessCompany("brightline.io")).toEqual({ name: "Brightline", website: "brightline.io" });
    expect(guessCompany("north-wind.com")).toEqual({ name: "North Wind", website: "north-wind.com" });
  });
  it("drops subdomains and handles country domains", () => {
    expect(guessCompany("mail.acme.com").website).toBe("acme.com");
    expect(guessCompany("mail.acme.co.uk")).toEqual({ name: "Acme", website: "acme.co.uk" });
    expect(guessCompany("co.uk").website).toBe("co.uk");
  });
  it("guesses nothing for a personal address", () => {
    expect(guessCompany(null)).toEqual({ name: "", website: "" });
  });
});
