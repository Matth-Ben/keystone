import type { SecretCsvRow } from '@/lib/actions/secrets-csv'

export const CSV_HEADERS = ['client_name', 'type', 'title', 'username', 'password', 'host', 'port', 'url', 'db_name', 'tags', 'notes'] as const

// Un tableur interprète ces débuts de cellule comme une formule.
// L'apostrophe est elle-même protégée pour que l'aller-retour soit exact.
const FORMULA_START = /^['=+\-@\t\r]/

const protectCell = (value: string) => (FORMULA_START.test(value) ? `'${value}` : value)

export const unprotectCell = (value: string) =>
    value.startsWith("'") && FORMULA_START.test(value.slice(1)) ? value.slice(1) : value

/**
 * Génère le contenu CSV à partir des données
 */
export function generateCsvContent(rows: SecretCsvRow[]): string {
    const escapeField = (field: string): string => {
        const safe = protectCell(field)
        if (/[",\n\r]/.test(safe) || safe !== safe.trim()) {
            return `"${safe.replace(/"/g, '""')}"`
        }
        return safe
    }

    const lines = rows.map((row) => CSV_HEADERS.map((h) => escapeField(row[h] || '')).join(','))
    return [CSV_HEADERS.join(','), ...lines].join('\n')
}

/**
 * Analyse un CSV, y compris les champs entre guillemets sur plusieurs lignes.
 * Les champs sans guillemets sont débarrassés des espaces autour.
 */
export function parseCsv(content: string): { headers: string[]; rows: string[][] } {
    const records: string[][] = []
    let record: string[] = []
    let field = ''
    let quoted = false
    let inQuotes = false

    const endField = () => {
        record.push(quoted ? field : field.trim())
        field = ''
        quoted = false
    }
    const endRecord = () => {
        endField()
        if (record.some((value) => value !== '')) records.push(record)
        record = []
    }

    const text = content.replace(/^﻿/, '')
    for (let i = 0; i < text.length; i++) {
        const char = text[i]

        if (inQuotes) {
            if (char !== '"') field += char
            else if (text[i + 1] === '"') { field += '"'; i++ }
            else inQuotes = false
        } else if (char === '"' && field.trim() === '') {
            inQuotes = true
            quoted = true
            field = ''
        } else if (char === ',') {
            endField()
        } else if (char === '\n') {
            endRecord()
        } else if (char !== '\r') {
            field += char
        }
    }
    // Sans ce contrôle, un guillemet oublié absorberait en silence la fin du fichier
    if (inQuotes) {
        throw new Error('Guillemet non fermé : vérifiez les champs qui commencent par "')
    }
    endRecord()

    const [headers = [], ...rows] = records
    return { headers: headers.map((h) => h.toLowerCase().trim()), rows }
}
