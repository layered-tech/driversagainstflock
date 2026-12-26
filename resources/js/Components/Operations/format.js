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

export function usageInterval(at, minutes, bucketsAgo) {
    const step = minutes * 60;
    const start = (Math.floor(at / step) - bucketsAgo) * step;
    const end = bucketsAgo === 0 ? 'now' : time(start + step).slice(0, 5);
    return time(start).slice(0, 5) + '–' + end;
}
