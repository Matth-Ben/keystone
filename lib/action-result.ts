import { unstable_rethrow } from 'next/navigation'

// En production, Next.js masque le message des erreurs levées par une Server Action.
// Les actions renvoient donc le message au lieu de le lever.

/** Erreur dont le message peut être montré à l'utilisateur. */
export class UserError extends Error {}

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string }

const GENERIC_ERROR = 'Une erreur est survenue. Réessayez.'

/** Côté serveur : seules les UserError gardent leur message. */
export async function runAction<T>(action: () => Promise<T>): Promise<ActionResult<T>> {
    try {
        return { ok: true, data: await action() }
    } catch (error) {
        unstable_rethrow(error) // redirect() et notFound() doivent passer
        if (error instanceof UserError) return { ok: false, error: error.message }
        console.error(error)
        return { ok: false, error: GENERIC_ERROR }
    }
}

/** Côté interface : redonne la valeur ou lève l'erreur avec son message. */
export function unwrap<T>(result: ActionResult<T>): T {
    if (!result.ok) throw new Error(result.error)
    return result.data
}
