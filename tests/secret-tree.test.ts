import { describe, expect, it } from 'vitest'
import { buildSecretTree } from '@/lib/secret-tree'

const secret = (title: string, folder_id: string | null = null, client_id: string | null = null) =>
    ({ title, folder_id, client_id })

describe('buildSecretTree', () => {
    it('mélange dossiers et clients par ordre alphabétique, sans tenir compte des accents ni de la casse', () => {
        const { groups } = buildSecretTree(
            [secret('a', null, 'c1'), secret('b', null, 'c2')],
            [{ id: 'f1', name: 'hébergements' }, { id: 'f2', name: 'Site 10' }],
            [{ id: 'c1', name: 'Zenith' }, { id: 'c2', name: 'Élan' }],
        )

        expect(groups.map((g) => g.name)).toEqual(['Élan', 'hébergements', 'Site 10', 'Zenith'])
        expect(groups.map((g) => g.kind)).toEqual(['client', 'folder', 'folder', 'client'])
    })

    it('trie les secrets dans les groupes et en dehors', () => {
        const { groups, loose } = buildSecretTree(
            [secret('serveur 10', 'f1'), secret('Serveur 2', 'f1'), secret('wifi'), secret('Adobe')],
            [{ id: 'f1', name: 'Dossier' }],
            [],
        )

        expect(groups[0].secrets.map((s) => s.title)).toEqual(['Serveur 2', 'serveur 10'])
        expect(loose.map((s) => s.title)).toEqual(['Adobe', 'wifi'])
    })

    it('garde un dossier vide mais pas un client sans secret', () => {
        const { groups } = buildSecretTree([], [{ id: 'f1', name: 'Vide' }], [{ id: 'c1', name: 'Sans secret' }])

        expect(groups.map((g) => g.name)).toEqual(['Vide'])
    })

    it('donne la priorité au dossier et ne masque aucun secret orphelin', () => {
        const { groups, loose } = buildSecretTree(
            [secret('rangé', 'f1', 'c1'), secret('orphelin', 'disparu'), secret('repli', 'disparu', 'c1')],
            [{ id: 'f1', name: 'Dossier' }],
            [{ id: 'c1', name: 'Client' }],
        )

        expect(groups.map((g) => [g.name, g.secrets.map((s) => s.title)])).toEqual([
            ['Client', ['repli']],
            ['Dossier', ['rangé']],
        ])
        expect(loose.map((s) => s.title)).toEqual(['orphelin'])
    })
})
