#!/usr/bin/env python3
"""
Render bespoke luxury-stationery card artworks (minimal-letter & newyear-red-gold)
and normalize portrait 5:7 (1000x1400) JPEGs into card-studio/artworks/.
"""
from __future__ import annotations

import subprocess
import tempfile
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
ARTWORKS_DIR = ROOT / "card-studio" / "artworks"
CHROME_BIN = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

MINIMAL_LETTER_HTML = """<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 1000px; height: 1400px; overflow: hidden; background: #F3EDE1; }
  svg, canvas { position: absolute; inset: 0; width: 1000px; height: 1400px; display: block; }
</style>
</head>
<body>
<canvas id="paper" width="1000" height="1400"></canvas>
<svg viewBox="0 0 1000 1400" width="1000" height="1400" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="goldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#D4B26A"/>
      <stop offset="38%" stop-color="#B89046"/>
      <stop offset="68%" stop-color="#E3C784"/>
      <stop offset="100%" stop-color="#A67E36"/>
    </linearGradient>
    <linearGradient id="goldSoft" x1="0%" y1="100%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#B89149"/>
      <stop offset="50%" stop-color="#DFC079"/>
      <stop offset="100%" stop-color="#A8823D"/>
    </linearGradient>
    <radialGradient id="sealGlow" cx="38%" cy="32%" r="65%">
      <stop offset="0%" stop-color="#E5C882"/>
      <stop offset="45%" stop-color="#C29B4D"/>
      <stop offset="100%" stop-color="#9A742F"/>
    </radialGradient>
    <linearGradient id="leafSage" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#7B8B75"/>
      <stop offset="100%" stop-color="#586954"/>
    </linearGradient>
  </defs>

  <!-- Subtle architectural border layers -->
  <rect x="64" y="64" width="872" height="1272" fill="none" stroke="url(#goldGrad)" stroke-width="2.5"/>
  <rect x="82" y="82" width="836" height="1236" fill="none" stroke="url(#goldSoft)" stroke-width="1.2" opacity="0.85"/>
  <rect x="108" y="108" width="784" height="1184" fill="#FAF6EE" fill-opacity="0.32" stroke="url(#goldSoft)" stroke-width="0.9" opacity="0.55"/>

  <!-- Geometric mitered corner brackets -->
  <g stroke="url(#goldGrad)" stroke-width="2.4" fill="none">
    <!-- Top Left -->
    <path d="M 64 136 L 136 136 L 136 64"/>
    <path d="M 82 114 L 114 114 L 114 82" stroke-width="1.4"/>
    <circle cx="136" cy="136" r="3.5" fill="url(#goldGrad)"/>
    <!-- Top Right -->
    <path d="M 936 136 L 864 136 L 864 64"/>
    <path d="M 918 114 L 886 114 L 886 82" stroke-width="1.4"/>
    <circle cx="864" cy="136" r="3.5" fill="url(#goldGrad)"/>
    <!-- Bottom Left -->
    <path d="M 64 1264 L 136 1264 L 136 1336"/>
    <path d="M 82 1286 L 114 1286 L 114 1318" stroke-width="1.4"/>
    <circle cx="136" cy="1264" r="3.5" fill="url(#goldGrad)"/>
    <!-- Bottom Right -->
    <path d="M 936 1264 L 864 1264 L 864 1336"/>
    <path d="M 918 1286 L 886 1286 L 886 1318" stroke-width="1.4"/>
    <circle cx="864" cy="1264" r="3.5" fill="url(#goldGrad)"/>
  </g>

  <!-- Central fine stationery cartouche arch -->
  <path d="M 225 1095 L 225 460 A 275 275 0 0 1 775 460 L 775 1095 Z"
        fill="#FBF8F1" fill-opacity="0.55" stroke="url(#goldGrad)" stroke-width="1.8"/>
  <path d="M 244 1076 L 244 466 A 256 256 0 0 1 756 466 L 756 1076 Z"
        fill="none" stroke="url(#goldSoft)" stroke-width="1" opacity="0.72"/>

  <!-- Top celestial divider star -->
  <g transform="translate(500 285)">
    <line x1="-120" y1="0" x2="-24" y2="0" stroke="url(#goldGrad)" stroke-width="1.3"/>
    <line x1="24" y1="0" x2="120" y2="0" stroke="url(#goldGrad)" stroke-width="1.3"/>
    <path d="M 0 -22 L 5 -5 L 22 0 L 5 5 L 0 22 L -5 5 L -22 0 L -5 -5 Z" fill="url(#goldGrad)"/>
    <circle cx="-126" cy="0" r="2.5" fill="url(#goldGrad)"/>
    <circle cx="126" cy="0" r="2.5" fill="url(#goldGrad)"/>
  </g>

  <!-- Symmetrical botanical olive / eucalyptus sprigs -->
  <g transform="translate(500 640)">
    <!-- Vertical stem -->
    <path d="M 0 190 C -4 95 4 -45 0 -195" fill="none" stroke="url(#goldGrad)" stroke-width="2.4" stroke-linecap="round"/>
    <!-- Left & Right delicate painted leaves + gold outlines -->
    <g id="sprig-leaves">
      <!-- Pair 1 -->
      <path d="M -2 125 C -58 106 -96 74 -110 38 C -72 44 -34 72 -2 125 Z" fill="url(#leafSage)" fill-opacity="0.22" stroke="url(#goldGrad)" stroke-width="1.7"/>
      <path d="M 2 108 C 58 88 96 56 112 20 C 72 28 34 54 2 108 Z" fill="url(#leafSage)" fill-opacity="0.22" stroke="url(#goldGrad)" stroke-width="1.7"/>
      <!-- Pair 2 -->
      <path d="M -1 52 C -68 34 -116 -4 -128 -46 C -84 -36 -38 -2 -1 52 Z" fill="url(#leafSage)" fill-opacity="0.26" stroke="url(#goldGrad)" stroke-width="1.8"/>
      <path d="M 1 35 C 68 18 116 -22 128 -64 C 84 -54 38 -20 1 35 Z" fill="url(#leafSage)" fill-opacity="0.26" stroke="url(#goldGrad)" stroke-width="1.8"/>
      <!-- Pair 3 -->
      <path d="M 0 -26 C -60 -42 -100 -78 -108 -118 C -68 -108 -28 -74 0 -26 Z" fill="url(#leafSage)" fill-opacity="0.22" stroke="url(#goldGrad)" stroke-width="1.7"/>
      <path d="M 1 -42 C 60 -58 100 -94 108 -134 C 68 -124 28 -90 1 -42 Z" fill="url(#leafSage)" fill-opacity="0.22" stroke="url(#goldGrad)" stroke-width="1.7"/>
      <!-- Pair 4 -->
      <path d="M 0 -104 C -44 -118 -72 -146 -78 -178 C -48 -170 -20 -142 0 -104 Z" fill="url(#leafSage)" fill-opacity="0.18" stroke="url(#goldGrad)" stroke-width="1.5"/>
      <path d="M 0 -116 C 44 -130 72 -158 78 -190 C 48 -182 20 -154 0 -116 Z" fill="url(#leafSage)" fill-opacity="0.18" stroke="url(#goldGrad)" stroke-width="1.5"/>
      <!-- Top crown leaf -->
      <path d="M 0 -195 C -22 -232 -20 -264 0 -292 C 20 -264 22 -232 0 -195 Z" fill="url(#leafSage)" fill-opacity="0.22" stroke="url(#goldGrad)" stroke-width="1.7"/>
    </g>
    <!-- Small golden berries -->
    <circle cx="-48" cy="64" r="5" fill="url(#goldGrad)"/>
    <circle cx="52" cy="48" r="5" fill="url(#goldGrad)"/>
    <circle cx="-46" cy="-14" r="4.5" fill="url(#goldGrad)"/>
    <circle cx="48" cy="-32" r="4.5" fill="url(#goldGrad)"/>
    <circle cx="-32" cy="-92" r="4" fill="url(#goldGrad)"/>
    <circle cx="34" cy="-104" r="4" fill="url(#goldGrad)"/>
  </g>

  <!-- Embossed Wax Seal / Compass Medallion in lower center -->
  <g transform="translate(500 945)">
    <line x1="-155" y1="0" x2="-62" y2="0" stroke="url(#goldGrad)" stroke-width="1.4"/>
    <line x1="62" y1="0" x2="155" y2="0" stroke="url(#goldGrad)" stroke-width="1.4"/>
    <!-- Organic wax seal silhouette -->
    <path d="M 0 -52 C 18 -54 34 -44 45 -31 C 54 -19 56 2 48 19 C 40 36 22 50 3 52 C -17 54 -38 44 -48 27 C -57 11 -55 -14 -44 -29 C -34 -43 -18 -50 0 -52 Z"
          fill="url(#sealGlow)" stroke="#8A6424" stroke-width="1.5"/>
    <circle cx="0" cy="0" r="37" fill="none" stroke="#F8E7BD" stroke-width="1.4" opacity="0.9"/>
    <circle cx="0" cy="0" r="32" fill="none" stroke="#7A561B" stroke-width="1" opacity="0.65"/>
    <!-- Compass rose inside wax seal -->
    <path d="M 0 -24 L 6 -6 L 24 0 L 6 6 L 0 24 L -6 6 L -24 0 L -6 -6 Z" fill="#FFF2CE"/>
    <circle cx="0" cy="0" r="4.5" fill="#9A742F"/>
  </g>

  <!-- Bottom hairline ornament -->
  <g transform="translate(500 1165)" stroke="url(#goldGrad)" fill="none">
    <line x1="-180" y1="0" x2="180" y2="0" stroke-width="1.2" opacity="0.75"/>
    <circle cx="0" cy="0" r="4" fill="url(#goldGrad)"/>
    <circle cx="-186" cy="0" r="2.2" fill="url(#goldGrad)"/>
    <circle cx="186" cy="0" r="2.2" fill="url(#goldGrad)"/>
  </g>
</svg>
<script>
  const c = document.getElementById("paper");
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(500, 560, 80, 500, 700, 860);
  g.addColorStop(0, "#FAF6EE");
  g.addColorStop(0.65, "#F2ECE0");
  g.addColorStop(1, "#E7DFCF");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1000, 1400);

  // Subtle cotton paper grain & delicate gold dust flecks
  let seed = 4219;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 18000; i++) {
    const x = rnd() * 1000;
    const y = rnd() * 1400;
    const alpha = rnd() * 0.045;
    ctx.fillStyle = rnd() > 0.5 ? `rgba(110,95,70,${alpha})` : `rgba(255,255,255,${alpha * 1.4})`;
    ctx.fillRect(x, y, rnd() * 2.2 + 0.6, rnd() * 1.6 + 0.5);
  }
  for (let i = 0; i < 65; i++) {
    const x = 90 + rnd() * 820;
    const y = 90 + rnd() * 1220;
    const r = 0.8 + rnd() * 2.1;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(198,162,92,${0.25 + rnd() * 0.45})`;
    ctx.fill();
  }
</script>
</body>
</html>
"""

