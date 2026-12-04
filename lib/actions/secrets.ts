'use server'

import { createAdminClient } from '@/lib/supabase/admin'
import { encrypt, decrypt } from '@/lib/vault'
import { revalidatePath } from 'next/cache'
import { requireOrgRole, assertCanWrite, assertCanDelete, assertCanRevealSecrets, type OrgRole } from '@/lib/rbac'
import { requireUser, getMemberships, requireSecretAccess, assertSecretLinks } from '@/lib/access'
import { secretSchema, parseInput } from '@/lib/validation'
import { runAction, UserError } from '@/lib/action-result'

export type SecretType = 'ssh' | 'ftp' | 'db' | 'cms' | 'api' | 'other'

export interface Secret {
    id: string
    organization_id: string | null
    client_id: string | null
    folder_id: string | null
    type: SecretType
    title: string
    username?: string | null
    host?: string | null
    port?: number | null
    url?: string | null
    db_name?: string | null
    tags?: string[] | null
    notes?: string | null
    created_at: string
    updated_at: string
    created_by?: string
}

export type SecretWithClient = Secret & { clients: { id: string; name: string } | null }

// En modification : un champ absent est inchangé, un champ à null est effacé.
export interface SecretFormData {
    organization_id?: string | null
    client_id?: string | null
    folder_id?: string | null
    type: SecretType
    title: string
    password?: string // Optionnel en édition
    username?: string | null
    host?: string | null
    port?: number | null
    url?: string | null
    db_name?: string | null
    tags?: string[]
    notes?: string | null
}

// Colonnes envoyées au navigateur : jamais encrypted_password
const SECRET_COLUMNS = `
    id,
    organization_id,
    client_id,
    folder_id,
    type,
    title,
    username,
    host,
    port,
    url,
    db_name,
    tags,
    notes,
    created_at,
    updated_at,
    clients (
        id,
        name
    )
`

function revalidateSecretPages(...clientIds: (string | null | undefined)[]) {
    for (const clientId of new Set(clientIds)) {
        if (clientId) revalidatePath(`/clients/${clientId}`)
    }
    revalidatePath('/secrets')
}

export async function getAllSecrets(organizationId: string): Promise<{
    secrets: SecretWithClient[]
    role: OrgRole
}> {
    // Le rôle est vérifié avant de lire quoi que ce soit
    const { role } = await requireOrgRole(organizationId)
    const adminClient = createAdminClient() as any

    const { data, error } = await adminClient
        .from('secrets')
        .select(SECRET_COLUMNS)
        .eq('organization_id', organizationId)
        .is('deleted_at', null)
        .order('created_at', { ascending: false })

    if (error) {
        console.error('Error fetching all secrets:', error)
        throw new UserError('Erreur lors du chargement des secrets')
    }

    return { secrets: data as SecretWithClient[], role }
}

// Secrets sans organisation, visibles par leur seul créateur
export async function getPersonalSecrets(): Promise<SecretWithClient[]> {
    const user = await requireUser()
    const adminClient = createAdminClient() as any

    const { data, error } = await adminClient
        .from('secrets')
        .select(SECRET_COLUMNS)
        .is('organization_id', null)
        .eq('created_by', user.id)
        .is('deleted_at', null)

    if (error) {
        console.error('Error fetching personal secrets:', error)
        throw new UserError('Erreur lors du chargement des secrets')
    }

    return data as SecretWithClient[]
}

// Récupérer tous les secrets de l'utilisateur (personnels + organisations)
export async function getAllUserSecrets(): Promise<SecretWithClient[]> {
    const user = await requireUser()
    const orgIds = (await getMemberships(user.id)).map((m) => m.organization_id)
    const adminClient = createAdminClient() as any

    const base = () => adminClient.from('secrets').select(SECRET_COLUMNS).is('deleted_at', null)

    const results = await Promise.all([
        base().is('organization_id', null).eq('created_by', user.id),
        ...(orgIds.length > 0 ? [base().in('organization_id', orgIds)] : []),
    ])

    const failed = results.find((r: any) => r.error)
    if (failed) {
        console.error('Error fetching user secrets:', failed.error)
        throw new UserError('Erreur lors du chargement des secrets')
    }

    const secrets = results.flatMap((r: any) => r.data || []) as SecretWithClient[]
    return secrets.sort((a, b) => b.created_at.localeCompare(a.created_at))
}

export async function getSecrets(clientId: string): Promise<SecretWithClient[]> {
    const adminClient = createAdminClient() as any

    const { data: client } = await adminClient
        .from('clients')
        .select('organization_id')
        .eq('id', clientId)
        .is('deleted_at', null)
        .single()

    if (!client) throw new UserError('Client introuvable')
    await requireOrgRole(client.organization_id)

    const { data, error } = await adminClient
        .from('secrets')
        .select(SECRET_COLUMNS)
        .eq('client_id', clientId)
        .eq('organization_id', client.organization_id)
        .is('deleted_at', null)
        .order('created_at', { ascending: false })

    if (error) {
        console.error('Error fetching secrets:', error)
        throw new UserError('Erreur lors du chargement des secrets')
    }

    return data as SecretWithClient[]
}

