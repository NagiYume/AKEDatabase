import records from "./history.json"
import wordmark from "../../brand/B-Vector/Dark/wordmark.png"
import gilberta from "../gilberta/happy-1.png"
import gilbertaStars from "../gilberta/stars-1.png"

const bundledImages = new Map([
    ["wordmark", wordmark],
    ["gilberta", gilberta],
    ["gilberta-stars", gilbertaStars],
])

// A day can contain several releases. Stable sort preserves their order in the file.
function hasContent(entry) {
    const date = entry?.date
    if (/^\d{4}-\d{2}-\d{2}$/.test(date) &&
        Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date &&
        typeof entry.title === "string" && entry.title.trim() &&
        typeof entry.summary === "string" && entry.summary.trim()) return true
    console.warn("Invalid development milestone. Check date, title and summary.", entry)
    return false
}

export function developmentHistory(language) {
    const english = language !== "CH" && language !== "TC"
    return records.filter(hasContent)
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((item, index) => ({
            key: item.date + "-" + index,
            date: item.date,
            version: item.version,
            image: bundledImages.get(item.image) || item.image,
            imageStyle: item.imageStyle,
            title: (english && item.en?.title) || item.title,
            summary: (english && item.en?.summary) || item.summary,
        }))
}
