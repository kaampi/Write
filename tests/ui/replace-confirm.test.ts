import { describe, expect, it } from "vitest";
import { replaceConfirmMessage } from "../../src/ui/bookStore/helpers";
import { en } from "../../src/ui/i18n/en";
import { sv } from "../../src/ui/i18n/sv";
import { nb } from "../../src/ui/i18n/nb";

describe("replaceConfirmMessage", () => {
  it("asks the plain question for a manuscript that is not shared", () => {
    expect(replaceConfirmMessage(en.home, "Night Keys", [])).toBe(
      "Replace “Night Keys” with this backup? Anything written since that backup will be lost."
    );
  });

  it("says who else is affected when the manuscript is shared, naming each app", () => {
    const message = replaceConfirmMessage(en.home, "Night Keys", ["comic", "sandbox"]);
    expect(message).toContain("“Night Keys” is shared with kaampi Comic, kaampi Explore");
    expect(message).toContain("the restored version will be sent to them");
    expect(message).not.toContain("{");
  });

  it("is written in every language, with the title and the readers filled in", () => {
    for (const messages of [en, sv, nb]) {
      const message = replaceConfirmMessage(messages.home, "Nattnycklar", ["sandbox"]);
      expect(message).toContain("Nattnycklar");
      expect(message).toContain("kaampi Explore");
      expect(message).not.toMatch(/\{(title|readers)\}/);
      expect(message).not.toBe(replaceConfirmMessage(messages.home, "Nattnycklar", []));
    }
  });
});
