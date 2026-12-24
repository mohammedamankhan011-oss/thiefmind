import { describe, expect, test } from "vitest";
import { CONFIG } from "../src/config.js";
import { LINKS, isLinkOpen, refreshExposure, thiefMoveCost, type LinkId } from "../src/graph.js";
import type { Settings, Statuses } from "../src/types.js";
import { life, risky } from "./helpers.js";

const link = (id: LinkId) => LINKS.find((l) => l.id === id)!;
const open = (id: LinkId, statuses: Statuses, settings: Settings) => isLinkOpen(link(id), statuses, settings);

test("every link has exactly one config entry", () => {
  expect(LINKS.map((l) => l.id).sort()).toEqual(Object.keys(CONFIG.thief).sort());
});

describe("links", () => {
  test("main email can reset the social account only once it is taken", () => {
    expect(open("mainEmail>social", life(), risky())).toBe(false);
    expect(open("mainEmail>social", life({ mainEmail: "taken" }), risky())).toBe(true);
  });

  test("a locked item cannot be attacked", () => {
    expect(open("mainEmail>social", life({ mainEmail: "taken", social: "locked" }), risky())).toBe(false);
  });

  test("exposure follows the links and goes away when they close", () => {
    const exposed = refreshExposure(life({ mainEmail: "taken" }), risky());
    expect(exposed.social).toBe("exposed");
    expect(refreshExposure({ ...exposed, mainEmail: "locked" }, risky()).social).toBe("safe");
  });
});

describe("settings", () => {
  test("a SIM PIN stops the SIM being used in another phone", () => {
    expect(open("phone>sim:moved", life(), risky())).toBe(true);
    expect(open("phone>sim:moved", life(), risky({ simPinOn: true }))).toBe(false);
  });

  test("locking the phone does not protect a SIM that has no PIN", () => {
    expect(open("phone>sim:moved", life({ phone: "locked" }), risky())).toBe(true);
  });

  test("hidden previews, app codes, a phone lock or a blocked SIM each stop the preview move", () => {
    const id = "phone>mainEmail:preview";
    expect(open(id, life(), risky())).toBe(true);
    expect(open(id, life(), risky({ previewsHidden: true }))).toBe(false);
    expect(open(id, life(), risky({ codesBy: "app" }))).toBe(false);
    expect(open(id, life({ phone: "locked" }), risky())).toBe(false);
    expect(open(id, life({ sim: "locked" }), risky())).toBe(false);
  });

  test("codes by app make a taken SIM useless for resets", () => {
    expect(open("sim>mainEmail", life({ sim: "taken" }), risky())).toBe(true);
    expect(open("sim>mainEmail", life({ sim: "taken" }), risky({ codesBy: "app" }))).toBe(false);
  });

  test("theft protection adds the official 60 minute delay", () => {
    const normal = thiefMoveCost(link("phone>cloudPhotos"), risky());
    const guarded = thiefMoveCost(link("phone>cloudPhotos"), risky({ theftProtectionOn: true }));
    expect(guarded.minutes - normal.minutes).toBe(60);
  });

  test("theft protection makes saved passwords harder to open", () => {
    const id = "phone>passwordManager";
    expect(thiefMoveCost(link(id), risky({ theftProtectionOn: true })).chance).toBeLessThan(
      thiefMoveCost(link(id), risky()).chance,
    );
  });

  test("the extra bank lock makes every bank move harder, and nothing else", () => {
    for (const l of LINKS) {
      const before = thiefMoveCost(l, risky()).chance;
      const after = thiefMoveCost(l, risky({ bankExtraLock: true })).chance;
      if (l.to === "bank") expect(after).toBeLessThan(before);
      else expect(after).toBe(before);
    }
  });
});
