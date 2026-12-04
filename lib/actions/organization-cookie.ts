'use server'

import { cookies } from 'next/headers'

const COOKIE_NAME = 'keystone-org-id'
// Sans organisation active : « Personnel » si présent, sinon « Tout »
const PERSONAL_COOKIE = 'keystone-personal-view'

const COOKIE_OPTIONS = {
    path: '/',
    maxAge: 60 * 60 * 24 * 365, // 1 an
    sameSite: 'lax',
} as const

export async function setOrganizationCookie(organizationId: string) {
    const cookieStore = await cookies()
    cookieStore.set(COOKIE_NAME, organizationId, COOKIE_OPTIONS)
    cookieStore.delete(PERSONAL_COOKIE)
}

export async function setPersonalView() {
    const cookieStore = await cookies()
    cookieStore.delete(COOKIE_NAME)
    cookieStore.set(PERSONAL_COOKIE, '1', COOKIE_OPTIONS)
}

export async function isPersonalView() {
    const cookieStore = await cookies()
    return !cookieStore.get(COOKIE_NAME) && cookieStore.has(PERSONAL_COOKIE)
}

export async function getOrganizationCookie() {
    const cookieStore = await cookies()
    return cookieStore.get(COOKIE_NAME)?.value
}

export async function clearOrganizationCookie() {
    const cookieStore = await cookies()
    cookieStore.delete(COOKIE_NAME)
    cookieStore.delete(PERSONAL_COOKIE)
}
