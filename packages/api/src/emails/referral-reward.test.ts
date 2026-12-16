import { describe, expect, it } from "vitest";
import { referralRewardEmail } from "./referral-reward";

describe("referralRewardEmail", () => {
  const email = referralRewardEmail({
    firstName: "Nick",
    friendName: "Sam R.",
    code: "THANKS-4F7Q9X",
    shopUrl: "https://petwealth.com/discount/THANKS-4F7Q9X",
    referUrl: "https://app.petwealth.com/refer",
  });

  it("gives the code and how to use it", () => {
    expect(email.subject).toBe("Thank you! Here's $20 off your next order");
    expect(email.text).toContain("Sam R. used your code and their order is on its way.");
    expect(email.text).toContain("Your code: THANKS-4F7Q9X");
    expect(email.html).toContain("THANKS-4F7Q9X");
    expect(email.html).toContain("https://petwealth.com/discount/THANKS-4F7Q9X");
  });

  it("has no em dashes", () => {
    expect(email.html + email.text + email.subject).not.toMatch(/[–—]/);
  });
});