export async function getSecretDetails(secretId: string): Promise<SecretWithClient & { role: OrgRole }> {
    const { role } = await requireSecretAccess(secretId)
    const adminClient = createAdminClient() as any

    const { data, error } = await adminClient
        .from('secrets')
        .select(SECRET_COLUMNS)
        .eq('id', secretId)
        .single()

    if (error || !data) throw new UserError('Secret introuvable')

    // Sur un secret personnel, le créateur a tous les droits
    return { ...data, role: role ?? 'admin' }
}

export async function createSecret(...args: Parameters<typeof createSecretImpl>) {
    return runAction(() => createSecretImpl(...args))
}

async function createSecretImpl(input: SecretFormData) {
    const user = await requireUser()
    const data = parseInput(secretSchema, input)
    if (!data.password) throw new UserError('Le mot de passe/clé est requis')

    const organizationId = data.organization_id || null
    if (organizationId) {
        const { role } = await requireOrgRole(organizationId)
        assertCanWrite(role)
    }
    await assertSecretLinks({
        organizationId,
        userId: user.id,
        clientId: data.client_id,
        folderId: data.folder_id,
    })

    const adminClient = createAdminClient() as any
    const { error } = await adminClient
        .from('secrets')
        .insert({
            organization_id: organizationId,
            client_id: data.client_id || null,
            folder_id: data.folder_id || null,
            type: data.type,
            title: data.title,
            encrypted_password: encrypt(data.password),
            username: data.username,
            host: data.host,
            port: data.port,
            url: data.url,
            db_name: data.db_name,
            tags: data.tags,
            notes: data.notes,
            created_by: user.id,
        })

    if (error) {
        console.error('Error creating secret:', error)
        throw new UserError('Erreur lors de la création du secret')
    }

    revalidateSecretPages(data.client_id)
}

export async function revealSecret(...args: Parameters<typeof revealSecretImpl>) {
    return runAction(() => revealSecretImpl(...args))
}

async function revealSecretImpl(secretId: string): Promise<string> {
    const { role } = await requireSecretAccess(secretId)
    // Les lecteurs ne peuvent pas révéler les secrets d'organisation
    if (role) assertCanRevealSecrets(role)

    // TODO (E-1) : journaliser qui a révélé ce secret

    const adminClient = createAdminClient() as any
    const { data, error } = await adminClient
        .from('secrets')
        .select('encrypted_password')
        .eq('id', secretId)
        .single()

    if (error || !data) throw new UserError('Secret introuvable')

    try {
        return decrypt(data.encrypted_password)
    } catch (e) {
        console.error('Decryption failed:', e)
        throw new UserError('Erreur de déchiffrement')
    }
}

export async function deleteSecret(...args: Parameters<typeof deleteSecretImpl>) {
    return runAction(() => deleteSecretImpl(...args))
}

async function deleteSecretImpl(secretId: string) {
    const { role, secret } = await requireSecretAccess(secretId)
    if (role) assertCanDelete(role)

    // Suppression logique : la ligne est conservée
    const adminClient = createAdminClient() as any
    const { error } = await adminClient
        .from('secrets')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', secretId)

    if (error) throw new UserError('Erreur lors de la suppression')

    revalidateSecretPages(secret.client_id)
}

export async function updateSecret(...args: Parameters<typeof updateSecretImpl>) {
    return runAction(() => updateSecretImpl(...args))
}

async function updateSecretImpl(secretId: string, input: Partial<SecretFormData>) {
    const { user, role, secret } = await requireSecretAccess(secretId)
    if (role) assertCanWrite(role)

    const data = parseInput(secretSchema.partial(), input)

    // L'organisation d'un secret ne change pas (pas de transfert).
    // Les liens inchangés ne sont pas revérifiés, pour ne pas bloquer une édition.
    await assertSecretLinks({
        organizationId: secret.organization_id,
        userId: user.id,
        clientId: data.client_id === secret.client_id ? null : data.client_id,
        folderId: data.folder_id === secret.folder_id ? null : data.folder_id,
    })

    // Les clés à undefined sont ignorées par Supabase
    const updateData: Record<string, unknown> = {
        title: data.title,
        type: data.type,
        username: data.username,
        host: data.host,
        port: data.port,
        url: data.url,
        db_name: data.db_name,
        tags: data.tags,
        notes: data.notes,
        client_id: data.client_id,
        folder_id: data.folder_id,
        updated_at: new Date().toISOString(),
    }

    if (data.password) {
        updateData.encrypted_password = encrypt(data.password)
    }

    const adminClient = createAdminClient() as any
    const { error } = await adminClient
        .from('secrets')
        .update(updateData)
        .eq('id', secretId)

    if (error) {
        console.error('Error updating secret:', error)
        throw new UserError('Erreur lors de la modification')
    }

    revalidateSecretPages(secret.client_id, data.client_id)
}
