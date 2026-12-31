const EMAILS =
    /[^\s"'<>()[\]=:,;/?&]{1,64}(?:@|%40)(?:[a-z0-9-]{1,63}\.)+[a-z]{2,}/gi;

const HIDDEN_TEXT: [RegExp, string][] = [
    // Drizzle lists every value it sent after the SQL.
    [/\nparams: [\s\S]*$/, ''],
    // Postgres repeats the bad value: `invalid input syntax for type uuid: "abc"`.
    [/: "[\s\S]*"$/, ': "[value]"'],
    [/value "[\s\S]*" is out of range/, 'value "[value]" is out of range'],
    // Some pages have an email in the URL.
    [/(https?:\/\/[^\s?#"')]+)[?#][^\s"')]*/g, '$1'],
    [EMAILS, '[email]'],
];

export function hideEmails(text: string): string {
    return text.replace(EMAILS, '[email]');
}

function hide(value: unknown): unknown {
    if (typeof value === 'string') {
        return HIDDEN_TEXT.reduce(
            (text, [pattern, replacement]) =>
                text.replace(pattern, replacement),
            value
        );
    }
    if (Array.isArray(value)) {
        return value.map(hide);
    }
    if (typeof value === 'object' && value !== null) {
        return hidePrivateData(value);
    }
    return value;
}

/** Takes emails, database values and URL queries out of an error report. */
export function hidePrivateData(data: object): Record<string, unknown> {
    return Object.fromEntries(
        Object.entries(data).map(([key, value]) => [key, hide(value)])
    );
}
