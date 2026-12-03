import * as z from 'zod'
import { UserError } from '@/lib/action-result'

export const SECRET_TYPES = ['ssh', 'ftp', 'db', 'cms', 'api', 'other'] as const
export const MEMBER_ROLES = ['admin', 'member', 'restricted'] as const

// Pas de z.uuid() : des identifiants importés peuvent ne pas respecter la RFC
const id = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'Identifiant invalide')
// Absent = inchangé, null ou vide = effacé
const optionalId = id.or(z.literal('')).nullish().transform((v) => (v === '' ? null : v))
const optionalText = (max: number) =>
    z.string().max(max).nullish().transform((v) => (v === '' ? null : v))

export const secretSchema = z.object({
    organization_id: optionalId,
    client_id: optionalId,
    folder_id: optionalId,
    type: z.enum(SECRET_TYPES),
    title: z.string().trim().min(1, 'Le titre est requis').max(500),
    password: z.string().max(20000).optional(),
    username: optionalText(500),
    host: optionalText(500),
    port: z.number().int().min(1, 'Port invalide').max(65535, 'Port invalide').nullish(),
    url: optionalText(2000),
    db_name: optionalText(255),
    tags: z.array(z.string().trim().min(1).max(100)).max(50).optional(),
    notes: optionalText(20000),
})

export const emailSchema = z.string().trim().toLowerCase().email('Adresse email invalide')
export const memberRoleSchema = z.enum(MEMBER_ROLES)
export const orgNameSchema = z.string().trim().min(2, 'Le nom doit contenir au moins 2 caractères').max(50)

// ssh://, ftp://, mailto: restent permis ; les schémas exécutables non
const linkUrl = z.string().max(2000).refine((v) => !/^\s*(javascript|data|vbscript):/i.test(v), 'Ce type de lien n\'est pas autorisé')

export const linksSchema = z.array(z.object({ label: z.string().min(1).max(200), url: linkUrl })).max(50)

export const clientSchema = z.object({
    name: z.string().trim().min(2, 'Le nom doit contenir au moins 2 caractères').max(200),
    website: optionalText(2000),
    description: optionalText(5000),
    drive_folder_url: optionalText(2000),
    links: linksSchema.optional(),
})

/** Valide et renvoie la première erreur en clair. */
export function parseInput<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
    const result = schema.safeParse(input)
    if (!result.success) throw new UserError(result.error.issues[0]?.message || 'Données invalides')
    return result.data
}
