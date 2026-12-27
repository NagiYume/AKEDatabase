import { pulse, smooth, surprise } from './motion.js'

const delay = 12
const duration = 4
const eyesClosed = .64
const wakeDuration = .65

// Share one rest cycle between peeking and riding. Only the global pose
// breathes in deep sleep, so the five local head textures stay untouched.
export function createRest() {
    let quiet = 0, depth = 0, wakeFrom = 0, waking = 1
    let breath = 0

    function update(elapsed, active) {
        if (active && quiet > delay) {
            wakeFrom = depth
            // Don't charge the previous low-rate frame against a new gesture.
            waking = Math.min(elapsed, .04)
        } else waking += elapsed
        quiet = active ? 0 : quiet + elapsed
        const t = quiet - delay
        if (t > 0) breath = Math.sin(t * Math.PI / 2)
        // A first nod, a brief recovery, then the longer final dip.
        depth = t > 0
            ? smooth(t / duration) + .49 * pulse(t, 0, 1.55) + .21 * pulse(t, 1.58, 1.31)
            : wakeFrom * (1 - smooth(waking / .24))
    }

    function apply(pose, seated = false) {
        if (seated) pose.sleep = depth
        if (!depth && waking >= wakeDuration) return
        const d = depth, awake = 1 - d
        const perk = wakeFrom * pulse(waking, .08, .32)
        if (d > .12) pose.blink = d > eyesClosed ? 3 : d > .38 ? 2 : 1
        if (waking < wakeDuration && wakeFrom > eyesClosed && !pose.squint && pose.mouth !== 'smile') {
            pose.mouth = surprise(waking - .13)
        }
        pose.earL = pose.earL * awake - 8 * d + 6 * perk
        pose.earR = pose.earR * awake + 8 * d - 6 * wakeFrom * pulse(waking, .14, .36)
        pose.left = pose.left * awake + 1.5 * d - 2 * perk
        pose.right = pose.right * awake - 1.5 * d + 2 * perk
        pose.x *= awake
        if (seated) {
            pose.look *= awake
            pose.nod *= awake
            pose.swing *= awake
            pose.tilt *= awake
            pose.y = pose.y * awake + (3 - 2.8 * breath) * d - 5 * perk
            pose.head = pose.head * awake - 13 * d + 4 * perk
            pose.back = pose.back * awake - 2 * d
            pose.breath = pose.breath * awake + .6 * breath * d
            pose.pitch = pose.pitch * awake + 4 * d
            pose.hem *= awake
            pose.tail = pose.tail * awake + 6 * d
            pose.tip = pose.tip * awake + 7 * d
            pose.liftFar *= awake
            pose.leftKnee *= awake
            pose.rightKnee *= awake
            pose.leftReach = pose.leftReach * awake + .32 * d
            pose.rightReach = pose.rightReach * awake + .1 * d
        } else {
            pose.y = pose.y * awake + (12 - 1.5 * breath) * d - 4 * perk
            pose.angle = pose.angle * awake - 1.5 * d
            pose.turn = pose.turn * awake - 7 * d + 3 * perk
            pose.nod = pose.nod * awake - 3 * d
            pose.lift = pose.lift * awake + 4 * d
            pose.squeeze = pose.squeeze * awake - .006 * breath * d
            pose.staff = pose.staff * awake - 1.4 * d
            pose.hand *= awake
        }
    }

    return {
        update, apply,
        get dozing() { return quiet > delay },
        get wakeReaction() { return depth > eyesClosed || (wakeFrom > eyesClosed && waking < wakeDuration) },
        fps(floating) {
            if (quiet >= delay + duration) return 6
            if (waking < wakeDuration || (floating && quiet < 3)) return 30
            return 15
        }
    }
}
