// Game plans you keep under a name. They are the same list everywhere: matches,
// leagues, cups and careers; those for the cage are apart, since it has positions of its own.
import { cleanPlan } from './net/wire.js';

const KEY = 'fg19.plans.v1', MOST = 30;
let all = [];
const named = (s) => String(s ?? '').replace(/[<>"&`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);
try {
  const kept = JSON.parse(localStorage.getItem(KEY));
  if (Array.isArray(kept)) all = kept.filter((p) => named(p?.name)).slice(0, MOST).map((p) => ({ name: named(p.name), cage: !!p.cage, plan: ofPlan(p.plan, !!p.cage) }));
} catch { /* none kept */ }
/** What goes with a name: not who takes the set pieces, every team has its own players. */
function ofPlan(plan, cage) {
  const { formation, shape, cageShape, ...rest } = cleanPlan(plan);
  delete rest.takers;
  return cage ? { ...rest, cageShape: cageShape || null } : { ...rest, ...(formation && { formation }), shape: shape || null };
}
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(all)); return true; } catch { return false; } };
const at = (name, cage) => all.findIndex((p) => p.cage === cage && p.name.toLowerCase() === named(name).toLowerCase());

export const plansFor = (cage) => all.filter((p) => p.cage === cage).map((p) => p.name);
/** The plan with that name, a copy. */
export const planCalled = (name, cage) => { const p = all[at(name, cage)]; return p ? structuredClone(p.plan) : null; };
/** Keep a plan; the same name again replaces it. Returns what to tell you, and the name if it worked. */
export function savePlan(name, plan, cage) {
  const as = named(name), i = at(as, cage);
  if (!as) return { text: 'Type a name first.' };
  if (i < 0 && all.length >= MOST) return { text: `You can keep ${MOST}. Delete one first.` };
  if (i < 0) all.push({ name: as, cage, plan: ofPlan(plan, cage) }); else all[i].plan = ofPlan(plan, cage);
  return keep() ? { text: `Saved as ${i < 0 ? as : all[i].name}.`, name: i < 0 ? as : all[i].name } : { text: 'It could not be saved: this browser has no room.' };
}
export function dropPlan(name, cage) { const i = at(name, cage); if (i >= 0) { all.splice(i, 1); keep(); } }
