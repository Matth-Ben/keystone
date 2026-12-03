'use server'

import { createAdminClient } from '@/lib/supabase/admin'
import { requireOrgRole, assertCanUpdateOrg } from '@/lib/rbac'
import { requireUser } from '@/lib/access'
import { runAction, UserError } from '@/lib/action-result'

// Pas de SVG : un SVG peut contenir du script
const EXTENSIONS: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
}

// Les droits doivent être vérifiés par l'appelant
async function uploadImage(bucket: string, folder: string, formData: FormData): Promise<string> {
    const file = formData.get('file')
    if (!(file instanceof File)) throw new UserError('Aucun fichier fourni')

    const extension = EXTENSIONS[file.type]
    if (!extension) throw new UserError('Format non supporté. Utilisez JPG, PNG ou WebP.')

    if (file.size > 2 * 1024 * 1024) throw new UserError('L\'image ne doit pas dépasser 2 MB')

    const storage = createAdminClient().storage.from(bucket)
    const filePath = `${folder}/${crypto.randomUUID()}.${extension}`

    const { error } = await storage.upload(filePath, file, {
        cacheControl: '3600',
        upsert: false,
        contentType: file.type,
    })

    if (error) {
        console.error('Upload error:', error)
        throw new UserError('Erreur lors de l\'upload de l\'image')
    }

    return storage.getPublicUrl(filePath).data.publicUrl
}

export async function uploadOrganizationLogo(...args: Parameters<typeof uploadOrganizationLogoImpl>) {
    return runAction(() => uploadOrganizationLogoImpl(...args))
}

async function uploadOrganizationLogoImpl(formData: FormData): Promise<string> {
    const organizationId = String(formData.get('organizationId') || '')
    const { role } = await requireOrgRole(organizationId)
    assertCanUpdateOrg(role)

    return uploadImage('organization-assets', `logos/${organizationId}`, formData)
}

export async function uploadUserAvatar(...args: Parameters<typeof uploadUserAvatarImpl>) {
    return runAction(() => uploadUserAvatarImpl(...args))
}

async function uploadUserAvatarImpl(formData: FormData): Promise<string> {
    const user = await requireUser()
    return uploadImage('user-assets', `avatars/${user.id}`, formData)
}
