/* ==========================================================================
   Emberfall · Cinder Court
   Interface engine + scenario handler.

   DunMa owns the rules: units, stats, abilities, passives, unlocks, targeting,
   damage and healing. PlayEngine (compiled from src/play-engine.ts, adapted
   from DunMa's own Simulated Play resolver) resolves one chosen action at a
   time. This file only draws the court, offers choices, and animates events.
   ========================================================================== */

(() => {
  "use strict";

  const DunMa = window.DunMa;
  const PlayEngine = window.PlayEngine;
  const SOURCE = window.DUNMA_SOURCE;
  const $ = (selector, root = document) => root.querySelector(selector);
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function makeRng(seed) {
    let state = (seed >>> 0) || 0x9e3779b9;
    return () => {
      state = (state + 0x6d2b79f5) | 0;
      let value = state;
      value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[character]));
  }

  /* ---------------------------------------------------------------- sprites */

  function face(eye, mouth = "neutral") {
    return `
      <g class="face">
        <ellipse cx="54" cy="64" rx="5" ry="2.4" fill="#e58d9b" opacity=".4"/>
        <ellipse cx="86" cy="64" rx="5" ry="2.4" fill="#e58d9b" opacity=".4"/>
        <ellipse cx="60" cy="57" rx="4.4" ry="5.2" fill="#141014"/>
        <ellipse cx="80" cy="57" rx="4.4" ry="5.2" fill="#141014"/>
        <ellipse cx="60" cy="57" rx="2.6" ry="3.4" fill="${eye}"/>
        <ellipse cx="80" cy="57" rx="2.6" ry="3.4" fill="${eye}"/>
        <circle cx="61" cy="55.5" r=".9" fill="#fff"/>
        <circle cx="81" cy="55.5" r=".9" fill="#fff"/>
        ${mouth === "smile"
          ? `<path d="M66 68 q4 3 8 0" fill="none" stroke="#5a2a31" stroke-width="1.6" stroke-linecap="round"/>`
          : mouth === "grin"
            ? `<path d="M63 66 q7 6 14 0" fill="#2a0b10" stroke="#f3efe4" stroke-width="1.1"/>`
            : `<path d="M67 69 q3 2 6 0" fill="none" stroke="#5a2a31" stroke-width="1.4" stroke-linecap="round"/>`}
      </g>`;
  }

  function humanoid(options) {
    const id = options.id;
    return `
      <svg viewBox="0 0 140 180" aria-hidden="true">
        <defs>
          <linearGradient id="${id}Cloak" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="${options.cloak[0]}"/>
            <stop offset="1" stop-color="${options.cloak[1]}"/>
          </linearGradient>
          <radialGradient id="${id}Glow">
            <stop offset="0" stop-color="#fff"/>
            <stop offset=".4" stop-color="${options.eye}"/>
            <stop offset="1" stop-color="${options.eye}" stop-opacity="0"/>
          </radialGradient>
          <linearGradient id="${id}Skin" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="${options.skin}"/>
            <stop offset="1" stop-color="${options.skinShade}"/>
          </linearGradient>
        </defs>

        <ellipse cx="70" cy="171" rx="42" ry="7" fill="#000" opacity=".55"/>
        <ellipse cx="70" cy="126" rx="48" ry="36" fill="url(#${id}Glow)" opacity=".1"/>
        ${options.backHair || ""}

        <g class="legs">
          <path d="M58 120 L52 158 L64 160 L68 122 Z" fill="${options.legs}"/>
          <path d="M82 120 L88 158 L76 160 L72 122 Z" fill="${options.legs}"/>
          <path d="M47 155 h18 l2 8 H46 Z" fill="#0b0c0e"/>
          <path d="M75 155 h18 l-1 8 H74 Z" fill="#0b0c0e"/>
        </g>

        <path d="M50 102 Q70 96 90 102 L100 140 Q70 152 40 140 Z"
              fill="url(#${id}Cloak)" stroke="${options.trim}" stroke-width="1.2"/>
        <path d="M44 134 Q70 146 96 134" fill="none" stroke="#000" stroke-width="2" opacity=".28"/>
        <path d="M56 76 Q70 70 84 76 L90 110 Q70 118 50 110 Z"
              fill="${options.top}" stroke="${options.trim}" stroke-width="1"/>
        <path d="M62 76 L70 90 L78 76" fill="none" stroke="${options.trim}" stroke-width="2"/>
        <path d="M58 104 Q70 111 82 104 M61 126 Q70 131 79 126" fill="none" stroke="${options.trim}" stroke-width=".7" opacity=".35"/>

        <path d="M55 82 Q42 98 40 116" fill="none" stroke="url(#${id}Skin)" stroke-width="7.5" stroke-linecap="round"/>
        <path d="M85 82 Q98 98 100 116" fill="none" stroke="url(#${id}Skin)" stroke-width="7.5" stroke-linecap="round"/>
        <circle cx="40" cy="118" r="4.4" fill="${options.skin}"/>
        <circle cx="100" cy="118" r="4.4" fill="${options.skin}"/>

        <ellipse cx="70" cy="54" rx="22" ry="23" fill="url(#${id}Skin)"/>
        <ellipse cx="70" cy="60" rx="19" ry="15" fill="${options.skinShade}" opacity=".25"/>
        <path d="M52 40 Q60 30 70 30 Q80 30 88 40" fill="none" stroke="#fff" stroke-width="1" opacity=".22"/>
        ${options.face || ""}
        ${options.frontHair || ""}
        ${options.extras || ""}
        ${options.weapon || ""}
        <g fill="${options.eye}" opacity=".45">
          <circle cx="24" cy="140" r="1.4"/><circle cx="116" cy="112" r="1.1"/><circle cx="30" cy="96" r=".8"/><circle cx="112" cy="146" r=".9"/>
        </g>
      </svg>`;
  }

  const SPRITES = {};

  SPRITES.Kaelen = `
    <svg viewBox="0 0 170 200" aria-hidden="true">
      <defs>
        <linearGradient id="kaelenFlame" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stop-color="#6d0b12"/>
          <stop offset=".45" stop-color="#ff5a1f"/>
          <stop offset="1" stop-color="#ffd35a"/>
        </linearGradient>
        <linearGradient id="kaelenSkin" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#d29a78"/>
          <stop offset="1" stop-color="#a9664b"/>
        </linearGradient>
      </defs>
      <ellipse cx="85" cy="190" rx="53" ry="8" fill="#000" opacity=".55"/>

      <path d="M28 168 Q12 132 32 104 Q26 138 46 146 Q34 118 56 100 Q48 132 62 140 Q60 112 78 96 Q70 130 82 140 L88 140 Q100 112 118 104 Q110 136 126 144 Q116 112 138 108 Q126 144 146 160 Z"
            fill="url(#kaelenFlame)" opacity=".55"/>

      <path d="M64 118 L50 168 L76 174 L82 122 Z" fill="#191113"/>
      <path d="M106 118 L120 168 L94 174 L88 122 Z" fill="#191113"/>
      <path d="M50 150 L80 156 L76 180 L44 174 Z" fill="url(#kaelenFlame)"/>
      <path d="M120 150 L90 156 L94 180 L126 174 Z" fill="url(#kaelenFlame)"/>
      <path d="M44 172 q-8 8 2 14 q14 4 30 0 l2 -12 Z" fill="#b97b5f"/>
      <path d="M126 172 q8 8 -2 14 q-14 4 -30 0 l-2 -12 Z" fill="#b97b5f"/>

      <path d="M57 76 Q85 62 113 76 L120 122 Q85 138 50 122 Z" fill="url(#kaelenSkin)" stroke="#5b2d22" stroke-width="1.2"/>
      <path d="M68 88 Q85 80 102 88 M70 100 Q85 94 100 100 M72 112 Q85 106 98 112" fill="none" stroke="#7d4333" stroke-width="2" opacity=".8"/>
      <path d="M85 84 v42" stroke="#7d4333" stroke-width="1.4" opacity=".7"/>

      <path d="M58 74 L44 126 L58 132 L68 92 Z" fill="#efe7d2" stroke="#8a7b5c" stroke-width="1"/>
      <path d="M112 74 L126 126 L112 132 L102 92 Z" fill="#efe7d2" stroke="#8a7b5c" stroke-width="1"/>

      <path d="M54 82 Q34 98 28 124" fill="none" stroke="url(#kaelenSkin)" stroke-width="17" stroke-linecap="round"/>
      <path d="M116 82 Q136 98 142 124" fill="none" stroke="url(#kaelenSkin)" stroke-width="17" stroke-linecap="round"/>

      <g fill="#d8d2c3" stroke="#8b8371" stroke-width="1">
        <path d="M28 108 l18 5 -3 12 -18 -5 Z"/><path d="M26 120 l18 5 -3 12 -18 -5 Z"/>
        <path d="M142 108 l-18 5 3 12 18 -5 Z"/><path d="M144 120 l-18 5 3 12 18 -5 Z"/>
      </g>
      <circle cx="27" cy="134" r="9" fill="#c98a6b" stroke="#5b2d22"/>
      <circle cx="143" cy="134" r="9" fill="#c98a6b" stroke="#5b2d22"/>

      <path d="M70 42 Q85 34 100 42 L102 64 Q98 82 85 84 Q72 82 68 64 Z" fill="#c98a6b" stroke="#5b2d22"/>
      <path d="M68 54 q-6 0 -6 8 q0 6 6 6" fill="#c98a6b"/>
      <path d="M102 54 q6 0 6 8 q0 6 -6 6" fill="#c98a6b"/>

      <path d="M56 44 L60 16 L70 30 L80 8 L88 28 L100 12 L104 32 L118 22 L114 50 L104 42 L98 58 L92 38 L78 56 L72 36 L64 52 Z" fill="#e8cf7a" stroke="#a98a3f" stroke-width="1"/>
      <path d="M62 34 L68 20 L72 32 Z M92 20 L98 32 L102 18 Z" fill="#f7e6a8" opacity=".8"/>

      <path d="M56 42 Q85 32 114 42 L114 50 Q85 42 56 50 Z" fill="#c42a35" stroke="#6b101a"/>
      <path d="M114 44 q14 6 18 20 q-8 -10 -20 -12 Z" fill="#c42a35"/>

      <path d="M72 54 q5 -4 10 0" fill="none" stroke="#3b1b15" stroke-width="2.2"/>
      <path d="M98 54 q-5 -4 -10 0" fill="none" stroke="#3b1b15" stroke-width="2.2"/>
      <ellipse cx="77" cy="59" rx="2.6" ry="3.2" fill="#0d1a19"/>
      <ellipse cx="93" cy="59" rx="2.6" ry="3.2" fill="#0d1a19"/>
      <circle cx="77.8" cy="58" r="1" fill="#8fffe2"/><circle cx="93.8" cy="58" r="1" fill="#8fffe2"/>
      <path d="M78 72 q7 5 14 0" fill="none" stroke="#5b2d22" stroke-width="2" stroke-linecap="round"/>
      <path d="M96 67 l5 2" stroke="#5b2d22" stroke-width="1.4" opacity=".6"/>
    </svg>`;

  SPRITES.Vespera = humanoid({
    id: "vespera",
    skin: "#ead6d6", skinShade: "#b98d9a", eye: "#ff4d6d",
    top: "#140b1b", legs: "#0a050d", trim: "#a83a5b",
    cloak: ["#2a1233", "#060208"],
    backHair: `
      <path d="M46 40 Q22 72 18 132 Q30 152 48 134 L56 78 Z" fill="#2b1019"/>
      <path d="M94 40 Q118 72 122 132 Q110 152 92 134 L84 78 Z" fill="#2b1019"/>
      <path d="M34 108 Q24 134 34 152 Q44 160 50 144 L52 116 Z" fill="#1d0a12"/>
      <path d="M106 108 Q116 134 106 152 Q96 160 90 144 L88 116 Z" fill="#1d0a12"/>`,
    frontHair: `
      <path d="M48 46 Q50 25 70 23 Q90 25 92 46 Q82 32 70 31 Q58 32 48 46 Z" fill="#3a1520"/>
      <path d="M62 25 Q50 34 46 58 L40 54 Q42 30 58 22 Z" fill="#3a1520"/>
      <path d="M78 25 Q90 34 94 58 L100 54 Q98 30 82 22 Z" fill="#3a1520"/>
      <path d="M52 40 Q58 26 68 26 L64 40 Z" fill="#5c2231" opacity=".8"/>`,
    face: face("#ff4d6d", "grin"),
    extras: `
      <path d="M50 30 Q38 12 26 8 Q38 28 46 40 Z" fill="#160a10"/>
      <path d="M90 30 Q102 12 114 8 Q102 28 94 40 Z" fill="#160a10"/>
      <path d="M52 27 Q44 18 38 16 Q46 26 48 34 Z" fill="#5a2333" opacity=".8"/>
      <path d="M88 27 Q96 18 102 16 Q94 26 92 34 Z" fill="#5a2333" opacity=".8"/>
      <g transform="translate(24 62) scale(.8)">
        <path d="M0 0 Q-8 -2 -8 -10 Q-8 -20 0 -20 Q8 -20 8 -10 Q8 -4 4 0 L4 6 L-4 6 Z" fill="#e9e0d2"/>
        <circle cx="-3" cy="-11" r="2.4" fill="#2a0710"/><circle cx="3" cy="-11" r="2.4" fill="#2a0710"/>
        <path d="M-3 2 v5 M0 2 v6 M3 2 v5" stroke="#2a0710" stroke-width="1"/>
      </g>
      <g transform="translate(116 76) scale(.62)" opacity=".8">
        <path d="M0 0 Q-8 -2 -8 -10 Q-8 -20 0 -20 Q8 -20 8 -10 Q8 -4 4 0 L4 6 L-4 6 Z" fill="#d9cfc2"/>
        <circle cx="-3" cy="-11" r="2.4" fill="#2a0710"/><circle cx="3" cy="-11" r="2.4" fill="#2a0710"/>
      </g>`,
    weapon: `
      <g>
        <path d="M103 118 L116 58" stroke="#3c2634" stroke-width="4" stroke-linecap="round"/>
        <circle cx="118" cy="52" r="12" fill="url(#vesperaGlow)"/>
        <path d="M118 42 q8 10 0 20 q-8 -10 0 -20" fill="#c42a4a" opacity=".85"/>
        <circle cx="118" cy="52" r="4" fill="#ffd7df"/>
        <path d="M103 118 q-14 10 -18 26 M106 118 q12 12 12 28" stroke="#6c2a44" stroke-width="1.4" fill="none" opacity=".7"/>
      </g>`,
  });

  SPRITES.Aurel = humanoid({
    id: "aurel",
    skin: "#f2e4dc", skinShade: "#c7a99d", eye: "#b45a5a",
    top: "#f2f0e6", legs: "#2c4f96", trim: "#d4af4f",
    cloak: ["#f5f2e9", "#9db7d8"],
    backHair: `
      <path d="M38 44 Q22 100 30 170 L62 160 L54 70 Z" fill="#eef4f4" opacity=".42"/>
      <path d="M102 44 Q118 100 110 170 L78 160 L86 70 Z" fill="#eef4f4" opacity=".42"/>`,
    frontHair: `
      <path d="M48 46 Q50 27 70 25 Q90 27 92 46 Q82 35 70 34 Q58 35 48 46 Z" fill="#b9a58f"/>
      <path d="M50 42 Q45 56 48 70 L43 67 Q42 52 47 36 Z" fill="#b9a58f"/>
      <path d="M90 42 Q95 56 92 70 L97 67 Q98 52 93 36 Z" fill="#b9a58f"/>`,
    face: face("#b45a5a", "smile"),
    extras: `
      <path d="M46 36 Q70 16 94 36 L90 44 Q70 28 50 44 Z" fill="#2c4f96"/>
      <path d="M52 32 Q70 20 88 32" fill="none" stroke="#d4af4f" stroke-width="1.4"/>
      <ellipse cx="70" cy="12" rx="16" ry="4" fill="none" stroke="#d4af4f" stroke-width="1.1" opacity=".65"/>
      <path d="M58 80 Q70 88 82 80 L85 92 Q70 100 55 92 Z" fill="#2c4f96" opacity=".75"/>
      <g transform="translate(70 96)">
        <path d="M-1 -8 h2 v16 h-2 Z M-6 -3 h12 v2 h-12 Z" fill="#d4af4f"/>
      </g>`,
    weapon: `
      <g>
        <rect x="105" y="44" width="4" height="104" rx="2" fill="#8a7a55"/>
        <g transform="translate(107 42)">
          <path d="M-2 -16 h4 v32 h-4 Z M-10 -6 h20 v4 h-20 Z" fill="#d4af4f"/>
          <circle cx="0" cy="0" r="5" fill="#6fa8ff"/>
          <circle cx="0" cy="0" r="2" fill="#e8f2ff"/>
        </g>
      </g>`,
  });

  SPRITES.Mawscale = `
    <svg viewBox="0 0 180 160" aria-hidden="true">
      <defs>
        <linearGradient id="mawBody" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#3b6d8a"/>
          <stop offset=".55" stop-color="#1c3f58"/>
          <stop offset="1" stop-color="#081a24"/>
        </linearGradient>
        <radialGradient id="mawEye">
          <stop offset="0" stop-color="#fff"/>
          <stop offset=".35" stop-color="#ffe66b"/>
          <stop offset="1" stop-color="#ff9d2e"/>
        </radialGradient>
      </defs>
      <ellipse cx="90" cy="146" rx="56" ry="9" fill="#000" opacity=".5"/>
      <path d="M132 96 Q166 66 172 98 Q166 130 132 112 Z" fill="#102e3d" stroke="#7dffd9" stroke-width="1" opacity=".8"/>
      <path d="M62 38 Q46 16 34 24 Q46 38 52 52 Z" fill="#1f5168"/>
      <path d="M98 34 Q108 10 124 16 Q114 34 114 48 Z" fill="#1f5168"/>
      <path d="M30 92 Q34 42 92 40 Q142 42 148 88 Q144 132 90 136 Q38 132 30 92 Z"
            fill="url(#mawBody)" stroke="#7dffd9" stroke-width="1.2"/>
      <path d="M42 86 Q82 70 134 92 Q116 128 70 128 Q46 120 42 86 Z"
            fill="#220712" stroke="#ff2b45" stroke-width="1.4"/>
      <path d="M58 124 Q86 112 112 118 Q96 132 72 132 Q62 130 58 124 Z" fill="#8e1734" opacity=".9"/>
      <g fill="#f3efe4">
        <path d="M50 86 l8 14 5 -16 Z"/><path d="M68 82 l7 16 6 -18 Z"/>
        <path d="M88 82 l6 16 7 -16 Z"/><path d="M108 84 l5 15 8 -14 Z"/>
        <path d="M60 124 l7 -12 5 14 Z"/><path d="M84 124 l6 -12 6 12 Z"/>
      </g>
      <circle cx="118" cy="62" r="13" fill="url(#mawEye)" stroke="#3b1a05" stroke-width="1"/>
      <ellipse cx="118" cy="62" rx="4.5" ry="8" fill="#140707"/>
      <circle cx="115" cy="58" r="2" fill="#fff"/>
      <path d="M124 48 Q136 28 146 34 Q138 46 132 54" fill="none" stroke="#e8ff4d" stroke-width="1.4" opacity=".8"/>
      <circle cx="147" cy="33" r="3.4" fill="#e8ff4d" opacity=".9"/>
      <path d="M36 104 Q16 108 10 122 M38 112 Q20 120 18 134" fill="none" stroke="#7dffd9" stroke-width="1.2" opacity=".6"/>
    </svg>`;

  SPRITES.Coinmaw = `
    <svg viewBox="0 0 160 160" aria-hidden="true">
      <defs>
        <linearGradient id="coinBody" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#3d4a2b"/>
          <stop offset=".55" stop-color="#202815"/>
          <stop offset="1" stop-color="#0c1008"/>
        </linearGradient>
        <radialGradient id="coinGlow">
          <stop offset="0" stop-color="#eaffc9"/>
          <stop offset=".45" stop-color="#e8ff4d"/>
          <stop offset="1" stop-color="#e8ff4d" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <ellipse cx="80" cy="150" rx="48" ry="7" fill="#000" opacity=".55"/>
      <g stroke="#0b0806" stroke-width="3" stroke-linecap="round">
        <path d="M56 120 L50 146"/><path d="M104 120 L110 146"/>
      </g>
      <path d="M44 145 h16 v6 H42 Z" fill="#0b0806"/>
      <path d="M100 145 h16 v6 H98 Z" fill="#0b0806"/>
      <rect x="28" y="52" width="104" height="78" rx="10" fill="url(#coinBody)" stroke="#0b0806" stroke-width="2"/>
      <rect x="24" y="42" width="112" height="30" rx="10" fill="#2d3520" stroke="#0b0806" stroke-width="2"/>
      <rect x="70" y="28" width="20" height="16" rx="5" fill="none" stroke="#c9a85a" stroke-width="3"/>
      <path d="M34 52 h92 M34 88 h92" stroke="#c9a85a" stroke-width="2" opacity=".65"/>
      <rect x="31" y="62" width="8" height="60" fill="#7a6232" opacity=".8"/>
      <rect x="121" y="62" width="8" height="60" fill="#7a6232" opacity=".8"/>
      <path d="M40 92 Q80 76 120 92 Q104 126 78 126 Q48 120 40 92 Z" fill="#101b05" stroke="#ff2b45" stroke-width="1.2"/>
      <path d="M58 116 Q80 104 104 114 Q88 128 66 126 Q60 122 58 116 Z" fill="#7a4020"/>
      <g fill="#f3efe4">
        <path d="M48 94 l7 12 5 -14 Z"/><path d="M66 90 l6 15 6 -17 Z"/>
        <path d="M88 90 l5 15 7 -14 Z"/><path d="M108 94 l4 12 7 -10 Z"/>
      </g>
      <circle cx="80" cy="66" r="8" fill="url(#coinGlow)"/>
      <ellipse cx="80" cy="66" rx="2.6" ry="5" fill="#1a1406"/>
      <circle cx="78.5" cy="64" r="1.2" fill="#fff"/>
      <g fill="#e8ff4d" opacity=".9">
        <circle cx="42" cy="132" r="5"/><circle cx="124" cy="138" r="4"/><circle cx="112" cy="130" r="3"/>
      </g>
      <path d="M118 44 q10 -14 18 -6 q-4 12 -18 6" fill="#e8ff4d" opacity=".55"/>
    </svg>`;

  SPRITES.Curator = humanoid({
    id: "curator",
    skin: "#ded3c8", skinShade: "#ab998c", eye: "#ffd35a",
    top: "#0e0d11", legs: "#08070a", trim: "#ffd35a",
    cloak: ["#241f1a", "#050403"],
    backHair: `
      <path d="M44 42 Q26 74 22 126 Q34 142 50 126 L56 74 Z" fill="#08080b"/>
      <path d="M96 42 Q114 74 118 126 Q106 142 90 126 L84 74 Z" fill="#08080b"/>
      <path d="M34 108 Q26 130 34 144 Q44 152 50 138 L52 112 Z" fill="#08080b"/>
      <path d="M106 108 Q114 130 106 144 Q96 152 90 138 L88 112 Z" fill="#08080b"/>`,
    frontHair: `
      <path d="M46 44 Q48 20 70 18 Q92 20 94 44 Q84 30 70 29 Q56 30 46 44 Z" fill="#101014"/>
      <path d="M58 22 Q44 42 46 66 L39 61 Q38 36 54 19 Z" fill="#101014"/>
      <path d="M82 22 Q96 42 94 66 L101 61 Q102 36 86 19 Z" fill="#101014"/>`,
    face: `
      <g>
        <path d="M50 40 Q70 26 90 40 Q95 60 70 76 Q45 60 50 40 Z" fill="#f2efe4" stroke="#0b0b0d" stroke-width="1.4"/>
        <path d="M56 50 q6 -5 11 0 q-5 5 -11 0" fill="#0b0b0d"/>
        <path d="M84 50 q-6 -5 -11 0 q5 5 11 0" fill="#0b0b0d"/>
        <circle cx="61" cy="50" r="1.6" fill="#ffd35a"/><circle cx="79" cy="50" r="1.6" fill="#ffd35a"/>
        <path d="M58 63 q12 10 24 0" fill="none" stroke="#0b0b0d" stroke-width="1.6"/>
        <path d="M62 63 v7 M68 65 v7 M74 65 v7 M80 63 v7" stroke="#0b0b0d" stroke-width="1.1"/>
        <path d="M70 76 l-4 12 h8 Z" fill="#0b0b0d" opacity=".35"/>
        <path d="M54 44 q8 -10 16 -6" fill="none" stroke="#c9a85a" stroke-width="1" opacity=".7"/>
      </g>`,
    extras: `
      <path d="M52 30 Q42 10 30 4 Q40 22 46 38 Z" fill="#1a1410"/>
      <path d="M88 30 Q98 10 110 4 Q100 22 94 38 Z" fill="#1a1410"/>
      <path d="M54 28 Q46 14 40 10 Q46 22 48 34 Z" fill="#ffd35a" opacity=".5"/>
      <path d="M86 28 Q94 14 100 10 Q94 22 92 34 Z" fill="#ffd35a" opacity=".5"/>
      <path d="M54 78 Q70 86 86 78 L92 92 Q70 104 48 92 Z" fill="#ffd35a" opacity=".9"/>
      <path d="M52 92 L44 132 L54 136 L62 96 Z" fill="#ffd35a" opacity=".55"/>
      <path d="M88 92 L96 132 L86 136 L78 96 Z" fill="#ffd35a" opacity=".55"/>
      <g fill="none" stroke="#c9a85a" stroke-width="1.4" opacity=".8">
        <circle cx="70" cy="112" r="6"/><circle cx="70" cy="112" r="2"/>
        <path d="M70 118 v10 M64 122 h12"/>
      </g>`,
    weapon: `
      <g stroke="#ffd35a" stroke-width="2.4" fill="none" stroke-linecap="round">
        <path d="M36 118 L24 132 M39 122 L28 140 M42 124 L34 144"/>
        <path d="M104 118 L116 132 M101 122 L112 140 M98 124 L106 144"/>
      </g>`,
  });

  SPRITES.Ciel = `
    <svg viewBox="0 0 180 170" aria-hidden="true">
      <defs>
        <radialGradient id="cielBody" cx=".42" cy=".35" r=".7">
          <stop offset="0" stop-color="#d9dce0"/>
          <stop offset=".55" stop-color="#a9b0b8"/>
          <stop offset="1" stop-color="#6d757e"/>
        </radialGradient>
        <linearGradient id="cielWing" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#ffffff"/>
          <stop offset="1" stop-color="#b9c0c7"/>
        </linearGradient>
      </defs>
      <ellipse cx="90" cy="154" rx="54" ry="8" fill="#000" opacity=".5"/>
      <g fill="url(#cielWing)" stroke="#7b838c" stroke-width=".8" opacity=".95">
        <path d="M54 82 Q22 52 8 20 Q34 34 50 52 Q36 32 34 12 Q56 32 66 60 Z"/>
        <path d="M126 82 Q158 52 172 20 Q146 34 130 52 Q144 32 146 12 Q124 32 114 60 Z"/>
        <path d="M42 112 Q14 108 0 92 Q22 96 38 100 Q18 86 12 70 Q34 86 50 102 Z"/>
        <path d="M138 112 Q166 108 180 92 Q158 96 142 100 Q162 86 168 70 Q146 86 130 102 Z"/>
      </g>
      <ellipse cx="90" cy="104" rx="61" ry="50" fill="url(#cielBody)" stroke="#59616a" stroke-width="1.2"/>
      <ellipse cx="90" cy="120" rx="43" ry="32" fill="#d8d5cf" opacity=".9"/>
      <ellipse cx="60" cy="92" rx="15" ry="10" fill="#e8c9a8" opacity=".72"/>
      <ellipse cx="120" cy="92" rx="15" ry="10" fill="#e8c9a8" opacity=".72"/>
      <ellipse cx="90" cy="106" rx="20" ry="13" fill="#cfc6bb"/>
      <path d="M84 102 q6 -5 12 0 q-6 6 -12 0" fill="#3a3136"/>
      <ellipse cx="65" cy="86" rx="7.5" ry="8.5" fill="#161416"/>
      <ellipse cx="115" cy="86" rx="7.5" ry="8.5" fill="#161416"/>
      <circle cx="63" cy="83.5" r="2.4" fill="#fff"/><circle cx="113" cy="83.5" r="2.4" fill="#fff"/>
      <path d="M82 118 q8 5 16 0" fill="none" stroke="#5a4a45" stroke-width="1.8" stroke-linecap="round"/>
      <g stroke="#f4f1e8" stroke-width="1" opacity=".8">
        <path d="M66 108 L44 102 M66 112 L42 112 M66 116 L44 122"/>
        <path d="M114 108 L136 102 M114 112 L138 112 M114 116 L136 122"/>
      </g>
      <path d="M40 126 Q22 136 26 148 Q42 142 48 132 Z" fill="#9199a1" stroke="#59616a" stroke-width="1"/>
      <path d="M140 126 Q158 136 154 148 Q138 142 132 132 Z" fill="#9199a1" stroke="#59616a" stroke-width="1"/>
    </svg>`;

  SPRITES.Mochi = `
    <svg viewBox="0 0 140 150" aria-hidden="true">
      <defs>
        <radialGradient id="mochiFur" cx=".5" cy=".35" r=".7">
          <stop offset="0" stop-color="#f2e6d2"/>
          <stop offset="1" stop-color="#c9b18c"/>
        </radialGradient>
      </defs>
      <ellipse cx="70" cy="140" rx="38" ry="6" fill="#000" opacity=".5"/>
      <path d="M100 112 Q126 102 122 82 Q112 76 104 90 Q100 100 92 108 Z" fill="#b99a72" stroke="#7d6547" stroke-width="1"/>
      <ellipse cx="70" cy="108" rx="34" ry="26" fill="url(#mochiFur)"/>
      <ellipse cx="48" cy="128" rx="10" ry="7" fill="#e8d7bd"/>
      <ellipse cx="92" cy="128" rx="10" ry="7" fill="#e8d7bd"/>
      <ellipse cx="44" cy="125" rx="7" ry="5" fill="#3b2a24"/>
      <ellipse cx="96" cy="125" rx="7" ry="5" fill="#3b2a24"/>
      <ellipse cx="70" cy="66" rx="34" ry="30" fill="url(#mochiFur)"/>
      <path d="M40 50 L32 26 L54 38 Z" fill="#d7c3a3" stroke="#7d6547" stroke-width="1"/>
      <path d="M100 50 L108 26 L86 38 Z" fill="#d7c3a3" stroke="#7d6547" stroke-width="1"/>
      <path d="M40 34 L37 27 L45 29 Z" fill="#ff9aa5"/>
      <path d="M100 34 L103 27 L95 29 Z" fill="#ff9aa5"/>
      <path d="M46 44 Q70 20 94 44 L96 52 Q70 34 44 52 Z" fill="#d9c3a0"/>
      <ellipse cx="56" cy="65" rx="8" ry="10" fill="#201a18"/>
      <ellipse cx="84" cy="65" rx="8" ry="10" fill="#201a18"/>
      <circle cx="53" cy="61" r="2.8" fill="#fff"/><circle cx="81" cy="61" r="2.8" fill="#fff"/>
      <ellipse cx="70" cy="80" rx="13" ry="9" fill="#f4e8d6"/>
      <path d="M66 77 q4 -3 8 0 q-4 4 -8 0" fill="#3a2b28"/>
      <path d="M64 86 q6 4 12 0" fill="none" stroke="#5a443d" stroke-width="1.4" stroke-linecap="round"/>
      <g fill="#8a6d4c" opacity=".8">
        <circle cx="44" cy="76" r="2"/><circle cx="98" cy="72" r="2.4"/><circle cx="34" cy="94" r="1.8"/>
        <circle cx="106" cy="96" r="2"/><circle cx="52" cy="98" r="1.6"/><circle cx="90" cy="100" r="1.8"/>
      </g>
      <path d="M34 36 Q70 6 106 36 L102 20 Q70 0 38 20 Z" fill="#3a8f68"/>
      <path d="M38 30 Q70 6 102 30 L98 18 Q70 0 42 18 Z" fill="#c9df4a"/>
      <path d="M42 22 Q70 2 98 22 L94 12 Q70 -4 46 12 Z" fill="#d94b4b"/>
      <rect x="66" y="-2" width="8" height="16" rx="3" fill="#f2d24b"/>
      <path d="M70 2 L106 2 M70 2 L34 2" stroke="#d94b4b" stroke-width="4" stroke-linecap="round"/>
      <circle cx="70" cy="0" r="4" fill="#e8e0d0"/>
    </svg>`;

  SPRITES.Nilla = `
    <svg viewBox="0 0 160 160" aria-hidden="true">
      <defs>
        <radialGradient id="nillaFur" cx=".5" cy=".35" r=".72">
          <stop offset="0" stop-color="#ffffff"/>
          <stop offset=".7" stop-color="#f0eee8"/>
          <stop offset="1" stop-color="#cfc9bd"/>
        </radialGradient>
      </defs>
      <ellipse cx="80" cy="148" rx="46" ry="7" fill="#000" opacity=".45"/>
      <path d="M126 104 Q152 92 146 70 Q136 62 128 78 Q124 92 112 102 Z" fill="url(#nillaFur)" stroke="#b9b3a7" stroke-width="1"/>
      <ellipse cx="80" cy="112" rx="42" ry="32" fill="url(#nillaFur)"/>
      <ellipse cx="52" cy="136" rx="12" ry="8" fill="#f8f5ef"/>
      <ellipse cx="108" cy="136" rx="12" ry="8" fill="#f8f5ef"/>
      <ellipse cx="80" cy="68" rx="42" ry="38" fill="url(#nillaFur)"/>
      <path d="M44 48 Q28 18 50 22 Q64 30 58 54 Z" fill="#f4f1ea" stroke="#cfc9bd" stroke-width="1"/>
      <path d="M116 48 Q132 18 110 22 Q96 30 102 54 Z" fill="#f4f1ea" stroke="#cfc9bd" stroke-width="1"/>
      <ellipse cx="62" cy="64" rx="7" ry="8.5" fill="#221d1b"/>
      <ellipse cx="98" cy="64" rx="7" ry="8.5" fill="#221d1b"/>
      <circle cx="59.5" cy="61" r="2.4" fill="#fff"/><circle cx="95.5" cy="61" r="2.4" fill="#fff"/>
      <ellipse cx="80" cy="80" rx="17" ry="12" fill="#fbf8f2"/>
      <path d="M75 76 q5 -4 10 0 q-5 5 -10 0" fill="#2a211f"/>
      <path d="M72 86 Q80 94 88 86 Q84 108 80 110 Q76 108 72 86 Z" fill="#ef8fa2" stroke="#c45f75" stroke-width="1"/>
      <path d="M80 90 v16" stroke="#c45f75" stroke-width="1" opacity=".6"/>
      <ellipse cx="50" cy="82" rx="8" ry="4" fill="#f0b7be" opacity=".45"/>
      <ellipse cx="110" cy="82" rx="8" ry="4" fill="#f0b7be" opacity=".45"/>
      <path d="M40 100 Q26 112 30 128 Q42 130 48 116 Z" fill="url(#nillaFur)" stroke="#cfc9bd" stroke-width="1"/>
      <path d="M120 100 Q134 112 130 128 Q118 130 112 116 Z" fill="url(#nillaFur)" stroke="#cfc9bd" stroke-width="1"/>
      <g transform="translate(122 112) rotate(16)">
        <path d="M0 -22 L10 4 L-10 4 Z" fill="#e7c26b" stroke="#9a7430" stroke-width="1"/>
        <path d="M-10 4 Q0 22 10 4 Z" fill="#d8a94a" stroke="#9a7430" stroke-width="1"/>
        <path d="M-8 2 Q0 10 8 2" fill="none" stroke="#f6e2a9" stroke-width="1"/>
      </g>
    </svg>`;

  SPRITES.Sol = humanoid({
    id: "sol",
    skin: "#b97b5f", skinShade: "#8a523d", eye: "#141414",
    top: "#b97b5f", legs: "#ece5da", trim: "#c4161c",
    cloak: ["#f2ede4", "#c9c0b2"],
    backHair: "",
    frontHair: "",
    face: `
      <g>
        <path d="M48 34 Q70 24 92 34 Q98 56 70 78 Q42 56 48 34 Z" fill="#ece9e2" stroke="#7a0f12" stroke-width="1.6"/>
        <path d="M50 42 Q70 34 90 42 L90 50 Q70 42 50 50 Z" fill="#c4161c"/>
        <path d="M70 28 L70 66" stroke="#c4161c" stroke-width="4"/>
        <ellipse cx="58" cy="55" rx="6" ry="7" fill="#141414"/>
        <ellipse cx="82" cy="55" rx="6" ry="7" fill="#141414"/>
        <ellipse cx="58" cy="55" rx="3" ry="4" fill="#e8ff4d"/>
        <ellipse cx="82" cy="55" rx="3" ry="4" fill="#e8ff4d"/>
        <path d="M58 68 Q70 75 82 68" fill="none" stroke="#5a2a31" stroke-width="1.6"/>
        <g stroke="#8a8f96" stroke-width=".8" opacity=".8">
          <path d="M56 62 h-10 M56 66 h-12 M84 62 h10 M84 66 h12"/>
        </g>
      </g>`,
    extras: `
      <path d="M56 78 Q70 86 84 78 L88 88 Q70 98 52 88 Z" fill="#c4161c" opacity=".9"/>
      <g stroke="#5a2a31" stroke-width="2" fill="none" opacity=".75">
        <path d="M62 88 Q54 98 52 112 M78 88 Q86 98 88 112 M70 90 Q66 104 70 116"/>
        <path d="M32 106 Q40 100 46 104 M28 116 Q38 110 44 114"/>
        <path d="M108 106 Q100 100 94 104 M112 116 Q102 110 96 114"/>
      </g>
      <g transform="translate(70 112)">
        <rect x="-17" y="-5" width="34" height="11" rx="3" fill="#7a0f12" stroke="#e8c24a" stroke-width="1.2"/>
        <circle cx="0" cy="0" r="5.5" fill="#e8c24a" stroke="#7a5a10" stroke-width="1"/>
        <path d="M-3 0 L0 -3 L3 0 L0 3 Z" fill="#7a0f12"/>
      </g>
      <path d="M28 104 h16 v7 H28 Z" fill="#c4161c"/>
      <path d="M112 104 h-16 v7 h16 Z" fill="#c4161c"/>`,
    weapon: "",
  });

  SPRITES.Fen = humanoid({
    id: "fen",
    skin: "#c99570", skinShade: "#9a6648", eye: "#e8ff4d",
    top: "#7a1c1c", legs: "#1d2430", trim: "#0b0b0d",
    cloak: ["#8a6742", "#2a1b12"],
    backHair: `
      <path d="M26 138 Q-2 112 12 78 Q28 56 42 84 Q28 110 48 132 Z" fill="#b99a6a" stroke="#6d5539" stroke-width="1"/>
      <path d="M8 84 Q18 104 36 114 Q18 106 12 92 Z" fill="#5a4430"/>
      <path d="M50 38 Q30 56 32 84 Q40 94 50 80 L54 54 Z" fill="#c9a873"/>
      <path d="M90 38 Q110 56 108 84 Q100 94 90 80 L86 54 Z" fill="#c9a873"/>`,
    frontHair: `
      <path d="M48 44 Q46 22 70 18 Q94 22 92 44 Q82 30 70 30 Q58 30 48 44 Z" fill="#d7b98a"/>
      <path d="M52 34 L40 48 L50 50 L58 38 Z" fill="#d7b98a"/>
      <path d="M88 34 L100 48 L90 50 L82 38 Z" fill="#d7b98a"/>`,
    face: face("#e8ff4d", "grin"),
    extras: `
      <path d="M44 34 L32 14 L52 26 Z" fill="#8a6742" stroke="#4a3524" stroke-width="1"/>
      <path d="M96 34 L108 14 L88 26 Z" fill="#8a6742" stroke="#4a3524" stroke-width="1"/>
      <path d="M36 42 Q34 22 56 14 L72 10 L96 18 Q114 26 104 44 Q92 30 70 30 Q50 30 36 42 Z" fill="#1a1a1e" stroke="#000"/>
      <path d="M104 40 Q122 38 130 44 Q118 48 104 46 Z" fill="#1a1a1e"/>
      <path d="M56 76 Q70 86 84 76 L88 88 Q70 100 52 88 Z" fill="#2a1b12" opacity=".9"/>
      <g fill="#b9b3a7" stroke="#5a544b" stroke-width=".8">
        <circle cx="52" cy="82" r="3"/><circle cx="60" cy="86" r="2.5"/><circle cx="88" cy="82" r="3"/><circle cx="80" cy="86" r="2.5"/>
      </g>
      <path d="M44 74 L34 66 L40 82 Z M96 74 L106 66 L100 82 Z" fill="#4a3524"/>`,
    weapon: `
      <g transform="rotate(-14 100 118)">
        <rect x="97" y="86" width="5" height="34" rx="1" fill="#d9d2c2" stroke="#3a3328"/>
        <rect x="96" y="118" width="7" height="10" fill="#5a4430"/>
      </g>`,
  });

  SPRITES.Lumi = humanoid({
    id: "lumi",
    skin: "#e8c4a8", skinShade: "#c9a084", eye: "#ff6a4d",
    top: "#f3f0e8", legs: "#1c3a6b", trim: "#7de8d8",
    cloak: ["#dff7f0", "#4aa8a0"],
    backHair: `
      <path d="M96 58 Q128 84 122 136 L112 140 Q112 96 88 68 Z" fill="#eef3f0" stroke="#b9cfc8" stroke-width="1"/>
      <path d="M122 86 l12 -4 M124 100 l12 0 M122 114 l12 4" stroke="#7de8d8" stroke-width="2" opacity=".8"/>
      <path d="M46 40 Q28 62 30 96 Q36 112 48 100 L54 62 Z" fill="#eef3f0" stroke="#b9cfc8" stroke-width="1"/>`,
    frontHair: `
      <path d="M48 46 Q50 25 70 23 Q90 25 92 46 Q82 34 70 33 Q58 34 48 46 Z" fill="#f5f7f3"/>
      <path d="M62 27 Q50 38 48 58 L42 54 Q44 32 58 24 Z" fill="#f5f7f3"/>
      <path d="M78 27 Q90 38 92 58 L98 54 Q96 32 82 24 Z" fill="#f5f7f3"/>`,
    face: face("#ff6a4d", "smile"),
    extras: `
      <path d="M52 28 Q38 -10 52 -18 Q66 -4 62 26 Z" fill="#f5f7f3" stroke="#b9cfc8" stroke-width="1.2"/>
      <path d="M88 28 Q102 -10 88 -18 Q74 -4 78 26 Z" fill="#f5f7f3" stroke="#b9cfc8" stroke-width="1.2"/>
      <path d="M55 10 Q48 -6 54 -12 Q60 -2 58 12 Z" fill="#f0b7be" opacity=".7"/>
      <path d="M85 10 Q92 -6 86 -12 Q80 -2 82 12 Z" fill="#f0b7be" opacity=".7"/>
      <path d="M50 34 Q70 22 90 34 L92 40 Q70 30 48 40 Z" fill="#1c3a6b"/>
      <circle cx="50" cy="36" r="5" fill="#7de8d8"/><circle cx="90" cy="36" r="5" fill="#7de8d8"/>
      <path d="M58 78 Q70 86 82 78 L86 92 Q70 102 54 92 Z" fill="#7de8d8" opacity=".7"/>
      <path d="M44 104 Q56 96 70 104 Q60 116 44 112 Z" fill="#f3f0e8" opacity=".9"/>
      <path d="M96 104 Q84 96 70 104 Q80 116 96 112 Z" fill="#f3f0e8" opacity=".9"/>
      <circle cx="70" cy="108" r="6" fill="#e8c24a"/>`,
    weapon: `
      <g transform="rotate(18 100 118)">
        <path d="M98 112 L106 74 L114 112 Z" fill="#ff8a3d" stroke="#7a3a10" stroke-width="1"/>
        <path d="M102 90 q5 8 10 0" fill="none" stroke="#ffd0a0" stroke-width="1.2"/>
        <path d="M106 74 q-8 -12 2 -18 q8 10 4 18" fill="#5aa85a"/>
      </g>`,
  });

  SPRITES.Raiga = humanoid({
    id: "raiga",
    skin: "#b97456", skinShade: "#8a4a34", eye: "#ffd35a",
    top: "#b97456", legs: "#141019", trim: "#e8ff4d",
    cloak: ["#2a1c4a", "#0a0612"],
    backHair: `
      <path d="M46 40 Q18 66 24 116 Q36 134 52 118 L58 70 Z" fill="#f2f0ea" stroke="#b9b3a7" stroke-width="1"/>
      <path d="M94 40 Q122 66 116 116 Q104 134 88 118 L82 70 Z" fill="#f2f0ea" stroke="#b9b3a7" stroke-width="1"/>
      <path d="M34 100 Q26 118 34 132 Q44 140 50 126 L52 106 Z" fill="#d9d4c8"/>
      <path d="M106 100 Q114 118 106 132 Q96 140 90 126 L88 106 Z" fill="#d9d4c8"/>`,
    frontHair: `
      <path d="M48 46 Q46 22 70 18 Q94 22 92 46 Q82 30 70 30 Q58 30 48 46 Z" fill="#f5f2ea"/>
      <path d="M56 28 L44 44 L56 46 L64 32 Z" fill="#f5f2ea"/>
      <path d="M84 28 L96 44 L84 46 L76 32 Z" fill="#f5f2ea"/>
      <path d="M62 24 L58 46 L66 48 L70 26 Z" fill="#e6e1d6"/>`,
    face: `
      <g>
        <path d="M52 56 q6 -5 11 0" fill="none" stroke="#3a1b15" stroke-width="2.4"/>
        <path d="M88 56 q-6 -5 -11 0" fill="none" stroke="#3a1b15" stroke-width="2.4"/>
        <ellipse cx="60" cy="58" rx="3" ry="3.6" fill="#1a1210"/>
        <ellipse cx="80" cy="58" rx="3" ry="3.6" fill="#1a1210"/>
        <circle cx="61" cy="56.5" r="1" fill="#ffd35a"/><circle cx="81" cy="56.5" r="1" fill="#ffd35a"/>
        <path d="M64 70 q6 6 12 0" fill="#2a0b10" stroke="#f3efe4" stroke-width="1.2"/>
        <path d="M66 70 l2 4 M72 71 l2 3" stroke="#f3efe4" stroke-width="1"/>
        <path d="M50 44 q10 -8 20 -4 M90 44 q-10 -8 -20 -4" fill="none" stroke="#c42a35" stroke-width="2" opacity=".8"/>
      </g>`,
    extras: `
      <path d="M50 30 Q38 8 26 4 Q36 24 44 38 Z" fill="#c42a35" stroke="#5a0f16" stroke-width="1"/>
      <path d="M90 30 Q102 8 114 4 Q104 24 96 38 Z" fill="#c42a35" stroke="#5a0f16" stroke-width="1"/>
      <path d="M52 34 Q44 20 39 15 Q45 27 47 36 Z" fill="#ff8a5c" opacity=".7"/>
      <path d="M88 34 Q96 20 101 15 Q95 27 93 36 Z" fill="#ff8a5c" opacity=".7"/>
      <path d="M56 76 Q70 86 84 76 L88 90 Q70 102 52 90 Z" fill="#e8ff4d" opacity=".8"/>
      <g transform="translate(70 104)">
        <circle cx="0" cy="0" r="7" fill="#e8c24a" stroke="#6b4a08" stroke-width="1"/>
        <path d="M-4 0 L0 -4 L4 0 L0 4 Z" fill="#7a1c1c"/>
      </g>
      <g stroke="#c42a35" stroke-width="2" fill="none" opacity=".8">
        <path d="M58 88 Q50 102 52 118 M82 88 Q90 102 88 118"/>
        <path d="M40 108 Q48 102 54 108 M100 108 Q92 102 86 108"/>
      </g>`,
    weapon: `
      <g transform="rotate(16 100 118)">
        <rect x="96" y="66" width="7" height="56" rx="2" fill="#5a4430" stroke="#2a1b12"/>
        <g fill="#b9b3a7" stroke="#5a544b" stroke-width=".7">
          <circle cx="99" cy="72" r="2.4"/><circle cx="101" cy="82" r="2.4"/><circle cx="98" cy="92" r="2.4"/><circle cx="101" cy="102" r="2.4"/>
        </g>
      </g>`,
  });

  SPRITES.Marrow = humanoid({
    id: "marrow",
    skin: "#ded3c8", skinShade: "#ab998c", eye: "#ff2b45",
    top: "#121016", legs: "#09070b", trim: "#d8cec0",
    cloak: ["#1a1220", "#050208"],
    backHair: `
      <path d="M44 40 Q20 72 18 132 Q30 154 50 134 L56 76 Z" fill="#d8cec0"/>
      <path d="M96 40 Q120 72 122 132 Q110 154 90 134 L84 76 Z" fill="#d8cec0"/>
      <path d="M34 106 Q24 132 34 150 Q44 158 50 142 L52 114 Z" fill="#0b0810"/>
      <path d="M106 106 Q116 132 106 150 Q96 158 90 142 L88 114 Z" fill="#0b0810"/>`,
    frontHair: `
      <path d="M48 46 Q50 24 70 22 Q90 24 92 46 Q82 32 70 31 Q58 32 48 46 Z" fill="#e8e0d4"/>
      <path d="M60 25 Q48 40 46 62 L40 58 Q42 34 56 22 Z" fill="#e8e0d4"/>
      <path d="M80 25 Q92 40 94 62 L100 58 Q98 34 84 22 Z" fill="#e8e0d4"/>
      <path d="M52 40 Q58 26 66 26 L62 40 Z" fill="#ff2b45" opacity=".6"/>`,
    face: `
      <g>
        <path d="M50 40 Q70 28 90 40 Q94 60 70 76 Q46 60 50 40 Z" fill="#e9e0d2" stroke="#0b0b0d" stroke-width="1.2"/>
        <path d="M56 50 q6 -5 11 0 q-5 5 -11 0" fill="#0b0b0d"/>
        <path d="M84 50 q-6 -5 -11 0 q5 5 11 0" fill="#0b0b0d"/>
        <circle cx="61" cy="50" r="1.7" fill="#ff2b45"/><circle cx="79" cy="50" r="1.7" fill="#ff2b45"/>
        <path d="M58 62 q12 8 24 0" fill="none" stroke="#0b0b0d" stroke-width="1.4"/>
        <path d="M62 62 v6 M68 64 v6 M74 64 v6 M80 62 v6" stroke="#0b0b0d" stroke-width="1"/>
        <path d="M70 76 l-3 10 h6 Z" fill="#0b0b0d" opacity=".3"/>
      </g>`,
    extras: `
      <path d="M56 78 Q70 86 84 78 L88 90 Q70 100 52 90 Z" fill="#d8cec0" opacity=".8"/>
      <g stroke="#ff2b45" stroke-width="1" opacity=".65" fill="none">
        <path d="M44 104 Q30 96 22 76 M96 104 Q110 96 118 76 M70 104 Q66 84 70 62"/>
      </g>
      <g fill="#e9e0d2" opacity=".85">
        <path d="M24 74 q-6 -2 -6 -8 q0 -7 6 -7 q6 0 6 7 q0 6 -6 8" />
        <circle cx="21" cy="68" r="1.6" fill="#ff2b45"/><circle cx="27" cy="68" r="1.6" fill="#ff2b45"/>
      </g>`,
    weapon: `
      <g transform="rotate(-18 100 118)">
        <rect x="98" y="58" width="3" height="54" rx="1" fill="#e8e0d4" stroke="#3a2a31"/>
        <circle cx="99.5" cy="54" r="5" fill="url(#marrowGlow)"/>
        <circle cx="99.5" cy="54" r="2" fill="#ff2b45"/>
      </g>`,
  });

  SPRITES.Auroch = humanoid({
    id: "auroch",
    skin: "#b97456", skinShade: "#8a4a34", eye: "#ffd35a",
    top: "#b97456", legs: "#1a1210", trim: "#e8c24a",
    cloak: ["#c9a227", "#3a2a08"],
    backHair: `
      <path d="M42 38 Q18 64 22 118 Q34 136 48 120 L54 72 Z" fill="#8a0f18"/>
      <path d="M98 38 Q122 64 118 118 Q106 136 92 120 L86 72 Z" fill="#8a0f18"/>`,
    frontHair: "",
    face: `
      <g>
        <path d="M48 34 Q70 22 92 34 Q98 58 70 80 Q42 58 48 34 Z" fill="#e8c24a" stroke="#5a3a08" stroke-width="1.4"/>
        <path d="M52 48 Q64 40 70 48 Q76 40 88 48 Q82 60 70 64 Q58 60 52 48 Z" fill="#b9861e"/>
        <ellipse cx="58" cy="50" rx="5" ry="6" fill="#1a1210"/>
        <ellipse cx="82" cy="50" rx="5" ry="6" fill="#1a1210"/>
        <circle cx="58" cy="50" r="2" fill="#ffd35a"/><circle cx="82" cy="50" r="2" fill="#ffd35a"/>
        <path d="M62 68 Q70 74 78 68" fill="none" stroke="#3a2408" stroke-width="2"/>
        <circle cx="70" cy="70" r="5" fill="none" stroke="#e8c24a" stroke-width="2"/>
        <path d="M70 64 v-4" stroke="#e8c24a" stroke-width="1.5"/>
      </g>`,
    extras: `
      <path d="M46 28 Q34 4 18 0 Q28 22 40 36 Z" fill="#e8c24a" stroke="#5a3a08" stroke-width="1.2"/>
      <path d="M94 28 Q106 4 122 0 Q112 22 100 36 Z" fill="#e8c24a" stroke="#5a3a08" stroke-width="1.2"/>
      <path d="M22 2 Q30 14 36 26 Q26 18 18 8 Z" fill="#f5e2a0"/>
      <path d="M118 2 Q110 14 104 26 Q114 18 122 8 Z" fill="#f5e2a0"/>
      <path d="M56 78 Q70 88 84 78 L90 94 Q70 106 50 94 Z" fill="#e8c24a" opacity=".9"/>
      <g transform="translate(70 108)">
        <rect x="-16" y="-4" width="32" height="9" rx="3" fill="#5a3a08" stroke="#e8c24a" stroke-width="1.2"/>
        <circle cx="0" cy="0" r="4.5" fill="#e8c24a" stroke="#3a2408" stroke-width="1"/>
      </g>
      <g stroke="#8a0f18" stroke-width="2" fill="none" opacity=".8">
        <path d="M60 88 Q52 100 54 116 M80 88 Q88 100 86 116"/>
      </g>`,
    weapon: "",
  });

  SPRITES.Orin = humanoid({
    id: "orin",
    skin: "#d8a37e", skinShade: "#a86f4e", eye: "#8dff6a",
    top: "#2a3a2f", legs: "#3a2a1a", trim: "#d4a14a",
    cloak: ["#4a5a3a", "#1a2018"],
    backHair: `
      <path d="M48 42 Q34 60 38 84 Q46 92 54 82 L56 60 Z" fill="#2d4a3a"/>
      <path d="M92 42 Q106 60 102 84 Q94 92 86 82 L84 60 Z" fill="#2d4a3a"/>`,
    frontHair: `
      <path d="M48 44 Q46 22 70 20 Q92 22 92 44 Q84 32 72 33 Q60 33 52 46 Z" fill="#3d6a50"/>
      <path d="M56 26 L44 42 L54 46 L60 32 Z" fill="#3d6a50"/>
      <path d="M82 24 L96 40 L86 46 L78 30 Z" fill="#3d6a50"/>`,
    face: face("#8dff6a", "grin"),
    extras: `
      <path d="M50 34 Q70 26 90 34 L92 44 Q70 36 48 44 Z" fill="#2a2018" opacity=".7"/>
      <circle cx="58" cy="36" r="6" fill="none" stroke="#d4a14a" stroke-width="2"/>
      <circle cx="82" cy="36" r="6" fill="none" stroke="#d4a14a" stroke-width="2"/>
      <path d="M58 36 h24" stroke="#d4a14a" stroke-width="1.4"/>
      <path d="M54 80 Q70 88 86 80 L90 118 Q70 128 50 118 Z" fill="#2a2018" opacity=".86"/>
      <path d="M64 86 v34 M76 86 v34" stroke="#d4a14a" stroke-width="1" opacity=".7"/>
      <g fill="#8dff6a" opacity=".8">
        <rect x="56" y="96" width="4" height="8" rx="1"/><rect x="80" y="96" width="4" height="8" rx="1"/>
      </g>`,
    weapon: `
      <g>
        <rect x="104" y="72" width="3" height="78" rx="1" fill="#6a5a3a"/>
        <rect x="96" y="62" width="19" height="22" rx="4" fill="#1a2418" stroke="#d4a14a" stroke-width="1.4"/>
        <path d="M98 66 h15 v14 h-15 Z" fill="url(#orinGlow)"/>
        <circle cx="105.5" cy="73" r="5" fill="#8dff6a" opacity=".85"/>
      </g>`,
  });

  SPRITES.Sable = humanoid({
    id: "sable",
    skin: "#e7d4cc", skinShade: "#b99a92", eye: "#ff2b45",
    top: "#1a1218", legs: "#0d0a0f", trim: "#c42a35",
    cloak: ["#3a1020", "#0b0408"],
    backHair: `
      <path d="M46 40 Q24 66 28 112 Q38 126 50 112 L56 70 Z" fill="#141018"/>
      <path d="M94 40 Q116 66 112 112 Q102 126 90 112 L84 70 Z" fill="#141018"/>
      <path d="M32 96 Q24 116 32 130 Q42 138 48 124 L50 104 Z" fill="#0b0810"/>`,
    frontHair: `
      <path d="M48 46 Q50 25 70 23 Q90 25 92 46 Q82 34 70 33 Q58 34 48 46 Z" fill="#1a1420"/>
      <path d="M62 26 Q48 38 46 62 L40 58 Q42 32 58 23 Z" fill="#1a1420"/>
      <path d="M84 28 Q94 44 92 64 L98 60 Q98 36 88 24 Z" fill="#1a1420"/>
      <path d="M74 24 Q84 34 82 48 L76 44 Q78 34 70 26 Z" fill="#c42a35" opacity=".8"/>`,
    face: face("#ff2b45", "grin"),
    extras: `
      <path d="M52 76 Q70 86 88 76 L94 94 Q70 106 46 94 Z" fill="#1a1218" stroke="#c42a35" stroke-width="1"/>
      <path d="M70 88 L62 118 L70 112 L78 118 Z" fill="#c42a35" opacity=".85"/>
      <path d="M46 102 Q58 96 70 102 Q60 112 46 108 Z" fill="#3a1020"/>
      <circle cx="52" cy="104" r="5" fill="#c42a35"/><circle cx="52" cy="104" r="2" fill="#ff8b98"/>`,
    weapon: `
      <g transform="rotate(-18 102 118)">
        <rect x="100" y="56" width="2.4" height="62" fill="#e8f2ee" stroke="#3a2a31" stroke-width=".5"/>
        <path d="M98 116 h7 v5 h-7 Z" fill="#c42a35"/>
        <circle cx="101" cy="124" r="3.4" fill="#d4af4f"/>
      </g>`,
  });

  SPRITES.Tamsin = humanoid({
    id: "tamsin",
    skin: "#efe0d6", skinShade: "#c4a89c", eye: "#7de8d8",
    top: "#e8eef2", legs: "#2a3a5a", trim: "#d4af4f",
    cloak: ["#dfe9f0", "#5a7a9a"],
    backHair: `
      <path d="M46 40 Q28 66 32 106 Q40 120 52 108 L56 70 Z" fill="#d8dde2"/>
      <path d="M94 40 Q112 66 108 106 Q100 120 88 108 L84 70 Z" fill="#d8dde2"/>`,
    frontHair: `
      <path d="M48 46 Q50 25 70 23 Q90 25 92 46 Q82 34 70 33 Q58 34 48 46 Z" fill="#e4e8ea"/>
      <path d="M60 26 Q48 38 46 58 L40 54 Q42 32 56 23 Z" fill="#e4e8ea"/>
      <path d="M80 26 Q92 38 94 58 L100 54 Q98 32 84 23 Z" fill="#e4e8ea"/>`,
    face: face("#7de8d8", "smile"),
    extras: `
      <path d="M40 42 Q70 14 100 42 L96 54 Q70 30 44 54 Z" fill="#f2f5f7" opacity=".55"/>
      <path d="M48 32 Q70 18 92 32" fill="none" stroke="#d4af4f" stroke-width="1.4"/>
      <path d="M58 78 Q70 86 82 78 L88 92 Q70 104 52 92 Z" fill="#2a3a5a" opacity=".9"/>
      <g transform="translate(70 102)">
        <path d="M0 -8 q-8 0 -8 8 q0 8 8 8 q8 0 8 -8 q0 -8 -8 -8" fill="none" stroke="#d4af4f" stroke-width="1.4"/>
        <path d="M0 -3 v6 M-3 0 h6" stroke="#d4af4f" stroke-width="1.2"/>
      </g>`,
    weapon: `
      <g>
        <rect x="105" y="62" width="3" height="88" rx="1" fill="#6a5a3a"/>
        <path d="M96 54 q10 -14 20 0 l-3 15 h-14 Z" fill="#d4af4f" stroke="#6a4a10" stroke-width="1"/>
        <circle cx="106" cy="66" r="4" fill="url(#tamsinGlow)"/>
        <path d="M106 78 v5" stroke="#d4af4f" stroke-width="1.4"/>
      </g>`,
  });

  SPRITES.Lumen = humanoid({
    id: "lumen",
    skin: "#e8dfd0", skinShade: "#b9a990", eye: "#ffd35a",
    top: "#f2f0e6", legs: "#1a1424", trim: "#e8c24a",
    cloak: ["#f5e9c0", "#3a2450"],
    backHair: `
      <path d="M44 40 Q20 70 22 124 Q34 142 52 124 L58 72 Z" fill="#f2ecd8"/>
      <path d="M96 40 Q120 70 118 124 Q106 142 88 124 L82 72 Z" fill="#f2ecd8"/>
      <path d="M34 104 Q26 128 34 144 Q44 152 50 136 L52 110 Z" fill="#c9b98a"/>`,
    frontHair: `
      <path d="M48 46 Q50 24 70 22 Q90 24 92 46 Q82 32 70 31 Q58 32 48 46 Z" fill="#f5f0e2"/>
      <path d="M60 25 Q48 40 46 62 L40 58 Q42 32 56 22 Z" fill="#f5f0e2"/>
      <path d="M80 25 Q92 40 94 62 L100 58 Q98 32 84 22 Z" fill="#f5f0e2"/>`,
    face: `
      <g>
        <path d="M50 40 Q70 28 90 40 Q92 58 70 72 Q48 58 50 40 Z" fill="#f7f2e6" stroke="#8a744a" stroke-width="1"/>
        <path d="M56 48 q6 -4 11 0" fill="none" stroke="#3a2a14" stroke-width="1.8"/>
        <path d="M84 48 q-6 -4 -11 0" fill="none" stroke="#3a2a14" stroke-width="1.8"/>
        <circle cx="61" cy="50" r="2" fill="#ffd35a"/><circle cx="79" cy="50" r="2" fill="#ffd35a"/>
        <path d="M58 62 q12 7 24 0" fill="none" stroke="#8a744a" stroke-width="1.2"/>
        <path d="M62 62 v5 M68 64 v5 M74 64 v5 M80 62 v5" stroke="#8a744a" stroke-width=".8"/>
        <path d="M70 72 l-3 9 h6 Z" fill="#e8c24a" opacity=".6"/>
      </g>`,
    extras: `
      <ellipse cx="70" cy="16" rx="20" ry="5" fill="none" stroke="#e8c24a" stroke-width="1.2" opacity=".8"/>
      <path d="M56 78 Q70 86 84 78 L90 94 Q70 106 50 94 Z" fill="#e8c24a" opacity=".85"/>
      <g fill="#f5e9c0" opacity=".75" stroke="#8a744a" stroke-width=".6">
        <path d="M24 64 l12 -3 3 14 -12 3 Z"/><path d="M104 82 l12 3 -3 14 -12 -3 Z"/>
      </g>`,
    weapon: `
      <g transform="translate(104 116)">
        <path d="M-14 -20 h28 v30 h-28 Z" fill="#3a2450" stroke="#e8c24a" stroke-width="1.2"/>
        <path d="M-10 -16 h20 v22 h-20 Z" fill="#f5e9c0"/>
        <path d="M-6 -10 h12 M-6 -5 h12 M-6 0 h8" stroke="#8a744a" stroke-width="1"/>
        <circle cx="0" cy="-24" r="5" fill="url(#lumenGlow)"/>
      </g>`,
  });

  SPRITES.Pip = `
    <svg viewBox="0 0 120 140" aria-hidden="true">
      <defs>
        <linearGradient id="pipWax" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#f5e7c9"/><stop offset="1" stop-color="#c9a86a"/>
        </linearGradient>
        <radialGradient id="pipFlame">
          <stop offset="0" stop-color="#fff"/><stop offset=".4" stop-color="#ffe66b"/><stop offset=".75" stop-color="#ff9d2e"/><stop offset="1" stop-color="#ff3b1f" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <ellipse cx="60" cy="128" rx="30" ry="5" fill="#000" opacity=".45"/>
      <path d="M42 78 Q34 110 46 122 Q60 130 74 122 Q86 110 78 78 Z" fill="url(#pipWax)" stroke="#8a6a3a" stroke-width="1"/>
      <path d="M48 96 Q60 104 72 96" fill="none" stroke="#a8844a" stroke-width="1.2" opacity=".7"/>
      <ellipse cx="50" cy="88" rx="4.5" ry="5.5" fill="#1d1714"/>
      <ellipse cx="70" cy="88" rx="4.5" ry="5.5" fill="#1d1714"/>
      <circle cx="48.6" cy="86" r="1.5" fill="#fff"/><circle cx="68.6" cy="86" r="1.5" fill="#fff"/>
      <path d="M54 100 q6 5 12 0" fill="none" stroke="#6a4a2a" stroke-width="1.4" stroke-linecap="round"/>
      <path d="M60 58 Q38 44 36 22 Q48 30 58 42 Q52 26 56 10 Q68 22 66 44 Q76 26 88 18 Q86 44 68 58 Z" fill="url(#pipFlame)"/>
      <path d="M58 48 Q50 38 52 28 Q60 36 60 48 Z" fill="#fff3b0" opacity=".9"/>
      <path d="M38 100 Q24 100 22 112 Q32 116 40 108 Z" fill="#e8d3a8" stroke="#8a6a3a" stroke-width="1"/>
      <path d="M82 100 Q96 100 98 112 Q88 116 80 108 Z" fill="#e8d3a8" stroke="#8a6a3a" stroke-width="1"/>
      <circle cx="60" cy="64" r="26" fill="#ffb347" opacity=".12"/>
    </svg>`;

  SPRITES.Glim = `
    <svg viewBox="0 0 150 130" aria-hidden="true">
      <defs>
        <linearGradient id="glimWing" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#e8f2ff" stop-opacity=".95"/><stop offset="1" stop-color="#8aa4c9" stop-opacity=".55"/>
        </linearGradient>
        <radialGradient id="glimEye">
          <stop offset="0" stop-color="#fff"/><stop offset=".4" stop-color="#ffe66b"/><stop offset="1" stop-color="#ff9d2e"/>
        </radialGradient>
      </defs>
      <ellipse cx="75" cy="118" rx="36" ry="5" fill="#000" opacity=".45"/>
      <path d="M70 62 Q22 18 6 40 Q18 74 62 78 Z" fill="url(#glimWing)" stroke="#b9cbe0" stroke-width="1"/>
      <path d="M80 62 Q128 18 144 40 Q132 74 88 78 Z" fill="url(#glimWing)" stroke="#b9cbe0" stroke-width="1"/>
      <path d="M68 72 Q28 74 14 94 Q36 102 66 86 Z" fill="url(#glimWing)" stroke="#b9cbe0" stroke-width="1" opacity=".8"/>
      <path d="M82 72 Q122 74 136 94 Q114 102 84 86 Z" fill="url(#glimWing)" stroke="#b9cbe0" stroke-width="1" opacity=".8"/>
      <ellipse cx="75" cy="72" rx="13" ry="26" fill="#3a3042"/>
      <path d="M70 46 Q75 38 80 46" stroke="#b9a58f" stroke-width="1.4" fill="none"/>
      <circle cx="70" cy="54" r="5" fill="url(#glimEye)"/>
      <circle cx="80" cy="54" r="5" fill="url(#glimEye)"/>
      <ellipse cx="70" cy="54" rx="1.5" ry="2.8" fill="#1a1210"/>
      <ellipse cx="80" cy="54" rx="1.5" ry="2.8" fill="#1a1210"/>
      <path d="M72 68 q3 3 6 0" fill="none" stroke="#d9c9a8" stroke-width="1.2"/>
      <path d="M70 42 Q64 28 58 26 M80 42 Q86 28 92 26" stroke="#b9a58f" stroke-width="1.2" fill="none"/>
      <g fill="#ffe66b" opacity=".8">
        <circle cx="26" cy="34" r="2"/><circle cx="124" cy="34" r="2"/><circle cx="40" cy="98" r="1.6"/><circle cx="112" cy="98" r="1.6"/>
      </g>
    </svg>`;

  SPRITES.Fusion = `
    <svg viewBox="0 0 150 150" aria-hidden="true">
      <defs>
        <radialGradient id="fusionCore">
          <stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="#e8ff4d"/><stop offset=".7" stop-color="#1bffc0"/><stop offset="1" stop-color="#1bffc0" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <circle cx="75" cy="75" r="64" fill="none" stroke="#1bffc0" stroke-width="1" opacity=".5"/>
      <circle cx="75" cy="75" r="50" fill="none" stroke="#e8ff4d" stroke-width="1" stroke-dasharray="4 9" opacity=".7"/>
      <circle cx="75" cy="75" r="34" fill="url(#fusionCore)" opacity=".9"/>
      <path d="M75 32 L84 62 L114 75 L84 88 L75 118 L66 88 L36 75 L66 62 Z" fill="#f2ffe9" opacity=".85"/>
      <g stroke="#e8ff4d" stroke-width="1" opacity=".8">
        <path d="M75 6 v18 M75 126 v18 M6 75 h18 M126 75 h18"/>
        <path d="M26 26 l13 13 M111 111 l13 13 M124 26 l-13 13 M39 111 l-13 13"/>
      </g>
    </svg>`;

  SPRITES.Baph = humanoid({
    id: "baph",
    skin: "#6b4436", skinShade: "#4a2a22", eye: "#ffd35a",
    top: "#6b4436", legs: "#16181c", trim: "#d4af4f",
    cloak: ["#2a3a4a", "#0d1418"],
    backHair: `
      <path d="M44 40 Q20 70 24 126 Q36 144 52 126 L58 74 Z" fill="#3a2a22"/>
      <path d="M96 40 Q120 70 116 126 Q104 144 88 126 L82 74 Z" fill="#3a2a22"/>
      <path d="M30 112 Q22 134 32 148 Q42 154 48 140 L50 116 Z" fill="#2a1b16"/>
      <path d="M104 122 Q124 132 126 150 Q112 158 102 144 L98 128 Z" fill="#3a2a22"/>`,
    frontHair: `
      <path d="M46 44 Q50 20 70 18 Q90 20 94 44 Q82 30 70 30 Q58 30 46 44 Z" fill="#e8e2d6"/>
      <path d="M52 34 L40 22 L56 28 Z M88 34 L100 22 L84 28 Z" fill="#e8e2d6"/>`,
    face: `
      <g>
        <path d="M50 40 Q70 26 90 40 Q96 62 70 78 Q44 62 50 40 Z" fill="#f2eee2" stroke="#6a5a3a" stroke-width="1.2"/>
        <path d="M54 48 Q70 38 86 48 Q80 58 70 58 Q60 58 54 48 Z" fill="#c9a85a"/>
        <ellipse cx="59" cy="52" rx="4" ry="5" fill="#1a1210"/>
        <ellipse cx="81" cy="52" rx="4" ry="5" fill="#1a1210"/>
        <circle cx="59" cy="52" r="1.6" fill="#ffd35a"/><circle cx="81" cy="52" r="1.6" fill="#ffd35a"/>
        <path d="M62 68 Q70 76 78 68" fill="none" stroke="#5a4a2a" stroke-width="1.6"/>
        <path d="M66 68 v6 M74 68 v6" stroke="#5a4a2a" stroke-width="1"/>
      </g>`,
    extras: `
      <path d="M46 34 Q34 8 18 2 Q30 22 40 38 Z" fill="#e8e2d6" stroke="#6a5a3a" stroke-width="1"/>
      <path d="M94 34 Q106 8 122 2 Q110 22 100 38 Z" fill="#e8e2d6" stroke="#6a5a3a" stroke-width="1"/>
      <path d="M56 78 Q70 88 84 78 L92 96 Q70 110 48 96 Z" fill="#3a4a5a" opacity=".92"/>
      <path d="M50 96 L44 122 L56 126 L64 100 Z" fill="#d4af4f" opacity=".8"/>
      <path d="M90 96 L96 122 L84 126 L76 100 Z" fill="#d4af4f" opacity=".8"/>
      <g fill="#e8e2d6" stroke="#6a5a3a" stroke-width=".7" opacity=".9">
        <path d="M32 74 l10 -4 5 12 -11 4 Z"/><path d="M108 74 l-10 -4 -5 12 11 4 Z"/>
      </g>`,
    weapon: `
      <g stroke="#e8e2d6" stroke-width="2.2" fill="none" stroke-linecap="round">
        <path d="M36 118 L24 132 M39 122 L28 140 M42 124 L34 144"/>
        <path d="M104 118 L116 132 M101 122 L112 140 M98 124 L106 144"/>
      </g>`,
  });

  SPRITES.Korr = humanoid({
    id: "korr",
    skin: "#b97b5f", skinShade: "#8a523d", eye: "#7de8d8",
    top: "#b97b5f", legs: "#3a2a1a", trim: "#8a6a3a",
    cloak: ["#b9a58a", "#4a3a2a"],
    backHair: `
      <path d="M42 42 Q18 72 22 122 Q34 140 50 122 L56 72 Z" fill="#d8cbb8"/>
      <path d="M98 42 Q122 72 118 122 Q106 140 90 122 L84 72 Z" fill="#d8cbb8"/>`,
    frontHair: `
      <path d="M48 44 Q50 22 70 20 Q90 22 92 44 Q82 32 70 32 Q58 32 48 44 Z" fill="#3a2a1e"/>
      <path d="M56 28 L44 40 L54 44 L62 32 Z" fill="#3a2a1e"/>
      <path d="M84 28 L96 40 L86 44 L78 32 Z" fill="#3a2a1e"/>`,
    face: face("#7de8d8", "grin"),
    extras: `
      <path d="M50 34 Q70 24 90 34 L92 44 Q70 34 48 44 Z" fill="#2a1b12"/>
      <path d="M46 42 Q34 40 28 46 Q40 50 52 46 Z" fill="#2a1b12"/>
      <path d="M58 66 Q70 78 82 66 Q80 88 70 90 Q60 88 58 66 Z" fill="#3a2a1e"/>
      <path d="M56 78 Q70 88 84 78 L88 92 Q70 104 52 92 Z" fill="#d8cbb8" opacity=".85"/>
      <g fill="#b9b3a7" stroke="#5a544b" stroke-width=".7">
        <path d="M30 80 l10 -5 5 10 -10 5 Z"/><path d="M110 80 l-10 -5 -5 10 10 5 Z"/>
      </g>`,
    weapon: `
      <g transform="rotate(12 102 118)">
        <rect x="99" y="72" width="5" height="50" fill="#5a4430"/>
        <path d="M92 68 Q102 52 112 68 L106 82 L98 82 Z" fill="#b9b3a7" stroke="#4a443b" stroke-width="1"/>
      </g>`,
  });

  SPRITES.Hexa = humanoid({
    id: "hexa",
    skin: "#e7d4dc", skinShade: "#b99aa8", eye: "#7dffd9",
    top: "#1a1220", legs: "#2a2230", trim: "#1bff9a",
    cloak: ["#241432", "#070309"],
    backHair: `
      <path d="M44 44 Q22 72 26 124 Q38 140 52 124 L58 74 Z" fill="#141018"/>
      <path d="M96 44 Q118 72 114 124 Q102 140 88 124 L82 74 Z" fill="#141018"/>`,
    frontHair: `
      <path d="M48 46 Q50 26 70 24 Q90 26 92 46 Q82 34 70 33 Q58 34 48 46 Z" fill="#1a1420"/>
      <path d="M60 27 Q48 40 46 62 L40 58 Q42 34 56 24 Z" fill="#1a1420"/>
      <path d="M80 27 Q92 40 94 62 L100 58 Q98 34 84 24 Z" fill="#1a1420"/>`,
    face: face("#7dffd9", "grin"),
    extras: `
      <path d="M8 38 Q70 -14 132 38 L124 46 Q70 4 16 46 Z" fill="#2a1040" stroke="#7dffd9" stroke-width="1.2"/>
      <path d="M34 34 Q70 6 106 34 L100 42 Q70 18 40 42 Z" fill="#1bff9a" opacity=".45"/>
      <path d="M56 78 Q70 88 84 78 L90 94 Q70 108 50 94 Z" fill="#1a1220" stroke="#1bff9a" stroke-width="1"/>
      <g transform="translate(108 92)">
        <path d="M0 0 Q-12 -4 -12 -14 Q-12 -28 0 -28 Q12 -28 12 -14 Q12 -4 4 0 L4 10 L-4 10 Z" fill="#1bff9a" opacity=".85"/>
        <path d="M-6 -16 q4 -3 7 0 M-1 -16 q4 -3 7 0" stroke="#04241a" stroke-width="1.6" fill="none"/>
        <path d="M-6 4 l-8 16 M0 6 l0 18 M6 4 l8 16" stroke="#1bff9a" stroke-width="3" stroke-linecap="round" opacity=".8"/>
      </g>`,
    weapon: "",
  });

  SPRITES.Dominique = humanoid({
    id: "dominique",
    skin: "#efe0d8", skinShade: "#c4a89c", eye: "#f2f0ea",
    top: "#111014", legs: "#0b0a0d", trim: "#d8d4cc",
    cloak: ["#1a181c", "#050405"],
    backHair: `
      <path d="M92 48 Q124 78 118 146 Q108 158 98 144 L86 80 Z" fill="#e8e4dc"/>
      <path d="M46 44 Q26 70 30 112 Q40 126 50 112 L56 72 Z" fill="#1a181c"/>`,
    frontHair: `
      <path d="M48 46 Q50 26 70 24 Q90 26 92 46 Q82 34 70 33 Q58 34 48 46 Z" fill="#1a181c"/>
      <path d="M60 27 Q50 40 50 60 L44 56 Q46 34 58 24 Z" fill="#1a181c"/>`,
    face: `
      <g>
        <path d="M48 36 Q70 28 92 36 Q94 58 70 72 Q46 58 48 36 Z" fill="#141216" stroke="#d8d4cc" stroke-width="1"/>
        <ellipse cx="59" cy="52" rx="7" ry="8" fill="#f2f0ea"/>
        <ellipse cx="81" cy="52" rx="7" ry="8" fill="#f2f0ea"/>
        <ellipse cx="59" cy="52" rx="3" ry="4.5" fill="#1a1210"/>
        <ellipse cx="81" cy="52" rx="3" ry="4.5" fill="#1a1210"/>
        <path d="M62 66 q8 4 16 0" fill="none" stroke="#e58d9b" stroke-width="1.6"/>
      </g>`,
    extras: `
      <path d="M52 32 Q42 -6 54 -14 Q66 0 62 30 Z" fill="#141216" stroke="#d8d4cc" stroke-width="1"/>
      <path d="M88 32 Q98 -6 86 -14 Q74 0 78 30 Z" fill="#141216" stroke="#d8d4cc" stroke-width="1"/>
      <path d="M56 78 Q70 86 84 78 L88 90 Q70 100 52 90 Z" fill="#111014" stroke="#d8d4cc" stroke-width=".8"/>
      <g fill="#f2f0ea" opacity=".85">
        <circle cx="70" cy="84" r="2"/><circle cx="62" cy="86" r="1.6"/><circle cx="78" cy="86" r="1.6"/><circle cx="70" cy="90" r="1.6"/>
      </g>`,
    weapon: "",
  });

  SPRITES.Lyko = humanoid({
    id: "lyko",
    skin: "#c9a58a", skinShade: "#9a7458", eye: "#e8ff4d",
    top: "#c9a58a", legs: "#2a3a4a", trim: "#3a2a1a",
    cloak: ["#8a7a66", "#2a2018"],
    backHair: `
      <path d="M42 42 Q16 72 20 128 Q34 146 50 126 L56 72 Z" fill="#9a8a76"/>
      <path d="M98 42 Q124 72 120 128 Q106 146 90 126 L84 72 Z" fill="#9a8a76"/>
      <path d="M104 124 Q130 136 134 156 Q116 164 102 148 L98 132 Z" fill="#8a7a66"/>`,
    frontHair: `
      <path d="M46 44 Q48 20 70 18 Q92 20 94 44 Q82 28 70 28 Q58 28 46 44 Z" fill="#b9aa96"/>
      <path d="M54 30 L42 14 L58 24 Z M86 30 L98 14 L82 24 Z" fill="#b9aa96"/>`,
    face: `
      <g>
        <path d="M52 40 Q70 28 88 40 Q92 58 70 72 Q48 58 52 40 Z" fill="#c9a58a" stroke="#6a4a34" stroke-width="1"/>
        <ellipse cx="59" cy="52" rx="5" ry="6" fill="#1a1210"/>
        <ellipse cx="81" cy="52" rx="5" ry="6" fill="#1a1210"/>
        <ellipse cx="59" cy="52" rx="2.4" ry="3.4" fill="#e8ff4d"/>
        <ellipse cx="81" cy="52" rx="2.4" ry="3.4" fill="#e8ff4d"/>
        <path d="M62 66 Q70 76 78 66" fill="#2a0b10" stroke="#e8e2d6" stroke-width="1.2"/>
        <path d="M66 66 l2 5 M74 66 l-2 5" stroke="#e8e2d6" stroke-width="1.2"/>
        <ellipse cx="70" cy="62" rx="4" ry="2.6" fill="#3a2a22"/>
      </g>`,
    extras: `
      <path d="M56 78 Q70 88 84 78 L88 96 Q70 108 52 96 Z" fill="#8a7a66" opacity=".9"/>
      <g stroke="#2a2018" stroke-width="2" fill="none" opacity=".8">
        <path d="M58 90 Q52 102 54 116 M82 90 Q88 102 86 116"/>
      </g>
      <path d="M50 106 Q70 114 90 106" fill="none" stroke="#3a2a1a" stroke-width="4"/>
      <rect x="66" y="104" width="9" height="6" rx="1" fill="#d4af4f"/>`,
    weapon: `
      <g stroke="#e8e2d6" stroke-width="2.2" fill="none" stroke-linecap="round">
        <path d="M36 120 L24 134 M40 124 L30 142 M44 126 L38 146"/>
        <path d="M104 120 L116 134 M100 124 L110 142 M96 126 L102 146"/>
      </g>`,
  });

  SPRITES.Tuff = `
    <svg viewBox="0 0 140 140" aria-hidden="true">
      <defs>
        <linearGradient id="tuffStone" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#9a9a8e"/><stop offset="1" stop-color="#4a4a42"/>
        </linearGradient>
      </defs>
      <ellipse cx="70" cy="128" rx="38" ry="6" fill="#000" opacity=".45"/>
      <g fill="#6a7a5a" opacity=".75">
        <path d="M42 116 q-12 -4 -14 8 q10 6 18 0 Z"/>
        <path d="M96 120 q12 -6 16 6 q-10 8 -20 2 Z"/>
      </g>
      <path d="M34 90 Q34 54 70 50 Q106 54 106 90 Q106 124 70 128 Q34 124 34 90 Z" fill="url(#tuffStone)" stroke="#2a2a24" stroke-width="1.4"/>
      <path d="M46 70 L58 56 L70 68 L84 54 L96 72 L88 86 L52 86 Z" fill="#7a7a6e" opacity=".55"/>
      <path d="M52 90 Q58 84 64 90" fill="none" stroke="#2a2a24" stroke-width="3" stroke-linecap="round"/>
      <path d="M76 90 Q82 84 88 90" fill="none" stroke="#2a2a24" stroke-width="3" stroke-linecap="round"/>
      <circle cx="58" cy="90" r="4" fill="#e8ff4d"/><circle cx="82" cy="90" r="4" fill="#e8ff4d"/>
      <circle cx="58" cy="90" r="1.5" fill="#fff"/><circle cx="82" cy="90" r="1.5" fill="#fff"/>
      <path d="M60 106 q10 6 20 0" fill="none" stroke="#2a2a24" stroke-width="2" stroke-linecap="round"/>
      <path d="M40 108 l-12 12 M100 108 l12 12" stroke="#6a7a5a" stroke-width="5" stroke-linecap="round"/>
      <g fill="#8a8a7e" stroke="#2a2a24" stroke-width=".8">
        <path d="M18 58 l8 -5 6 8 -8 6 Z"/><path d="M116 64 l8 -4 5 9 -9 5 Z"/><path d="M112 34 l7 -5 6 8 -8 6 Z"/>
      </g>
    </svg>`;

  SPRITES.Morrow = `
    <svg viewBox="0 0 170 130" aria-hidden="true">
      <defs>
        <linearGradient id="morrowWing" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#3a2450"/><stop offset="1" stop-color="#0a0610"/>
        </linearGradient>
        <radialGradient id="morrowEye">
          <stop offset="0" stop-color="#fff"/><stop offset=".4" stop-color="#d7a6ff"/><stop offset="1" stop-color="#7a3cff"/>
        </radialGradient>
      </defs>
      <ellipse cx="85" cy="120" rx="40" ry="6" fill="#000" opacity=".45"/>
      <path d="M82 66 Q36 20 6 44 Q24 78 70 80 Z" fill="url(#morrowWing)" stroke="#8a6ab0" stroke-width="1"/>
      <path d="M88 66 Q134 20 164 44 Q146 78 100 80 Z" fill="url(#morrowWing)" stroke="#8a6ab0" stroke-width="1"/>
      <path d="M80 76 Q40 84 22 104 Q52 110 78 90 Z" fill="url(#morrowWing)" stroke="#8a6ab0" stroke-width=".8" opacity=".8"/>
      <path d="M90 76 Q130 84 148 104 Q118 110 92 90 Z" fill="url(#morrowWing)" stroke="#8a6ab0" stroke-width=".8" opacity=".8"/>
      <ellipse cx="85" cy="74" rx="15" ry="27" fill="#16101e"/>
      <path d="M78 48 Q85 38 92 48 L88 58 L82 58 Z" fill="#2a1b36"/>
      <path d="M96 62 q14 2 18 6 q-12 4 -18 0" fill="#3a2a4a"/>
      <ellipse cx="80" cy="58" rx="4" ry="5" fill="url(#morrowEye)"/>
      <ellipse cx="91" cy="58" rx="4" ry="5" fill="url(#morrowEye)"/>
      <ellipse cx="80" cy="58" rx="1.3" ry="2.4" fill="#100818"/>
      <ellipse cx="91" cy="58" rx="1.3" ry="2.4" fill="#100818"/>
      <path d="M82 70 l5 8 5 -8 Z" fill="#d4af4f"/>
      <path d="M82 96 q4 16 -4 24 M88 96 q-4 16 4 24" stroke="#3a2450" stroke-width="3" fill="none" opacity=".7"/>
      <g fill="#c7a6ff" opacity=".7">
        <circle cx="26" cy="30" r="2"/><circle cx="146" cy="34" r="1.6"/><circle cx="48" cy="104" r="1.4"/><circle cx="124" cy="100" r="1.8"/>
      </g>
    </svg>`;

  function variantSprite(id, palette, hair) {
    return humanoid({
      id,
      skin: palette.skin, skinShade: palette.shade, eye: palette.eye,
      top: palette.top, legs: palette.legs, trim: palette.trim,
      cloak: palette.cloak,
      backHair: `<path d="M46 40 Q26 66 30 110 Q40 124 50 110 L56 70 Z" fill="${hair}"/><path d="M94 40 Q114 66 110 110 Q100 124 90 110 L84 70 Z" fill="${hair}"/>`,
      frontHair: `<path d="M48 46 Q50 25 70 23 Q90 25 92 46 Q82 34 70 33 Q58 34 48 46 Z" fill="${hair}"/>`,
      face: face(palette.eye, palette.mouth ?? "smile"),
      extras: palette.extras ?? "",
    });
  }

  SPRITES.Rhea = variantSprite("rhea", { skin: "#e8c4a8", shade: "#b98d74", eye: "#7dffd9", top: "#1a2a3a", legs: "#101820", trim: "#1bffc0", cloak: ["#1a3a4a", "#071018"], extras: `<circle cx="70" cy="34" r="8" fill="none" stroke="#7dffd9" stroke-width="2"/>` }, "#3a6a8a");
  SPRITES.Vane = variantSprite("vane", { skin: "#c99570", shade: "#9a6648", eye: "#ffd35a", top: "#3a3a42", legs: "#1a1a20", trim: "#d4af4f", cloak: ["#4a4a52", "#101014"], extras: `<path d="M52 80 L88 80 L94 110 L46 110 Z" fill="#4a4a52" opacity=".55"/>` }, "#8a8a92");
  SPRITES.Juno = variantSprite("juno", { skin: "#b97456", shade: "#8a4a34", eye: "#ff6a4d", top: "#2a2018", legs: "#1a1410", trim: "#c9a85a", cloak: ["#5a3a20", "#1a0f08"], extras: `<path d="M46 32 H94 L88 24 H52 Z" fill="#2a1b12"/>` }, "#2a1b12");
  SPRITES.Ash = variantSprite("ash", { skin: "#e7d4cc", shade: "#b99a92", eye: "#ff8a3d", top: "#3a1210", legs: "#1a0a08", trim: "#ff5a1f", cloak: ["#5a1a12", "#120403"], extras: `<path d="M70 24 q-8 -14 2 -20 q8 12 4 20" fill="#ff5a1f" opacity=".8"/>` }, "#c42a35");
  SPRITES.Nell = variantSprite("nell", { skin: "#f2e4dc", shade: "#c7a99d", eye: "#7de8d8", top: "#f2f0e6", legs: "#2a3a5a", trim: "#d4af4f", cloak: ["#e8eef2", "#7a92a8"], extras: `<path d="M68 82 h4 v14 h-4 Z M63 87 h14 v4 H63 Z" fill="#d4af4f"/>` }, "#d8b98a");
  SPRITES.Grim = variantSprite("grim", { skin: "#ded3c8", shade: "#ab998c", eye: "#c7a6ff", top: "#14101a", legs: "#08060c", trim: "#8a5cff", cloak: ["#241a34", "#050308"], extras: `<circle cx="70" cy="34" r="7" fill="#e9e0d2"/><circle cx="67" cy="33" r="2" fill="#2a0710"/><circle cx="73" cy="33" r="2" fill="#2a0710"/>` }, "#1a1420");
  SPRITES.Iris = variantSprite("iris", { skin: "#efe0d6", shade: "#c4a89c", eye: "#ff9ad5", top: "#f2e8f0", legs: "#3a2a4a", trim: "#d88ab0", cloak: ["#e8d8e8", "#8a6a9a"], extras: `<path d="M52 46 Q70 34 88 46 L86 54 Q70 44 54 54 Z" fill="#d88ab0" opacity=".55"/>` }, "#e8d8e8");
  SPRITES.Bolt = variantSprite("bolt", { skin: "#c9a58a", shade: "#9a7458", eye: "#ffd35a", top: "#2a2a1a", legs: "#1a1a12", trim: "#e8c24a", cloak: ["#4a4a2a", "#101008"], extras: `<circle cx="96" cy="78" r="9" fill="none" stroke="#e8c24a" stroke-width="2"/><circle cx="96" cy="78" r="3" fill="#e8c24a"/>` }, "#6a5a2a");
  SPRITES.Sage = variantSprite("sage", { skin: "#d8a37e", shade: "#a86f4e", eye: "#e8ff4d", top: "#d8a37e", legs: "#2a1a12", trim: "#c9a85a", cloak: ["#8a6a4a", "#2a1b12"], extras: `<path d="M50 40 Q70 32 90 40 L90 46 Q70 38 50 46 Z" fill="#c9a85a"/>` }, "#1a1410");
  SPRITES.Rook = variantSprite("rook", { skin: "#b97b5f", shade: "#8a523d", eye: "#7de8d8", top: "#1a2430", legs: "#0c1018", trim: "#8aa8c9", cloak: ["#2a3a4a", "#070a10"], extras: `<path d="M50 34 Q38 18 30 20 Q40 34 50 42 Z M90 34 Q102 18 110 20 Q100 34 90 42 Z" fill="#8aa8c9"/>` }, "#4a5a6a");

  /* ------------------------------------------------------------- DOM setup */

  const gameEl = $("#game");
  const arenaEl = $("#arena");
  const arenaViewportEl = $("#arena-viewport");
  const arenaSurfaceEl = $("#arena-surface");
  const boardGridEl = $("#board-grid");
  const alliesEl = $("#allies");
  const enemiesEl = $("#enemies");
  const fxEl = $("#fx");
  const logEl = $("#log");
  const handEl = $("#hand");
  const bannerEl = $("#banner");
  const turnCaptionEl = $("#turn-caption");
  const turnOrderEl = $("#turn-order");
  const chainValueEl = $("#chain-value");
  const chainBarEl = $("#chain-bar");
  const roundChipEl = $("#round-chip");
  const seedChipEl = $("#seed-chip");
  const loadoutChipEl = $("#loadout-chip");
  const comboValueEl = $("#combo-value");
  const comboPipsEl = $("#combo-pips");
  const resonanceFillEl = $("#resonance-fill");
  const drawCountEl = $("#draw-count");
  const discardCountEl = $("#discard-count");
  const autoBtn = $("#auto-btn");
  const speedBtn = $("#speed-btn");
  const rerollBtn = $("#reroll-btn");
  const restartBtn = $("#restart-btn");
  const introEl = $("#intro");
  const lobbyNavEl = $("#lobby-nav");
  const matchGridEl = $("#match-grid");
  const rosterEl = $("#roster");
  const partySlotsEl = $("#party-slots");
  const assistSlotsEl = $("#assist-slots");
  const artifactSlotsEl = $("#artifact-slots");
  const stageSlotsEl = $("#stage-slots");
  const charPreviewEl = $("#char-preview");
  const contractSelectEl = $("#contract-select");
  const deployBtn = $("#deploy-btn");

  if (!DunMa || !PlayEngine || !SOURCE) {
    document.body.innerHTML = "<p style='padding:2rem;color:#fff'>The DunMa runtime, play engine, or rules file did not load.</p>";
    return;
  }

  const program = DunMa.parseDunMa(SOURCE);
  let battleDecl = program.battles[0];
  if (!battleDecl) {
    turnCaptionEl.textContent = "NO BATTLE DECLARED";
    return;
  }
  const vital = program.engine?.vital ?? "hp";

  /* -------------------------------------------------------------- metadata */

  const CHARACTERS = {
    Kaelen:  { title: "Emberfist",   archetype: "Duelist",   role: "Combo striker",     blurb: "Turns heat and momentum into escalating fists." },
    Vespera: { title: "Veilwitch",   archetype: "Hexer",     role: "Aura / reaction",   blurb: "Stacks hex and frost, then shatters the combination." },
    Aurel:   { title: "Vowkeeper",   archetype: "Oracle",    role: "Healing / buffs",   blurb: "Mends the party, raises wards and brands foes with light." },
    Ciel:    { title: "Winged Seal", archetype: "Guardian",  role: "Tank / support",    blurb: "A soft body with an unreasonable amount of wing." },
    Sol:     { title: "Masked Star", archetype: "Vanguard",  role: "Bruiser / buffs",   blurb: "The crowd is the resource; the mask never cracks." },
    Fen:     { title: "Scrapwolf",   archetype: "Berserker", role: "Glass cannon",      blurb: "Every wound is a permission slip to hit harder." },
    Lumi:    { title: "Moonhare",    archetype: "Trickster", role: "Speed / reactions", blurb: "Borrows luck, braids it into a starfall." },
    Orin:    { title: "Lantern Alchemist", archetype: "Artificer", role: "Support / aura setup", blurb: "Half medicine, half arson, all tincture." },
    Sable:   { title: "Red Fencer", archetype: "Fencer", role: "Melee / counters", blurb: "The best defense is a receipt." },
    Tamsin:  { title: "Bellkeeper", archetype: "Summoner", role: "Healing / buffs", blurb: "The echo arrives before the sound." },
    Baph:    { title: "Horned Warden", archetype: "Juggernaut", role: "Ward tank", blurb: "A wall of horn, fur and stubbornness." },
    Korr:    { title: "Storm Barbarian", archetype: "Berserker", role: "Reckless damage", blurb: "The wound is the whetstone." },
    Hexa:    { title: "Green Witch", archetype: "Witch", role: "Venom / hex", blurb: "The polite hand does the cursing." },
    Dominique:{ title: "Velvet Bunny", archetype: "Dominatrix", role: "Command buffs", blurb: "The spotlight is a weapon." },
    Lyko:    { title: "Moonwolf", archetype: "Lycanthrope", role: "Transform burst", blurb: "The moon is a resource, not a mood." },
    Rhea:    { title: "Stormcaller", archetype: "Ravager", role: "Gale mage", blurb: "Thunder with a hair-trigger." },
    Vane:    { title: "Bulwark", archetype: "Sentinel", role: "Ward tank", blurb: "A shield with a person attached." },
    Juno:    { title: "Gunslinger", archetype: "Commando", role: "Ranged burst", blurb: "Two shots, one apology." },
    Ash:     { title: "Pyromancer", archetype: "Ravager", role: "Ember mage", blurb: "Feeds the fire, then asks it for a favour." },
    Nell:    { title: "Field Medic", archetype: "Medic", role: "Party healer", blurb: "Patch now, panic later." },
    Grim:    { title: "Gravebinder", archetype: "Saboteur", role: "Gloom debuffer", blurb: "Collects bad endings." },
    Iris:    { title: "Mirage", archetype: "Synergist", role: "Buffer / dazzler", blurb: "The light lies beautifully." },
    Bolt:    { title: "Machinist", archetype: "Commando", role: "Combo gunner", blurb: "Overclock now, explain later." },
    Sage:    { title: "Iron Monk", archetype: "Sentinel", role: "Counter tank", blurb: "Stillness with a short fuse." },
    Rook:    { title: "Dragoon", archetype: "Commando", role: "Jump burst", blurb: "Gravity is a suggestion." },
    Mochi:   { title: "Propeller Cub", archetype: "Familiar", role: "Assist / mischief", blurb: "A tiny cub with a helicopter hat and no fear." },
    Nilla:   { title: "Sweettooth Hound", archetype: "Hound", role: "Assist / mender",   blurb: "Fluffy, food-motivated, and surprisingly good at triage." },
    Pip:     { title: "Candle Sprite", archetype: "Wisp", role: "Assist / fire support", blurb: "A wax-body with a matchstick temper." },
    Glim:    { title: "Moth Familiar", archetype: "Moth", role: "Assist / debuffs",    blurb: "Drawn to lanterns, allergic to restraint." },
    Tuff:    { title: "Stone Guardian", archetype: "Sentinel", role: "Assist / tank",  blurb: "A small wall with moss and opinions." },
    Morrow:  { title: "Gloom Raven", archetype: "Omen", role: "Assist / debuffer",      blurb: "Brings bad news, then stays for the funeral." },
    Mawscale:{ title: "Drowned Maw", archetype: "Beast",    role: "Boss",              blurb: "A fish with too many teeth and a grudge." },
    Coinmaw: { title: "Mimic Coffer", archetype: "Mimic",    role: "Boss",              blurb: "Save your coins. It already has enough." },
    Curator: { title: "Masked Warden", archetype: "Warden",  role: "Boss",              blurb: "Keeps the court's ledger in teeth and ember." },
    Raiga:   { title: "Oni Drum",    archetype: "Ravager",   role: "Boss",              blurb: "A horned thunderhead who treats the arena as a drum." },
    Marrow:  { title: "Hollow Choir", archetype: "Conductor", role: "Boss",             blurb: "Strings of bone, a choir of borrowed light." },
    Auroch:  { title: "Gilded Bull", archetype: "Juggernaut", role: "Boss",             blurb: "A wall of gold, horns and bad temper." },
    Lumen:   { title: "Star Archivist", archetype: "Archivist", role: "Boss",            blurb: "Every page is a blade, every margin a verdict." },
  };

  const ASSIST_NAMES = ["Mochi", "Nilla", "Pip", "Glim", "Tuff", "Morrow"];
  const PLAYABLE_NAMES = ["Kaelen", "Vespera", "Aurel", "Ciel", "Sol", "Fen", "Lumi", "Orin", "Sable", "Tamsin", "Baph", "Korr", "Hexa", "Dominique", "Lyko", "Rhea", "Vane", "Juno", "Ash", "Nell", "Grim", "Iris", "Bolt", "Sage", "Rook"];

  const SAMPLE_MATCHES = [
    {
      id: "cinder",
      name: "Cinder Court",
      blurb: "The old trio versus the drowned maw, the mimic and the masked Warden.",
      party: ["Kaelen", "Vespera", "Aurel"],
      assist: "Mochi",
      artifact: "EmberSigil",
      stage: "cathedral",
      enemies: ["Mawscale", "Coinmaw", "Curator"],
      seed: 23,
      rank: "II",
    },
    {
      id: "oni",
      name: "Oni Vigil",
      blurb: "A brawler, a wolf and a moonhare walk into a thunderhead.",
      party: ["Sol", "Fen", "Lumi"],
      assist: "Nilla",
      artifact: "GildedSpur",
      stage: "marsh",
      enemies: ["Raiga", "Marrow", "Mawscale"],
      seed: 47,
      rank: "III",
    },
    {
      id: "tide",
      name: "Tide & Mask",
      blurb: "A winged seal, a moonhare and an emberfist against the gilded and the archived.",
      party: ["Ciel", "Lumi", "Kaelen"],
      assist: "Mochi",
      artifact: "WardenKnot",
      stage: "court",
      enemies: ["Auroch", "Lumen", "Curator"],
      seed: 71,
      rank: "II",
    },
  ];

  const CONTRACTS = SAMPLE_MATCHES.map((match) => ({
    name: match.name,
    enemies: match.enemies,
    seed: match.seed + 100,
  }));

  const FUSIONS = [
    { a: "CinderFist", b: "GraveBolt", name: "Steam Veil", ability: "SteamVeil" },
    { a: "Lunge", b: "Parry", name: "Riposte Ring", ability: "RiposteRing" },
    { a: "BellToll", b: "LanternBlast", name: "Radiant Ignition", ability: "RadiantIgnition" },
    { a: "MoonKiss", b: "Chime", name: "Sanctum Chime", ability: "SanctumChime" },
    { a: "CinderFist", b: "Howl", name: "Blood Ember", ability: "BloodEmber" },
    { a: "Dropkick", b: "Tonic", name: "Crowd Tonic", ability: "CrowdTonic" },
  ];

  const ARTIFACTS = {
    EmberSigil: { desc: "+2 ATK · +1 ember", bonuses: { atk: 2, ember: 1 } },
    WardenKnot: { desc: "+2 DEF · +1 ward", bonuses: { def: 2, ward: 1 } },
    MoonLedger: { desc: "+1 range · +1 move", bonuses: { range: 1, move: 1 } },
    ChoirBell: { desc: "+8 HP · +1 combo", bonuses: { hp: 8, combo: 1 } },
    GildedSpur: { desc: "+1 move · +1 might", bonuses: { move: 1, might: 1 } },
  };
  const ARTIFACT_NAMES = Object.keys(ARTIFACTS);

  const STAGES = {
    court: { name: "Ember Court", hint: "teal ruins" },
    cathedral: { name: "Cinder Cathedral", hint: "gold and ash" },
    marsh: { name: "Moonlit Marsh", hint: "blue fog" },
  };
  const STAGE_NAMES = Object.keys(STAGES);

  /* ----------------------------------------------------------- run state */

  let loadoutSeed = 0;
  let disabledRules = [];
  let session = null;
  let fighters = new Map();
  let selectedTargetId = "";
  let selectedAllyId = "";
  let handHasSupport = false;
  let activeActor = null;
  let playerTurn = false;
  let busy = false;
  let started = false;
  let finished = false;
  let selectedAssist = "Mochi";
  let assistUsedThisTurn = false;
  let resonance = 0;
  let partySelection = [];
  let contractIndex = 0;
  let raid = { active: false, wave: 0, party: [], assist: "Mochi", artifact: "EmberSigil", contracts: [] };
  let selectedArtifact = "EmberSigil";
  let selectedStage = "court";
  let lobbyView = "matches";
  let previewName = PLAYABLE_NAMES[0];
  let activeProgram = program;
  let auto = false;
  let speed = 1;
  let turnSerial = 0;
  let resultTimer = 0;
  const BOARD = { cols: 50, rows: 50, cell: 42 };
  const SURFACE_SIZE = BOARD.cols * BOARD.cell;
  let board = new Map();
  let cellEls = new Map();
  const TERRAIN_TYPES = {
    ember: { name: "Ember scar", color: "#ff6a2a" },
    frost: { name: "Frost pool", color: "#8fd8ff" },
    mire: { name: "Mire", color: "#7a8a4a" },
    pillar: { name: "Broken pillar", color: "#5a5a52" },
    high: { name: "High ground", color: "#e8c24a" },
  };
  let terrain = new Map();
  let cameraZoom = 1;
  let cameraPan = { x: 0, y: 0 };
  let turnMoved = false;
  let followUpMode = false;
  let followUpActor = null;
  let chainSelectMode = false;
  let chainActor = null;
  let chainedAction = false;
  let threatenedId = "";
  let lastPartySkill = null;
  let chainCount = 0;
  let lastChainActorId = "";

  const FIGHTER_SIZES = {
    ally: [
      "clamp(64px, 6vw, 92px)",
      "clamp(60px, 5.6vw, 86px)",
      "clamp(58px, 5.2vw, 82px)",
    ],
    enemy: [
      "clamp(60px, 5.6vw, 86px)",
      "clamp(56px, 5vw, 78px)",
      "clamp(76px, 7vw, 112px)",
    ],
  };

  const START_CELLS = {
    ally: [{ row: 20, col: 18 }, { row: 25, col: 20 }, { row: 30, col: 18 }],
    enemy: [{ row: 19, col: 31 }, { row: 31, col: 32 }, { row: 25, col: 33 }],
  };

  const GLYPHS = { strike: "✶", mend: "❋", ward: "◈", hex: "☍", basic: "✧" };
  const ELEMENTS = ["ember", "frost", "radiance", "gale", "venom", "gloom"];
  const BUFF_STATS = ["might", "ward"];

  function maxHpFor(live) {
    return live.definition.stats.find((stat) => stat.name === vital)?.value ?? 1;
  }

  function resourceNames(definition) {
    return ["atk", "def", "combo", "heat", "hex", "grace"].filter((name) =>
      definition.stats.some((stat) => stat.name === name));
  }

  function statusPips(live) {
    return live.definition.passives.map((passive) => {
      const dormant = disabledRules.includes(PlayEngine.entityRuleKey(live.name, "passive", passive.name));
      return `<span class="status-pip ${dormant ? "off" : ""}" title="${escapeHtml(passive.name)} · on ${passive.event}${dormant ? " · dormant this run" : ""}">${escapeHtml(passive.name.slice(0, 1))}</span>`;
    }).join("");
  }

  function resourceChips(live) {
    const names = resourceNames(live.definition);
    if (!names.length) return "";
    return `<div class="resource-row">${names.map((name) => {
      const value = live.stats[name] ?? 0;
      return `<span class="res" data-stat="${name}" title="${name}">${name.slice(0, 3).toUpperCase()}<b>${value}</b></span>`;
    }).join("")}</div>`;
  }

  function elementChips(live) {
    const names = ELEMENTS.filter((name) => live.definition.stats.some((stat) => stat.name === name));
    if (!names.length) return "";
    return `<div class="element-row">${names.map((name) =>
      `<span class="elem ${name} off" data-element="${name}" title="${name} aura">${name.slice(0, 1).toUpperCase()}<b>0</b></span>`).join("")}</div>`;
  }

  function buffChips(live) {
    const names = BUFF_STATS.filter((name) => live.definition.stats.some((stat) => stat.name === name));
    if (!names.length) return "";
    return `<div class="buff-row">${names.map((name) =>
      `<span class="buff ${name} off" data-buff="${name}" title="${name} buff">${name.slice(0, 3).toUpperCase()}<b>0</b></span>`).join("")}</div>`;
  }

  function positionFighter(unitId, element) {
    const cell = board.get(unitId);
    if (!cell || !element) return;
    element.style.setProperty("--left", `${((cell.col + 0.5) / BOARD.cols) * 100}%`);
    element.style.setProperty("--bottom", `${((cell.row + 0.5) / BOARD.rows) * 100}%`);
  }

  function buildBoardGrid() {
    boardGridEl.innerHTML = "";
    cellEls = new Map();
    const fragment = document.createDocumentFragment();
    for (let row = BOARD.rows - 1; row >= 0; row -= 1) {
      for (let col = 0; col < BOARD.cols; col += 1) {
        const cell = document.createElement("button");
        cell.type = "button";
        cell.className = "board-cell";
        cell.dataset.row = row;
        cell.dataset.col = col;
        cell.setAttribute("aria-label", `Row ${row + 1}, column ${col + 1}`);
        cell.addEventListener("click", () => onCellClick(row, col));
        fragment.append(cell);
        cellEls.set(`${row},${col}`, cell);
      }
    }
    boardGridEl.append(fragment);
  }

  function terrainKey(row, col) {
    return `${row},${col}`;
  }

  function generateTerrain(seed) {
    terrain = new Map();
    const random = makeRng(seed ^ 0x51ed270b);
    const kinds = ["ember", "frost", "mire", "pillar", "high"];
    for (const kind of kinds) {
      const patches = kind === "pillar" ? 5 : 7;
      for (let patch = 0; patch < patches; patch += 1) {
        const centerRow = 3 + Math.floor(random() * (BOARD.rows - 6));
        const centerCol = 3 + Math.floor(random() * (BOARD.cols - 6));
        const radius = 1 + Math.floor(random() * 3);
        for (let row = centerRow - radius; row <= centerRow + radius; row += 1) {
          for (let col = centerCol - radius; col <= centerCol + radius; col += 1) {
            if (row < 0 || row >= BOARD.rows || col < 0 || col >= BOARD.cols) continue;
            if (Math.abs(row - centerRow) + Math.abs(col - centerCol) > radius) continue;
            if (random() < 0.45) continue;
            terrain.set(terrainKey(row, col), kind);
          }
        }
      }
    }
    for (const cell of board.values()) terrain.delete(terrainKey(cell.row, cell.col));
    renderTerrain();
  }

  function renderTerrain() {
    for (const [key, cell] of cellEls) {
      for (const kind of Object.keys(TERRAIN_TYPES)) cell.classList.remove(`terrain-${kind}`);
      const kind = terrain.get(key);
      if (kind) {
        cell.classList.add(`terrain-${kind}`);
        cell.title = TERRAIN_TYPES[kind].name;
      } else {
        cell.removeAttribute("title");
      }
    }
  }

  function terrainCost(row, col) {
    return terrain.get(terrainKey(row, col)) === "mire" ? 2 : 1;
  }

  function terrainBlocks(row, col) {
    return terrain.get(terrainKey(row, col)) === "pillar";
  }

  function terrainRangeBonus(unit) {
    const cell = cellOf(unit);
    return cell && terrain.get(terrainKey(cell.row, cell.col)) === "high" ? 1 : 0;
  }

  function grantTerrainStat(unit, stat, amount) {
    const live = session.units.find((entry) => entry.id === unit.id);
    if (!live) return;
    live.stats[stat] = Math.min(6, Math.max(0, (live.stats[stat] ?? 0) + amount));
    updateFighter(live);
    logLine(`<span class="who">${escapeHtml(live.name)}</span> draws ${amount} ${escapeHtml(stat)} from the terrain.`, "passive");
  }

  function applyTerrain(unit) {
    const cell = cellOf(unit);
    if (!cell) return;
    const kind = terrain.get(terrainKey(cell.row, cell.col));
    if (kind === "ember") grantTerrainStat(unit, "ember", 1);
    else if (kind === "frost") grantTerrainStat(unit, "frost", 1);
  }

  function applyCamera(unit) {
    const cell = cellOf(unit);
    if (!cell || !arenaViewportEl || !arenaSurfaceEl) return;
    const viewportWidth = arenaViewportEl.clientWidth;
    const viewportHeight = arenaViewportEl.clientHeight;
    const unitX = (cell.col + 0.5) * BOARD.cell;
    const unitY = SURFACE_SIZE - (cell.row + 0.5) * BOARD.cell;
    const scaledSize = SURFACE_SIZE * cameraZoom;
    const desiredX = viewportWidth / 2 - unitX * cameraZoom + cameraPan.x;
    const desiredY = viewportHeight / 2 - unitY * cameraZoom + cameraPan.y;
    const translateX = scaledSize <= viewportWidth
      ? (viewportWidth - scaledSize) / 2
      : clamp(desiredX, viewportWidth - scaledSize, 0);
    const translateY = scaledSize <= viewportHeight
      ? (viewportHeight - scaledSize) / 2
      : clamp(desiredY, viewportHeight - scaledSize, 0);
    arenaSurfaceEl.style.transform = `translate(${translateX}px, ${translateY}px) scale(${cameraZoom})`;
  }

  function centerCameraOn(unit) {
    cameraPan = { x: 0, y: 0 };
    applyCamera(unit);
  }

  function panCamera(dx, dy) {
    cameraPan.x += dx;
    cameraPan.y += dy;
    applyCamera(activeActor);
  }

  function zoomCamera(delta) {
    cameraZoom = clamp(cameraZoom + delta, 0.55, 1.5);
    applyCamera(activeActor);
  }

  function cellOf(unit) {
    return unit ? board.get(unit.id) : undefined;
  }

  function distanceUnits(left, right) {
    const a = cellOf(left);
    const b = cellOf(right);
    if (!a || !b) return 99;
    return Math.abs(a.row - b.row) + Math.abs(a.col - b.col);
  }

  function inRange(actor, target) {
    if (!actor || !target) return false;
    return distanceUnits(actor, target) <= (actor.stats.range ?? 2) + terrainRangeBonus(actor);
  }

  function occupiedCells(exceptId) {
    const occupied = new Set();
    for (const unit of session.units) {
      if (!unit.alive || unit.id === exceptId) continue;
      const cell = board.get(unit.id);
      if (cell) occupied.add(`${cell.row},${cell.col}`);
    }
    return occupied;
  }

  function reachableCells(unit) {
    const start = cellOf(unit);
    if (!start) return [];
    const max = unit.stats.move ?? 1;
    const occupied = occupiedCells(unit.id);
    const startKey = terrainKey(start.row, start.col);
    const seen = new Map([[startKey, 0]]);
    const frontier = [{ ...start, distance: 0 }];
    const result = new Map();
    while (frontier.length) {
      frontier.sort((left, right) => left.distance - right.distance);
      const current = frontier.shift();
      if (current.distance > (seen.get(terrainKey(current.row, current.col)) ?? Infinity)) continue;
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const row = current.row + dr;
        const col = current.col + dc;
        const key = terrainKey(row, col);
        if (row < 0 || row >= BOARD.rows || col < 0 || col >= BOARD.cols) continue;
        if (occupied.has(key) || terrainBlocks(row, col)) continue;
        const distance = current.distance + terrainCost(row, col);
        if (distance > max) continue;
        if ((seen.get(key) ?? Infinity) <= distance) continue;
        seen.set(key, distance);
        frontier.push({ row, col, distance });
        result.set(key, { row, col, distance });
      }
    }
    return [...result.values()];
  }

  function boardCell(row, col) {
    return cellEls.get(`${row},${col}`);
  }

  function renderMoveCells() {
    for (const cell of boardGridEl.children) cell.classList.remove("move-target", "self-cell", "range-cell");
    if (!playerTurn || busy || !activeActor || followUpMode || turnMoved) return;
    const start = cellOf(activeActor);
    if (!start) return;
    boardCell(start.row, start.col)?.classList.add("self-cell");
    const range = activeActor.stats.range ?? 2;
    for (const cell of boardGridEl.children) {
      const row = Number(cell.dataset.row);
      const col = Number(cell.dataset.col);
      const distance = Math.abs(row - start.row) + Math.abs(col - start.col);
      if (distance > 0 && distance <= range) cell.classList.add("range-cell");
    }
    for (const move of reachableCells(activeActor)) {
      boardCell(move.row, move.col)?.classList.add("move-target");
    }
  }

  function moveUnitTo(unit, row, col) {
    board.set(unit.id, { row, col });
    positionFighter(unit.id, fighters.get(unit.label)?.el);
    centerCameraOn(unit);
    applyTerrain(unit);
    turnMoved = true;
    renderMoveCells();
    updateTargets();
    renderHand(activeActor);
    updateIntents();
    updateCaption(activeActor);
    logLine(`<span class="who">${escapeHtml(unit.name)}</span> repositions to ${row + 1}:${col + 1}.`, "sys");
  }

  function onCellClick(row, col) {
    if (!playerTurn || busy || !activeActor || followUpMode || turnMoved) return;
    const cell = boardCell(row, col);
    if (!cell?.classList.contains("move-target")) return;
    moveUnitTo(activeActor, row, col);
  }

  function autoAdvance(actor) {
    if (!actor) return;
    const foes = session.units.filter((unit) => unit.alive && unit.teamIndex !== actor.teamIndex);
    if (!foes.length) return;
    let budget = actor.stats.move ?? 1;
    let moved = false;
    while (budget > 0) {
      const current = cellOf(actor);
      if (!current) break;
      const nearest = Math.min(...foes.map((foe) => {
        const cell = cellOf(foe);
        return cell ? Math.abs(cell.row - current.row) + Math.abs(cell.col - current.col) : 99;
      }));
      if (nearest <= (actor.stats.range ?? 2)) break;
      const occupied = occupiedCells(actor.id);
      let best = null;
      let bestDistance = nearest;
      for (const [dr, dc] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const row = current.row + dr;
        const col = current.col + dc;
        if (row < 0 || row >= BOARD.rows || col < 0 || col >= BOARD.cols) continue;
        if (occupied.has(`${row},${col}`) || terrainBlocks(row, col)) continue;
        const distance = Math.min(...foes.map((foe) => {
          const cell = cellOf(foe);
          return cell ? Math.abs(cell.row - row) + Math.abs(cell.col - col) : 99;
        }));
        if (distance < bestDistance) {
          bestDistance = distance;
          best = { row, col };
        }
      }
      if (!best) break;
      const cost = terrainCost(best.row, best.col);
      if (cost > budget) break;
      budget -= cost;
      board.set(actor.id, best);
      positionFighter(actor.id, fighters.get(actor.label)?.el);
      moved = true;
    }
    if (moved) applyTerrain(actor);
  }

  function buildFighters() {
    alliesEl.innerHTML = "";
    enemiesEl.innerHTML = "";
    fighters = new Map();
    board = new Map();
    const counts = { 0: 0, 1: 0 };

    for (const live of session.units) {
      const side = live.teamIndex === 0 ? "ally" : "enemy";
      const index = counts[live.teamIndex]++;
      const start = START_CELLS[side][index] ?? { row: index % BOARD.rows, col: side === "ally" ? 1 : 4 };
      board.set(live.id, { ...start });
      const fighter = document.createElement("div");
      fighter.className = `fighter ${side}`;
      fighter.dataset.label = live.label;
      fighter.dataset.unitId = live.id;
      fighter.style.setProperty("--size", FIGHTER_SIZES[side][index] ?? FIGHTER_SIZES[side][0]);
      fighter.style.setProperty("--z", 2 + index);
      positionFighter(live.id, fighter);

      fighter.innerHTML = `
        ${side === "enemy" ? `<div class="intent-chip" hidden></div>` : ""}
        <div class="hp-plate">
          <div class="hp-num">${live.stats[vital] ?? 0}</div>
          <div class="hp-name"><b>${escapeHtml(live.name)}</b><span>${escapeHtml(live.team)}</span><i class="stack-chip" title="Total aura and buff stacks">Σ<b>0</b></i></div>
          <div class="hp-track"><div class="hp-fill"></div></div>
          ${resourceChips(live)}
          ${elementChips(live)}
          ${buffChips(live)}
          <div class="status-row">${statusPips(live)}</div>
        </div>
        <div class="sprite-wrap" role="img" aria-label="${escapeHtml(live.name)}">${SPRITES[live.name] || ""}</div>`;

      if (!SPRITES[live.name]) {
        $(".sprite-wrap", fighter).innerHTML = `<div style="height:120px;display:grid;place-items:center;font:700 2rem var(--mono);color:var(--neon)">${escapeHtml(live.name.slice(0, 2))}</div>`;
      }

      fighter.addEventListener("click", () => onFighterClick(live.id));
      fighter.style.setProperty("--i", index);
      fighter.classList.add("enter");
      window.setTimeout(() => fighter.classList.remove("enter"), 720);
      (side === "ally" ? alliesEl : enemiesEl).append(fighter);

      fighters.set(live.label, {
        el: fighter,
        hpFill: $(".hp-fill", fighter),
        hpNum: $(".hp-num", fighter),
        live,
        maxHp: maxHpFor(live),
      });
      updateFighter(live);
    }
  }

  function stackTotal(live) {
    return [...ELEMENTS, ...BUFF_STATS].reduce((total, name) => total + (live.stats[name] ?? 0), 0);
  }

  function updateFighter(live) {
    const fighter = fighters.get(live.label);
    if (!fighter) return;
    fighter.live = live;
    const hp = live.stats[vital] ?? 0;
    const ratio = clamp(hp / fighter.maxHp, 0, 1);
    fighter.hpFill.style.width = `${ratio * 100}%`;
    fighter.hpFill.classList.toggle("mid", ratio <= 0.55 && ratio > 0.26);
    fighter.hpFill.classList.toggle("low", ratio <= 0.26);
    fighter.hpNum.textContent = Math.max(0, Math.round(hp));
    fighter.el.classList.toggle("defeated", !live.alive);

    for (const chip of fighter.el.querySelectorAll(".res")) {
      const stat = chip.dataset.stat;
      const value = live.stats[stat] ?? 0;
      const base = live.definition.stats.find((entry) => entry.name === stat)?.value ?? value;
      const valueEl = chip.querySelector("b");
      if (valueEl) valueEl.textContent = value;
      chip.classList.toggle("up", value > base);
      chip.classList.toggle("down", value < base);
    }
    for (const chip of fighter.el.querySelectorAll(".elem")) {
      const element = chip.dataset.element;
      const value = live.stats[element] ?? 0;
      const valueEl = chip.querySelector("b");
      if (valueEl) valueEl.textContent = value;
      chip.classList.toggle("on", value > 0);
      chip.classList.toggle("off", value <= 0);
    }
    for (const chip of fighter.el.querySelectorAll(".buff")) {
      const buff = chip.dataset.buff;
      const value = live.stats[buff] ?? 0;
      const valueEl = chip.querySelector("b");
      if (valueEl) valueEl.textContent = value;
      chip.classList.toggle("on", value > 0);
      chip.classList.toggle("off", value <= 0);
    }
    const stackChip = fighter.el.querySelector(".stack-chip");
    if (stackChip) {
      const total = stackTotal(live);
      stackChip.querySelector("b").textContent = total;
      stackChip.classList.toggle("hot", total > 0);
    }
  }

  function syncAll() {
    for (const live of session.units) updateFighter(live);
    if (!session.units.some((unit) => unit.id === selectedTargetId && unit.alive)) {
      selectedTargetId = PlayEngine.defaultTarget(session, activeActor, vital);
    }
  }

  /* ------------------------------------------------------------- targeting */

  function contextTarget(actor) {
    if (!actor) return undefined;
    const options = PlayEngine.targetOptions(session, actor);
    const nearby = options.filter((unit) => inRange(actor, unit));
    const pool = nearby.length ? nearby : options;
    if (actor.teamIndex === 0) {
      return pool.find((unit) => unit.id === selectedTargetId)
        ?? [...pool].sort((a, b) => a.stats[vital] - b.stats[vital])[0];
    }
    return [...pool].sort((a, b) => a.stats[vital] - b.stats[vital])[0];
  }

  function allyContextTarget(actor) {
    if (!actor) return undefined;
    const options = PlayEngine.allyTargetOptions(session, actor);
    const nearby = options.filter((unit) => inRange(actor, unit));
    const pool = nearby.length ? nearby : options;
    return pool.find((unit) => unit.id === selectedAllyId)
      ?? [...pool].sort((a, b) =>
        (a.stats[vital] / maxHpFor(a)) - (b.stats[vital] / maxHpFor(b)))[0];
  }

  function abilityMode(ability) {
    const targeted = ability.effects.filter((effect) => effect.who === "target");
    if (!targeted.length) return "enemy";
    if (targeted.some((effect) => effect.kind === "deal")) return "enemy";
    if (targeted.some((effect) => effect.kind === "heal")) return "ally";
    if (targeted.some((effect) => effect.kind === "modify" && effect.amount < 0)) return "enemy";
    return "ally";
  }

  function abilityTarget(actor, ability) {
    return abilityMode(ability) === "ally" ? allyContextTarget(actor) : contextTarget(actor);
  }

  function onFighterClick(id) {
    if (!playerTurn || busy) return;
    const unit = session.units.find((candidate) => candidate.id === id);
    if (!unit || !unit.alive) return;
    if (chainSelectMode) {
      if (unit.teamIndex === 0 && unit.id !== followUpActor?.id) selectChainAlly(unit);
      return;
    }
    if (!inRange(activeActor, unit)) {
      logLine(`<span class="who">${escapeHtml(unit.name)}</span> is out of range.`, "sys");
      return;
    }
    if (unit.teamIndex === 1) {
      selectedTargetId = id;
    } else if (handHasSupport) {
      selectedAllyId = id;
    } else {
      return;
    }
    renderHand(activeActor);
    updateTargets();
    updateCaption(activeActor);
  }

  function updateCaption(actor) {
    if (!actor) {
      turnCaptionEl.textContent = "THE COURT IS WAITING";
      return;
    }
    if (chainSelectMode) {
      turnCaptionEl.textContent = `${(followUpActor?.name ?? "").toUpperCase()} · COMBO CHAIN · CHOOSE AN ALLY`;
      return;
    }
    if (chainedAction && chainActor) {
      const combo = followUpActor?.stats.combo ?? 0;
      turnCaptionEl.textContent = `${chainActor.name.toUpperCase()} · CHAINED ACTION · COMBO ${combo}`;
      return;
    }
    const target = actor.teamIndex === 0 ? contextTarget(actor) : undefined;
    const ally = handHasSupport && actor.teamIndex === 0 ? allyContextTarget(actor) : undefined;
    const mode = followUpMode ? "FOLLOW-UP" : actor.teamIndex === 0 ? (auto ? "AUTO" : "YOUR TURN") : "ENEMY TURN";
    const combo = actor.stats.combo ?? 0;
    const targetLabel = target
      ? inRange(actor, target) ? ` · TARGET ${target.name.toUpperCase()}` : " · MOVE TO ENGAGE"
      : "";
    const allyLabel = ally
      ? inRange(actor, ally) ? ` · ALLY ${ally.name.toUpperCase()}` : ""
      : "";
    turnCaptionEl.textContent = `${actor.name.toUpperCase()} · ${mode}${combo > 0 ? ` · COMBO ${combo}` : ""}${targetLabel}${allyLabel}`;
  }

  function updateIntents() {
    for (const fighter of fighters.values()) {
      const chip = fighter.el.querySelector(".intent-chip");
      if (chip) {
        chip.hidden = true;
        chip.textContent = "";
      }
    }
    if (!playerTurn || busy || followUpMode || !activeActor) return;
    for (const fighter of fighters.values()) {
      const live = session.units.find((unit) => unit.label === fighter.live.label);
      if (!live || !live.alive || live.teamIndex !== 1) continue;
      const choice = chooseEnemyAction(live, false);
      if (!choice.target) continue;
      const chip = fighter.el.querySelector(".intent-chip");
      if (chip) {
        chip.hidden = false;
        chip.textContent = `${choice.action} → ${choice.target.name}`;
      }
    }
  }

  function updateTargets() {
    for (const fighter of fighters.values()) {
      const live = session.units.find((unit) => unit.label === fighter.live.label) ?? fighter.live;
      const inReach = activeActor ? inRange(activeActor, live) : false;
      const canChain = chainSelectMode && live.teamIndex === 0 && live.alive && live.id !== followUpActor?.id;
      const canTarget = !chainSelectMode && playerTurn && !busy && live.teamIndex === 1 && live.alive && inReach;
      const canSupport = !chainSelectMode && playerTurn && !busy && handHasSupport && live.teamIndex === 0 && live.alive && inReach;
      fighter.el.classList.toggle("targetable", canTarget);
      fighter.el.classList.toggle("targeted", canTarget && live.id === selectedTargetId);
      fighter.el.classList.toggle("ally-targetable", canSupport || canChain);
      fighter.el.classList.toggle("ally-targeted", canSupport && live.id === selectedAllyId);
      fighter.el.classList.toggle("threatened", !playerTurn && live.id === threatenedId && live.alive);
      fighter.el.classList.toggle("out-of-range", playerTurn && live.teamIndex === 1 && !inReach && live.alive);
    }
  }

  /* ----------------------------------------------------------------- cards */

  function expressionLabel(expression) {
    if (!expression) return "?";
    if (expression.type === "number") return expression.raw;
    if (expression.type === "reference") return `${expression.who.toUpperCase()}.${expression.stat.toUpperCase()}`;
    if (expression.type === "unary") return `-${expressionLabel(expression.value)}`;
    if (expression.type === "binary") return `${expressionLabel(expression.left)} ${expression.operator} ${expressionLabel(expression.right)}`;
    return "?";
  }

  function conditionLabel(condition) {
    if (!condition) return "";
    if (condition.type === "not") return `not (${conditionLabel(condition.value)})`;
    if (condition.type === "logic") return `(${conditionLabel(condition.left)} ${condition.operator} ${conditionLabel(condition.right)})`;
    return `${expressionLabel(condition.left)} ${condition.operator} ${expressionLabel(condition.right)}`;
  }

  function effectLabel(effect) {
    if (effect.kind === "deal") return `Deal ${expressionLabel(effect.amount)} to ${effect.who}.`;
    if (effect.kind === "heal") return `Restore ${expressionLabel(effect.amount)} to ${effect.who}.`;
    return `${effect.amount >= 0 ? "Gain" : "Lose"} ${Math.abs(effect.amount)} ${effect.stat.toUpperCase()}.`;
  }

  function cardTypeFor(ability) {
    if (ability.effects.some((effect) => effect.kind === "deal")) return ability.priority >= 3 ? "hex" : "strike";
    if (ability.effects.some((effect) => effect.kind === "heal")) return "mend";
    if (ability.effects.some((effect) => effect.kind === "modify")) return "ward";
    return "basic";
  }

  function cardMarkup(card, blocked) {
    const stamp = card.dormant ? "DORMANT" : card.locked ? "LOCKED" : card.rangeBlocked ? "RANGE" : "";
    return `
      <span class="cost">${card.cost}</span>
      <span class="titlebar"><b>${escapeHtml(card.name)}</b><span>${card.type.toUpperCase()}</span></span>
      <span class="card-art">
        <span class="orb"></span>
        <span class="streak" style="--sr:${card.type === "strike" ? "-28deg" : card.type === "mend" ? "18deg" : "-8deg"}"></span>
        <span class="glyph">${GLYPHS[card.type] || "✧"}</span>
        ${stamp ? `<span class="stamp">${stamp}</span>` : ""}
      </span>
      <span class="card-desc">${escapeHtml(card.desc)}</span>
      <span class="card-owner">${escapeHtml(card.owner)}</span>`;
  }

  function assistDefinition() {
    return program.units.find((unit) => unit.name === selectedAssist);
  }

  function assistAbility() {
    const definition = assistDefinition();
    if (!definition) return null;
    return [...definition.abilities]
      .sort((left, right) => right.priority - left.priority || left.declarationOrder - right.declarationOrder)[0] ?? null;
  }

  function assistReady(actor) {
    return Boolean(actor) && !followUpMode && !assistUsedThisTurn
      && ((actor.stats.combo ?? 0) >= 2 || resonance >= 100);
  }

  function gainResonance(amount) {
    const before = resonance;
    resonance = clamp(resonance + amount, 0, 100);
    if (resonanceFillEl) {
      resonanceFillEl.style.width = `${resonance}%`;
      resonanceFillEl.parentElement?.classList.toggle("ready", resonance >= 100);
    }
    if (before < 100 && resonance >= 100) showBanner("RESONANCE", "acid", 850);
  }

  function canAssist() {
    return playerTurn && !busy && assistReady(activeActor);
  }

  function buildCards(actor) {
    const cards = [...actor.definition.abilities]
      .sort((left, right) => right.priority - left.priority || left.declarationOrder - right.declarationOrder)
      .map((ability) => {
        const mode = abilityMode(ability);
        const target = mode === "ally" ? allyContextTarget(actor) : contextTarget(actor);
        const dormant = disabledRules.includes(PlayEngine.entityRuleKey(actor.name, "ability", ability.name));
        const needsTarget = ability.effects.some((effect) => effect.who === "target");
        const rangeBlocked = needsTarget && (!target || !inRange(actor, target));
        let locked = false;
        if (!dormant && !rangeBlocked && ability.unlock) {
          try {
            locked = !PlayEngine.testCondition(ability.unlock, { self: actor, target });
          } catch {
            locked = true;
          }
        }
        return {
          action: ability.name,
          name: ability.name,
          owner: actor.name,
          type: cardTypeFor(ability),
          cost: ability.priority,
          desc: ability.effects.map(effectLabel).join(" "),
          dormant,
          locked,
          rangeBlocked,
          mode,
          targetId: target?.id ?? "",
          unlockText: ability.unlock ? conditionLabel(ability.unlock) : "",
        };
      });

    if (actor.teamIndex === 0) {
      cards.push({
        action: "attack",
        name: "Strike",
        owner: actor.name,
        type: "basic",
        cost: "★",
        desc: `Deal ${actor.stats.atk ?? 0} to target.`,
        dormant: false,
        locked: false,
        rangeBlocked: !contextTarget(actor) || !inRange(actor, contextTarget(actor)),
        mode: "enemy",
        targetId: contextTarget(actor)?.id ?? "",
      });
      cards.push({
        action: "pass",
        name: followUpMode ? "End" : "Pass",
        owner: actor.name,
        type: "basic",
        cost: "–",
        desc: followUpMode ? "End the follow-up and continue." : "Yield the turn. The court advances.",
        dormant: false,
        locked: false,
        mode: "enemy",
        targetId: "",
      });
    }

    if (followUpMode && !chainedAction && !chainSelectMode && actor.teamIndex === 0) {
      const hasOtherAlly = session.units.some((unit) => unit.alive && unit.teamIndex === 0 && unit.id !== actor.id);
      if (hasOtherAlly) {
        cards.unshift({
          action: "__chain__",
          name: "Chain",
          owner: "COMBO",
          type: "basic",
          cost: "↻",
          desc: "Let another ally act immediately.",
          dormant: false,
          locked: false,
          mode: "chain",
          targetId: "",
        });
      }
    }

    if (actor.teamIndex === 0 && assistReady(actor)) {
      const ability = assistAbility();
      if (ability) {
        cards.push({
          action: "__assist__",
          name: `${selectedAssist} · ${ability.name}`,
          owner: `ASSIST ${selectedAssist}`,
          type: cardTypeFor(ability),
          cost: "FREE",
          desc: ability.effects.map(effectLabel).join(" "),
          dormant: false,
          locked: false,
          mode: "assist",
          targetId: "",
        });
      }
    }
    return cards;
  }

  function renderHand(actor) {
    handEl.innerHTML = "";
    if (!actor) {
      drawCountEl.textContent = "0";
      return;
    }
    if (chainSelectMode) {
      handHasSupport = false;
      handEl.classList.remove("enemy-hand", "followup-hand");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "card";
      button.dataset.type = "basic";
      button.dataset.action = "cancel-chain";
      button.innerHTML = cardMarkup({ name: "Cancel", type: "basic", cost: "–", desc: "Return to the follow-up.", owner: "CHAIN", dormant: false, locked: false }, false);
      button.addEventListener("click", () => cancelChainSelect());
      handEl.append(button);
      drawCountEl.textContent = "0";
      return;
    }
    const cards = buildCards(actor);
    handHasSupport = cards.some((card) => card.mode === "ally" && !card.dormant && !card.locked);
    handEl.classList.toggle("enemy-hand", actor.teamIndex === 1);
    handEl.classList.toggle("followup-hand", followUpMode);
    for (const card of cards) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "card";
      button.dataset.type = card.type;
      button.dataset.action = card.action;
      const blocked = busy || !playerTurn || card.dormant || card.locked || card.rangeBlocked;
      if (card.dormant) button.classList.add("dormant");
      if (card.locked) button.classList.add("locked");
      if (card.rangeBlocked) button.classList.add("range-blocked");
      button.disabled = blocked;
      button.title = card.dormant
        ? `${card.name} · dormant in this randomized loadout`
        : card.locked
          ? `${card.name} · locked${card.unlockText ? ` until ${card.unlockText}` : " by its DunMa unlock condition"}`
          : card.rangeBlocked
            ? `${card.name} · target is out of range`
            : `${card.name} · ${card.desc}`;
      button.innerHTML = cardMarkup(card, blocked);
      button.addEventListener("click", () => onCard(card));
      handEl.append(button);
    }
    drawCountEl.textContent = cards.filter((card) => !card.dormant).length;
  }

  function chooseEnemyAction(actor, followUp = false) {
    const foes = PlayEngine.targetOptions(session, actor).filter((unit) => inRange(actor, unit));
    const target = PlayEngine.randomTarget(session, actor, followUp ? 0x27d4eb2f : 0, foes.map((unit) => unit.id)) ?? foes[0];
    const ability = target ? PlayEngine.abilityOptions(actor, target, disabledRules)[0] : null;
    return { action: ability?.name ?? (target ? "attack" : "pass"), target };
  }

  function chooseAutoAction(actor) {
    const enemy = contextTarget(actor);
    const ally = allyContextTarget(actor);
    const hp = actor.stats[vital] ?? 0;
    const max = maxHpFor(actor);
    const allyRatio = ally ? (ally.stats[vital] ?? 0) / maxHpFor(ally) : 1;
    const desperate = allyRatio < 0.6 || hp < max * 0.5;
    const candidates = [];

    for (const ability of actor.definition.abilities) {
      if (disabledRules.includes(PlayEngine.entityRuleKey(actor.name, "ability", ability.name))) continue;
      const mode = abilityMode(ability);
      const target = mode === "ally" ? ally : enemy;
      if (!target) continue;
      if (ability.effects.some((effect) => effect.who === "target") && !inRange(actor, target)) continue;
      let unlocked = true;
      try {
        unlocked = !ability.unlock || PlayEngine.testCondition(ability.unlock, { self: actor, target });
      } catch {
        unlocked = false;
      }
      if (!unlocked) continue;

      let score = ability.priority;
      if (ability.effects.some((effect) => effect.kind === "heal")) score += desperate ? 30 : 5;
      if (ability.effects.some((effect) => effect.kind === "deal")) score += 12;
      if (ability.effects.some((effect) => effect.kind === "modify" && effect.amount > 0 && effect.who === "target")) score += 6;
      if (ability.effects.some((effect) => effect.kind === "modify" && effect.amount < 0 && effect.who === "target")) score += 8;
      candidates.push({ ability, target, score });
    }

    candidates.sort((left, right) => right.score - left.score);
    const best = candidates[0];
    if (best) return { action: best.ability.name, target: best.target };
    if (enemy && inRange(actor, enemy)) return { action: "attack", target: enemy };
    return { action: "pass", target: undefined };
  }

  async function resolveFollowUpAction(actor, action, target) {
    followUpMode = false;
    followUpActor = null;
    updateTargets();
    const before = session.events.length;
    session = PlayEngine.runAction(session, activeProgram, actor.id, action, target?.id ?? "", disabledRules, { followUp: true });
    await animateEvents(before);
    syncAll();
    updateHud();
    gainResonance(6);
  }

  async function tryFusion(actor, skillName, targetId) {
    if (!actor || !skillName || skillName === "attack" || skillName === "pass" || skillName.startsWith("__")) return;
    const previous = lastPartySkill;
    if (!previous) {
      lastPartySkill = { name: skillName, actorId: actor.id };
      return;
    }
    const recipe = FUSIONS.find((entry) =>
      (entry.a === previous.name && entry.b === skillName)
      || (entry.a === skillName && entry.b === previous.name));
    if (!recipe) {
      lastPartySkill = { name: skillName, actorId: actor.id };
      return;
    }

    lastPartySkill = null;
    showBanner(`FUSION · ${recipe.name}`, "acid", 1100);
    logLine(`<span class="who">FUSION</span> ${escapeHtml(previous.name)} + ${escapeHtml(skillName)} → ${escapeHtml(recipe.name)}`, "good");

    const lastTarget = targetId ? session.units.find((unit) => unit.id === targetId) : null;
    const enemyId = lastTarget?.teamIndex === 1 ? targetId : selectedTargetId;
    const allyId = lastTarget?.teamIndex === 0 ? targetId : (selectedAllyId || actor.id);
    const before = session.events.length;
    const result = PlayEngine.runAssist(session, activeProgram, "Fusion", enemyId, allyId, recipe.ability);
    session = result.session;
    if (result.assist) addAssistFighter(result.assist);
    await animateEvents(before);
    syncAll();
    if (result.assist) removeAssistFighter(result.assist.label);
    gainResonance(5);
    updateHud();
  }

  async function beginFollowUp(actor) {
    if (!actor || !actor.alive || (actor.stats.combo ?? 0) <= 0 || session.finished) return false;
    followUpMode = true;
    followUpActor = actor;
    chainSelectMode = false;
    chainActor = null;
    chainedAction = false;
    activeActor = actor;
    playerTurn = actor.teamIndex === 0 && !auto;
    updateComboMeter();
    const followUpFoes = PlayEngine.targetOptions(session, actor).filter((unit) => inRange(actor, unit));
    threatenedId = actor.teamIndex === 1 ? (PlayEngine.randomTarget(session, actor, 0x27d4eb2f, followUpFoes.map((unit) => unit.id))?.id ?? "") : "";
    turnMoved = true;
    setActor(actor);
    updateTurnOrder();
    renderHand(actor);
    updateTargets();
    renderMoveCells();
    updateIntents();
    updateCaption(actor);
    showBanner("FOLLOW-UP", "acid", 850);
    logLine(`<span class="who">${escapeHtml(actor.name)}</span> can chain a follow-up · combo ${actor.stats.combo}`, "good");

    if (actor.teamIndex === 1 || auto) {
      busy = true;
      await sleep(520 / speed);
      if (!followUpMode || finished) return true;
      if (actor.teamIndex === 0) {
        const choice = chooseAutoAction(actor);
        await resolveFollowUpAction(actor, choice.action, choice.target);
        await tryFusion(actor, choice.action, choice.target?.id ?? "");
      } else {
        const choice = chooseEnemyAction(actor, true);
        await resolveFollowUpAction(actor, choice.action, choice.target);
      }
      busy = false;
      if (session.finished) finish();
      else nextTurn();
    }
    return true;
  }

  function cancelChainSelect() {
    chainSelectMode = false;
    renderHand(followUpActor);
    updateTargets();
    updateCaption(followUpActor);
    updateTurnOrder();
  }

  function selectChainAlly(unit) {
    chainSelectMode = false;
    chainActor = unit;
    chainedAction = true;
    activeActor = unit;
    setActor(unit);
    centerCameraOn(unit);
    renderHand(unit);
    updateTargets();
    updateCaption(unit);
    updateTurnOrder();
  }

  async function onFollowUpCard(card) {
    if (!followUpMode || busy) return;

    if (card.action === "__chain__") {
      chainSelectMode = true;
      renderHand(followUpActor);
      updateTargets();
      updateIntents();
      updateCaption(followUpActor);
      return;
    }

    if (card.action === "pass") {
      followUpMode = false;
      followUpActor = null;
      chainSelectMode = false;
      chainActor = null;
      chainedAction = false;
      nextTurn();
      return;
    }

    const actor = chainedAction ? chainActor : followUpActor;
    if (!actor) return;
    const target = card.mode === "ally" ? allyContextTarget(actor) : contextTarget(actor);
    if (card.action !== "pass" && target && !inRange(actor, target)) {
      logLine(`<span class="who">${escapeHtml(target.name)}</span> is out of range.`, "sys");
      return;
    }

    playerTurn = false;
    busy = true;
    turnSerial += 1;
    updateTargets();

    if (chainedAction) {
      const before = session.events.length;
      session = PlayEngine.runAction(session, activeProgram, actor.id, card.action, target?.id ?? "", disabledRules, { deferAdvance: true });
      await animateEvents(before);
      syncAll();
      const owner = session.units.find((unit) => unit.id === followUpActor.id);
      if (owner) owner.stats.combo = Math.max(0, (owner.stats.combo ?? 0) - 1);
      gainResonance(6);
    } else {
      await resolveFollowUpAction(actor, card.action, target);
    }
    await tryFusion(actor, card.action, target?.id ?? "");
    registerChain(actor);

    followUpMode = false;
    followUpActor = null;
    chainSelectMode = false;
    chainActor = null;
    chainedAction = false;
    busy = false;
    updateHud();
    if (session.finished) finish();
    else nextTurn();
  }

  function addAssistFighter(live) {
    const fighter = document.createElement("div");
    fighter.className = "fighter ally assist-temp";
    fighter.dataset.label = live.label;
    const anchor = activeActor ? board.get(activeActor.id) : { row: 25, col: 25 };
    const anchorCol = clamp((anchor?.col ?? 25) + 3, 0, BOARD.cols - 1);
    const anchorRow = clamp((anchor?.row ?? 25) + 1, 0, BOARD.rows - 1);
    fighter.style.setProperty("--left", `${((anchorCol + 0.5) / BOARD.cols) * 100}%`);
    fighter.style.setProperty("--bottom", `${((anchorRow + 0.5) / BOARD.rows) * 100}%`);
    fighter.style.setProperty("--size", "clamp(48px, 4.8vw, 68px)");
    fighter.style.setProperty("--z", 16);
    fighter.innerHTML = `
      <div class="hp-plate">
        <div class="hp-num">${live.stats[vital] ?? 0}</div>
        <div class="hp-name"><b>${escapeHtml(live.name)}</b><span>ASSIST</span></div>
        <div class="hp-track"><div class="hp-fill"></div></div>
      </div>
      <div class="sprite-wrap" role="img" aria-label="${escapeHtml(live.name)}">${SPRITES[live.name] || ""}</div>`;
    alliesEl.append(fighter);
    fighter.classList.add("enter");
    window.setTimeout(() => fighter.classList.remove("enter"), 720);
    const record = {
      el: fighter,
      hpFill: $(".hp-fill", fighter),
      hpNum: $(".hp-num", fighter),
      live,
      maxHp: maxHpFor(live),
    };
    fighters.set(live.label, record);
    updateFighter(live);
    return record;
  }

  function removeAssistFighter(label) {
    const record = fighters.get(label);
    if (record) record.el.remove();
    fighters.delete(label);
  }

  async function onAssistCard() {
    if (!canAssist() || busy) return;
    const actor = activeActor;
    if (!actor) return;
    playerTurn = false;
    busy = true;
    turnSerial += 1;
    updateTargets();

    const before = session.events.length;
    const result = PlayEngine.runAssist(session, activeProgram, selectedAssist, selectedTargetId, selectedAllyId);
    session = result.session;
    if (result.assist) addAssistFighter(result.assist);

    await animateEvents(before);
    syncAll();
    if (result.assist) removeAssistFighter(result.assist.label);
    registerChain(actor);

    const refreshed = session.units.find((unit) => unit.id === actor.id);
    if (resonance >= 100) {
      resonance = 0;
      if (resonanceFillEl) {
        resonanceFillEl.style.width = "0%";
        resonanceFillEl.parentElement?.classList.remove("ready");
      }
    } else if (refreshed) {
      refreshed.stats.combo = Math.max(0, (refreshed.stats.combo ?? 0) - 2);
    }
    assistUsedThisTurn = true;
    busy = false;
    gainResonance(4);

    if (session.finished) {
      finish();
      return;
    }
    playerTurn = true;
    updateHud();
    renderHand(refreshed ?? actor);
    updateTargets();
    updateCaption(refreshed ?? actor);
  }

  async function onCard(card) {
    if (followUpMode) return onFollowUpCard(card);
    if (card.action === "__assist__") return onAssistCard();
    if (!playerTurn || busy) return;
    const actor = activeActor;
    if (!actor) return;
    const target = card.mode === "ally" ? allyContextTarget(actor) : contextTarget(actor);
    if (card.action !== "pass" && target && !inRange(actor, target)) {
      logLine(`<span class="who">${escapeHtml(target.name)}</span> is out of range.`, "sys");
      return;
    }
    playerTurn = false;
    busy = true;
    turnSerial += 1;
    updateTargets();
    const before = session.events.length;
    session = PlayEngine.runAction(session, activeProgram, actor.id, card.action, target?.id ?? "", disabledRules);
    await animateEvents(before);
    syncAll();
    await tryFusion(actor, card.action, target?.id ?? "");
    registerChain(actor);
    busy = false;
    updateHud();
    gainResonance(8);
    if (session.finished) {
      finish();
      return;
    }
    const after = session.units.find((unit) => unit.id === actor.id);
    if (after?.alive && (after.stats.combo ?? 0) > 0) beginFollowUp(after);
    else nextTurn();
  }

  /* --------------------------------------------------------------- playback */

  function logLine(text, tone = "") {
    const line = document.createElement("div");
    line.className = `log-line ${tone}`;
    line.innerHTML = text;
    logEl.append(line);
    while (logEl.children.length > 7) logEl.firstElementChild.remove();
  }

  function showBanner(text, tone = "", duration = 1200) {
    bannerEl.className = `banner ${tone}`;
    bannerEl.textContent = text;
    void bannerEl.offsetWidth;
    bannerEl.classList.add("show");
    window.setTimeout(() => bannerEl.classList.remove("show"), duration);
  }

  function setActor(live) {
    for (const fighter of fighters.values()) fighter.el.classList.remove("acting");
    if (live) fighters.get(live.label)?.el.classList.add("acting");
  }

  function updateTurnOrder() {
    turnOrderEl.innerHTML = "";
    if (!session) return;
    const entries = [];
    if (followUpMode && followUpActor) entries.push({ unit: chainedAction && chainActor ? chainActor : followUpActor, followUp: true });
    entries.push(...session.order
      .slice(session.activeIndex)
      .map((id) => session.units.find((unit) => unit.id === id))
      .filter((unit) => unit && unit.alive)
      .map((unit) => ({ unit, followUp: false })));
    for (const entry of entries.slice(0, 6)) {
      const chip = document.createElement("span");
      chip.className = `order-chip ${entry.unit.teamIndex === 0 ? "ally" : "enemy"}${entry.followUp ? " followup" : ""}`;
      chip.textContent = entry.followUp ? `${entry.unit.name} ↻` : entry.unit.name;
      turnOrderEl.append(chip);
    }
  }

  function updateComboMeter() {
    const meterSource = chainedAction ? followUpActor : activeActor;
    const actor = meterSource ? (session?.units.find((unit) => unit.id === meterSource.id) ?? meterSource) : null;
    const combo = actor?.stats.combo ?? 0;
    comboValueEl.textContent = combo;
    const orb = comboValueEl.closest(".energy-orb");
    orb.classList.toggle("charged", combo > 0);
    orb.classList.remove("spent");
    void orb.offsetWidth;
    if (combo > 0) orb.classList.add("spent");
    comboPipsEl.innerHTML = Array.from({ length: 5 }, (_, index) => `<span class="${index < combo ? "on" : ""}"></span>`).join("");
  }

  function updateChain() {
    chainValueEl.textContent = chainCount;
    const fill = chainBarEl.querySelector("i");
    if (fill) fill.style.width = `${Math.min(100, chainCount * 10)}%`;
    chainBarEl.classList.toggle("hot", chainCount >= 5);
  }

  function resetChain() {
    chainCount = 0;
    lastChainActorId = "";
    updateChain();
  }

  function registerChain(actor) {
    if (!actor || session.finished) return;
    const gain = lastChainActorId && lastChainActorId !== actor.id ? 2 : 1;
    const before = chainCount;
    chainCount += gain;
    lastChainActorId = actor.id;
    const live = session.units.find((unit) => unit.id === actor.id);
    const target = session.units.find((unit) => unit.id === selectedTargetId);
    if (chainCount >= 10) {
      if (live) { live.stats.might = Math.min(6, (live.stats.might ?? 0) + 2); updateFighter(live); }
      if (target) { target.stats.def = Math.max(0, (target.stats.def ?? 0) - 2); updateFighter(target); }
      logLine("<span class=\"who\">CHAIN BREAK</span> · party might up, target DEF down.", "good");
      chainCount = 0;
      lastChainActorId = "";
    } else if (chainCount >= 5 && before < 5) {
      if (live) { live.stats.might = Math.min(6, (live.stats.might ?? 0) + 1); updateFighter(live); }
      if (target) { target.stats.def = Math.max(0, (target.stats.def ?? 0) - 1); updateFighter(target); }
      logLine("<span class=\"who\">CHAIN SURGE</span> · +1 might, target DEF -1.", "good");
    }
    updateChain();
  }

  function updateHud() {
    roundChipEl.textContent = `ROUND ${session.round}`;
    seedChipEl.textContent = `SEED ${battleDecl.seed}`;
    updateComboMeter();
    discardCountEl.textContent = session.turn;
    loadoutChipEl.textContent = `LOADOUT ${loadoutSeed.toString(36).slice(-4).toUpperCase()}`;
    const dormant = [];
    for (const name of new Set(battleDecl.teams.flatMap((team) => team.units))) {
      const definition = program.units.find((unit) => unit.name === name);
      if (!definition) continue;
      const off = definition.abilities
        .filter((ability) => disabledRules.includes(PlayEngine.entityRuleKey(name, "ability", ability.name)))
        .map((ability) => ability.name);
      const offPassives = definition.passives
        .filter((passive) => disabledRules.includes(PlayEngine.entityRuleKey(name, "passive", passive.name)))
        .map((passive) => passive.name);
      if (off.length || offPassives.length) dormant.push(`${name}: ${[...off, ...offPassives].join(", ")}`);
    }
    loadoutChipEl.title = `Randomized DunMa loadout · seed ${loadoutSeed}\n${dormant.join("\n") || "Every declared rule is active."}`;
  }

  async function nextTurn() {
    if (!started || finished) return;
    const serial = ++turnSerial;
    const actor = PlayEngine.activeUnit(session);
    if (!actor) {
      finish();
      return;
    }
    activeActor = actor;
    assistUsedThisTurn = false;
    turnMoved = false;
    playerTurn = actor.teamIndex === 0 && !auto;
    updateComboMeter();
    if (!selectedTargetId || !session.units.some((unit) => unit.id === selectedTargetId && unit.alive)) {
      selectedTargetId = PlayEngine.defaultTarget(session, actor, vital);
    }
    const allies = PlayEngine.allyTargetOptions(session, actor);
    if (!selectedAllyId || !allies.some((unit) => unit.id === selectedAllyId)) {
      selectedAllyId = [...allies].sort((a, b) =>
        (a.stats[vital] / maxHpFor(a)) - (b.stats[vital] / maxHpFor(b)))[0]?.id ?? "";
    }
    threatenedId = "";
    setActor(actor);
    centerCameraOn(actor);
    roundChipEl.textContent = `ROUND ${session.round}`;
    updateTurnOrder();
    renderHand(actor);
    updateTargets();
    renderMoveCells();
    updateIntents();
    updateCaption(actor);

    if (playerTurn) return;

    busy = true;
    updateTargets();
    await sleep(620 / speed);
    if (serial !== turnSerial || finished) return;
    autoAdvance(actor);
    if (actor.teamIndex === 1) {
      const foes = PlayEngine.targetOptions(session, actor).filter((unit) => inRange(actor, unit));
      threatenedId = PlayEngine.randomTarget(session, actor, 0, foes.map((unit) => unit.id))?.id ?? "";
    }
    updateTargets();

    const before = session.events.length;
    let autoSkill = null;
    let autoTargetId = "";
    if (actor.teamIndex === 0) {
      const choice = chooseAutoAction(actor);
      autoSkill = choice.action;
      autoTargetId = choice.target?.id ?? "";
      session = PlayEngine.runAction(session, activeProgram, actor.id, choice.action, choice.target?.id ?? "", disabledRules);
    } else {
      const choice = chooseEnemyAction(actor);
      session = PlayEngine.runAction(session, activeProgram, actor.id, choice.action, choice.target?.id ?? "", disabledRules);
    }
    await animateEvents(before);
    syncAll();
    if (autoSkill) await tryFusion(actor, autoSkill, autoTargetId);
    if (actor.teamIndex === 0) registerChain(actor);
    else resetChain();
    busy = false;
    updateHud();
    if (actor.teamIndex === 1) gainResonance(5);
    if (session.finished) {
      finish();
      return;
    }
    const after = session.units.find((unit) => unit.id === actor.id);
    if (after?.alive && (after.stats.combo ?? 0) > 0) beginFollowUp(after);
    else nextTurn();
  }

  function eventDelay(event) {
    let base = 130;
    if (event.kind === "action" && event.stat === undefined) base = 270;
    else if (event.kind === "passive" && event.stat === undefined) base = 90;
    else if (event.stat === "hp") base = 210;
    else if (event.stat) base = 150;
    if (event.kind === "system") base = 120;
    return base / speed;
  }

  async function animateEvents(fromIndex) {
    const events = session.events.slice(fromIndex);
    for (const event of events) {
      if (finished) break;
      applyEvent(event);
      await sleep(eventDelay(event));
    }
  }

  /* ------------------------------------------------------------ event→stage */

  function fxCenter(record) {
    const arenaRect = arenaEl.getBoundingClientRect();
    const rect = record.el.getBoundingClientRect();
    return {
      x: rect.left - arenaRect.left + rect.width / 2,
      y: rect.top - arenaRect.top + rect.height * 0.52,
      w: rect.width,
    };
  }

  function floatNumber(record, text, tone = "") {
    const point = fxCenter(record);
    const node = document.createElement("div");
    node.className = `float ${tone}`;
    node.textContent = text;
    node.style.left = `${point.x + (Math.random() - 0.5) * point.w * 0.35}px`;
    node.style.top = `${point.y - 10 + (Math.random() - 0.5) * 24}px`;
    fxEl.append(node);
    window.setTimeout(() => node.remove(), 1050);
  }

  function burst(record, kind, power = 1) {
    const point = fxCenter(record);
    const count = kind === "harm" ? 2 : 1;

    if (kind === "harm") {
      const shock = document.createElement("div");
      shock.className = "shockwave";
      shock.style.left = `${point.x}px`;
      shock.style.top = `${point.y}px`;
      shock.style.width = `${point.w * 1.1}px`;
      shock.style.height = `${point.w * 1.1}px`;
      fxEl.append(shock);
      window.setTimeout(() => shock.remove(), 460);
      shake();
    }

    for (let index = 0; index < count; index += 1) {
      const ring = document.createElement("div");
      ring.className = `spark-ring ${kind === "heal" ? "heal" : kind === "buff" ? "buff" : ""}`;
      ring.style.left = `${point.x}px`;
      ring.style.top = `${point.y}px`;
      ring.style.setProperty("--s", `${clamp(point.w * (0.75 + power * 0.03), 60, 190)}px`);
      fxEl.append(ring);
      window.setTimeout(() => ring.remove(), 650);
    }

    if (kind === "harm") {
      for (let index = 0; index < 3; index += 1) {
        const line = document.createElement("div");
        line.className = "speed-line";
        line.style.left = `${point.x}px`;
        line.style.top = `${point.y}px`;
        line.style.setProperty("--r", `${Math.random() * 360}deg`);
        line.style.setProperty("--len", `${point.w * (0.5 + Math.random() * 0.8)}px`);
        fxEl.append(line);
        window.setTimeout(() => line.remove(), 400);
      }
    }
  }

  function slash(record, power = 1) {
    const point = fxCenter(record);
    const node = document.createElement("div");
    node.className = "slash";
    node.style.left = `${point.x}px`;
    node.style.top = `${point.y}px`;
    node.style.setProperty("--r", `${Math.random() * 360}deg`);
    node.style.setProperty("--s", `${clamp(point.w * (0.9 + power * 0.04), 90, 300)}px`);
    fxEl.append(node);
    window.setTimeout(() => node.remove(), 560);
  }

  function shake() {
    gameEl.classList.remove("quake");
    void gameEl.offsetWidth;
    gameEl.classList.add("quake");
    window.setTimeout(() => gameEl.classList.remove("quake"), 320);
  }

  function lunge(record) {
    const className = record.live.teamIndex === 0 ? "lunge-right" : "lunge-left";
    record.el.classList.remove("lunge-right", "lunge-left");
    void record.el.offsetWidth;
    record.el.classList.add(className);
    window.setTimeout(() => record.el.classList.remove(className), 340);
  }

  function hit(record) {
    record.el.classList.remove("hit");
    void record.el.offsetWidth;
    record.el.classList.add("hit");
    window.setTimeout(() => record.el.classList.remove("hit"), 360);
  }

  function cast(record) {
    record.el.classList.remove("cast");
    void record.el.offsetWidth;
    record.el.classList.add("cast");
    window.setTimeout(() => record.el.classList.remove("cast"), 620);
  }

  function applyEvent(event) {
    const target = event.target ? fighters.get(event.target) : null;
    const source = event.source ? fighters.get(event.source) : null;

    if (event.kind === "action" && event.stat === undefined) {
      if (source) lunge(source);
      logLine(`<span class="who">${escapeHtml(event.label || "action")}</span>`, "action");
      return;
    }

    if (event.kind === "passive" && event.stat === undefined) {
      if (target) {
        target.el.classList.add("acting");
        window.setTimeout(() => {
          if (!target.el.classList.contains("defeated")) target.el.classList.remove("acting");
        }, 260);
      }
      logLine(escapeHtml(event.label || "passive"), "passive");
      return;
    }

    if (event.kind === "system") {
      logLine(escapeHtml(event.label || "system"), "sys");
      return;
    }

    if (!target || event.stat === undefined || event.before === undefined || event.after === undefined) return;
    const delta = event.after - event.before;

    if (event.stat === vital) {
      target.live.stats[vital] = event.after;
      const ratio = clamp(event.after / target.maxHp, 0, 1);
      target.hpFill.style.width = `${ratio * 100}%`;
      target.hpFill.classList.toggle("mid", ratio <= 0.55 && ratio > 0.26);
      target.hpFill.classList.toggle("low", ratio <= 0.26);
      target.hpNum.textContent = Math.max(0, Math.round(event.after));
      if (delta < 0) {
        hit(target);
        slash(target, Math.abs(delta));
        burst(target, "harm", Math.abs(delta));
        floatNumber(target, `-${Math.abs(delta)}`, "");
        logLine(`<span class="who">${escapeHtml(target.live.name)}</span> takes ${Math.abs(delta)} · ${event.before} → ${event.after}`, "harm");
      } else if (delta > 0) {
        cast(target);
        burst(target, "heal");
        floatNumber(target, `+${delta}`, "heal");
        logLine(`<span class="who">${escapeHtml(target.live.name)}</span> recovers ${delta} · ${event.before} → ${event.after}`, "good");
      }
      if (event.after <= 0) {
        target.el.classList.add("defeated");
        logLine(`<span class="who">${escapeHtml(target.live.name)}</span> falls.`, "harm");
      }
      return;
    }

    const isElement = ELEMENTS.includes(event.stat);
    const isBuff = BUFF_STATS.includes(event.stat);
    const chip = target.el.querySelector(isElement
      ? `.elem[data-element="${event.stat}"]`
      : isBuff
        ? `.buff[data-buff="${event.stat}"]`
        : `.res[data-stat="${event.stat}"]`);
    const chipValue = chip?.querySelector("b");
    if (chipValue) chipValue.textContent = event.after;
    if ((isElement || isBuff) && chip) {
      chip.classList.toggle("on", event.after > 0);
      chip.classList.toggle("off", event.after <= 0);
    }
    cast(target);
    burst(target, "buff");
    floatNumber(target, `${event.stat.toUpperCase()} ${delta >= 0 ? "+" : ""}${delta}`, `buff stat${isElement ? ` elem-${event.stat}` : ""}`);
    logLine(`<span class="who">${escapeHtml(target.live.name)}</span> ${escapeHtml(event.stat)} ${event.before} → ${event.after}`, "passive");
  }

  /* --------------------------------------------------------------- results */

  function showResult(won, draw) {
    if (document.querySelector(".result")) return;
    const overlay = document.createElement("div");
    overlay.className = "result show";
    overlay.innerHTML = `
      <div class="result-panel">
        <p class="intro-kicker">${won ? "THE COURT YIELDS" : draw ? "THE LEDGER BALANCES" : "THE COURT KEEPS ITS OWN"}</p>
        <h2>${won ? "VICTORY" : draw ? "DRAW" : "DEFEAT"}</h2>
        <p class="result-sub">${won ? "The masked Curator folds into the dark." : draw ? "Both sides leave the floor empty." : "Your lantern goes out between the arches."}</p>
        <div class="result-stats">
          <span><b>${session.round}</b> rounds</span>
          <span><b>${session.turn}</b> actions</span>
          <span><b>${loadoutSeed.toString(36).slice(-4).toUpperCase()}</b> loadout</span>
        </div>
        <div class="result-actions">
          <button class="enter-btn" type="button" id="again-btn">NEW SKILLSET</button>
          <button class="enter-btn ghost" type="button" id="same-btn">SAME SKILLSET</button>
          <button class="enter-btn ghost" type="button" id="lobby-btn">LOBBY</button>
        </div>
        <p class="intro-foot">Resolved by <b>DunMa</b> · staged by <b>JavaScript</b></p>
      </div>`;
    gameEl.append(overlay);
    $("#again-btn", overlay).addEventListener("click", () => {
      overlay.remove();
      resetRun(true);
      nextTurn();
    });
    $("#same-btn", overlay).addEventListener("click", () => {
      overlay.remove();
      resetRun(false);
      nextTurn();
    });
    $("#lobby-btn", overlay).addEventListener("click", () => window.location.reload());
  }

  function finish() {
    if (finished) return;
    finished = true;
    busy = false;
    playerTurn = false;
    activeActor = null;
    followUpMode = false;
    followUpActor = null;
    chainSelectMode = false;
    chainActor = null;
    chainedAction = false;
    threatenedId = "";
    setActor(null);
    updateTargets();
    handEl.innerHTML = "";
    const won = session.finished === `${battleDecl.teams[0].name} wins`;
    const draw = !won && !session.finished.startsWith(battleDecl.teams[1].name);
    if (raid.active && won && raid.wave < raid.contracts.length - 1) {
      raid.wave += 1;
      showBanner(`WAVE ${raid.wave} / ${raid.contracts.length} CLEARED`, "acid", 1300);
      window.setTimeout(() => { if (raid.active) deployRaidWave(); }, 1500);
      return;
    }
    if (raid.active) raid.active = false;
    if (won) {
      for (const live of session.units) {
        if (live.alive && live.teamIndex === 0) fighters.get(live.label)?.el.classList.add("winner");
      }
    }
    showBanner(won ? "VICTORY" : draw ? "DRAW" : "DEFEAT", won ? "acid" : "blood", 1700);
    window.clearTimeout(resultTimer);
    resultTimer = window.setTimeout(() => showResult(won, draw), 1250);
  }

  /* ------------------------------------------------------------------ setup */

  function randomSeed() {
    return (Math.random() * 0xffffffff) >>> 0;
  }

  function resetRun(reroll) {
    window.clearTimeout(resultTimer);
    document.querySelector(".result")?.remove();
    finished = false;
    busy = false;
    playerTurn = false;
    activeActor = null;
    selectedTargetId = "";
    selectedAllyId = "";
    handHasSupport = false;
    followUpMode = false;
    followUpActor = null;
    chainSelectMode = false;
    chainActor = null;
    chainedAction = false;
    threatenedId = "";
    assistUsedThisTurn = false;
    lastPartySkill = null;
    resonance = 0;
    if (resonanceFillEl) {
      resonanceFillEl.style.width = "0%";
      resonanceFillEl.parentElement?.classList.remove("ready");
    }
    turnMoved = false;
    chainCount = 0;
    lastChainActorId = "";
    updateChain();
    turnSerial += 1;
    if (reroll || !loadoutSeed) loadoutSeed = randomSeed();
    activeProgram = applyArtifact(program, selectedArtifact, partySelection);
    disabledRules = PlayEngine.randomSkillset(activeProgram, battleDecl, loadoutSeed);
    session = PlayEngine.createSession(battleDecl, activeProgram);
    buildFighters();
    generateTerrain(battleDecl.seed ^ loadoutSeed);
    syncAll();
    updateHud();
    updateTurnOrder();
    centerCameraOn(PlayEngine.activeUnit(session));
    turnCaptionEl.textContent = started ? "THE COURT STIRS" : "THE COURT IS WAITING";
    renderHand(PlayEngine.activeUnit(session));
    updateTargets();
    renderMoveCells();
    updateIntents();
    logEl.innerHTML = "";
    logLine(`A new court assembles · <b>${escapeHtml(battleDecl.name)}</b> · loadout <b>${loadoutSeed.toString(36).slice(-4).toUpperCase()}</b>.`, "sys");
  }

  function applyArtifact(baseProgram, artifactName, party) {
    const bonuses = ARTIFACTS[artifactName]?.bonuses ?? {};
    return {
      ...baseProgram,
      units: baseProgram.units.map((unit) => {
        if (!party.includes(unit.name)) return unit;
        const stats = unit.stats.map((stat) => ({ ...stat }));
        for (const [name, amount] of Object.entries(bonuses)) {
          const existing = stats.find((stat) => stat.name === name);
          if (existing) existing.value += amount;
          else stats.push({ name, value: amount, line: unit.line, column: unit.column });
        }
        return { ...unit, stats };
      }),
    };
  }

  function makeBattle(name, party, enemies, seed) {
    return {
      name,
      teams: [
        { name: "A", units: [...party], line: 1, column: 1 },
        { name: "B", units: [...enemies], line: 1, column: 1 },
      ],
      seed,
      line: 1,
      column: 1,
    };
  }

  function miniSprite(name) {
    return `<span class="mini-sprite" title="${escapeHtml(name)}">${SPRITES[name] || ""}</span>`;
  }

  function applyStage() {
    gameEl.dataset.stage = selectedStage;
  }

  function renderLobby() {
    applyStage();
    introEl.dataset.view = lobbyView;
    for (const button of lobbyNavEl.querySelectorAll("[data-view]")) {
      button.classList.toggle("active", button.dataset.view === lobbyView);
    }
    matchGridEl.innerHTML = SAMPLE_MATCHES.map((match) => `
      <article class="match-card">
        <div class="match-top"><span class="match-rank">RANK ${match.rank}</span><span class="match-seed">SEED ${match.seed}</span></div>
        <h4>${escapeHtml(match.name)}</h4>
        <p>${escapeHtml(match.blurb)}</p>
        <div class="match-lineup">
          <div class="lineup-row"><span>PARTY</span><div class="lineup-sprites">${match.party.map(miniSprite).join("")}</div></div>
          <div class="lineup-row"><span>ASSIST</span><div class="lineup-sprites">${miniSprite(match.assist)}</div></div>
          <div class="lineup-row"><span>COURT</span><div class="lineup-sprites">${match.enemies.map(miniSprite).join("")}</div></div>
        </div>
        <button class="match-btn" type="button" data-match="${match.id}">DEPLOY</button>
      </article>`).join("") + `
      <article class="match-card raid-card">
        <div class="match-top"><span class="match-rank">MODE</span><span class="match-seed">3 WAVES</span></div>
        <h4>Dungeon Raiders</h4>
        <p>Take one party through all three courts. No lobby between waves.</p>
        <div class="match-lineup"><div class="lineup-row"><span>RUN</span><div class="lineup-sprites">${["Kaelen", "Sable", "Tamsin"].map(miniSprite).join("")}</div></div></div>
        <button class="match-btn" type="button" data-raid="1">ENTER THE DUNGEON</button>
      </article>`;

    matchGridEl.querySelector("[data-raid]")?.addEventListener("click", startRaid);
    for (const button of matchGridEl.querySelectorAll("[data-match]")) {
      button.addEventListener("click", () => {
        const match = SAMPLE_MATCHES.find((candidate) => candidate.id === button.dataset.match);
        if (match) deployMatch(match);
      });
    }

    rosterEl.innerHTML = PLAYABLE_NAMES.map((name) => {
      const meta = CHARACTERS[name];
      const selected = partySelection.includes(name);
      const definition = program.units.find((unit) => unit.name === name);
      const hp = definition?.stats.find((stat) => stat.name === "hp")?.value ?? 0;
      const atk = definition?.stats.find((stat) => stat.name === "atk")?.value ?? 0;
      const range = definition?.stats.find((stat) => stat.name === "range")?.value ?? 2;
      const move = definition?.stats.find((stat) => stat.name === "move")?.value ?? 2;
      return `
        <button class="char-card ${selected ? "selected" : ""}" type="button" data-char="${name}" title="${escapeHtml(meta.blurb)}">
          <span class="char-art">${SPRITES[name] || ""}</span>
          <span class="char-info">
            <b>${escapeHtml(name)}</b>
            <em>${escapeHtml(meta.archetype)}</em>
            <small>${escapeHtml(meta.role)} · ${hp} HP · ${atk} ATK · RNG ${range} · MOV ${move}</small>
          </span>
        </button>`;
    }).join("");
    for (const button of rosterEl.querySelectorAll("[data-char]")) {
      button.addEventListener("click", () => {
        const name = button.dataset.char;
        if (partySelection.includes(name)) partySelection = partySelection.filter((entry) => entry !== name);
        else if (partySelection.length < 3) partySelection = [...partySelection, name];
        previewName = name;
        renderLobby();
      });
      button.addEventListener("mouseenter", () => {
        previewName = button.dataset.char;
        renderPreview();
      });
      button.addEventListener("focus", () => {
        previewName = button.dataset.char;
        renderPreview();
      });
    }

    partySlotsEl.innerHTML = Array.from({ length: 3 }, (_, index) => {
      const name = partySelection[index];
      return name
        ? `<button class="party-slot filled" type="button" data-slot="${name}" title="Remove ${escapeHtml(name)}">${miniSprite(name)}<span>${escapeHtml(name)}</span><i>×</i></button>`
        : `<div class="party-slot"><span class="slot-empty">SLOT ${index + 1}</span></div>`;
    }).join("");
    for (const slot of partySlotsEl.querySelectorAll("[data-slot]")) {
      slot.addEventListener("click", () => {
        partySelection = partySelection.filter((entry) => entry !== slot.dataset.slot);
        renderLobby();
      });
    }

    assistSlotsEl.innerHTML = ASSIST_NAMES.map((name) => {
      const meta = CHARACTERS[name];
      return `<button class="assist-chip ${selectedAssist === name ? "selected" : ""}" type="button" data-assist="${name}">${miniSprite(name)}<span><b>${name}</b><small>${meta.role}</small></span></button>`;
    }).join("");
    for (const button of assistSlotsEl.querySelectorAll("[data-assist]")) {
      button.addEventListener("click", () => {
        selectedAssist = button.dataset.assist;
        renderLobby();
      });
    }

    artifactSlotsEl.innerHTML = ARTIFACT_NAMES.map((name) =>
      `<button class="artifact-chip ${selectedArtifact === name ? "selected" : ""}" type="button" data-artifact="${name}"><b>${escapeHtml(name)}</b><small>${escapeHtml(ARTIFACTS[name].desc)}</small></button>`).join("");
    for (const button of artifactSlotsEl.querySelectorAll("[data-artifact]")) {
      button.addEventListener("click", () => {
        selectedArtifact = button.dataset.artifact;
        renderLobby();
      });
    }

    stageSlotsEl.innerHTML = STAGE_NAMES.map((id) =>
      `<button class="stage-chip ${selectedStage === id ? "selected" : ""}" type="button" data-stage="${id}"><span class="stage-swatch ${id}"></span><b>${escapeHtml(STAGES[id].name)}</b><small>${escapeHtml(STAGES[id].hint)}</small></button>`).join("");
    for (const button of stageSlotsEl.querySelectorAll("[data-stage]")) {
      button.addEventListener("click", () => {
        selectedStage = button.dataset.stage;
        applyStage();
        renderLobby();
      });
    }

    contractSelectEl.innerHTML = CONTRACTS.map((contract, index) =>
      `<option value="${index}" ${index === contractIndex ? "selected" : ""}>${escapeHtml(contract.name)} · ${contract.enemies.join(", ")}</option>`).join("");
    contractSelectEl.onchange = () => {
      contractIndex = Number(contractSelectEl.value) || 0;
    };

    renderPreview();
    deployBtn.disabled = partySelection.length !== 3;
  }

  function renderPreview() {
    const name = previewName;
    const meta = CHARACTERS[name];
    const definition = program.units.find((unit) => unit.name === name);
    if (!meta || !definition) {
      charPreviewEl.innerHTML = "";
      return;
    }
    const stat = (statName) => definition.stats.find((entry) => entry.name === statName)?.value ?? 0;
    charPreviewEl.innerHTML = `
      <div class="preview-head"><b>${escapeHtml(name)}</b><em>${escapeHtml(meta.archetype)} · ${escapeHtml(meta.role)}</em></div>
      <p>${escapeHtml(meta.blurb)}</p>
      <div class="preview-stats">
        <span>HP <b>${stat("hp")}</b></span><span>ATK <b>${stat("atk")}</b></span>
        <span>DEF <b>${stat("def")}</b></span><span>RNG <b>${stat("range")}</b></span><span>MOV <b>${stat("move")}</b></span>
      </div>
      <div class="preview-skills">${definition.abilities.map((ability) =>
        `<span title="${escapeHtml(ability.effects.map(effectLabel).join(" "))}">${escapeHtml(ability.name)}</span>`).join("")}</div>`;
  }

  function deployMatch(match) {
    partySelection = [...match.party];
    selectedAssist = match.assist;
    if (match.artifact) selectedArtifact = match.artifact;
    if (match.stage) selectedStage = match.stage;
    applyStage();
    battleDecl = makeBattle(match.name, match.party, match.enemies, match.seed);
    loadoutSeed = randomSeed();
    startRun();
  }

  function deployCustom() {
    if (partySelection.length !== 3) return;
    const contract = CONTRACTS[contractIndex] ?? CONTRACTS[0];
    battleDecl = makeBattle("Custom Court", partySelection, contract.enemies, contract.seed);
    loadoutSeed = randomSeed();
    startRun();
  }

  function startRaid() {
    const party = partySelection.length === 3 ? [...partySelection] : PLAYABLE_NAMES.slice(0, 3);
    raid = {
      active: true,
      wave: 0,
      party,
      assist: selectedAssist,
      artifact: selectedArtifact,
      contracts: [...CONTRACTS],
    };
    started = true;
    introEl.classList.add("hidden");
    deployRaidWave();
  }

  function deployRaidWave() {
    if (!raid.active) return;
    const contract = raid.contracts[raid.wave] ?? CONTRACTS[0];
    selectedAssist = raid.assist;
    selectedArtifact = raid.artifact;
    battleDecl = makeBattle(`Dungeon ${raid.wave + 1}`, raid.party, contract.enemies, contract.seed + raid.wave * 13);
    loadoutSeed = randomSeed();
    resetRun(true);
    nextTurn();
  }

  deployBtn.addEventListener("click", deployCustom);
  for (const button of lobbyNavEl.querySelectorAll("[data-view]")) {
    button.addEventListener("click", () => {
      lobbyView = button.dataset.view;
      renderLobby();
    });
  }
  window.addEventListener("resize", () => {
    if (activeActor) applyCamera(activeActor);
  });
  window.addEventListener("keydown", (event) => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement || event.target instanceof HTMLTextAreaElement) return;
    if (event.key === "ArrowLeft") { event.preventDefault(); panCamera(80, 0); }
    else if (event.key === "ArrowRight") { event.preventDefault(); panCamera(-80, 0); }
    else if (event.key === "ArrowUp") { event.preventDefault(); panCamera(0, 80); }
    else if (event.key === "ArrowDown") { event.preventDefault(); panCamera(0, -80); }
    else if (event.key === "+" || event.key === "=") { event.preventDefault(); zoomCamera(0.1); }
    else if (event.key === "-" || event.key === "_") { event.preventDefault(); zoomCamera(-0.1); }
  });
  arenaViewportEl.addEventListener("wheel", (event) => {
    event.preventDefault();
    zoomCamera(event.deltaY > 0 ? -0.08 : 0.08);
  }, { passive: false });

  function startRun() {
    if (started) return;
    started = true;
    introEl.classList.add("hidden");
    resetRun(true);
    nextTurn();
  }
  autoBtn.addEventListener("click", () => {
    auto = !auto;
    autoBtn.classList.toggle("on", auto);
    autoBtn.textContent = auto ? "AUTO" : "MANUAL";
    if (auto && followUpMode && !busy) {
      const actor = followUpActor;
      if (!actor) return;
      busy = true;
      (async () => {
        await sleep(180 / speed);
        const choice = chooseAutoAction(actor);
        await resolveFollowUpAction(actor, choice.action, choice.target);
        busy = false;
        if (session.finished) finish();
        else nextTurn();
      })();
      return;
    }
    if (auto && playerTurn && !busy) {
      playerTurn = false;
      updateTargets();
      nextTurn();
    }
  });
  speedBtn.addEventListener("click", () => {
    speed = speed === 1 ? 2 : speed === 2 ? 4 : 1;
    speedBtn.textContent = `${speed}×`;
  });
  rerollBtn.addEventListener("click", () => {
    if (busy) return;
    resetRun(true);
    if (started) nextTurn();
  });
  restartBtn.addEventListener("click", () => {
    if (busy) return;
    resetRun(false);
    if (started) nextTurn();
  });

  seedChipEl.textContent = `SEED ${battleDecl.seed}`;
  autoBtn.classList.toggle("on", auto);
  autoBtn.textContent = auto ? "AUTO" : "MANUAL";

  const params = new URLSearchParams(window.location.search);
  const requestedLoadout = Number(params.get("loadout"));
  if (Number.isFinite(requestedLoadout) && requestedLoadout > 0) loadoutSeed = requestedLoadout >>> 0;
  const requestedStage = params.get("stage");
  if (requestedStage && STAGES[requestedStage]) selectedStage = requestedStage;
  buildBoardGrid();
  renderLobby();
  resetRun(!loadoutSeed);

  if (params.has("play")) {
    if (params.get("auto") !== "0") {
      auto = true;
      autoBtn.classList.add("on");
      autoBtn.textContent = "AUTO";
    }
    const requestedSpeed = Number(params.get("speed"));
    if (Number.isFinite(requestedSpeed) && requestedSpeed >= 1) {
      speed = clamp(Math.round(requestedSpeed), 1, 4);
      speedBtn.textContent = `${speed}×`;
    }
    const requestedMatch = SAMPLE_MATCHES.find((match) => match.id === params.get("match"));
    const requestedParty = (params.get("party") ?? "").split(",").filter((name) => PLAYABLE_NAMES.includes(name));
    if (requestedMatch) deployMatch(requestedMatch);
    else if (requestedParty.length === 3) {
      partySelection = requestedParty;
      if (ASSIST_NAMES.includes(params.get("assist"))) selectedAssist = params.get("assist");
      const requestedContract = Number(params.get("contract"));
      if (Number.isInteger(requestedContract) && requestedContract >= 0 && requestedContract < CONTRACTS.length) {
        contractIndex = requestedContract;
      }
      deployCustom();
    } else window.setTimeout(startRun, 250);
  }
})();
