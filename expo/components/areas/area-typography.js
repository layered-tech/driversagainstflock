const uiFonts = {
    Regular: 'font-areaRegular',
    Medium: 'font-areaMedium',
    Semibold: 'font-areaSemibold',
    Bold: 'font-areaBold',
};

export function areaTextClassName(className = '') {
    const classes = className.split(/\s+/);
    const weight = classes.some((name) =>
        ['font-bold', 'font-extrabold', 'font-black'].includes(name),
    )
        ? 'Bold'
        : classes.includes('font-semibold')
          ? 'Semibold'
          : classes.includes('font-medium')
            ? 'Medium'
            : 'Regular';
    const isDisplay = classes.some((name) =>
        ['font-dafDisplay', 'font-uiDisplay'].includes(name),
    );
    const isMono = classes.some((name) =>
        ['font-dafMono', 'font-uiMono'].includes(name),
    );
    const family = isDisplay
        ? 'font-areaDisplay'
        : isMono
          ? weight === 'Bold'
              ? 'font-areaMonoBold'
              : weight === 'Semibold'
                ? 'font-areaMonoSemibold'
                : 'font-areaMono'
          : uiFonts[weight];
    return [
        ...classes.filter(
            (name) =>
                !/^font-(dafDisplay|uiDisplay|dafUi|dafMono|uiMono|normal|medium|semibold|bold|extrabold|black)$/.test(
                    name,
                ),
        ),
        family,
    ].join(' ');
}
