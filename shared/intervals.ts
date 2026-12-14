// Shared by the form and API so custom values use the same limits.
export const intervalRules = {
 reflection_days: {min:1,max:365,presets:[7,14,30,90,180,365]},
 checkin_days: {min:1,max:90,presets:[1,7,14,30,60,90]},
 inactivity_days: {min:2,max:730,presets:[30,60,90,180,365,730]},
 grace_days: {min:2,max:30,presets:[2,3,7,14,30]},
};
export type IntervalKey = keyof typeof intervalRules;
