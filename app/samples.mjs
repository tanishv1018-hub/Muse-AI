export const starters = [
  [
    "Alpine glow",
    "Illustrate a snow-capped alpine peak above a pine forest at dawn. Vintage travel print.",
  ],
  [
    "Solar tide",
    "Create a screen print of a golden sun setting over rolling ocean waves.",
  ],
  [
    "Dune study",
    "Create an editorial poster of sweeping desert dunes under a pale sun.",
  ],
];
export function sample(prompt, prior) {
  const index = prior
    ? Number(prior.url[1])
    : /sea|ocean|wave/i.test(prompt)
      ? 1
      : /sand|dune|desert/i.test(prompt)
        ? 2
        : 0;
  return {
    phase: "finished",
    status: "completed",
    text: prior
      ? "Sample color variation • simulated edit"
      : "Sample artwork • no AI request sent",
    media: [
      {
        url:
          "/" +
          index +
          (prior && !/warm|original/i.test(prompt) ? "b" : "") +
          ".svg",
      },
    ],
  };
}