NEWYEAR_RED_GOLD_HTML = """<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 1000px; height: 1400px; overflow: hidden; background: #7D191D; }
  svg, canvas { position: absolute; inset: 0; width: 1000px; height: 1400px; display: block; }
</style>
</head>
<body>
<canvas id="paper" width="1000" height="1400"></canvas>
<svg viewBox="0 0 1000 1400" width="1000" height="1400" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="foilGold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#F6DC92"/>
      <stop offset="35%" stop-color="#D7A74A"/>
      <stop offset="70%" stop-color="#FBE7A6"/>
      <stop offset="100%" stop-color="#BA8732"/>
    </linearGradient>
    <linearGradient id="foilSoft" x1="0%" y1="100%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#C9983E"/>
      <stop offset="50%" stop-color="#F3D687"/>
      <stop offset="100%" stop-color="#BD8C36"/>
    </linearGradient>
    <radialGradient id="lanternGlow" cx="50%" cy="45%" r="55%">
      <stop offset="0%" stop-color="#FFE9A3" stop-opacity="0.95"/>
      <stop offset="45%" stop-color="#EA5E36" stop-opacity="0.92"/>
      <stop offset="100%" stop-color="#9A1B1D" stop-opacity="0.96"/>
    </radialGradient>
    <radialGradient id="halo" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#FFD97D" stop-opacity="0.34"/>
      <stop offset="60%" stop-color="#E89A3C" stop-opacity="0.10"/>
      <stop offset="100%" stop-color="#8B181B" stop-opacity="0"/>
    </radialGradient>
  </defs>

  <!-- Warm ambient lantern halos -->
  <circle cx="500" cy="430" r="290" fill="url(#halo)"/>
  <circle cx="315" cy="545" r="190" fill="url(#halo)"/>
  <circle cx="685" cy="545" r="190" fill="url(#halo)"/>

  <!-- Traditional fine geometric double gold frame -->
  <rect x="62" y="62" width="876" height="1276" fill="none" stroke="url(#foilGold)" stroke-width="3"/>
  <rect x="82" y="82" width="836" height="1236" fill="none" stroke="url(#foilSoft)" stroke-width="1.5"/>
  <rect x="98" y="98" width="804" height="1204" fill="none" stroke="url(#foilSoft)" stroke-width="0.9" opacity="0.65"/>

  <!-- Geometric Chinese corner fretwork -->
  <g stroke="url(#foilGold)" stroke-width="2.4" fill="none">
    <!-- Top Left -->
    <path d="M 82 182 L 132 182 L 132 132 L 182 132 L 182 82"/>
    <path d="M 98 152 L 116 152 L 116 116 L 152 116 L 152 98" stroke-width="1.5"/>
    <!-- Top Right -->
    <path d="M 918 182 L 868 182 L 868 132 L 818 132 L 818 82"/>
    <path d="M 902 152 L 884 152 L 884 116 L 848 116 L 848 98" stroke-width="1.5"/>
    <!-- Bottom Left -->
    <path d="M 82 1218 L 132 1218 L 132 1268 L 182 1268 L 182 1318"/>
    <path d="M 98 1248 L 116 1248 L 116 1284 L 152 1284 L 152 1302" stroke-width="1.5"/>
    <!-- Bottom Right -->
    <path d="M 918 1218 L 868 1218 L 868 1268 L 818 1268 L 818 1318"/>
    <path d="M 902 1248 L 884 1248 L 884 1284 L 848 1284 L 848 1302" stroke-width="1.5"/>
  </g>

  <!-- Central circular moon-gate gold filigree -->
  <circle cx="500" cy="545" r="295" fill="none" stroke="url(#foilGold)" stroke-width="2.2" opacity="0.88"/>
  <circle cx="500" cy="545" r="280" fill="none" stroke="url(#foilSoft)" stroke-width="1" stroke-dasharray="6 8" opacity="0.72"/>

  <!-- Main Center Lantern -->
  <g transform="translate(500 430)">
    <line x1="0" y1="-348" x2="0" y2="-112" stroke="url(#foilGold)" stroke-width="2.4"/>
    <circle cx="0" cy="-126" r="8" fill="none" stroke="url(#foilGold)" stroke-width="2.2"/>
    <rect x="-42" y="-114" width="84" height="16" rx="4" fill="url(#foilGold)"/>
    <!-- Lantern body -->
    <ellipse cx="0" cy="0" rx="108" ry="102" fill="url(#lanternGlow)" stroke="url(#foilGold)" stroke-width="3"/>
    <ellipse cx="0" cy="0" rx="68" ry="102" fill="none" stroke="url(#foilGold)" stroke-width="1.8"/>
    <ellipse cx="0" cy="0" rx="30" ry="102" fill="none" stroke="url(#foilGold)" stroke-width="1.5"/>
    <line x1="0" y1="-102" x2="0" y2="102" stroke="url(#foilGold)" stroke-width="1.5"/>
    <!-- Lower cap & silk tassel -->
    <rect x="-40" y="98" width="80" height="16" rx="4" fill="url(#foilGold)"/>
    <circle cx="0" cy="128" r="7" fill="url(#foilGold)"/>
    <g stroke="url(#foilGold)" stroke-width="2" stroke-linecap="round">
      <line x1="-14" y1="135" x2="-18" y2="235"/>
      <line x1="-7" y1="135" x2="-9" y2="245"/>
      <line x1="0" y1="135" x2="0" y2="252"/>
      <line x1="7" y1="135" x2="9" y2="245"/>
      <line x1="14" y1="135" x2="18" y2="235"/>
    </g>
  </g>

  <!-- Left Accent Lantern -->
  <g transform="translate(302 530) scale(0.68)">
    <line x1="0" y1="-658" x2="0" y2="-112" stroke="url(#foilGold)" stroke-width="2.6"/>
    <rect x="-42" y="-114" width="84" height="16" rx="4" fill="url(#foilGold)"/>
    <ellipse cx="0" cy="0" rx="102" ry="98" fill="url(#lanternGlow)" stroke="url(#foilGold)" stroke-width="3.2"/>
    <ellipse cx="0" cy="0" rx="56" ry="98" fill="none" stroke="url(#foilGold)" stroke-width="1.8"/>
    <line x1="0" y1="-98" x2="0" y2="98" stroke="url(#foilGold)" stroke-width="1.6"/>
    <rect x="-40" y="94" width="80" height="16" rx="4" fill="url(#foilGold)"/>
    <circle cx="0" cy="124" r="7" fill="url(#foilGold)"/>
    <g stroke="url(#foilGold)" stroke-width="2.2" stroke-linecap="round">
      <line x1="-12" y1="132" x2="-14" y2="215"/>
      <line x1="0" y1="132" x2="0" y2="230"/>
      <line x1="12" y1="132" x2="14" y2="215"/>
    </g>
  </g>

  <!-- Right Accent Lantern -->
  <g transform="translate(698 530) scale(0.68)">
    <line x1="0" y1="-658" x2="0" y2="-112" stroke="url(#foilGold)" stroke-width="2.6"/>
    <rect x="-42" y="-114" width="84" height="16" rx="4" fill="url(#foilGold)"/>
    <ellipse cx="0" cy="0" rx="102" ry="98" fill="url(#lanternGlow)" stroke="url(#foilGold)" stroke-width="3.2"/>
    <ellipse cx="0" cy="0" rx="56" ry="98" fill="none" stroke="url(#foilGold)" stroke-width="1.8"/>
    <line x1="0" y1="-98" x2="0" y2="98" stroke="url(#foilGold)" stroke-width="1.6"/>
    <rect x="-40" y="94" width="80" height="16" rx="4" fill="url(#foilGold)"/>
    <circle cx="0" cy="124" r="7" fill="url(#foilGold)"/>
    <g stroke="url(#foilGold)" stroke-width="2.2" stroke-linecap="round">
      <line x1="-12" y1="132" x2="-14" y2="215"/>
      <line x1="0" y1="132" x2="0" y2="230"/>
      <line x1="12" y1="132" x2="14" y2="215"/>
    </g>
  </g>

  <!-- Gold Plum Blossom Branches curving from left & right -->
  <g stroke="url(#foilGold)" fill="none" stroke-linecap="round">
    <path d="M 82 860 C 175 830 230 780 315 742 C 350 726 385 724 415 734" stroke-width="3.2"/>
    <path d="M 190 812 C 210 770 232 742 262 715" stroke-width="2.2"/>
    <path d="M 918 930 C 825 895 758 855 685 815 C 640 790 605 792 575 805" stroke-width="3.2"/>
    <path d="M 790 875 C 770 830 748 800 715 774" stroke-width="2.2"/>
  </g>

  <!-- Stylized 5-petal gold plum blossoms -->
  <g fill="url(#foilGold)">
    <g transform="translate(262 715) scale(1.1)">
      <circle cx="0" cy="-12" r="7"/><circle cx="11" cy="-4" r="7"/><circle cx="7" cy="10" r="7"/><circle cx="-7" cy="10" r="7"/><circle cx="-11" cy="-4" r="7"/>
      <circle cx="0" cy="0" r="4" fill="#8B181B"/>
    </g>
    <g transform="translate(345 732) scale(0.85)">
      <circle cx="0" cy="-12" r="7"/><circle cx="11" cy="-4" r="7"/><circle cx="7" cy="10" r="7"/><circle cx="-7" cy="10" r="7"/><circle cx="-11" cy="-4" r="7"/>
      <circle cx="0" cy="0" r="4" fill="#8B181B"/>
    </g>
    <g transform="translate(182 805) scale(0.95)">
      <circle cx="0" cy="-12" r="7"/><circle cx="11" cy="-4" r="7"/><circle cx="7" cy="10" r="7"/><circle cx="-7" cy="10" r="7"/><circle cx="-11" cy="-4" r="7"/>
      <circle cx="0" cy="0" r="4" fill="#8B181B"/>
    </g>
    <g transform="translate(715 774) scale(1.05)">
      <circle cx="0" cy="-12" r="7"/><circle cx="11" cy="-4" r="7"/><circle cx="7" cy="10" r="7"/><circle cx="-7" cy="10" r="7"/><circle cx="-11" cy="-4" r="7"/>
      <circle cx="0" cy="0" r="4" fill="#8B181B"/>
    </g>
    <g transform="translate(632 802) scale(0.82)">
      <circle cx="0" cy="-12" r="7"/><circle cx="11" cy="-4" r="7"/><circle cx="7" cy="10" r="7"/><circle cx="-7" cy="10" r="7"/><circle cx="-11" cy="-4" r="7"/>
      <circle cx="0" cy="0" r="4" fill="#8B181B"/>
    </g>
    <g transform="translate(808 872) scale(0.92)">
      <circle cx="0" cy="-12" r="7"/><circle cx="11" cy="-4" r="7"/><circle cx="7" cy="10" r="7"/><circle cx="-7" cy="10" r="7"/><circle cx="-11" cy="-4" r="7"/>
      <circle cx="0" cy="0" r="4" fill="#8B181B"/>
    </g>
  </g>

  <!-- Auspicious Gold Cloud Scrolls in Lower Composition -->
  <g transform="translate(500 1075)" stroke="url(#foilGold)" stroke-width="2.6" fill="none" stroke-linecap="round">
    <path d="M -290 25 C -250 25 -235 -10 -195 -10 C -160 -10 -150 18 -118 18 C -85 18 -75 -22 -30 -22 C 15 -22 25 14 58 14 C 95 14 115 -14 155 -14 C 195 -14 215 24 260 24"/>
    <path d="M -215 58 C -175 58 -165 30 -128 30 C -92 30 -80 62 -32 62 C 12 62 35 28 75 28 C 115 28 135 58 185 58"/>
    <path d="M -135 -4 C -135 -24 -105 -28 -102 -8" stroke-width="2"/>
    <path d="M 105 -2 C 105 -22 135 -26 138 -6" stroke-width="2"/>
    <circle cx="0" cy="-70" r="5" fill="url(#foilGold)"/>
    <line x1="-88" y1="-70" x2="-16" y2="-70" stroke-width="1.4"/>
    <line x1="16" y1="-70" x2="88" y2="-70" stroke-width="1.4"/>
  </g>
</svg>
<script>
  const c = document.getElementById("paper");
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(500, 480, 70, 500, 700, 900);
  g.addColorStop(0, "#A92427");
  g.addColorStop(0.55, "#87191D");
  g.addColorStop(1, "#5C0E12");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1000, 1400);

  // Xuan paper subtle fiber & gold-leaf flecks (Sa Jin Xuan texture)
  let seed = 8821;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 16000; i++) {
    const x = rnd() * 1000;
    const y = rnd() * 1400;
    const alpha = rnd() * 0.055;
    ctx.fillStyle = rnd() > 0.5 ? `rgba(30,4,5,${alpha})` : `rgba(255,190,150,${alpha * 0.65})`;
    ctx.fillRect(x, y, rnd() * 2.5 + 0.5, rnd() * 1.6 + 0.5);
  }
  for (let i = 0; i < 110; i++) {
    const x = 90 + rnd() * 820;
    const y = 90 + rnd() * 1220;
    const w = 1.4 + rnd() * 4.2;
    const h = 1.0 + rnd() * 3.2;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rnd() * Math.PI);
    ctx.fillStyle = `rgba(242,204,116,${0.25 + rnd() * 0.5})`;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.restore();
  }
</script>
</body>
</html>
"""


