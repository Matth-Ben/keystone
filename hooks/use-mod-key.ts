import { useEffect, useState } from 'react'

/** Nom de la touche de raccourci selon le système : ⌘ sur Mac, Ctrl ailleurs. */
export function useModKey() {
    const [modKey, setModKey] = useState('Ctrl')

    useEffect(() => {
        if (/Mac|iPhone|iPad/.test(navigator.userAgent)) setModKey('⌘')
    }, [])

    return modKey
}
