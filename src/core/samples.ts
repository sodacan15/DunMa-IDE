export const SAMPLE_PROGRAM = `engine { vital: hp; initiative: spd; attack: atk; }
policy { order: priority, specific, declared; }

unit Knight {
    stat hp = 40;
    stat atk = 12;
    stat def = 5;
    stat spd = 6;
    passive Thorns on damaged limit 1 per turn {
        deal 2 to source;
    }
    ability Rally unlock when self.hp < 15 priority 2 {
        modify atk 4 to self;
    }
    ability Smash priority 1 {
        deal self.atk - target.def to target;
    }
}

unit Goblin {
    stat hp = 18;
    stat atk = 7;
    stat def = 2;
    stat spd = 8;
}

battle Skirmish {
    team A: Knight;
    team B: Goblin, Goblin;
    seed 42;
}

check Skirmish cycles;
run Skirmish;
`;

export const CINDER_BOSS_PROGRAM = `// Cinderfall - a boss encounter for the DunMa engine.
// Party A (player): Kael the Ember Knight, Lyra the Pyromancer, Sera the Ash Mender.
// Party B (rules AI): Cinder, the Ashen Tyrant, and a Cinder Wisp.
// Every fighter has two mechanics, so each turn is a small decision.
engine { vital: hp; initiative: spd; attack: atk; }
policy { order: priority, specific, declared; }

unit Kael {
    stat hp = 64;
    stat atk = 9;
    stat def = 6;
    stat spd = 5;
    // Every hit hardens his plate; at low health he patches himself once per turn.
    passive KindledGuard on damaged limit 1 per turn {
        modify def 2 to self;
    }
    passive LastStand on damaged when self.hp < 18 limit 1 per turn {
        heal 7 to self;
    }
    ability ShieldBash priority 1 {
        deal self.atk - target.def to target;
        modify def -1 to target;
    }
    ability Rally unlock when self.hp < 30 priority 2 {
        heal 5 to self;
        modify atk 3 to self;
    }
}

unit Lyra {
    stat hp = 42;
    stat atk = 14;
    stat def = 2;
    stat spd = 7;
    // Retaliation burns the attacker; pain also stokes her damage.
    passive Backdraft on damaged limit 1 per turn {
        deal 3 to source;
    }
    passive Overheat on damaged limit 1 per turn {
        modify atk 2 to self;
    }
    ability Fireball priority 1 {
        deal self.atk + 2 to target;
    }
    ability Combustion unlock when target.hp < 16 priority 3 {
        deal self.atk + 5 to target;
    }
}

unit Sera {
    stat hp = 50;
    stat atk = 6;
    stat def = 3;
    stat spd = 6;
    // Her own healing echoes back as extra restoration.
    passive Fervor on healed limit 1 per turn {
        heal 2 to source;
    }
    passive Resolve on damaged when self.hp < 20 limit 1 per turn {
        heal 4 to self;
    }
    ability Mend priority 1 {
        heal 6 to self;
    }
    ability Blessing unlock when self.hp < 32 priority 2 {
        heal 4 to self;
        modify def 3 to self;
    }
}

unit Cinder {
    stat hp = 120;
    stat atk = 13;
    stat def = 4;
    stat spd = 4;
    // The Tyrant knits embers back together, burns attackers and grows angrier.
    passive EmberRegrowth on damaged limit 1 per turn {
        heal 3 to self;
    }
    passive MoltenRetort on damaged limit 1 per turn {
        deal 3 to source;
    }
    passive AshenFury on damaged when self.hp < 60 limit 1 per turn {
        modify atk 4 to self;
    }
    ability CinderLash priority 1 {
        deal self.atk to target;
    }
    ability Ashfall unlock when self.hp < 45 priority 3 {
        deal self.atk + 4 to target;
        modify def -2 to target;
    }
    ability Cinderstorm unlock when self.hp < 30 priority 4 {
        deal self.atk + 6 to target;
        heal 4 to self;
    }
}

unit Wisp {
    stat hp = 26;
    stat atk = 8;
    stat def = 1;
    stat spd = 9;
    // The wisp sears whoever strikes it and bursts when it finally dies.
    passive Sear on damaged limit 2 per turn {
        deal 2 to source;
    }
    passive EmberBurst on defeated {
        deal 5 to source;
    }
    ability Scorch priority 1 {
        deal self.atk - target.def to target;
    }
}

battle Cinderfall {
    team A: Kael, Lyra, Sera;
    team B: Cinder, Wisp;
    seed 7;
}

run Cinderfall;
`;

