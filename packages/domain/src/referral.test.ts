import { describe, expect, it } from "vitest";
import {
  REFERRAL_HEADLINE,
  REFERRAL_HOW_IT_WORKS,
  makeReferralCode,
  makeReferralRewardCode,
  referralCodeStem,
  referralFriendName,
  referralLink,
  referralShareMessage,
} from "./referral";

const fixed = (v: number) => () => v;

describe("referral codes", () => {
  it("builds a readable code from a name", () => {
    expect(referralCodeStem("Biscuit")).toBe("BISCUIT");
    expect(referralCodeStem("Zoë-Mae O'Brien")).toBe("ZOEMAEOBRI");
    expect(referralCodeStem("7")).toBe("PETWEALTH");
    expect(referralCodeStem(null)).toBe("PETWEALTH");
    expect(makeReferralCode("Biscuit", fixed(0))).toBe("BISCUIT-AAA");
    expect(makeReferralCode("Biscuit")).toMatch(/^BISCUIT-[A-HJ-NP-Z2-9]{3}$/);
    expect(makeReferralRewardCode()).toMatch(/^THANKS-[A-HJ-NP-Z2-9]{6}$/);
  });

  it("links to the store with the code applied", () => {
    expect(referralLink("https://petwealth.com/", "BISCUIT-7K2")).toBe("https://petwealth.com/discount/BISCUIT-7K2");
    expect(referralShareMessage("BISCUIT-7K2", "https://petwealth.com/discount/BISCUIT-7K2")).toBe(
      "I use Petwealth for at-home health tests for my pets. Here's 20% off your first order with my code BISCUIT-7K2: https://petwealth.com/discount/BISCUIT-7K2",
    );
  });

  it("names friends briefly", () => {
    expect(referralFriendName("Sam", "rivera")).toBe("Sam R.");
    expect(referralFriendName("Sam", null)).toBe("Sam");
    expect(referralFriendName(" ", "Rivera")).toBe("A friend");
  });

  it("says give 20%, get $20, with no em dashes", () => {
    expect(REFERRAL_HEADLINE).toBe("Give 20%, get $20");
    expect(REFERRAL_HEADLINE + REFERRAL_HOW_IT_WORKS).not.toMatch(/[–—]/);
  });
});
