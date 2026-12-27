<script setup>
import boot from "../gilberta/boot.png"
import coat from "../gilberta/coat.png"
import head from "../gilberta/head.png"
import staff from "../gilberta/staff.png"
import tail from "../gilberta/tail.png"
</script>

<template>
    <svg class="history-guide" viewBox="0 0 416 360" aria-hidden="true" focusable="false">
        <defs>
            <clipPath id="guide-coat">
                <path d="M150 195H320V340H274V294H208V340H150Z" />
            </clipPath>
        </defs>
        <g class="guide-turn">
            <ellipse class="guide-shadow" cx="223" cy="334" rx="76" ry="7" />
            <g class="guide-body">
                <image class="guide-foot guide-left" :href="boot" width="32" height="54" x="207" y="282" />
                <g transform="translate(480 0) scale(-1 1)">
                    <image class="guide-foot guide-right" :href="boot" width="32" height="54" x="207" y="282" />
                </g>
                <image class="guide-tail" :href="tail" width="116" height="69" x="228" y="257" />
                <image :href="coat" width="149" height="127" x="160" y="207" clip-path="url(#guide-coat)" />
                <image class="guide-head" :href="head" width="326" height="276" x="82" y="27" />
                <image class="guide-staff" :href="staff" width="141" height="256" x="50" y="22" />
            </g>
        </g>
    </svg>
</template>
