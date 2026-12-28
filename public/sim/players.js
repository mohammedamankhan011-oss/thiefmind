import { CONFIG } from "./config.js";
/** Picks the move with the best importance x chance for each minute spent. */
export const simpleThief = {
    name: "simple thief",
    choose(options) {
        const score = (o) => (CONFIG.importance[o.target].value * o.chance) / o.minutes;
        return options.reduce((best, o) => (score(o) > score(best) ? o : best));
    },
};
export const randomGuardian = {
    name: "random",
    choose: (options, rng) => options[Math.floor(rng() * options.length)],
};
/** Cut off the thief's tools first, then protect money, then everything else. */
export const CHECKLIST = [
    "phone",
    "sim",
    "mainEmail",
    "bank",
    "paymentApp",
    "passwordManager",
    "cloudPhotos",
    "social",
    "chats",
];
/** Goes down a whole list once, then returns to anything that failed. */
export const listGuardian = (order, name) => ({
    name,
    choose: (options) => [...options].sort((a, b) => a.attempts - b.attempts || order.indexOf(a.target) - order.indexOf(b.target))[0],
});
export const checklistGuardian = listGuardian(CHECKLIST, "checklist");
