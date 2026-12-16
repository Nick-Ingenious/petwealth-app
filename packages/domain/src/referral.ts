/**
 * Refer a friend: the rules and the words, shared by the app, the web and the server.
 * The friend gets 20% off their first order (kits or a membership's first year); once that order
 * ships, the referrer gets a single-use $20 code.
 */
import { dollars } from "./membership";

export const REFERRAL_FRIEND_PERCENT = 20;
export const REFERRAL_REWARD_CENTS = 2000;

export const REFERRAL_HEADLINE = `Give ${REFERRAL_FRIEND_PERCENT}%, get ${dollars(REFERRAL_REWARD_CENTS)}`;

/** No 0/O or 1/I, so a code read aloud or typed from a screenshot still works. */
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomChars(n: number, random: () => number): string {
  let out = "";
  for (let i = 0; i < n; i++) out += ALPHABET[Math.floor(random() * ALPHABET.length)];
  return out;
}

/** The friendly part of a code: a name in capitals, letters only, at most 10 long ("BISCUIT"). */
export function referralCodeStem(name: string | null | undefined): string {
  const letters = (name ?? "")
    .normalize("NFKD")
    .replace(/[^A-Za-z]/g, "")
    .toUpperCase()
    .slice(0, 10);
  return letters.length >= 2 ? letters : "PETWEALTH";
}

/** "BISCUIT-7K2": the customer's sharable code. */
export function makeReferralCode(name: string | null | undefined, random: () => number = Math.random): string {
  return `${referralCodeStem(name)}-${randomChars(3, random)}`;
}

/** "THANKS-4F7Q9X": a referrer's single-use reward. */
export function makeReferralRewardCode(random: () => number = Math.random): string {
  return `THANKS-${randomChars(6, random)}`;
}

/** Shopify's shareable discount link: opens the store with the code already applied. */
export function referralLink(storefrontUrl: string, code: string): string {
  return `${storefrontUrl.replace(/\/+$/, "")}/discount/${encodeURIComponent(code)}`;
}

/** What "Share" sends. */
export function referralShareMessage(code: string, link: string): string {
  return `I use Petwealth for at-home health tests for my pets. Here's ${REFERRAL_FRIEND_PERCENT}% off your first order with my code ${code}: ${link}`;
}

export const REFERRAL_HOW_IT_WORKS = `Your friend gets ${REFERRAL_FRIEND_PERCENT}% off their first order, kits or a membership. Once their order ships, you get ${dollars(REFERRAL_REWARD_CENTS)} off your next order.`;

export type ReferralStatus = "joined" | "earned" | "rewarded" | "void";

/** How a friend's referral reads in the list. Void ones aren't shown. */
export const REFERRAL_STATUS_LABEL: Record<Exclude<ReferralStatus, "void">, string> = {
  joined: "Ordered",
  earned: "Reward on its way",
  rewarded: "Reward earned",
};

/** "Sam R." from what we know of the friend, or "A friend". */
export function referralFriendName(firstName: string | null | undefined, lastName: string | null | undefined): string {
  const first = firstName?.trim();
  if (!first) return "A friend";
  const initial = lastName?.trim()?.[0];
  return initial ? `${first} ${initial.toUpperCase()}.` : first;
}
