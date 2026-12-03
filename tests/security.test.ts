import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const rows = vi.hoisted(() => ({ current: {} as Record<string, unknown> }))

// Faux client Supabase : une ligne par table
vi.mock('@/lib/supabase/admin', () => ({
    createAdminClient: () => ({
        from: (table: string) => {
            const query = {
                select: () => query,
                eq: () => query,
                is: () => query,
                single: async () => ({ data: rows.current[table] ?? null, error: null }),
            }
            return query
        },
    }),
}))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({}) }))

import { assertSecretLinks } from '@/lib/access'
import { assertCanImportExport, canRevealSecrets, canDelete } from '@/lib/rbac'
import { secretSchema } from '@/lib/validation'
import { encrypt, decrypt } from '@/lib/vault'

const ORG = '00000000-0000-0000-0000-00000000000a'
const OTHER = '00000000-0000-0000-0000-00000000000b'
const base = { organizationId: ORG, userId: 'me' }

describe('assertSecretLinks', () => {
    beforeEach(() => { rows.current = {} })

    it('accepte un client et un dossier de la même organisation', async () => {
        rows.current = { clients: { organization_id: ORG }, secret_folders: { organization_id: ORG } }
        await expect(assertSecretLinks({ ...base, clientId: 'c', folderId: 'f' })).resolves.toBeUndefined()
    })

    it('refuse le client d’une autre organisation', async () => {
        rows.current = { clients: { organization_id: OTHER } }
        await expect(assertSecretLinks({ ...base, clientId: 'c' })).rejects.toThrow()
    })

    it('refuse un client sur un secret personnel', async () => {
        await expect(assertSecretLinks({ ...base, organizationId: null, clientId: 'c' })).rejects.toThrow()
    })

    it('refuse le dossier personnel d’un autre utilisateur', async () => {
        rows.current = { secret_folders: { organization_id: null, created_by: 'someone' } }
        await expect(assertSecretLinks({ ...base, organizationId: null, folderId: 'f' })).rejects.toThrow()
    })
})

describe('rôles', () => {
    it('réserve l’import et l’export aux admins', () => {
        expect(() => assertCanImportExport('admin')).not.toThrow()
        expect(() => assertCanImportExport('member')).toThrow()
        expect(() => assertCanImportExport('restricted')).toThrow()
    })

    it('empêche le lecteur de révéler et l’éditeur de supprimer', () => {
        expect(canRevealSecrets('restricted')).toBe(false)
        expect(canDelete('member')).toBe(false)
    })
})

describe('secretSchema', () => {
    it('distingue « inchangé » de « effacé » en modification', () => {
        const parsed = secretSchema.partial().parse({ host: '', url: null, title: 'x' })

        expect(parsed.host).toBeNull()
        expect(parsed.url).toBeNull()
        expect(parsed.username).toBeUndefined()
        expect(parsed.client_id).toBeUndefined()
        expect(parsed.folder_id).toBeUndefined()
    })

    it('refuse un identifiant ou un port invalide', () => {
        const valid = { type: 'ssh', title: 'x' }
        expect(secretSchema.safeParse({ ...valid, client_id: 'abc' }).success).toBe(false)
        expect(secretSchema.safeParse({ ...valid, port: 70000 }).success).toBe(false)
    })
})

describe('chiffrement', () => {
    afterEach(() => vi.unstubAllEnvs())

    it('chiffre et déchiffre au format IV:tag:contenu', () => {
        vi.stubEnv('VAULT_MASTER_KEY', 'ab'.repeat(32))
        const sealed = encrypt('mot de passe é')

        expect(sealed.split(':')).toHaveLength(3)
        expect(decrypt(sealed)).toBe('mot de passe é')
    })

    it('refuse de fonctionner sans clé, même en développement', () => {
        vi.stubEnv('VAULT_MASTER_KEY', '')
        vi.stubEnv('NODE_ENV', 'development')
        expect(() => encrypt('x')).toThrow()
    })
})
