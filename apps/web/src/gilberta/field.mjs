import { ramp } from './math.mjs'
import { castImpact } from './timing.mjs'

// World-space effects for the cast. Each frame is a pure function of the
// timeline so scrubbing, slow motion and frame export share the same trails.
// At a radius of 800 units, rounding a scale to hundredths makes the outer
// rim jump several screen pixels per step during slow playback.
const fieldRound = n => Math.round(n * 10000) / 10000

function fieldLight(id) {
    return `<radialGradient id="${id}">
        <stop stop-color="#ffffff"/><stop offset=".12" stop-color="#d8fff6"/>
        <stop offset=".32" stop-color="#70ffeb" stop-opacity=".85"/>
        <stop offset=".65" stop-color="#0eced4" stop-opacity=".4"/>
        <stop offset="1" stop-color="#038daa" stop-opacity="0"/>
    </radialGradient>`
}

// Draw a moving section of a cubic instead of depending on SVG pathLength.
// The first three points are the flash and its controls. Jets converge on K.
const fallCurves = [
    [510, -1335, 1100, -1040, 825, -125, 105, 41],
    [813, -920, 1065, -512, 774, -153, 126, 58],
    [743, -435, 670, -180, 442, 60, 50, 67]
]
function fieldJet(curve, start, end) {
    const point = (i, k) => {
        const s = 1 - k
        const a = curve[i], b = curve[i+2], c = curve[i+4], d = curve[i+6]
        const v = a*s*s*s + 3*b*s*s*k + 3*c*s*k*k + d*k*k*k
        const tangent = (b-a)*s*s + 2*(c-b)*s*k + (d-c)*k*k
        return [v, tangent * (end-start)]
    }
    const [[x, tx], [y, ty]] = [point(0, start), point(1, start)]
    const [[u, tu], [v, tv]] = [point(0, end), point(1, end)]
    const r = fieldRound
    return `M${r(x)} ${r(y)}C${r(x+tx)} ${r(y+ty)} ${r(u-tu)} ${r(v-tv)} ${r(u)} ${r(v)}`
}

// The star stays attached through the spin. Its halo contracts while the
// character turns and brightens again just before the downward stroke.
export function palmEnergy(t) {
    const raise = ramp(t, 0, .68)
    const spin = ramp(t, 1.3, 1.87) * (1 - ramp(t, 3.12, 3.62))
    return raise * (1 - .43*spin) * (1 - ramp(t, 3.85, 4.19))
}

