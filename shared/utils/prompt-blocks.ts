const TAG_START_PATTERN = /<(?=\/?[a-z!?])/gi;

/**
 * Untrusted text is wrapped in XML-style blocks, so anything in it that starts
 * like markup is defused to keep it from closing or opening a block. Plain
 * "less than" comparisons such as "a < b" are left alone.
 */
export function neutralizeTags(value: string): string {
    return value.replace(TAG_START_PATTERN, "‹");
}

export function dataBlock(tag: string, content: string): string {
    return `<${tag}>\n${neutralizeTags(content)}\n</${tag}>`;
}

export function inlineText(value: string): string {
    return value.replace(/\s+/g, " ").trim();
}