def crop_to_5x7(src_path: Path, dst_path: Path, target_w: int = 1000, target_h: int = 1400) -> None:
    im = Image.open(src_path).convert("RGB")
    w, h = im.size
    target_ratio = target_w / target_h
    cur_ratio = w / h
    if cur_ratio > target_ratio:
        new_w = int(round(h * target_ratio))
        left = (w - new_w) // 2
        im = im.crop((left, 0, left + new_w, h))
    elif cur_ratio < target_ratio:
        new_h = int(round(w / target_ratio))
        top = (h - new_h) // 2
        im = im.crop((0, top, w, top + new_h))
    im = im.resize((target_w, target_h), Image.Resampling.LANCZOS)
    dst_path.parent.mkdir(parents=True, exist_ok=True)
    im.save(dst_path, format="JPEG", quality=92, optimize=True)
    print(f"[OK] {dst_path.relative_to(ROOT)} ({target_w}x{target_h}, {dst_path.stat().st_size / 1024:.1f} KB)")


def render_html_artwork(html_str: str, dst_path: Path) -> None:
    with tempfile.TemporaryDirectory() as tmpdir:
        tmp = Path(tmpdir)
        html_file = tmp / "art.html"
        png_file = tmp / "art.png"
        html_file.write_text(html_str, encoding="utf-8")
        cmd = [
            CHROME_BIN,
            "--headless=new",
            "--disable-gpu",
            "--no-sandbox",
            "--hide-scrollbars",
            "--window-size=1000,1400",
            "--force-device-scale-factor=2",
            f"--screenshot={png_file}",
            html_file.as_uri(),
        ]
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode != 0 or not png_file.is_file():
            raise RuntimeError(f"Chrome screenshot failed for {dst_path.name}: {res.stderr}")
        crop_to_5x7(png_file, dst_path, 1000, 1400)


def main() -> None:
    brain_dir = Path("/Users/esmorang/.gemini/antigravity/brain/720a32d0-11cd-49f9-9c74-34adc892e1cc")
    crop_to_5x7(brain_dir / "cherry_blossom_greeting_card_cover_fullbleed_1796725787040.jpg", ARTWORKS_DIR / "spring-sakura.jpg")
    crop_to_5x7(brain_dir / "seaside_sunset_greeting_card_1796725744044.jpg", ARTWORKS_DIR / "seaside-sunset.jpg")
    render_html_artwork(MINIMAL_LETTER_HTML, ARTWORKS_DIR / "minimal-letter.jpg")
    render_html_artwork(NEWYEAR_RED_GOLD_HTML, ARTWORKS_DIR / "newyear-red-gold.jpg")


if __name__ == "__main__":
    main()
