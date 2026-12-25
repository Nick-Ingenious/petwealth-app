/** The pill buttons on the log: types to log, filters and choices in its forms. */
export const chip = (on: boolean) =>
  `flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-[14.5px] font-semibold transition-colors ${
    on ? "border-[#0E4655] bg-[#0E4655] text-white" : "border-[#19242B]/15 bg-white text-[#19242B] hover:border-[#19242B]/35"
  }`;
