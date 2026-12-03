const BASE = 'http://internal.invalid'

/**
 * Valide un paramètre de redirection (`next`) fourni par l'utilisateur.
 * Seuls les chemins internes à l'application sont acceptés.
 */
export function safeRedirectPath(
    next: string | null | undefined,
    fallback = '/clients'
): string {
    if (!next || !next.startsWith('/')) return fallback

    // Le parseur d'URL normalise les "\", tabulations et "..", comme le navigateur
    try {
        const url = new URL(next, BASE)
        if (url.origin !== BASE || url.pathname.startsWith('//')) return fallback

        return `${url.pathname}${url.search}${url.hash}`
    } catch {
        // "//[" et consorts : URL impossible à analyser
        return fallback
    }
}
