// Utility functions for name conversion
export function toKebabCase(str: string): string {
    return str
        .replace(/([a-z])([A-Z])/g, '$1-$2')
        .replace(/([0-9])([A-Z])/g, '$1-$2')
        .toLowerCase();
}

export function toCamelCase(str: string): string {
    return str
        .replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())
        .replace(/^[A-Z]/, (letter) => letter.toLowerCase());
}