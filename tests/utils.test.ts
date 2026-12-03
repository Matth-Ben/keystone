import { describe, expect, it } from 'vitest'
import { safeRedirectPath } from '@/lib/utils/safe-redirect'
import { generatePassword } from '@/lib/utils/password'
import { generateCsvContent, parseCsv, unprotectCell, CSV_HEADERS } from '@/lib/utils/csv'

describe('safeRedirectPath', () => {
    it.each([
        null, '', 'https://evil.com', '//evil.com', '/\\evil.com', '/\t/evil.com',
        '/.//evil.com', '/..//evil.com', '@evil.com', 'javascript:alert(1)', '//[', '/\\[',
    ])('refuse %j', (value) => {
        expect(safeRedirectPath(value)).toBe('/clients')
    })

    it.each(['/secrets', '/invite/abc', '/reset-password/confirm', '/clients?q=a#b'])('garde %s', (value) => {
        expect(safeRedirectPath(value)).toBe(value)
    })
})

describe('generatePassword', () => {
    it('respecte la longueur et ne se répète pas', () => {
        expect(generatePassword()).toHaveLength(24)
        expect(generatePassword(64)).toHaveLength(64)
        expect(generatePassword()).not.toBe(generatePassword())
    })
})

describe('CSV', () => {
    const row = {
        client_name: 'Acme, SA', type: 'db' as const, title: 'Base "prod"',
        username: "'=admin", password: '=1+1 ', host: '-h', port: '5432',
        url: 'https://a.example', db_name: 'db', tags: 'prod, client',
        notes: 'ligne 1\nligne 2\r\n@fin',
    }

    it('restitue exactement les valeurs après export puis import', () => {
        const { headers, rows } = parseCsv(generateCsvContent([row]))

        expect(headers).toEqual([...CSV_HEADERS])
        expect(rows).toHaveLength(1)
        expect(rows[0].map(unprotectCell)).toEqual(CSV_HEADERS.map((h) => row[h]))
    })

    it('neutralise les formules à l’export', () => {
        expect(generateCsvContent([{ ...row, title: '=HYPERLINK(1)' }])).toContain("'=HYPERLINK(1)")
    })

    it('refuse un guillemet non fermé plutôt que d’avaler les lignes suivantes', () => {
        expect(() => parseCsv('type,password\nssh,"abc\nssh,def')).toThrow()
    })

    it('lit un fichier externe avec BOM, CRLF et lignes vides', () => {
        const { headers, rows } = parseCsv('﻿Type,Title,Password\r\nssh, a ,"p,w"\r\n\r\n')

        expect(headers).toEqual(['type', 'title', 'password'])
        expect(rows).toEqual([['ssh', 'a', 'p,w']])
    })
})
