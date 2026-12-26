const formatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const clock = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
});

export const number = (value) =>
    value == null ? '—' : formatter.format(value);

export function time(timestamp) {
    return timestamp != null && Number.isFinite(timestamp * 1000)
        ? clock.format(timestamp * 1000)
        : '—';
}

export function duration(seconds) {
    if (seconds == null) return '—';
    if (seconds < 60) return Math.round(seconds) + 's';
    if (seconds < 3600) return Math.floor(seconds / 60) + 'm';
    if (seconds < 86400)
        return (
            Math.floor(seconds / 3600) +
            'h ' +
            Math.floor((seconds % 3600) / 60) +
            'm'
        );
    return (
        Math.floor(seconds / 86400) +
        'd ' +
        Math.floor((seconds % 86400) / 3600) +
        'h'
    );
}

export function age(timestamp, at) {
    return timestamp ? duration(Math.max(at - timestamp, 0)) + ' ago' : '—';
}

export const timeframeLabel = (minutes) =>
    minutes < 60 ? minutes + 'm' : minutes / 60 + 'h';

function usageStart(at, minutes, bucketsAgo) {
    const step = minutes * 60;
    return (Math.floor(at / step) - bucketsAgo) * step;
}

export function usageTicks(at, minutes, count) {
    return [0, 1, 2, 3].map((tick) => {
        const index = Math.round(((count - 1) * tick) / 3);
        return time(usageStart(at, minutes, count - 1 - index)).slice(0, 5);
    });
}

export function usageInterval(at, minutes, bucketsAgo) {
    const start = usageStart(at, minutes, bucketsAgo);
    const end =
        bucketsAgo === 0 ? 'now' : time(start + minutes * 60).slice(0, 5);
    return time(start).slice(0, 5) + '–' + end;
}