export const ASHEN_CRUCIBLE_PROGRAM = `// Ashen Crucible - a big boss that brands the party with searing embers.
// Party A is three healers, each surviving the burn a different way.
//
// Damage over time: Pyraxis' EmberCrown brands whoever strikes him, and a
// branded healer takes burn damage whenever their kit ticks (heal or hit).
// Once wounded, Pyraxis unleashes AshNova - an AoE that hits every living
// enemy and feeds on the burn it stacks.
engine { vital: hp; initiative: spd; attack: atk; }
policy { order: priority, specific, declared; }

unit Pyraxis {
    stat hp = 230;
    stat atk = 11;
    stat def = 5;
    stat spd = 6;
    stat burn = 0;
    // The Tyrant's embers cling to attackers, and he mends as he is struck.
    passive EmberCrown on damaged limit 1 per turn {
        modify burn 1 to source;
    }
    passive MoltenHeart on damaged limit 1 per turn {
        heal 3 to self;
    }
    passive AshenFury on damaged when self.hp < 120 limit 1 per turn {
        modify atk 3 to self;
    }
    passive WrathOfAsh on damaged when self.hp < 80 limit 1 per turn {
        deal 6 to source;
    }
    // Every strike feeds the brand, and the brand feeds the strike.
    ability Sear priority 1 {
        deal self.atk to target;
        modify burn 1 to target;
    }
    // AoE: hits every living enemy; the damage grows with each one's burn.
    ability AshNova unlock when self.hp < 150 priority 2 {
        deal self.atk + target.burn to [enemies];
        modify burn 1 to [enemies];
    }
    ability Pyre unlock when self.hp < 110 priority 3 {
        deal self.atk + target.burn + 2 to target;
        modify burn 1 to target;
    }
    ability Cataclysm unlock when self.hp < 60 priority 4 {
        deal self.atk + target.burn + 5 to target;
        modify burn 2 to target;
    }
}

unit Mavra {
    stat hp = 50;
    stat atk = 10;
    stat def = 2;
    stat spd = 7;
    stat burn = 0;
    stat charge = 0;
    // Pain and embers stoke her charge; every point of harm becomes fuel.
    passive Overflow on damaged limit 1 per turn {
        modify charge 2 to self;
    }
    passive Smolder on damaged when self.burn > 0 limit 1 per turn {
        deal self.burn to self;
        modify charge 1 to self;
    }
    // The more force she channels, the bigger the mending she releases.
    passive EmberSurge on damaged when self.charge >= 8 limit 1 per turn {
        heal self.charge to self;
        modify charge -4 to self;
    }
    ability SiphonLash priority 1 {
        deal self.atk + self.charge * 2 to target;
        modify charge 2 to self;
    }
}

unit Ione {
    stat hp = 42;
    stat atk = 6;
    stat def = 3;
    stat spd = 6;
    stat burn = 0;
    stat grace = 0;
    // Healing that reaches her echoes back as a blessing on its source.
    passive Resonance on healed limit 1 per turn {
        modify grace 2 to self;
        modify atk 1 to source;
        heal 1 to source;
    }
    passive Purge on healed when self.burn > 0 limit 1 per turn {
        deal self.burn to self;
        modify grace 1 to self;
    }
    // Group heal: every living ally mends, so the AoE can be answered.
    ability Benediction priority 1 {
        heal 5 to [allies];
    }
    ability Sanctum unlock when self.grace >= 6 priority 2 {
        heal 6 to self;
        modify def 2 to self;
        modify grace -4 to self;
    }
}

unit Vess {
    stat hp = 52;
    stat atk = 8;
    stat def = 4;
    stat spd = 8;
    stat burn = 0;
    // Her hide hardens, and shedding the burn reshapes her.
    passive SkinShift on damaged limit 1 per turn {
        modify def 1 to self;
    }
    passive Carapace on damaged limit 1 per turn {
        heal self.def to self;
    }
    passive Shed on healed when self.burn > 0 limit 1 per turn {
        deal self.burn to self;
        heal 2 to self;
    }
    // HP thresholds swap her moveset, chameleon-style.
    ability VenomSpit priority 1 {
        deal self.atk + 3 to target;
        modify burn 2 to target;
    }
    ability Molt unlock when self.hp < 24 priority 2 {
        heal 6 to self;
        modify def 3 to self;
    }
    ability LastResort unlock when self.hp < 12 priority 3 {
        deal self.atk + 8 to target;
        heal 4 to self;
    }
}

battle AshenCrucible {
    team A: Mavra, Ione, Vess;
    team B: Pyraxis;
    seed 77;
}

run AshenCrucible;
`;

export const CYCLE_DEMO_PROGRAM = `engine { vital: hp; initiative: spd; attack: atk; }

unit Knight {
  stat hp = 40;
  stat atk = 12;
  stat spd = 6;
  passive Thorns on damaged { deal 2 to source; }
  passive Mend on damaged { heal 2 to self; }
}

battle Duel {
  team A: Knight;
  team B: Knight;
  seed 42;
}

check Duel cycles;
run Duel;
`;
