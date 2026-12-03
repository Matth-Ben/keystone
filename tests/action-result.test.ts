import { afterEach, describe, expect, it, vi } from 'vitest'
import { runAction, unwrap, UserError } from '@/lib/action-result'

afterEach(() => vi.restoreAllMocks())

describe('runAction', () => {
    it('renvoie la valeur en cas de succès', async () => {
        const result = await runAction(async () => 42)

        expect(result).toEqual({ ok: true, data: 42 })
        expect(unwrap(result)).toBe(42)
    })

    it('conserve le message destiné à l\'utilisateur', async () => {
        const result = await runAction(async () => {
            throw new UserError('Permission refusée')
        })

        expect(result).toEqual({ ok: false, error: 'Permission refusée' })
        expect(() => unwrap(result)).toThrow('Permission refusée')
    })

    it('masque le message d\'une erreur technique et la journalise', async () => {
        const log = vi.spyOn(console, 'error').mockImplementation(() => {})
        const failure = new Error('relation "secrets" does not exist')

        const result = await runAction(async () => {
            throw failure
        })

        expect(result).toEqual({ ok: false, error: 'Une erreur est survenue. Réessayez.' })
        expect(log).toHaveBeenCalledWith(failure)
    })
})
