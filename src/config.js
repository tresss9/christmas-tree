// Global scene constants and the animation timeline (seconds).

export const TREE = {
  H: 7.0,        // height of the foliage tip
  BASE: 0.55,    // lowest whorl of branches
  RMAX: 2.75,    // radius of the lowest branches
};

export const STAR_Y = TREE.H + 0.5;

export const T = {
  SEED_IN: 0.3,        // glowing seed appears
  SEED_DOWN: 1.5,      // seed sinks to the ground
  GROW0: 2.6,          // tree starts growing
  GROW_DUR: 9.0,       // time for the growth front to reach the top
  LIGHTS: 11.6,        // Christmas lights switch on (spiral, bottom -> top)
  LIGHTS_DUR: 6.0,
  GARLAND: 15.4,
  GARLAND_DUR: 5.0,
  ORNAMENTS: 16.0,
  ORNAMENTS_DUR: 5.5,
  RIBBON: 17.0,
  RIBBON_DUR: 4.5,
  BOWS: 19.5,
  GIFTS: 19.0,
  STAR: 21.8,
  STAR_DUR: 2.2,
  SNOW: 23.8,
  SPARKLE: 24.6,
  BRANCH_SNOW: 25.0,
  ORBIT: 12.5,
};

export const LIGHT_COLORS = ['#ff2424', '#2a66ff', '#1fff5e', '#b23bff', '#ffcf14', '#ffd29a'];
export const ORNAMENT_COLORS = ['#a30b18', '#c99a3e', '#cdd3da', '#1a46c2', '#5f1fab'];