export function gravityLayers(t, anchors, prefix, hand = palmEnergy(t), hint = 0) {
    const wink = anchors.find(a => a.kind === 'wink')
    if (!wink && !hand && !hint && (t <= 0 || t >= 5.8)) return { back: '', front: '' }
    const r = fieldRound
    const rise = (a, b) => ramp(t, a, b)
    const pulse = (a, b, c, d) => rise(a, b) * (1 - rise(c, d))
    const name = String(prefix).replace(/[^a-zA-Z0-9_-]/g, '') + '-field-'
    const glow = name + 'glow', sky = name + 'sky', ice = name + 'ice'
    const group = (opacity, transform, body) => opacity > .002
        ? `<g opacity="${r(opacity)}" transform="${transform}">${body}</g>` : ''
    const at = (x, y) => `translate(${r(x)} ${r(y)})`
    const halo = (x, y, rx, ry, id = glow) =>
        `<ellipse cx="${r(x)}" cy="${r(y)}" rx="${r(rx)}" ry="${r(ry)}" fill="url(#${id})"/>`
    const glint = '<path d="M0 -41Q5 -6 43 0Q5 5 0 41Q-5 5 -43 0Q-5 -6 0 -41Z" fill="#fffef1"/>'
    const stone = '<path d="M-39 -7L-6 -31L39 -16L19 20L-10 34Z" fill="#0d1b29"/><path d="M-39 -7L-6 -31L39 -16L-1 1Z" fill="#496778"/><path d="M-39 -7L-3 2L-10 34Z" fill="#233c4b"/><path d="M-39 -7L-6 -31L39 -16L-7 -25Z" fill="#abfff9"/>'
    let back = t ? `<defs>${fieldLight(glow)}
        <radialGradient id="${sky}">
            <stop stop-color="#095470"/><stop offset=".34" stop-color="#002435"/>
            <stop offset=".6" stop-color="#003c52" stop-opacity=".89"/>
            <stop offset=".82" stop-color="#036986" stop-opacity=".31"/>
            <stop offset="1" stop-color="#1394a8" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="${ice}" x2="0" y2="1">
            <stop stop-color="#0391bb" stop-opacity="0"/><stop offset=".48" stop-color="#26cce2" stop-opacity=".76"/>
            <stop offset=".84" stop-color="#cbfff9"/><stop offset="1" stop-color="#58ddda" stop-opacity="0"/>
        </linearGradient>
    </defs>` : ''
    let front = ''
    const lifted = pulse(1.09, 2.02, 3.89, 5.16)
    const center = -425 - 474 * lifted + 95 * rise(3.2, 3.73)
    const night = pulse(.5, 1.62, 4.06, 5.18)
    if (night) {
        // A soft pool behind the actor, leaving the outer edge of the logo lit.
        const width = 990 + 374 * lifted
        const height = 750 + 395 * lifted
        back += group(night, at(0, center), halo(0, 0, width, height, sky)
            + group(.52, 'rotate(-15)', halo(0, 0, width * .88, height * .61, sky)))
        let dust = '', flecks = ''
        for (let i = 0; i < 40; i++) {
            const angle = i * 2.4 + (.14 + i % 4 * .055) * t
            const x = Math.cos(angle) * width * (.46 + (i * 7 % 17) * .021)
            const y = Math.sin(angle) * height * (.44 + (i * 13 % 19) * .017)
            const size = r((i % 5 + 1) * (1.6 + .9 * Math.cos(i * 1.4 + t * 3)))
            const dot = `M${r(x)} ${r(y)}l${size} ${-size} ${size} ${size} -${size} ${size}Z`
            if (i % 3) dust += dot
            else flecks += dot
        }
        back += group(.83 * night, at(0, center), `<path d="${dust}" fill="#a2fffc"/><path d="${flecks}" fill="#ffe183"/>`)
    }

    // A single clockwise sweep follows the casting hand.
    const turn = pulse(1.18, 1.92, 3.05, 3.66)
    if (turn) {
        const angle = 21 + 360 * rise(1.73,3.38)
        const arc = `<path d="M-748 181C-916 -353 -466 -794 90 -763C-458 -767 -870 -344 -748 181Z" fill="#89fdf7"/>
            <path d="M-749 -251C-615 -596 -218 -792 155 -720M-769 -296Q-698 -495 -496 -617" fill="none" stroke="#c0fff9" stroke-width="3.4"/>
            ${halo(69, -761, 116, 43)}<g transform="translate(69 -761)">${glint}</g>`
        back += group(turn, `${at(0, center)} rotate(${r(angle)})`, arc
            + group(.66, 'rotate(177) scale(1.1 1.04)', arc))
    }

    // The five-point sigil opens behind the figure as the arms extend.
    const outline = pulse(2.97, 3.55, 4.04, 4.22)
    const drop = rise(3.73,castImpact)
    if (outline) {
        const star = 'M-106 -520Q48 -368 155 -197L620 -214L363 111L516 446L61 309L-379 504L-330 162Q-506 85 -656 -64L-226 -155Z'
        const spread = .64 + .7 * rise(2.97, 3.64) - .29 * drop
        const angle = -21 + 21 * rise(2.97, 3.71) + 8 * rise(3.71, 4.28)
        const height = center + (48-center)*drop
        back += group(outline, `${at(0,height)} scale(${r(spread)} ${r(spread*(1-.84*drop))}) rotate(${r(angle)})`,
            `<g stroke-linejoin="round" fill="none"><path d="${star}" stroke="#08d5d5" opacity=".31" stroke-width="22"/><path d="${star}" stroke="#c2ffff" stroke-width="5"/></g>`)
    }
    if (t > 3.1 && t < 4.45) {
        for (const side of [-1, 1]) {
            let flashes = '', trails = ''
            for (const [i, curve] of fallCurves.entries()) {
                const delay = i * .055 + (side < 0 ? .03 : 0)
                const flash = pulse(3.1 + delay, 3.49 + delay, 3.69 + delay, 3.97 + delay)
                const scale = (.5 + .46 * flash + .36 * pulse(3.57, 3.75, 3.85, 3.99)) * (i === 1 ? .76 : 1)
                flashes += group(flash, `${at(curve[0], curve[1])} scale(${r(scale)})`,
                    halo(0, 0, 143, 143) + halo(0, 0, 211, 16) + glint
                    + '<path d="M-135 0L-21 -7L-37 -47L-9 -17L16 -62L17 -15L52 -26L29 -6L151 0L26 7L33 40L8 17L-14 57L-19 9Z" fill="#f1ffff"/>')
                const elapsed = t - (3.73 + delay)
                const head = ramp(elapsed, 0, castImpact - 3.73 - delay)
                const tail = ramp(elapsed, .13, .54 - delay)
                if (head > tail) trails += fieldJet(curve, tail, head)
            }
            if (trails) flashes += `<g fill="none" stroke-linecap="round"><path d="${trails}" stroke="#00babf" stroke-width="48" opacity=".44"/><path d="${trails}" stroke="#9fffee" stroke-width="19"/><path d="${trails}" stroke="white" stroke-width="7"/></g>`
            back += group(1, side < 0 ? 'scale(-1 .96) skewX(-3)' : 'scale(1)', flashes)
        }
    }

    // Ripples and debris are fixed to the seat even as the camera follows the jump.
    const floor = pulse(.7, 1.28, 1.55, 2.39) + pulse(3.89, castImpact, 5.07, 5.8)
    const hit = pulse(4.06, castImpact, 4.23, 4.71)
    if (floor) {
        const radius = .56 + .46 * floor + .13 * hit
        back += group(floor, `translate(0 48) scale(${r(radius)})`, halo(0, 0, 843, 185, sky)
            + group(.64, 'scale(1)', halo(0, 0, 760, 146))
            + '<path d="M-682 0C-656 -184 648 -153 681 7C575 -136 -576 -160 -682 0M-680 19C-501 184 590 153 680 3C641 180 -535 210 -680 19" fill="#94ffeb"/>')
        const wave = t < 3 ? rise(1.15, 2.09) : rise(4.03, 5.24)
        if (wave > 0 && wave < 1) {
            const size = .38 + 1.04 * Math.sqrt(wave)
            back += group(1 - wave, `translate(0 48) scale(${r(size)})`,
                '<ellipse rx="696" ry="138" stroke="#99fff2" stroke-width="10" fill="none"/><path d="M-686 59C-523 197 496 240 754 30M-651 -78Q-514 -156 -105 -173" stroke="#e9fff9" stroke-width="4" fill="none"/>')
        }
        if (hit) {
            back += group(hit, `translate(0 52) scale(${r(.22 + 1.07 * rise(3.99, 4.48))})`, halo(0, 0, 852, 312)
                + `<path d="M0 44L-776 -98L-273 -67L-624 -560L-115 -106L-62 -531L45 -165L593 -469L274 -70L784 -144Z" fill="url(#${ice})"/>
                    <path d="M-876 18L-328 -49L-646 -283L-248 -76L-317 -368L0 -38L485 -318L341 -61L822 4L0 38Z" fill="#f0fffc"/>`)
        }
        for (const [i, x] of [-669, -486, -332, 356, 533, 681].entries()) {
            const phase = (i * 19 % 7) / 7
            const lift = t < 3 ? rise(.55 + phase * .5, 2.18 + phase * .16) : rise(3.99 + .21 * phase, 4.69 + .3 * phase)
            const y = (i % 2 ? 16 : 104) - (361 + 230 * phase) * lift + 14 * Math.sin(t * 9 + i)
            if (t > 4) {
                const h = (.63 + phase * .67) * rise(4 + phase * .17, 4.46) * (1 - rise(5, 5.65))
                if (h > .01) back += group(floor, `${at(x, i % 2 ? 4 : 103)} scale(1 ${r(h)})`,
                    `<path d="M-27 4L-25 -329L-13 -236L-7 -473L5 -407L9 5ZM15 -48L19 -245L25 10ZM-44 -21L-39 -180L-34 16Z" fill="url(#${ice})"/><path d="M-11 -273V-51M21 -128V-81M-39 -218V-181" stroke="#d3fffb" stroke-width="4"/>`)
            }
            back += group(floor * Math.min(1, lift * 5), at(x + 36 * Math.sin(i + t * 3), y),
                `<g transform="rotate(${r(i * 53 + lift * 123)}) scale(${r(.48 + phase * .48)})">${stone}</g>
                <path d="M-40 73V120M33 20V104" stroke="#92fffa" stroke-width="4"/><circle cx="-42" cy="-51" r="7" fill="#affff7"/>`)
        }
    }

    // The cyan charge belongs to the palm. The gold accent follows the
    // outer corner of the winking eye, including the head's bank and tilt.
    if (hand || hint) {
        const palm = anchors.find(a => a.kind === 'wrist' && a.side > 0)
        const [x,y] = palm.point
        const light = name + 'spark'
        front += `<defs>${fieldLight(light)}</defs>`
        if (palm.trail) {
            const weight = pulse(1.45,1.92,3.87,castImpact)
            const points = palm.trail.map(([px,py]) => `${r(px)} ${r(py)}`)
            const path = 'M' + points.join('L')
            front += group(weight, 'scale(1)', `<g fill="none" stroke-linecap="round" stroke-linejoin="round">
                <path d="${path}" stroke="#12e6d1" stroke-width="24" opacity=".23"/>
                <path d="${path}" stroke="#66f8e6" stroke-width="9" opacity=".71"/>
                <path d="M${points.slice(0,5).join('L')}" stroke="#f2fffe" stroke-width="5"/></g>`)
        }
        // Cross-fade the idle prompt and the spell on a single glint. A
        // hover, a short tap and a sustained charge use the same anchor.
        const core = 1 - (1 - hint) * (1 - Math.sqrt(hand))
        const size = .22 + .34*core + .44*hand
        const spin = 90 * rise(.04,.93) + 360 * rise(1.73,3.38) + 90 * rise(3.59,4.19)
        front += group(core, `${at(x,y)} scale(${r(size)}) rotate(${r(spin)})`,
            group(.17 + .83*hand, 'scale(1)', halo(0,0,142,142,light)) + glint)
        // Carry the light from the falling palm into the centre of the
        // impact, then let the floor ripple take over.
        const strike = pulse(3.92,4.04,4.11,4.19)
        if (strike) {
            const fall = rise(3.94,castImpact)
            // Curve outside the boot, then converge on the top of K.
            const px = x*(1-fall) + 108*Math.sin(Math.PI*fall), py = y+(42-y)*fall
            const path = `M${r(x)} ${r(y)}Q${r(x+120*fall)} ${r(y+(py-y)*.75)} ${r(px)} ${r(py)}`
            front += group(strike, 'scale(1)',
                `<g fill="none" stroke-linecap="round"><path d="${path}" stroke="#0bd4cc" stroke-width="38" opacity=".4"/>
                <path d="${path}" stroke="#bdfffa" stroke-width="12"/></g>`
                + halo(px,py,92,96,light) + group(1,at(px,py),glint))
        }
    }
    if (wink) {
        const [x,y] = wink.point
        const sun = name + 'sun'
        const pop = ramp(wink.progress, .02, .41)
        const drift = ramp(wink.progress, .36, 1)
        const dx = 48 + 85*pop + 21*drift
        const dy = -18 - 62*pop - 25*drift
        const scale = .33 + .48*pop + .21*ramp(wink.progress,.05,.26)*(1-ramp(wink.progress,.36,.63))
        front += `<defs><radialGradient id="${sun}"><stop stop-color="#fff579"/><stop offset="1" stop-color="#ffcf42" stop-opacity="0"/></radialGradient></defs>`
        front += group(wink.intensity, `${at(x,y)} rotate(${r(wink.angle)})`,
            `<path d="M4 0Q${r(dx*.6)} -5 ${r(dx+7)} ${r(dy)}L${r(dx-12)} ${r(dy-4)}Q${r(dx*.5)} -18 4 0" fill="#ffe685" opacity=".86"/>`
            + group(1, `${at(dx,dy)} rotate(${r(-17 + pop*33)}) scale(${r(scale)})`,
                halo(0,0,118,118,sun)
                + `<path d="M0 -61L19 -26L60 -18L38 13L42 52L0 37L-38 51L-34 12L-60 -19L-21 -27Z" fill="#ffea6a" stroke="#fffbd3" stroke-width="6" stroke-linejoin="round"/>
                    <path d="M-54 -15L0 2L56 -16L35 14L40 48L0 32L-34 49L-30 11Z" fill="#f5ae30" opacity=".6"/>
                    <g transform="translate(-31 -24) scale(.51)">${glint}</g>`))
    }
    return { back, front }
}
