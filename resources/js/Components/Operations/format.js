const formatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });

export const number = (value) =>
    value == null ? '—' : formatter.format(value);

export function time(timestamp) {
    return new Date(timestamp * 1000).toLocaleTimeString('en-GB', {
        hour12: false,
    });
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
